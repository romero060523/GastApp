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

// El orden importa: Yape es un producto del BCP y sus textos mencionan "BCP", así
// que el parser de BCP debe ser el último en opinar o se quedaría con todo.
const PARSERS_NOTIFICACION = [parserYape, parserPlin, parserBcp];

// TODO(correo): pendiente de los cuerpos en texto plano reales. Hasta entonces los
// correos quedan en 'error' con su texto crudo guardado, que es justamente el
// material para escribirlos; después se recuperan con /api/ingesta/:id/reprocesar.
const PARSERS_CORREO = [];

/**
 * @param {{fuente: string, remitente: string, titulo: string|null, texto: string}} noti
 * @returns {null | {medio, direccion, monto, moneda, destinatario, nroOperacion, confianza, parser}}
 */
export function parsearNotificacion(noti) {
  const parsers = noti.fuente === 'notificacion' ? PARSERS_NOTIFICACION : PARSERS_CORREO;

  // El remitente, cuando lo conocemos, es la señal más fuerte: se prueba primero.
  const porRemitente = parsers.filter((p) => p.remitentes.some((r) => noti.remitente?.includes(r)));
  for (const parser of [...porRemitente, ...parsers]) {
    const resultado = parser.parsear(noti);
    if (resultado) return resultado;
  }
  return null;
}

export { PARSERS_NOTIFICACION, PARSERS_CORREO };
