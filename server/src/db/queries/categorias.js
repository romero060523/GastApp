import { pool } from '../pool.js';

export async function listarCategorias() {
  const { rows } = await pool.query('SELECT id, nombre, emoji FROM categorias ORDER BY id');
  return rows;
}

export async function obtenerCategoriaPorNombre(nombre) {
  const { rows } = await pool.query('SELECT id, nombre, emoji FROM categorias WHERE nombre = $1', [nombre]);
  return rows[0] ?? null;
}

export async function crearCategoria({ nombre, emoji }) {
  const { rows } = await pool.query(
    "INSERT INTO categorias (nombre, emoji) VALUES ($1, COALESCE($2, '📦')) RETURNING id, nombre, emoji",
    [nombre, emoji ?? null],
  );
  return rows[0];
}

export async function actualizarCategoria(id, { nombre, emoji }) {
  const sets = [];
  const params = [];
  if (nombre !== undefined) {
    params.push(nombre);
    sets.push(`nombre = $${params.length}`);
  }
  if (emoji !== undefined) {
    params.push(emoji);
    sets.push(`emoji = $${params.length}`);
  }
  if (sets.length === 0) {
    const { rows } = await pool.query('SELECT id, nombre, emoji FROM categorias WHERE id = $1', [id]);
    return rows[0] ?? null;
  }
  params.push(id);
  const { rows } = await pool.query(
    `UPDATE categorias SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, nombre, emoji`,
    params,
  );
  return rows[0] ?? null;
}

export async function contarGastosDeCategoria(id) {
  const { rows } = await pool.query('SELECT COUNT(*) AS total FROM gastos WHERE categoria_id = $1', [id]);
  return Number(rows[0].total);
}

export async function eliminarCategoria(id) {
  const { rows } = await pool.query('DELETE FROM categorias WHERE id = $1 RETURNING id', [id]);
  return rows[0] ?? null;
}
