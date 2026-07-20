import { Router } from 'express';
import { listarGastos, actualizarGasto, eliminarGasto } from '../../db/queries/gastos.js';
import { ah } from '../asyncHandler.js';

export const rutasGastos = Router();

const MEDIOS = ['yape', 'plin', 'bcp', 'efectivo'];

// GET /api/gastos — filtros: desde, hasta, categoria, medio, q, page, limit.
rutasGastos.get('/', ah(async (req, res) => {
  const { desde, hasta, categoria, medio, q } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

  const resultado = await listarGastos({
    desde: desde || undefined,
    hasta: hasta || undefined,
    categoria: categoria ? Number(categoria) : undefined,
    medio: MEDIOS.includes(medio) ? medio : undefined,
    q: q ? String(q) : undefined,
    page,
    limit,
  });
  res.json(resultado);
}));

// PATCH /api/gastos/:id — editables: monto, fecha_operacion, categoria_id, nota, destinatario.
rutasGastos.patch('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });

  const campos = {};
  const body = req.body ?? {};

  if ('monto' in body) {
    const monto = Number(body.monto);
    if (!(monto > 0)) return res.status(400).json({ error: 'El monto debe ser mayor a 0.' });
    campos.monto = monto;
  }
  if ('fecha_operacion' in body) {
    if (Number.isNaN(Date.parse(body.fecha_operacion))) {
      return res.status(400).json({ error: 'fecha_operacion inválida.' });
    }
    campos.fecha_operacion = body.fecha_operacion;
  }
  if ('categoria_id' in body) {
    campos.categoria_id = body.categoria_id == null ? null : Number(body.categoria_id);
  }
  if ('nota' in body) campos.nota = body.nota == null ? null : String(body.nota);
  if ('destinatario' in body) campos.destinatario = body.destinatario == null ? null : String(body.destinatario);

  const gasto = await actualizarGasto(id, campos);
  if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado.' });
  res.json(gasto);
}));

// DELETE /api/gastos/:id
rutasGastos.delete('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });

  const borrado = await eliminarGasto(id);
  if (!borrado) return res.status(404).json({ error: 'Gasto no encontrado.' });
  res.status(204).end();
}));
