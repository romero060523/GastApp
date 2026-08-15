// Primer filtro de los correos: decidir QUÉ es cada uno antes de intentar sacarle
// datos. El BCP manda por el mismo remitente comprobantes de pago, traspasos entre
// cuentas propias, avisos de configuración y encuestas; sin este paso, un
// "Constancia de no adeudo" con un monto adentro entraría como gasto.
//
// Todos los marcadores salen de correos REALES (14 ago 2026, del `diagnostico()`
// del Apps Script). Se buscan en el cuerpo además del asunto porque el asunto
// solo no alcanza.
import { normalizar, textoCompleto } from '../comun.js';

// Movimientos entre cuentas propias: el dinero no sale del patrimonio, así que no
// son gastos. El BCP los nombra explícitamente, que es la mejor suerte posible.
const TRASPASOS_PROPIOS = [
  'transferencia entre mis cuentas',
  'wardadito', // el "guardadito" del BCP, escrito así por el propio banco
];

// Correos del mismo remitente que no informan ningún movimiento de dinero.
const RUIDO = [
  'configuracion de tarjeta',
  'realizaste una configuracion',
  'activaste tus notificaciones', // Yape: "Cambios en monto de yapeo alto"
  'activaste las notificaciones', // Interbank: "Notificaciones Plin"
  'no adeudo',
  'comprobante electronico',
  'estado de cuenta',
  'informacion de tu credito',
  'comenzar encuesta',
];

// Marcadores de movimiento por marca. El `medio` lo define la marca EMISORA del
// correo, nunca el campo "Destino" — los datos reales lo confirman por partida
// doble: la constancia Plin de Interbank trae "Destino: Yape" y la del BCP trae
// "Destino: Interbank".
const MOVIMIENTOS = [
  // Solo 'acabas de yapear'. "monto de yapeo" parece buen marcador porque es una
  // etiqueta del comprobante, pero aparece igual en el aviso de configuración
  // "Cambios en monto de yapeo alto", que no es un pago.
  { medio: 'yape', tipo: 'yapeo', marcas: ['acabas de yapear'] },
  { medio: 'plin', tipo: 'plin', marcas: ['constancia de pago plin'] },
  { medio: 'bcp', tipo: 'consumo_tarjeta', marcas: ['realizaste un consumo'] },
  // 'yapeo a celular' cubre las dos direcciones a propósito: el correo de envío y
  // el de recepción comparten esta etiqueta y los distingue el parser, no esto.
  { medio: 'bcp', tipo: 'yapeo', marcas: ['yapeo a celular'] },
  { medio: 'bcp', tipo: 'servicio', marcas: ['constancia de pago de servicio', 'pago de servicios'] },
];

/**
 * @returns {null | {medio, tipo, esMovimiento}}
 *   null                 → no se reconoce; queda para revisar a mano.
 *   esMovimiento: false  → reconocido pero descartable (traspaso propio o ruido).
 *
 * Ojo: `esMovimiento: true` NO significa que sea un gasto. Un yapeo recibido es un
 * movimiento y aquí entra como tal; que el dinero entre en vez de salir lo decide
 * el parser al leer la dirección, igual que en el flujo de foto.
 */
export function clasificarCorreo(noti) {
  const norm = normalizar(textoCompleto(noti));

  // El orden importa: un traspaso propio también dice "Realizaste una
  // transferencia", así que se descarta ANTES de mirar los marcadores de movimiento.
  if (TRASPASOS_PROPIOS.some((m) => norm.includes(m))) {
    return { medio: null, tipo: 'traspaso_propio', esMovimiento: false };
  }

  for (const { medio, tipo, marcas } of MOVIMIENTOS) {
    if (marcas.some((m) => norm.includes(m))) return { medio, tipo, esMovimiento: true };
  }

  // El ruido se evalúa al final: varios de estos correos llevan pies legales que
  // también aparecen en los comprobantes buenos, así que solo deciden cuando no
  // hubo ningún marcador de movimiento. Un tipo de pago que todavía no conocemos
  // debe caer en null (revisar a mano), nunca descartarse en silencio.
  if (RUIDO.some((m) => norm.includes(m))) {
    return { medio: null, tipo: 'ruido', esMovimiento: false };
  }

  return null;
}

export { TRASPASOS_PROPIOS, RUIDO, MOVIMIENTOS };
