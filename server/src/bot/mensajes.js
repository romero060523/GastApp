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

export function msjErrorGenerico() {
  return '🔧 Algo salió mal, intenta de nuevo en un momento.';
}

export { FIRMA };
