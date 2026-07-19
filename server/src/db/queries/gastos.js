import { pool } from '../pool.js';

export async function insertarGastoEfectivo({ monto, nota, categoriaId }) {
  const { rows } = await pool.query(
    `INSERT INTO gastos (monto, medio, fecha_operacion, nota, categoria_id, confianza)
     VALUES ($1, 'efectivo', now(), $2, $3, 'alta')
     RETURNING *`,
    [monto, nota, categoriaId],
  );
  return rows[0];
}

export async function obtenerGasto(id) {
  const { rows } = await pool.query(
    `SELECT g.*, c.nombre AS categoria_nombre, c.emoji AS categoria_emoji
     FROM gastos g LEFT JOIN categorias c ON c.id = g.categoria_id
     WHERE g.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function actualizarCategoriaGasto(gastoId, categoriaId) {
  const { rows } = await pool.query(
    'UPDATE gastos SET categoria_id = $2 WHERE id = $1 RETURNING id',
    [gastoId, categoriaId],
  );
  return rows[0] ?? null;
}
