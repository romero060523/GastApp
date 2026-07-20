// Agregaciones para /resumen. El mes se calcula en hora Lima (offset fijo
// -05:00, sin DST): Lima 00:00 del día 1 equivale a las 05:00 UTC.
import { pool } from '../pool.js';

function limitesMesLima(ahora = new Date()) {
  const limaShift = new Date(ahora.getTime() - 5 * 3600_000);
  const anio = limaShift.getUTCFullYear();
  const mes = limaShift.getUTCMonth(); // 0-indexado
  const inicio = new Date(Date.UTC(anio, mes, 1, 5, 0, 0));
  const fin = new Date(Date.UTC(anio, mes + 1, 1, 5, 0, 0));
  return { inicio, fin, anio, mes: mes + 1 };
}

export async function obtenerResumenMes(ahora = new Date()) {
  const { inicio, fin, anio, mes } = limitesMesLima(ahora);

  const [totalRes, categoriaRes, medioRes] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(monto), 0) AS total, COUNT(*) AS cantidad
       FROM gastos WHERE fecha_operacion >= $1 AND fecha_operacion < $2`,
      [inicio, fin],
    ),
    pool.query(
      `SELECT COALESCE(c.nombre, 'Otros') AS nombre, COALESCE(c.emoji, '📦') AS emoji,
              SUM(g.monto) AS total
       FROM gastos g LEFT JOIN categorias c ON c.id = g.categoria_id
       WHERE g.fecha_operacion >= $1 AND g.fecha_operacion < $2
       GROUP BY COALESCE(c.nombre, 'Otros'), COALESCE(c.emoji, '📦')
       ORDER BY total DESC`,
      [inicio, fin],
    ),
    pool.query(
      `SELECT medio, SUM(monto) AS total
       FROM gastos WHERE fecha_operacion >= $1 AND fecha_operacion < $2
       GROUP BY medio`,
      [inicio, fin],
    ),
  ]);

  return {
    anio,
    mes,
    total: Number(totalRes.rows[0].total),
    cantidad: Number(totalRes.rows[0].cantidad),
    porCategoria: categoriaRes.rows.map((r) => ({ nombre: r.nombre, emoji: r.emoji, total: Number(r.total) })),
    porMedio: Object.fromEntries(medioRes.rows.map((r) => [r.medio, Number(r.total)])),
  };
}
