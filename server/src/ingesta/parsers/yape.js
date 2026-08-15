// Yape por NOTIFICACIÓN de Android.
//
// Comprobado con datos reales: Yape **no notifica los pagos que envías**, solo los
// que recibes. Este parser existe para reconocer esos ingresos y descartarlos como
// 'ignorada' en vez de dejarlos en 'error'. Los pagos enviados llegan por correo
// (ver parsers de correo) y solo cuando superan los S/ 10.
//
// Formato real confirmado (14 ago 2026):
//   título: "Confirmación de Pago"
//   texto:  "Diego Ala* te envió un pago por S/ 15. El cód. de seguridad es: 420"
//
// Ojo: ese texto NO contiene la palabra "Yape" en ninguna parte, así que aquí el
// package name sí es imprescindible para reconocerlo.
import { crearParser } from './comun.js';

export const parserYape = crearParser({
  medio: 'yape',
  // Confirmar contra el `remitente` real que reporte el sensor la primera vez.
  remitentes: ['com.bcp.innovacxion.yapeapp'],
  marcas: ['yape', 'yapeaste', 'yapearon', 'yapear', 'confirmacion de pago'],
  preposiciones: ['a favor de', 'para', 'a'],
});
