// Agregaciones para /resumen. El mes se calcula en hora Lima (offset fijo
// -05:00, sin DST): Lima 00:00 del día 1 equivale a las 05:00 UTC.
import { pool } from '../pool.js';
import { obtenerPresupuesto } from './presupuestos.js';

// Límites [inicio, fin) del mes en UTC. anio/mes con mes 1-indexado.
function limitesDeMes(anio, mes) {
  const inicio = new Date(Date.UTC(anio, mes - 1, 1, 5, 0, 0));
  const fin = new Date(Date.UTC(anio, mes, 1, 5, 0, 0));
  return { inicio, fin, anio, mes };
}

function limitesMesLima(ahora = new Date()) {
  const limaShift = new Date(ahora.getTime() - 5 * 3600_000);
  return limitesDeMes(limaShift.getUTCFullYear(), limaShift.getUTCMonth() + 1);
}

// Parsea 'YYYY-MM'; si es inválido o falta, usa el mes actual en Lima.
function limitesDesdeParam(mesStr) {
  const m = /^(\d{4})-(\d{2})$/.exec(mesStr ?? '');
  if (!m) return limitesMesLima();
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  if (mes < 1 || mes > 12) return limitesMesLima();
  return limitesDeMes(anio, mes);
}

export async function obtenerResumenMes(ahora = new Date()) {
  const { inicio, fin, anio, mes } = limitesMesLima(ahora);
  const mesStr = `${anio}-${String(mes).padStart(2, '0')}`;

  const [totalRes, categoriaRes, medioRes, presupuesto] = await Promise.all([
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
    obtenerPresupuesto(mesStr),
  ]);

  return {
    anio,
    mes,
    presupuesto,
    total: Number(totalRes.rows[0].total),
    cantidad: Number(totalRes.rows[0].cantidad),
    porCategoria: categoriaRes.rows.map((r) => ({ nombre: r.nombre, emoji: r.emoji, total: Number(r.total) })),
    porMedio: Object.fromEntries(medioRes.rows.map((r) => [r.medio, Number(r.total)])),
  };
}

// Resumen para el dashboard (fase 6). Claves snake_case como en la spec;
// incluye por_dia para el gráfico de barras del mes.
export async function obtenerResumenApi(mesStr) {
  const { inicio, fin, anio, mes } = limitesDesdeParam(mesStr);
  const mesClave = `${anio}-${String(mes).padStart(2, '0')}`;

  const [totalRes, categoriaRes, medioRes, diaRes, presupuesto] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(monto), 0) AS total, COUNT(*) AS cantidad
       FROM gastos WHERE fecha_operacion >= $1 AND fecha_operacion < $2`,
      [inicio, fin],
    ),
    pool.query(
      `SELECT g.categoria_id, COALESCE(c.nombre, 'Otros') AS nombre,
              COALESCE(c.emoji, '📦') AS emoji, SUM(g.monto) AS total
       FROM gastos g LEFT JOIN categorias c ON c.id = g.categoria_id
       WHERE g.fecha_operacion >= $1 AND g.fecha_operacion < $2
       GROUP BY g.categoria_id, COALESCE(c.nombre, 'Otros'), COALESCE(c.emoji, '📦')
       ORDER BY total DESC`,
      [inicio, fin],
    ),
    pool.query(
      `SELECT medio, SUM(monto) AS total
       FROM gastos WHERE fecha_operacion >= $1 AND fecha_operacion < $2
       GROUP BY medio ORDER BY total DESC`,
      [inicio, fin],
    ),
    pool.query(
      `SELECT EXTRACT(DAY FROM (fecha_operacion AT TIME ZONE 'America/Lima'))::int AS dia,
              SUM(monto) AS total
       FROM gastos WHERE fecha_operacion >= $1 AND fecha_operacion < $2
       GROUP BY dia ORDER BY dia`,
      [inicio, fin],
    ),
    obtenerPresupuesto(mesClave),
  ]);

  return {
    mes: mesClave,
    presupuesto,
    total: Number(totalRes.rows[0].total),
    cantidad: Number(totalRes.rows[0].cantidad),
    por_categoria: categoriaRes.rows.map((r) => ({
      categoria_id: r.categoria_id,
      nombre: r.nombre,
      emoji: r.emoji,
      total: Number(r.total),
    })),
    por_medio: medioRes.rows.map((r) => ({ medio: r.medio, total: Number(r.total) })),
    por_dia: diaRes.rows.map((r) => ({ dia: r.dia, total: Number(r.total) })),
  };
}
