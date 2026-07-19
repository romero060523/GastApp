// Botones inline: cambio de categoría de un gasto.
import { actualizarCategoriaGasto, obtenerGasto } from '../db/queries/gastos.js';
import { listarCategorias } from '../db/queries/categorias.js';
import { msjGastoEfectivo } from './mensajes.js';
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
      await ctx.editMessageText(msjGastoEfectivo(gasto), {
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
}
