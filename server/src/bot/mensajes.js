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

export function msjGastoComprobante(gasto) {
  const lineas = [];
  if (gasto.confianza === 'baja') {
    lineas.push('🔍 No leí el comprobante con total claridad: revisa los datos.', '');
  }
  lineas.push(
    '✅ Gasto registrado',
    '',
    `📱 ${formatoMonto(gasto.monto, gasto.moneda)} · ${NOMBRE_MEDIO[gasto.medio] ?? gasto.medio}`,
  );
  if (gasto.destinatario) lineas.push(`👤 ${gasto.destinatario}`);
  lineas.push(`🗓 ${formatoFecha(gasto.fecha_operacion)}`);
  if (gasto.nro_operacion) lineas.push(`🔢 Op. ${gasto.nro_operacion}`);
  lineas.push(`🏷 ${gasto.categoria_emoji ?? '📦'} ${gasto.categoria_nombre ?? 'Otros'}`, '', FIRMA);
  return lineas.join('\n');
}

// Render según el origen del gasto (los callbacks de categoría editan ambos tipos).
export function msjGasto(gasto) {
  return gasto.medio === 'efectivo' ? msjGastoEfectivo(gasto) : msjGastoComprobante(gasto);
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

export { FIRMA };
