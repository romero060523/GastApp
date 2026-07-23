import { Router } from 'express';
import {
  listarDeudas,
  totalesDeudas,
  obtenerDeuda,
  crearDeuda,
  actualizarDeuda,
  eliminarDeuda,
  saldoDeuda,
  agregarAbono,
  eliminarAbono,
} from '../../db/queries/deudas.js';
import { ah } from '../asyncHandler.js';

export const rutasDeudas = Router();

const TIPOS = ['por_cobrar', 'por_pagar'];
const ESTADOS = ['pendiente', 'pagada'];
const MEDIOS = ['yape', 'plin', 'bcp', 'efectivo'];

function texto(v) {
  const s = String(v ?? '').trim();
  return s || null;
}
// 'YYYY-MM-DD' válida o null (para fecha_vencimiento y fecha).
function fechaValida(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
}

// GET /api/deudas?tipo=&estado=&q=  →  { items, totales }
rutasDeudas.get('/', ah(async (req, res) => {
  const tipo = TIPOS.includes(req.query.tipo) ? req.query.tipo : undefined;
  const estado = ESTADOS.includes(req.query.estado) ? req.query.estado : undefined;
  const q = req.query.q ? String(req.query.q) : undefined;
  const [items, totales] = await Promise.all([listarDeudas({ tipo, estado, q }), totalesDeudas()]);
  res.json({ items, totales });
}));

// GET /api/deudas/:id  →  deuda con su historial de abonos
rutasDeudas.get('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
  const deuda = await obtenerDeuda(id);
  if (!deuda) return res.status(404).json({ error: 'Deuda no encontrada.' });
  res.json(deuda);
}));

// POST /api/deudas
rutasDeudas.post('/', ah(async (req, res) => {
  const b = req.body ?? {};
  if (!TIPOS.includes(b.tipo)) return res.status(400).json({ error: 'tipo inválido (por_cobrar | por_pagar).' });
  const contraparte = texto(b.contraparte);
  if (!contraparte) return res.status(400).json({ error: 'La contraparte es obligatoria.' });
  const monto = Number(b.monto);
  if (!(monto > 0)) return res.status(400).json({ error: 'El monto debe ser mayor a 0.' });

  let fecha;
  if (b.fecha) {
    fecha = fechaValida(b.fecha);
    if (!fecha) return res.status(400).json({ error: 'fecha inválida (YYYY-MM-DD).' });
  }
  let venc = null;
  if (b.fecha_vencimiento) {
    venc = fechaValida(b.fecha_vencimiento);
    if (!venc) return res.status(400).json({ error: 'fecha_vencimiento inválida (YYYY-MM-DD).' });
  }

  const deuda = await crearDeuda({
    tipo: b.tipo,
    contraparte,
    monto,
    moneda: b.moneda === 'USD' ? 'USD' : 'PEN',
    descripcion: texto(b.descripcion),
    fecha,
    fechaVencimiento: venc,
  });
  res.status(201).json(deuda);
}));

// PATCH /api/deudas/:id
rutasDeudas.patch('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
  const b = req.body ?? {};
  const campos = {};

  if ('tipo' in b) {
    if (!TIPOS.includes(b.tipo)) return res.status(400).json({ error: 'tipo inválido.' });
    campos.tipo = b.tipo;
  }
  if ('contraparte' in b) {
    const c = texto(b.contraparte);
    if (!c) return res.status(400).json({ error: 'La contraparte no puede estar vacía.' });
    campos.contraparte = c;
  }
  if ('monto' in b) {
    const m = Number(b.monto);
    if (!(m > 0)) return res.status(400).json({ error: 'El monto debe ser mayor a 0.' });
    const actual = await obtenerDeuda(id);
    if (actual && m < actual.abonado) {
      return res.status(400).json({ error: `El monto no puede ser menor a lo ya abonado (S/ ${actual.abonado.toFixed(2)}).` });
    }
    campos.monto = m;
  }
  if ('descripcion' in b) campos.descripcion = texto(b.descripcion);
  if ('fecha' in b) {
    const f = fechaValida(b.fecha);
    if (!f) return res.status(400).json({ error: 'fecha inválida (YYYY-MM-DD).' });
    campos.fecha = f;
  }
  if ('fecha_vencimiento' in b) {
    // Cadena vacía / null limpia el vencimiento.
    campos.fecha_vencimiento = b.fecha_vencimiento ? fechaValida(b.fecha_vencimiento) : null;
    if (b.fecha_vencimiento && !campos.fecha_vencimiento) {
      return res.status(400).json({ error: 'fecha_vencimiento inválida (YYYY-MM-DD).' });
    }
  }

  const deuda = await actualizarDeuda(id, campos);
  if (!deuda) return res.status(404).json({ error: 'Deuda no encontrada.' });
  res.json(deuda);
}));

// DELETE /api/deudas/:id  (borra en cascada sus abonos)
rutasDeudas.delete('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
  const borrada = await eliminarDeuda(id);
  if (!borrada) return res.status(404).json({ error: 'Deuda no encontrada.' });
  res.status(204).end();
}));

// POST /api/deudas/:id/abonos  (valida que no exceda el saldo)
rutasDeudas.post('/:id/abonos', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });
  const b = req.body ?? {};
  const monto = Number(b.monto);
  if (!(monto > 0)) return res.status(400).json({ error: 'El monto del abono debe ser mayor a 0.' });

  const saldo = await saldoDeuda(id);
  if (saldo == null) return res.status(404).json({ error: 'Deuda no encontrada.' });
  if (monto > saldo + 1e-9) {
    return res.status(400).json({ error: `El abono excede el saldo pendiente (S/ ${saldo.toFixed(2)}).` });
  }
  let fecha;
  if (b.fecha) {
    fecha = fechaValida(b.fecha);
    if (!fecha) return res.status(400).json({ error: 'fecha inválida (YYYY-MM-DD).' });
  }
  const medio = MEDIOS.includes(b.medio) ? b.medio : null;

  const deuda = await agregarAbono(id, { monto, fecha, nota: texto(b.nota), medio });
  res.status(201).json(deuda);
}));

// DELETE /api/deudas/:id/abonos/:abonoId  →  deuda actualizada
rutasDeudas.delete('/:id/abonos/:abonoId', ah(async (req, res) => {
  const id = Number(req.params.id);
  const abonoId = Number(req.params.abonoId);
  if (!Number.isInteger(id) || !Number.isInteger(abonoId)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }
  const borrado = await eliminarAbono(id, abonoId);
  if (!borrado) return res.status(404).json({ error: 'Abono no encontrado.' });
  res.json(await obtenerDeuda(id));
}));
