// El corazón de la ingesta automática: toma una notificación ya guardada y decide
// qué hacer con ella. Toda la maquinaria previa (endpoint, huella, tabla) existe
// para alimentar esta función.
//
// Nunca lanza: cualquier fallo termina con la notificación marcada como 'error' y
// el motivo en `detalle`. La llama un fire-and-forget desde la ruta, así que un
// throw suelto se convertiría en un unhandledRejection.
import { config } from '../config.js';
import { marcarNotificacion } from '../db/queries/notificaciones.js';
import { insertarGastoNotificacion, buscarGastoPorOperacion, obtenerGasto } from '../db/queries/gastos.js';
import { listarCategorias } from '../db/queries/categorias.js';
import { categoriaPorKeywords } from '../bot/texto.js';
import { avisarGastoAutomatico } from '../bot/avisos.js';
import { parsearNotificacion, motivoDescarte } from './parsers/index.js';
import { parsearConLlm } from './fallbackLlm.js';

const DESCARTES = {
  traspaso_propio: 'Movimiento entre cuentas propias: no es un gasto.',
  ruido: 'Aviso del banco sin movimiento de dinero.',
};

// Los parsers son puro regex y no fallan; el fallback sí (red, cuota, JSON roto).
// Que el LLM se caiga no debe tumbar el procesamiento: se trata como "no reconocida".
//
// Devuelve el pago, o `{descarte}` cuando el aviso se reconoció pero a propósito no
// genera gasto, o null si no se entendió.
async function reconocer(noti) {
  const porRegex = parsearNotificacion(noti);
  if (porRegex) return porRegex;

  // Antes del LLM: si ya sabemos que es un traspaso propio o publicidad del banco,
  // preguntarle al modelo es gastar cuota para confirmar algo que ya está decidido.
  const descarte = motivoDescarte(noti);
  if (descarte) return { descarte };

  try {
    return await parsearConLlm(noti);
  } catch (err) {
    console.warn(`Ingesta: fallback LLM falló en la notificación #${noti.id}: ${err.message}`);
    return null;
  }
}

async function elegirCategoria(destinatario) {
  const categorias = await listarCategorias();
  // Sin nombre no hay nada que clasificar: cae en Otros (o la primera que exista).
  const categoria = destinatario
    ? categoriaPorKeywords(destinatario, categorias)
    : categorias.find((c) => c.nombre === 'Otros') ?? categorias[0];
  return { categorias, categoria };
}

/**
 * @param {{id: number, fuente: string, remitente: string, titulo: string|null, texto: string, posted_en: Date}} noti
 * @returns {Promise<{estado: string, gastoId?: number, detalle?: string}>}
 */
export async function procesarNotificacion(noti) {
  try {
    const pago = await reconocer(noti);

    // 'error' se reserva para lo que hay que MIRAR. Un traspaso propio o un aviso
    // publicitario se reconocieron bien y se tiraron a propósito: si cayeran en
    // 'error' junto a los formatos nuevos, el estado dejaría de servir para nada.
    if (pago?.descarte) {
      return marcar(noti, { estado: 'ignorada', detalle: DESCARTES[pago.descarte] ?? pago.descarte });
    }
    if (!pago) {
      return marcar(noti, { estado: 'error', detalle: 'Ningún parser reconoció el texto.' });
    }
    if (pago.direccion === 'recibido') {
      // Dinero que entra: no es un gasto. Mismo criterio que el flujo de foto.
      return marcar(noti, { estado: 'ignorada', detalle: `Ingreso de ${pago.moneda} ${pago.monto}.` });
    }

    const { categorias, categoria } = await elegirCategoria(pago.destinatario);

    if (config.ingestaModo === 'sombra') {
      // No toca gastos: solo deja por escrito qué habría registrado, para poder
      // comparar contra los pagos reales antes de confiarle la escritura.
      const simulado = { ...pago, categoria: categoria?.nombre ?? null };
      return marcar(noti, { estado: 'sombra', detalle: JSON.stringify(simulado) });
    }

    // Si el mismo pago ya entró por captura al bot, comparten nro. de operación.
    if (pago.nroOperacion) {
      const existente = await buscarGastoPorOperacion(pago.medio, pago.nroOperacion);
      if (existente) {
        return marcar(noti, {
          estado: 'ignorada',
          gastoId: existente.id,
          detalle: `Ya registrado como gasto #${existente.id}.`,
        });
      }
    }

    let fila;
    try {
      fila = await insertarGastoNotificacion({
        monto: pago.monto,
        moneda: pago.moneda,
        medio: pago.medio,
        destinatario: pago.destinatario,
        nroOperacion: pago.nroOperacion,
        fechaOperacion: noti.posted_en,
        categoriaId: categoria?.id ?? null,
        confianza: pago.confianza,
      });
    } catch (err) {
      // Carrera con UNIQUE (medio, nro_operacion): la captura entró a la vez.
      if (err.code !== '23505') throw err;
      const existente = await buscarGastoPorOperacion(pago.medio, pago.nroOperacion);
      return marcar(noti, {
        estado: 'ignorada',
        gastoId: existente?.id ?? null,
        detalle: 'Duplicado: el mismo pago ya estaba registrado.',
      });
    }

    const resultado = await marcar(noti, { estado: 'registrada', gastoId: fila.id });

    // El aviso va al final y aparte: si Telegram falla, el gasto ya quedó guardado
    // y no queremos revertirlo ni marcar la notificación como error por eso.
    const gasto = await obtenerGasto(fila.id);
    await avisarGastoAutomatico(gasto, categorias).catch((err) => {
      console.error(`Ingesta: no se pudo avisar del gasto #${fila.id}:`, err.message);
    });

    return resultado;
  } catch (err) {
    console.error(`Ingesta: error procesando la notificación #${noti.id}:`, err);
    return marcar(noti, { estado: 'error', detalle: String(err.message).slice(0, 500) })
      .catch(() => ({ estado: 'error' }));
  }
}

async function marcar(noti, { estado, gastoId = null, detalle = null }) {
  await marcarNotificacion(noti.id, { estado, gastoId, detalle });
  console.log(`Ingesta: notificación #${noti.id} → ${estado}${gastoId ? ` (gasto #${gastoId})` : ''}`);
  return { estado, gastoId, detalle };
}
