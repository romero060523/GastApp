import { InlineKeyboard } from 'grammy';
import { obtenerResumenMes } from '../db/queries/resumen.js';
import { obtenerUltimoGasto } from '../db/queries/gastos.js';
import { fijarPresupuesto } from '../db/queries/presupuestos.js';
import {
  msjAyuda,
  msjResumen,
  msjPresupuestoActual,
  msjPresupuestoFijado,
  msjPresupuestoInvalido,
  msjBorrarConfirmar,
  msjBorrarVacio,
  msjErrorGenerico,
} from './mensajes.js';

// 'YYYY-MM' del mes actual en Lima (offset fijo -05:00, sin DST).
function mesActualLima() {
  const lima = new Date(Date.now() - 5 * 3600_000);
  return `${lima.getUTCFullYear()}-${String(lima.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Parsea el monto de "/presupuesto 1500": tolera "S/", espacios y comas de miles.
function parsearMonto(texto) {
  const limpio = String(texto ?? '').replace(/s\//gi, '').replace(/,/g, '').replace(/\s/g, '');
  const n = Number(limpio);
  return Number.isFinite(n) && n > 0 ? n : null;
}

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

  bot.command('presupuesto', async (ctx) => {
    try {
      const arg = (ctx.match ?? '').trim();
      // Sin argumento: muestra el presupuesto vigente y cuánto queda.
      if (!arg) {
        const resumen = await obtenerResumenMes();
        await ctx.reply(msjPresupuestoActual(resumen.presupuesto, resumen.total));
        return;
      }
      const monto = parsearMonto(arg);
      if (monto == null) {
        await ctx.reply(msjPresupuestoInvalido());
        return;
      }
      await fijarPresupuesto(mesActualLima(), monto);
      await ctx.reply(msjPresupuestoFijado(monto));
    } catch (err) {
      console.error('Error en /presupuesto:', err);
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
