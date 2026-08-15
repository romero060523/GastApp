// Primer filtro de los correos: decidir QUÉ es cada uno antes de intentar sacarle
// datos. El BCP manda por el mismo remitente comprobantes de pago, traspasos entre
// cuentas propias, avisos de configuración y estados de cuenta; sin este paso, un
// "Constancia de no adeudo" con un monto adentro entraría como gasto.
//
// Todos los marcadores salen de correos REALES (14 ago 2026). Se buscan en el
// cuerpo además del asunto porque el asunto miente: "Constancia de recepción de
// Yapeo a celular" es en realidad un yapeo ENVIADO ("Realizaste un yapeo a celular
// de S/ 300.00"); el "recepción" se refiere a la constancia, no al dinero.
import { normalizar, textoCompleto } from '../comun.js';

// Movimientos entre cuentas propias: el dinero no sale del patrimonio, así que no
// son gastos. El BCP los nombra explícitamente, que es la mejor suerte posible.
const TRASPASOS_PROPIOS = [
  'transferencia entre mis cuentas',
  'entre mis cuentas',
  'retiro de tu guardadito',
  'retiro de tu wardadito', // el BCP lo escribe así en el asunto real
  'deposito a tu guardadito',
];

// Correos del mismo remitente que no informan ningún movimiento de dinero.
const RUIDO = [
  'configuracion de tarjeta',
  'no adeudo',
  'comprobante electronico',
  'estado de cuenta',
  'informacion de tu credito',
  'cambios en monto de yapeo',
  'clave digital',
];

// Marcadores de gasto por marca. El `medio` lo define la marca EMISORA del correo,
// nunca el campo "Destino" — los datos reales lo confirman por partida doble: la
// constancia Plin de Interbank trae "Destino: Yape" y la del BCP "Destino: Interbank".
const GASTOS = [
  // Solo 'acabas de yapear': "monto de yapeo" parece buen marcador porque es una
  // etiqueta del comprobante, pero también aparece en el aviso "Cambios en monto de
  // yapeo alto", que no es un pago. El comprobante real trae las dos frases.
  { medio: 'yape', tipo: 'yapeo', marcas: ['acabas de yapear'] },
  { medio: 'plin', tipo: 'plin', marcas: ['constancia de pago plin'] },
  { medio: 'bcp', tipo: 'consumo_tarjeta', marcas: ['realizaste un consumo'] },
  { medio: 'bcp', tipo: 'yapeo', marcas: ['realizaste un yapeo', 'yapeo a celular'] },
  { medio: 'bcp', tipo: 'servicio', marcas: ['constancia de pago de servicio', 'pago de servicios'] },
];

/**
 * @returns {null | {medio, tipo, esGasto}}
 *   null            → no se reconoce; queda para revisar a mano.
 *   esGasto: false  → reconocido pero descartable (traspaso propio o ruido).
 */
export function clasificarCorreo(noti) {
  const norm = normalizar(textoCompleto(noti));

  // El orden importa: un traspaso propio también dice "Realizaste una transferencia",
  // así que tiene que descartarse ANTES de mirar los marcadores de gasto.
  if (TRASPASOS_PROPIOS.some((m) => norm.includes(m))) {
    return { medio: null, tipo: 'traspaso_propio', esGasto: false };
  }

  for (const { medio, tipo, marcas } of GASTOS) {
    if (marcas.some((m) => norm.includes(m))) return { medio, tipo, esGasto: true };
  }

  // El ruido se evalúa al final: varios de estos correos llevan pies legales que
  // también aparecen en los comprobantes buenos, así que solo deciden cuando no
  // hubo ningún marcador de gasto.
  if (RUIDO.some((m) => norm.includes(m))) {
    return { medio: null, tipo: 'ruido', esGasto: false };
  }

  return null;
}

export { TRASPASOS_PROPIOS, RUIDO, GASTOS };
