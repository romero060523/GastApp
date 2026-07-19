import { msjAyuda } from './mensajes.js';

export function registrarComandos(bot) {
  bot.command('start', async (ctx) => {
    await ctx.reply(msjAyuda(), { parse_mode: 'Markdown' });
  });

  // Fase 5: /resumen y /borrar
}
