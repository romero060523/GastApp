// Plin por NOTIFICACIÓN de Android. Plin no tiene app propia: vive dentro de
// Interbank, BBVA y Scotiabank, así que el package name es el del banco y no sirve
// para identificarlo. La marca la da el texto ("Plineaste"), igual que en el
// extractor de comprobantes.
//
// Formato real confirmado (14 ago 2026, app Interbank):
//   título: "Interbank"
//   texto:  "Plineaste S/ 2.00 a Diego H Alarcon V"
//
// Es la ÚNICA de las tres marcas que notifica los pagos enviados. Yape y BCP no
// notifican al enviar, por eso la fuente principal pasó a ser el correo.
import { crearParser } from './comun.js';

export const parserPlin = crearParser({
  medio: 'plin',
  // A propósito vacío: se identifica solo por texto (ver arriba).
  remitentes: [],
  marcas: ['plin', 'plineaste', 'plinearon'],
  preposiciones: ['a favor de', 'para', 'a'],
});
