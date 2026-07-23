import { Router } from 'express';
import {
  obtenerPresupuestoDetalle,
  fijarPresupuesto,
  borrarPresupuesto,
} from '../../db/queries/presupuestos.js';
import { ah } from '../asyncHandler.js';

export const rutasPresupuesto = Router();

// Valida 'YYYY-MM' con mes 01-12.
function mesValido(s) {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  if (!m) return false;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12;
}

// 'YYYY-MM' del mes actual en Lima (offset fijo -05:00, sin DST).
function mesActualLima() {
  const lima = new Date(Date.now() - 5 * 3600_000);
  return `${lima.getUTCFullYear()}-${String(lima.getUTCMonth() + 1).padStart(2, '0')}`;
}

// GET /api/presupuesto?mes=YYYY-MM (mes inválido/ausente → mes actual en Lima).
rutasPresupuesto.get('/', ah(async (req, res) => {
  const mes = mesValido(req.query.mes) ? req.query.mes : mesActualLima();
  res.json(await obtenerPresupuestoDetalle(mes));
}));

// PUT /api/presupuesto { mes, monto } — fija (upsert) el override del mes.
rutasPresupuesto.put('/', ah(async (req, res) => {
  const mes = String(req.body?.mes ?? '');
  if (!mesValido(mes)) return res.status(400).json({ error: 'mes inválido (formato YYYY-MM).' });
  const monto = Number(req.body?.monto);
  if (!(monto > 0)) return res.status(400).json({ error: 'El monto debe ser mayor a 0.' });
  res.json(await fijarPresupuesto(mes, monto));
}));

// DELETE /api/presupuesto?mes=YYYY-MM — quita el override del mes.
rutasPresupuesto.delete('/', ah(async (req, res) => {
  const mes = String(req.query.mes ?? '');
  if (!mesValido(mes)) return res.status(400).json({ error: 'mes inválido (formato YYYY-MM).' });
  await borrarPresupuesto(mes);
  res.status(204).end();
}));
