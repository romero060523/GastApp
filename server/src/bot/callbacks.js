// Botones inline: cambio de categoría de un gasto y confirmación de /borrar.
import { actualizarCategoriaGasto, obtenerGasto, eliminarGasto } from '../db/queries/gastos.js';
import { listarCategorias } from '../db/queries/categorias.js';
import { msjGasto, msjBorrarOk, msjBorrarCancelado, msjBorrarNoExiste } from './mensajes.js';
import { tecladoCategorias } from './texto.js';

export function registrarCallbacks(bot) {
  bot.callbackQuery(/^cat:(\d+):(\d+)$/, async (ctx) => {
    const gastoId = Number(ctx.match[1]);
    const categoriaId = Number(ctx.match[2]);

    try {
      const actualizado = await actualizarCategoriaGasto(gastoId, categoriaId);
      if (!actualizado) {
        await ctx.answerCallbackQuery({ text: 'Este gasto ya no existe' });
        return;
      }

      const gasto = await obtenerGasto(gastoId);
      const categorias = await listarCategorias();
      await ctx.editMessageText(msjGasto(gasto), {
        reply_markup: tecladoCategorias(gastoId, categorias, categoriaId),
      });
      await ctx.answerCallbackQuery({ text: 'Categoría actualizada ✅' });
    } catch (err) {
      // editMessageText falla si el contenido no cambió (misma categoría): no es un error real
      if (String(err.message).includes('message is not modified')) {
        await ctx.answerCallbackQuery({ text: 'Categoría actualizada ✅' });
        return;
      }
      console.error('Error en callback de categoría:', err);
      await ctx.answerCallbackQuery({ text: 'Error, intenta de nuevo' });
    }
  });

  bot.callbackQuery(/^del:si:(\d+)$/, async (ctx) => {
    const gastoId = Number(ctx.match[1]);
    try {
      const borrado = await eliminarGasto(gastoId);
      if (!borrado) {
        await ctx.editMessageText(msjBorrarNoExiste());
        await ctx.answerCallbackQuery();
        return;
      }
      await ctx.editMessageText(msjBorrarOk());
      await ctx.answerCallbackQuery({ text: 'Gasto borrado 🗑' });
    } catch (err) {
      console.error('Error en callback de borrado:', err);
      await ctx.answerCallbackQuery({ text: 'Error, intenta de nuevo' });
    }
  });

  bot.callbackQuery('del:no', async (ctx) => {
    await ctx.editMessageText(msjBorrarCancelado());
    await ctx.answerCallbackQuery();
  });
}
