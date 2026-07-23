// Formateadores del dashboard: moneda peruana y fechas en hora Lima.
const LIMA = 'America/Lima';

const fmtMonto = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// "1,245.50" (sin símbolo; el "S/" se renderiza aparte con menos peso visual).
export function monto(valor) {
  return fmtMonto.format(Number(valor) || 0);
}

// "S/ 1,245.50"
export function montoConSimbolo(valor) {
  return `S/ ${monto(valor)}`;
}

const fmtFechaCorta = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: LIMA,
});

const fmtFechaHora = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: LIMA,
});

export function fechaCorta(iso) {
  return iso ? fmtFechaCorta.format(new Date(iso)) : '';
}

// "2026-08-15" (fecha pura) → "15 ago 2026" sin desfase de zona horaria.
export function fechaSolo(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return fmtFechaCorta.format(new Date(y, m - 1, d));
}

// Días entre hoy (Lima) y una fecha 'YYYY-MM-DD' (>0 futuro, <0 pasado, 0 hoy).
export function diasHasta(ymd) {
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const [hy, hm, hd] = hoyLima().split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hy, hm - 1, hd)) / 86400000);
}

// Texto relativo del vencimiento: "Vence en 3 días", "Vence hoy", "Vencida hace 2 días".
export function venceTexto(ymd) {
  const d = diasHasta(ymd);
  if (d == null) return '';
  if (d < 0) return `Vencida hace ${Math.abs(d)} día${Math.abs(d) === 1 ? '' : 's'}`;
  if (d === 0) return 'Vence hoy';
  return `Vence en ${d} día${d === 1 ? '' : 's'}`;
}

// "YYYY-MM-DD" de hoy en hora Lima (para <input type="date">).
export function hoyLima() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: LIMA,
  }).formatToParts(new Date());
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}-${o.day}`;
}

export function fechaHora(iso) {
  return iso ? fmtFechaHora.format(new Date(iso)) : '';
}

// YYYY-MM-DD en hora Lima, para <input type="date">.
export function fechaInput(iso) {
  if (!iso) return '';
  const partes = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: LIMA,
  }).formatToParts(new Date(iso));
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}-${o.day}`;
}

// "2026-07" → "julio 2026" (para títulos). Cadena vacía si el mes es inválido.
export function nombreMes(mesStr) {
  const [y, m] = (mesStr || '').split('-').map(Number);
  if (!y || !m) return '';
  return new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

// "2026-07" en hora Lima (para el filtro de mes del resumen).
export function mesActualLima() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone: LIMA,
  }).formatToParts(new Date());
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${o.year}-${o.month}`;
}

// "YYYY-MM-DDTHH:mm" con la hora de pared de Lima, para <input datetime-local>.
export function fechaInputLocal(iso) {
  if (!iso) return '';
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso));
  const o = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  const hora = o.hour === '24' ? '00' : o.hour; // algunos motores dan '24' a medianoche
  return `${o.year}-${o.month}-${o.day}T${hora}:${o.minute}`;
}

// "YYYY-MM-DDTHH:mm" (hora Lima) → ISO con offset fijo -05:00 (Lima no tiene DST).
export function limaLocalAIso(local) {
  return local ? `${local}:00-05:00` : null;
}

export const NOMBRE_MEDIO = { yape: 'Yape', plin: 'Plin', bcp: 'BCP', efectivo: 'Efectivo' };
