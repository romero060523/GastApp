// Plantillas de todos los textos del bot (estilo heredado de CobrApp).

const FIRMA = '🤖 GastApp';

export function formatoMonto(monto, moneda = 'PEN') {
  const simbolo = moneda === 'USD' ? '$' : 'S/';
  return `${simbolo} ${Number(monto).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatoFecha(fecha) {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(fecha));
}

export function msjAyuda() {
  return [
    '👋 ¡Hola! Soy GastApp, tu registro de gastos.',
    '',
    '📸 Envíame la captura de un pago (Yape, Plin o BCP) y lo registro solo.',
    '💵 Para gastos en efectivo escribe: `15 menú` (monto y nota).',
    '',
    'Comandos:',
    '/resumen — total del mes por categoría',
    '/presupuesto — fija o consulta tu monto del mes',
    '/borrar — elimina el último gasto',
    '',
    FIRMA,
  ].join('\n');
}

export function msjAyudaCorta() {
  return [
    'No te entendí 🤔',
    'Envíame una captura de Yape/Plin/BCP, o un texto tipo `15 menú` para efectivo.',
  ].join('\n');
}

export function msjGastoEfectivo(gasto) {
  const lineas = [
    '✅ Gasto registrado',
    '',
    `💵 ${formatoMonto(gasto.monto, gasto.moneda)} · Efectivo`,
    `📝 ${gasto.nota}`,
    `🗓 ${formatoFecha(gasto.fecha_operacion)}`,
    `🏷 ${gasto.categoria_emoji ?? '📦'} ${gasto.categoria_nombre ?? 'Otros'}`,
    '',
    FIRMA,
  ];
  return lineas.join('\n');
}

const NOMBRE_MEDIO = { yape: 'Yape', plin: 'Plin', bcp: 'BCP', efectivo: 'Efectivo' };

// Cuerpo común de un gasto que no es efectivo: monto, medio, quién, cuándo y
// categoría. Lo comparten el comprobante escaneado y el detectado por notificación.
function cuerpoGasto(gasto) {
  const lineas = [
    `📱 ${formatoMonto(gasto.monto, gasto.moneda)} · ${NOMBRE_MEDIO[gasto.medio] ?? gasto.medio}`,
  ];
  if (gasto.destinatario) lineas.push(`👤 ${gasto.destinatario}`);
  lineas.push(`🗓 ${formatoFecha(gasto.fecha_operacion)}`);
  if (gasto.nro_operacion) lineas.push(`🔢 Op. ${gasto.nro_operacion}`);
  lineas.push(`🏷 ${gasto.categoria_emoji ?? '📦'} ${gasto.categoria_nombre ?? 'Otros'}`);
  return lineas;
}

export function msjGastoComprobante(gasto) {
  const lineas = [];
  if (gasto.confianza === 'baja') {
    lineas.push('🔍 No leí el comprobante con total claridad: revisa los datos.', '');
  }
  lineas.push('✅ Gasto registrado', '', ...cuerpoGasto(gasto), '', FIRMA);
  return lineas.join('\n');
}

// Gasto que entró solo, desde la notificación del celular. Nadie mandó nada, así
// que el mensaje tiene que decir de dónde salió y cómo revertirlo.
export function msjGastoAutomatico(gasto) {
  const lineas = [];
  if (gasto.confianza === 'baja') {
    lineas.push('🔍 Leí la notificación con dudas: revisa los datos.', '');
  }
  lineas.push(
    '🔔 Detecté un pago y lo registré',
    '',
    ...cuerpoGasto(gasto),
    '',
    'Toca una categoría para corregirla, o 🗑 Deshacer si no era un gasto.',
    FIRMA,
  );
  return lineas.join('\n');
}

// Render según el origen del gasto (los callbacks de categoría editan los tres
// tipos: hay que devolver el mismo formato con el que se envió el mensaje).
export function msjGasto(gasto) {
  if (gasto.medio === 'efectivo') return msjGastoEfectivo(gasto);
  if (gasto.origen === 'notificacion') return msjGastoAutomatico(gasto);
  return msjGastoComprobante(gasto);
}

export function msjDuplicado(gasto) {
  if (!gasto) return '⚠️ Este comprobante ya fue registrado antes. No se registró nuevamente.';
  return [
    `⚠️ Este comprobante ya fue registrado el ${formatoFecha(gasto.creado_en)}.`,
    `Operación ${gasto.nro_operacion}. No se registró nuevamente.`,
  ].join('\n');
}

export function msjNoValido() {
  return '❌ Solo acepto capturas de Yape, Plin o BCP, o un texto tipo `15 menú` para efectivo.';
}

export function msjIngreso() {
  return '📥 Esto parece dinero que *recibiste*, no un gasto. No lo registré.';
}

export function msjErrorExtraccion() {
  return '🔧 No pude leer el comprobante, intenta con una captura más nítida.';
}

export function msjErrorGenerico() {
  return '🔧 Algo salió mal, intenta de nuevo en un momento.';
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const NOMBRE_MEDIO_ORDEN = [
  ['yape', 'Yape'], ['plin', 'Plin'], ['bcp', 'BCP'], ['efectivo', 'Efectivo'],
];

// Línea de presupuesto para /resumen: meta, cuánto queda (o excedido) y % usado.
function lineaPresupuesto(presupuesto, total) {
  if (presupuesto == null) return '🎯 Sin presupuesto. Fíjalo con /presupuesto 1500';
  const restante = presupuesto - total;
  const pct = Math.round((total / presupuesto) * 100);
  const estado = restante >= 0
    ? `Te queda ${formatoMonto(restante)}`
    : `Te pasaste ${formatoMonto(-restante)}`;
  return `🎯 Presupuesto ${formatoMonto(presupuesto)} · ${estado} (${pct}%)`;
}

export function msjResumen(resumen) {
  const nombreMes = MESES[resumen.mes - 1];
  const tituloMes = nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1);
  const lineas = [
    `📊 ${tituloMes} ${resumen.anio}`,
    `Total: ${formatoMonto(resumen.total)} · ${resumen.cantidad} gasto${resumen.cantidad === 1 ? '' : 's'}`,
    lineaPresupuesto(resumen.presupuesto, resumen.total),
  ];

  if (resumen.cantidad === 0) {
    lineas.push('', 'Sin gastos registrados este mes.', '', FIRMA);
    return lineas.join('\n');
  }

  lineas.push('');
  for (const cat of resumen.porCategoria) {
    lineas.push(`${cat.emoji} ${cat.nombre} — ${formatoMonto(cat.total)}`);
  }

  const desglose = NOMBRE_MEDIO_ORDEN
    .filter(([clave]) => resumen.porMedio[clave] != null)
    .map(([clave, nombre]) => `${nombre} ${formatoMonto(resumen.porMedio[clave])}`)
    .join(' · ');

  lineas.push('─────────────');
  if (desglose) lineas.push(desglose);
  lineas.push(FIRMA);

  return lineas.join('\n');
}

export function msjPresupuestoActual(presupuesto, total) {
  if (presupuesto == null) {
    return ['🎯 No tienes un presupuesto para este mes.', 'Fíjalo con: `/presupuesto 1500`'].join('\n');
  }
  const restante = presupuesto - total;
  const pct = Math.round((total / presupuesto) * 100);
  const estado = restante >= 0
    ? `Te queda ${formatoMonto(restante)} (${pct}% usado)`
    : `Te pasaste por ${formatoMonto(-restante)} (${pct}% usado)`;
  return [
    '🎯 Presupuesto del mes',
    '',
    `Meta: ${formatoMonto(presupuesto)}`,
    `Gastado: ${formatoMonto(total)}`,
    estado,
  ].join('\n');
}

export function msjPresupuestoFijado(monto) {
  return `🎯 Presupuesto del mes fijado en ${formatoMonto(monto)}.`;
}

export function msjPresupuestoInvalido() {
  return ['No entendí el monto 🤔', 'Escribe por ejemplo: `/presupuesto 1500`'].join('\n');
}

export function msjBorrarVacio() {
  return 'No hay gastos registrados todavía.';
}

export function msjBorrarConfirmar(gasto) {
  const detalle = gasto.medio === 'efectivo'
    ? `${formatoMonto(gasto.monto, gasto.moneda)} · Efectivo · ${gasto.nota}`
    : `${formatoMonto(gasto.monto, gasto.moneda)} · ${NOMBRE_MEDIO[gasto.medio] ?? gasto.medio}`;
  return [
    '🗑 ¿Borrar este gasto?',
    '',
    detalle,
    `🗓 ${formatoFecha(gasto.fecha_operacion)}`,
  ].join('\n');
}

export function msjBorrarOk() {
  return '🗑 Gasto borrado.';
}

export function msjBorrarCancelado() {
  return 'Cancelado, no se borró nada.';
}

export function msjBorrarNoExiste() {
  return 'Este gasto ya no existe.';
}

export { FIRMA };
