import { Router } from 'express';
import { obtenerResumenApi } from '../../db/queries/resumen.js';
import { ah } from '../asyncHandler.js';

export const rutasResumen = Router();

// GET /api/resumen?mes=YYYY-MM (mes inválido/ausente → mes actual en Lima).
rutasResumen.get('/', ah(async (req, res) => {
  const resumen = await obtenerResumenApi(req.query.mes);
  res.json(resumen);
}));
