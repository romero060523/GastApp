import { InlineKeyboard } from 'grammy';
import { obtenerResumenMes } from '../db/queries/resumen.js';
import { obtenerUltimoGasto } from '../db/queries/gastos.js';
import { msjAyuda, msjResumen, msjBorrarConfirmar, msjBorrarVacio, msjErrorGenerico } from './mensajes.js';

export function registrarComandos(bot) {
  bot.command('start', async (ctx) => {
    await ctx.reply(msjAyuda(), { parse_mode: 'Markdown' });
  });

  bot.command('resumen', async (ctx) => {
    try {
      const resumen = await obtenerResumenMes();
      await ctx.reply(msjResumen(resumen));
    } catch (err) {
      console.error('Error generando /resumen:', err);
      await ctx.reply(msjErrorGenerico());
    }
  });

  bot.command('borrar', async (ctx) => {
    try {
      const gasto = await obtenerUltimoGasto();
      if (!gasto) {
        await ctx.reply(msjBorrarVacio());
        return;
      }
      const teclado = new InlineKeyboard().text('Sí, borrar', `del:si:${gasto.id}`).text('No', 'del:no');
      await ctx.reply(msjBorrarConfirmar(gasto), { reply_markup: teclado });
    } catch (err) {
      console.error('Error en /borrar:', err);
      await ctx.reply(msjErrorGenerico());
    }
  });
}
