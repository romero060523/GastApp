// Flujo de comprobantes: descarga de la imagen, extracción LLM, rechazos,
// duplicados e INSERT con botones de categoría.
import { config } from '../config.js';
import { extraerComprobante, ErrorExtraccion } from '../extractor/index.js';
import { listarCategorias, obtenerCategoriaPorNombre } from '../db/queries/categorias.js';
import { buscarGastoPorOperacion, insertarGastoComprobante, obtenerGasto } from '../db/queries/gastos.js';
import { tecladoCategorias } from './texto.js';
import {
  msjGastoComprobante,
  msjDuplicado,
  msjNoValido,
  msjIngreso,
  msjErrorExtraccion,
  msjErrorGenerico,
} from './mensajes.js';

const MIMES_SOPORTADOS = ['image/jpeg', 'image/png', 'image/webp'];

// photo: Telegram siempre entrega JPEG, la mayor resolución al final del array.
// document: captura enviada "sin comprimir"; solo formatos que acepta el LLM.
function datosImagen(mensaje) {
  if (mensaje.photo?.length) {
    return { fileId: mensaje.photo.at(-1).file_id, mime: 'image/jpeg' };
  }
  const doc = mensaje.document;
  if (doc && MIMES_SOPORTADOS.includes(doc.mime_type)) {
    return { fileId: doc.file_id, mime: doc.mime_type };
  }
  return null;
}

// El file_path de getFile expira (~1 h): siempre re-pedirlo, persistir solo file_id.
async function descargarImagenBase64(ctx, fileId) {
  const file = await ctx.api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${file.file_path}`);
  if (!res.ok) throw new Error(`Descarga de Telegram falló: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer()).toString('base64');
}

async function manejarImagen(ctx) {
  const datos = datosImagen(ctx.message);
  if (!datos) {
    await ctx.reply(msjNoValido(), { parse_mode: 'Markdown' });
    return;
  }

  try {
    await ctx.replyWithChatAction('typing');
    const base64 = await descargarImagenBase64(ctx, datos.fileId);
    const categorias = await listarCategorias();
    const ext = await extraerComprobante(base64, datos.mime, categorias);

    // medio null = app/banco no soportado (ej. BBVA): mismo rechazo que no-comprobante
    if (!ext.es_comprobante || ext.medio === null) {
      await ctx.reply(msjNoValido(), { parse_mode: 'Markdown' });
      return;
    }
    if (ext.direccion === 'recibido') {
      await ctx.reply(msjIngreso(), { parse_mode: 'Markdown' });
      return;
    }
    if (ext.monto === null) {
      await ctx.reply(msjErrorExtraccion());
      return;
    }

    if (ext.nro_operacion) {
      const existente = await buscarGastoPorOperacion(ext.medio, ext.nro_operacion);
      if (existente) {
        await ctx.reply(msjDuplicado(existente));
        return;
      }
    }

    const categoria = await obtenerCategoriaPorNombre(ext.categoria_sugerida);
    let fila;
    try {
      fila = await insertarGastoComprobante({
        monto: ext.monto,
        moneda: ext.moneda,
        medio: ext.medio,
        destinatario: ext.destinatario,
        nroOperacion: ext.nro_operacion,
        fechaOperacion: ext.fecha,
        categoriaId: categoria?.id ?? null,
        telegramFileId: datos.fileId,
        confianza: ext.confianza,
      });
    } catch (err) {
      // Carrera con UNIQUE (medio, nro_operacion): mismo comprobante dos veces casi a la vez
      if (err.code === '23505') {
        const existente = await buscarGastoPorOperacion(ext.medio, ext.nro_operacion);
        await ctx.reply(msjDuplicado(existente));
        return;
      }
      throw err;
    }

    const gasto = await obtenerGasto(fila.id);
    await ctx.reply(msjGastoComprobante(gasto), {
      reply_markup: tecladoCategorias(gasto.id, categorias, gasto.categoria_id),
    });
  } catch (err) {
    if (err instanceof ErrorExtraccion) {
      console.error('Extracción fallida:', err.message);
      await ctx.reply(msjErrorExtraccion());
      return;
    }
    console.error('Error en handler de foto:', err);
    await ctx.reply(msjErrorGenerico());
  }
}

export function registrarHandlerFoto(bot) {
  bot.on(['message:photo', 'message:document'], manejarImagen);
}
