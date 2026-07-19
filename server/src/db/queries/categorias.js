import { pool } from '../pool.js';

export async function listarCategorias() {
  const { rows } = await pool.query('SELECT id, nombre, emoji FROM categorias ORDER BY id');
  return rows;
}

export async function obtenerCategoriaPorNombre(nombre) {
  const { rows } = await pool.query('SELECT id, nombre, emoji FROM categorias WHERE nombre = $1', [nombre]);
  return rows[0] ?? null;
}
