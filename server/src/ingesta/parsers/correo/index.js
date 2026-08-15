// Parsers de correo. Primero se clasifica el correo (¿es un movimiento, un traspaso
// propio o ruido?) y recién después se le sacan los campos, con la estrategia que
// toque según el banco: los tres convierten su HTML a texto plano distinto.
import { montoDe, normalizar, textoCompleto } from '../comun.js';
import { clasificarCorreo } from './clasificacion.js';
import {
  campoAsteriscos,
  campoLineaSiguiente,
  campoEntreEtiquetas,
  montoTrasEtiqueta,
} from './campos.js';

// Etiquetas del comprobante de Yape, en el orden en que salen. Hacen falta TODAS
// porque van pegadas en un solo renglón y cada valor se corta con la siguiente.
const ETIQUETAS_YAPE = [
  'Yapero',
  'Tu número de celular',
  'Fecha y Hora de la operación',
  'Celular del Beneficiario',
  'Nombre del Beneficiario',
  'Nº de operación',
];

function soloDigitos(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  return d || null;
}

// Yape: "¡Acabas de yapear exitosamente!". Solo llega por pagos ENVIADOS y solo
// por encima del umbral configurado en la app. Ese umbral admite 10/50/100/500 y
// ya está en el mínimo, así que los yapeos de S/ 10 o menos NO tienen forma de
// llegar: ese hueco es irreducible y se cubre a mano (captura o texto al bot).
function parsearYape(noti) {
  const texto = textoCompleto(noti);
  // El monto va en su propia línea, después de "*Monto de yapeo**".
  const importe = montoDe(montoTrasEtiqueta(texto, 'Monto de yapeo') ?? '');
  if (!importe) return null;

  return {
    medio: 'yape',
    direccion: 'enviado',
    monto: importe.monto,
    moneda: importe.moneda,
    // Yape enmascara el nombre ("Diego Ala*"): es lo único que da.
    destinatario: campoEntreEtiquetas(texto, 'Nombre del Beneficiario', ETIQUETAS_YAPE),
    nroOperacion: soloDigitos(campoEntreEtiquetas(texto, 'Nº de operación', ETIQUETAS_YAPE)),
    confianza: 'alta',
    parser: 'correo:yape',
  };
}

// Interbank: "Constancia de Pago Plin". Etiqueta y valor en líneas separadas.
function parsearPlin(noti) {
  const texto = textoCompleto(noti);
  // "Monto y moneda" → "S/ 2.00". Se prefiere el campo a buscar el primer S/ del
  // correo, que podría ser cualquier otra cosa.
  const importe = montoDe(campoLineaSiguiente(texto, 'Monto y moneda') ?? '');
  if (!importe) return null;

  return {
    medio: 'plin',
    direccion: 'enviado',
    monto: importe.monto,
    moneda: importe.moneda,
    // "Destinatario", NO "Destino": ese trae "Yape" y es justo la trampa.
    destinatario: campoLineaSiguiente(texto, 'Destinatario'),
    nroOperacion: soloDigitos(campoLineaSiguiente(texto, 'Código de operación')),
    confianza: 'alta',
    parser: 'correo:plin',
  };
}

// BCP consumo con tarjeta: "Realizaste un consumo de S/ 7.90 ... en TAMBO TDA MAR ROJO".
function parsearBcpConsumo(noti) {
  const texto = textoCompleto(noti);
  const importe = montoDe(campoAsteriscos(texto, 'Total del consumo') ?? '');
  if (!importe) return null;

  return {
    medio: 'bcp',
    direccion: 'enviado',
    monto: importe.monto,
    moneda: importe.moneda,
    destinatario: campoAsteriscos(texto, 'Empresa'),
    nroOperacion: soloDigitos(campoAsteriscos(texto, 'Número de operación')),
    confianza: 'alta',
    parser: 'correo:bcp-consumo',
  };
}

// BCP pago de servicios. Ojo: conviven cuatro montos (total, importe, cargo fijo,
// mora), así que hay que pedir "Monto total" por su nombre; agarrar el primer S/
// del correo daría el valor equivocado en cuanto haya mora o cargo fijo.
function parsearBcpServicio(noti) {
  const texto = textoCompleto(noti);
  const importe = montoDe(campoAsteriscos(texto, 'Monto total') ?? '');
  if (!importe) return null;

  return {
    medio: 'bcp',
    direccion: 'enviado',
    monto: importe.monto,
    moneda: importe.moneda,
    // La empresa es a quién le pagaste (TECSUP LIMA), que es lo que interesa.
    destinatario: campoAsteriscos(texto, 'Empresa'),
    nroOperacion: soloDigitos(campoAsteriscos(texto, 'Número de operación')),
    confianza: 'alta',
    parser: 'correo:bcp-servicio',
  };
}

// BCP yapeo a celular. El mismo tipo de correo sirve para enviar y para recibir, y
// el asunto NO los distingue ("Constancia de recepción de Yapeo a celular" es el de
// recibido). Lo que los separa es el cuerpo.
function parsearBcpYapeo(noti) {
  const texto = textoCompleto(noti);
  const norm = normalizar(texto);
  const recibido = norm.includes('recibiste un') || norm.includes('monto recibido');

  const etiquetaMonto = recibido ? 'Monto recibido' : 'Monto enviado';
  const etiquetaPersona = recibido ? 'Enviado por' : 'Enviado a';

  const importe = montoDe(campoAsteriscos(texto, etiquetaMonto) ?? '');
  if (!importe) return null;

  return {
    medio: 'bcp',
    direccion: recibido ? 'recibido' : 'enviado',
    monto: importe.monto,
    moneda: importe.moneda,
    destinatario: recibido ? null : campoAsteriscos(texto, etiquetaPersona),
    nroOperacion: soloDigitos(campoAsteriscos(texto, 'Número de operación')),
    confianza: 'alta',
    parser: 'correo:bcp-yapeo',
  };
}

const POR_TIPO = {
  yapeo: { yape: parsearYape, bcp: parsearBcpYapeo },
  plin: { plin: parsearPlin },
  consumo_tarjeta: { bcp: parsearBcpConsumo },
  servicio: { bcp: parsearBcpServicio },
};

/**
 * Único parser de correo: la clasificación decide a cuál delegar.
 * @returns {null | {medio, direccion, monto, moneda, destinatario, nroOperacion, confianza, parser}}
 */
export function parsearCorreo(noti) {
  const clase = clasificarCorreo(noti);
  // null = desconocido, false = traspaso propio o ruido. En los dos casos no hay
  // gasto que registrar; la diferencia la explica `clasificarCorreo`.
  if (!clase?.esMovimiento) return null;

  const parser = POR_TIPO[clase.tipo]?.[clase.medio];
  return parser ? parser(noti) : null;
}

/**
 * Por qué se descartó un correo que NO produjo gasto, o null si simplemente no se
 * reconoció. Sirve para no mezclar "lo tiré a propósito" con "esto hay que
 * mirarlo": si todo cayera en 'error', el estado dejaría de servir para detectar
 * problemas reales, que es justo para lo que existe.
 */
export function motivoDescarteCorreo(noti) {
  const clase = clasificarCorreo(noti);
  if (!clase || clase.esMovimiento) return null;
  return clase.tipo; // 'traspaso_propio' | 'ruido'
}

export { clasificarCorreo };
