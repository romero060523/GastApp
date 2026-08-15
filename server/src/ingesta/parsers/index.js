// Despacho de un aviso de pago al parser que le toca, primero por fuente y luego
// por marca.
//
// Las dos fuentes redactan de forma distinta y por eso no comparten parser:
//
// - NOTIFICACIÓN de Android: prosa corta. "Plineaste S/ 2.00 a Diego H Alarcon V".
//   Se lee con regex de prosa (montoDe + nombreTrasPreposicion).
// - CORREO: tabla de `etiqueta: valor`. "Nombre del Beneficiario → Diego Ala*",
//   "Monto total → S/ 120.00". Hay que extraer por etiqueta, no por preposición, y
//   además conviven varios montos en el mismo correo (importe, cargo fijo, mora),
//   así que agarrar "el primer S/" da el valor equivocado.
import { parserYape } from './yape.js';
import { parserPlin } from './plin.js';
import { parserBcp } from './bcp.js';
import { parsearCorreo, motivoDescarteCorreo } from './correo/index.js';

// El orden importa: Yape es un producto del BCP y sus textos mencionan "BCP", así
// que el parser de BCP debe ser el último en opinar o se quedaría con todo.
const PARSERS_NOTIFICACION = [parserYape, parserPlin, parserBcp];

/**
 * @param {{fuente: string, remitente: string, titulo: string|null, texto: string}} noti
 * @returns {null | {medio, direccion, monto, moneda, destinatario, nroOperacion, confianza, parser}}
 */
export function parsearNotificacion(noti) {
  // El correo no despacha por marca sino por tipo de correo: lo decide su propia
  // clasificación, porque el BCP manda cinco cosas distintas por el mismo remitente.
  if (noti.fuente !== 'notificacion') return parsearCorreo(noti);

  // El remitente, cuando lo conocemos, es la señal más fuerte: se prueba primero.
  const porRemitente = PARSERS_NOTIFICACION.filter(
    (p) => p.remitentes.some((r) => noti.remitente?.includes(r)),
  );
  for (const parser of [...porRemitente, ...PARSERS_NOTIFICACION]) {
    const resultado = parser.parsear(noti);
    if (resultado) return resultado;
  }
  return null;
}

/**
 * Motivo por el que un aviso reconocido no genera gasto ('traspaso_propio' |
 * 'ruido'), o null si es que no se reconoció. Solo aplica al correo: en las
 * notificaciones no hay nada equivalente que descartar.
 */
export function motivoDescarte(noti) {
  return noti.fuente === 'notificacion' ? null : motivoDescarteCorreo(noti);
}

export { PARSERS_NOTIFICACION };
