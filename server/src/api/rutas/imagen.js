import { Router } from 'express';
import { Readable } from 'node:stream';
import { config } from '../../config.js';
import { obtenerGasto } from '../../db/queries/gastos.js';
import { ah } from '../asyncHandler.js';

export const rutasImagen = Router();

// GET /api/gastos/:id/imagen — proxy de la captura: getFile + stream, para que
// el dashboard la muestre sin exponer el BOT_TOKEN. El file_path expira, por eso
// siempre se re-pide getFile (nunca se persiste). 404 si el gasto no tiene imagen.
rutasImagen.get('/:id/imagen', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido.' });

  const gasto = await obtenerGasto(id);
  if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado.' });
  if (!gasto.telegram_file_id) return res.status(404).json({ error: 'Este gasto no tiene imagen.' });

  const fileRes = await fetch(
    `https://api.telegram.org/bot${config.botToken}/getFile?file_id=${encodeURIComponent(gasto.telegram_file_id)}`,
  );
  const fileData = await fileRes.json();
  if (!fileData.ok) return res.status(404).json({ error: 'La imagen ya no está disponible.' });

  const filePath = fileData.result.file_path;
  const archivo = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${filePath}`);
  if (!archivo.ok || !archivo.body) return res.status(404).json({ error: 'La imagen ya no está disponible.' });

  res.setHeader('Content-Type', archivo.headers.get('content-type') ?? 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  Readable.fromWeb(archivo.body).pipe(res);
}));
