import { Router } from 'express';
import {
  listarCategorias,
  crearCategoria,
  actualizarCategoria,
  contarGastosDeCategoria,
  eliminarCategoria,
} from '../../db/queries/categorias.js';
import { ah } from '../asyncHandler.js';

export const rutasCategorias = Router();

rutasCategorias.get('/', ah(async (_req, res) => {
  res.json(await listarCategorias());
}));

rutasCategorias.post('/', ah(async (req, res) => {
  const nombre = String(req.body?.nombre ?? '').trim();
  const emoji = req.body?.emoji ? String(req.body.emoji).trim() : null;
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio.' });

  try {
    const categoria = await crearCategoria({ nombre, emoji });
    res.status(201).json(categoria);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una categoría con ese nombre.' });
    throw err;
  }
}));

rutasCategorias.patch('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });

  const campos = {};
  if ('nombre' in (req.body ?? {})) {
    const nombre = String(req.body.nombre ?? '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre no puede estar vacío.' });
    campos.nombre = nombre;
  }
  if ('emoji' in (req.body ?? {})) campos.emoji = String(req.body.emoji ?? '').trim() || '📦';

  try {
    const categoria = await actualizarCategoria(id, campos);
    if (!categoria) return res.status(404).json({ error: 'Categoría no encontrada.' });
    res.json(categoria);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una categoría con ese nombre.' });
    throw err;
  }
}));

// DELETE solo si la categoría no tiene gastos (evita perder la clasificación).
rutasCategorias.delete('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });

  const enUso = await contarGastosDeCategoria(id);
  if (enUso > 0) {
    return res.status(409).json({ error: `No se puede borrar: tiene ${enUso} gasto(s) asociados.` });
  }
  const borrada = await eliminarCategoria(id);
  if (!borrada) return res.status(404).json({ error: 'Categoría no encontrada.' });
  res.status(204).end();
}));
