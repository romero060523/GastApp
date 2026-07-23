import { pool } from '../pool.js';

// Monto efectivo del mes: el override más reciente en o antes de `mes` (los meses
// sin override propio heredan el último fijado). `mes` en 'YYYY-MM'. Number o null.
export async function obtenerPresupuesto(mes) {
  const { rows } = await pool.query(
    'SELECT monto FROM presupuestos WHERE mes <= $1 ORDER BY mes DESC LIMIT 1',
    [mes],
  );
  return rows[0] ? Number(rows[0].monto) : null;
}

// Detalle para el dashboard: monto efectivo + si el mes tiene override propio
// (`propio`) y de qué mes proviene el valor efectivo (`mes_origen`).
export async function obtenerPresupuestoDetalle(mes) {
  const [efectivoRes, propioRes] = await Promise.all([
    pool.query('SELECT mes, monto FROM presupuestos WHERE mes <= $1 ORDER BY mes DESC LIMIT 1', [mes]),
    pool.query('SELECT monto FROM presupuestos WHERE mes = $1', [mes]),
  ]);
  return {
    mes,
    monto: efectivoRes.rows[0] ? Number(efectivoRes.rows[0].monto) : null,
    mes_origen: efectivoRes.rows[0] ? efectivoRes.rows[0].mes : null,
    propio: propioRes.rows[0] ? Number(propioRes.rows[0].monto) : null,
  };
}

// Upsert del override del mes.
export async function fijarPresupuesto(mes, monto) {
  const { rows } = await pool.query(
    `INSERT INTO presupuestos (mes, monto)
     VALUES ($1, $2)
     ON CONFLICT (mes) DO UPDATE SET monto = EXCLUDED.monto, actualizado_en = now()
     RETURNING mes, monto`,
    [mes, monto],
  );
  return { mes: rows[0].mes, monto: Number(rows[0].monto) };
}

// Quita el override propio del mes (vuelve a heredar el del mes anterior).
export async function borrarPresupuesto(mes) {
  const { rows } = await pool.query('DELETE FROM presupuestos WHERE mes = $1 RETURNING mes', [mes]);
  return rows[0] ?? null;
}
