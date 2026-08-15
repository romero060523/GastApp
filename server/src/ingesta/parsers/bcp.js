// BCP por NOTIFICACIÓN de Android.
//
// Comprobado con datos reales: el BCP **no notifica** los pagos; sus comprobantes
// llegan al correo. Este parser se queda como red por si activas los avisos de
// consumo de tarjeta, que es lo único que el BCP notifica cuando está habilitado.
//
// Es el más ruidoso de los tres — el mismo canal manda avisos de seguridad,
// promociones y estados de cuenta — así que exige marcadores de operación de
// dinero, no solo la palabra "BCP".
import { crearParser, normalizar, textoCompleto } from './comun.js';

// Avisos que traen la marca y hasta un monto, pero no son un pago tuyo.
const RUIDO = [
  'estado de cuenta', 'fecha de pago', 'pago minimo', 'linea de credito',
  'promocion', 'sorteo', 'clave digital', 'no compartas', 'intento de acceso',
  'saldo disponible', 'vence',
];

export const parserBcp = crearParser({
  medio: 'bcp',
  // Provisional: confirmar contra el `remitente` real que reporte el sensor.
  remitentes: ['com.bcp.bank.bcp'],
  marcas: ['bcp', 'banca movil', 'viabcp'],
  // 'en' además de las de siempre: en los consumos de tarjeta el nombre que
  // interesa es el del comercio ("Consumo de S/ 120.50 en METRO LIMA").
  preposiciones: ['a favor de', 'para', 'a', 'en'],
  ajustar(resultado, noti) {
    const norm = normalizar(textoCompleto(noti));
    if (RUIDO.some((r) => norm.includes(r))) return null;
    return resultado;
  },
});
