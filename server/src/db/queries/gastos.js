import { pool } from '../pool.js';

export async function insertarGastoEfectivo({ monto, nota, categoriaId }) {
  const { rows } = await pool.query(
    `INSERT INTO gastos (monto, medio, fecha_operacion, nota, categoria_id, confianza, origen)
     VALUES ($1, 'efectivo', now(), $2, $3, 'alta', 'texto')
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

// Gasto detectado por la notificación del celular: no hay captura que guardar
// (telegram_file_id queda null) y la fecha es la de la notificación, no now().
export async function insertarGastoNotificacion({
  monto,
  moneda,
  medio,
  destinatario,
  nroOperacion,
  fechaOperacion,
  categoriaId,
  confianza,
}) {
  const { rows } = await pool.query(
    `INSERT INTO gastos
       (monto, moneda, medio, destinatario, nro_operacion, fecha_operacion,
        categoria_id, confianza, origen)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'notificacion')
     RETURNING *`,
    [monto, moneda, medio, destinatario, nroOperacion, fechaOperacion, categoriaId, confianza],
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

// Listado paginado para el dashboard. Filtros opcionales; orden por fecha desc.
export async function listarGastos({ desde, hasta, categoria, medio, q, page = 1, limit = 25 }) {
  const condiciones = [];
  const params = [];
  // Agrega una condición con N placeholders ($1, $2...) para los valores dados.
  const agregar = (plantilla, ...valores) => {
    const inicio = params.length;
    params.push(...valores);
    condiciones.push(plantilla.replace(/\$(\d)/g, (_, n) => `$${inicio + Number(n)}`));
  };

  if (desde) agregar('g.fecha_operacion >= $1', desde);
  if (hasta) agregar('g.fecha_operacion <= $1', hasta);
  if (categoria) agregar('g.categoria_id = $1', categoria);
  if (medio) agregar('g.medio = $1', medio);
  if (q) agregar('(g.destinatario ILIKE $1 OR g.nota ILIKE $1)', `%${q}%`);

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const totalRes = await pool.query(`SELECT COUNT(*) AS total FROM gastos g ${where}`, params);
  const total = Number(totalRes.rows[0].total);

  const offset = (page - 1) * limit;
  const { rows } = await pool.query(
    `SELECT g.*, c.nombre AS categoria_nombre, c.emoji AS categoria_emoji
     FROM gastos g LEFT JOIN categorias c ON c.id = g.categoria_id
     ${where}
     ORDER BY g.fecha_operacion DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );

  return { items: rows, total, page };
}

// PATCH: solo campos editables presentes en `campos`. Devuelve el gasto o null.
const CAMPOS_EDITABLES = ['monto', 'fecha_operacion', 'categoria_id', 'nota', 'destinatario'];

export async function actualizarGasto(id, campos) {
  const sets = [];
  const params = [];
  for (const campo of CAMPOS_EDITABLES) {
    if (campo in campos) {
      params.push(campos[campo]);
      sets.push(`${campo} = $${params.length}`);
    }
  }
  if (sets.length === 0) return obtenerGasto(id);

  params.push(id);
  const res = await pool.query(
    `UPDATE gastos SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params,
  );
  if (!res.rows[0]) return null;
  return obtenerGasto(id);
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
