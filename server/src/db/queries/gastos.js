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

export async function insertarGastoComprobante({
  monto,
  moneda,
  medio,
  destinatario,
  nroOperacion,
  fechaOperacion,
  categoriaId,
  telegramFileId,
  confianza,
}) {
  const { rows } = await pool.query(
    `INSERT INTO gastos
       (monto, moneda, medio, destinatario, nro_operacion, fecha_operacion,
        categoria_id, telegram_file_id, confianza)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [monto, moneda, medio, destinatario, nroOperacion, fechaOperacion, categoriaId, telegramFileId, confianza],
  );
  return rows[0];
}

export async function buscarGastoPorOperacion(medio, nroOperacion) {
  const { rows } = await pool.query(
    'SELECT * FROM gastos WHERE medio = $1 AND nro_operacion = $2',
    [medio, nroOperacion],
  );
  return rows[0] ?? null;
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

export async function obtenerUltimoGasto() {
  const { rows } = await pool.query(
    `SELECT g.*, c.nombre AS categoria_nombre, c.emoji AS categoria_emoji
     FROM gastos g LEFT JOIN categorias c ON c.id = g.categoria_id
     ORDER BY g.creado_en DESC LIMIT 1`,
  );
  return rows[0] ?? null;
}

export async function eliminarGasto(id) {
  const { rows } = await pool.query('DELETE FROM gastos WHERE id = $1 RETURNING id', [id]);
  return rows[0] ?? null;
}
