// Gastos en efectivo por texto libre: "15 menú" → S/ 15.00, nota "menú".
import { InlineKeyboard } from 'grammy';
import { insertarGastoEfectivo, obtenerGasto } from '../db/queries/gastos.js';
import { listarCategorias } from '../db/queries/categorias.js';
import { msjAyudaCorta, msjGastoEfectivo, msjErrorGenerico } from './mensajes.js';

const REGEX_EFECTIVO = /^(\d+(?:[.,]\d{1,2})?)\s+(.{1,80})$/;

const KEYWORDS_CATEGORIA = [
  { categoria: 'Comida', palabras: ['menu', 'almuerzo', 'pollo', 'desayuno', 'cena'] },
  { categoria: 'Transporte', palabras: ['taxi', 'bus', 'pasaje', 'gasolina'] },
  { categoria: 'Servicios', palabras: ['luz', 'agua', 'internet', 'recarga'] },
  { categoria: 'Salud', palabras: ['farmacia', 'pastillas'] },
  { categoria: 'Entretenimiento', palabras: ['cine', 'juego'] },
];

function normalizar(texto) {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Exportada porque la ingesta automática la reusa sobre el destinatario/comercio
// de la notificación ("Bodega La Esquina" → Comida), no solo el texto de efectivo.
export function categoriaPorKeywords(nota, categorias) {
  const notaNorm = normalizar(nota);
  for (const { categoria, palabras } of KEYWORDS_CATEGORIA) {
    if (palabras.some((p) => notaNorm.includes(p))) {
      const match = categorias.find((c) => c.nombre === categoria);
      if (match) return match;
    }
  }
  return categorias.find((c) => c.nombre === 'Otros') ?? categorias[0];
}

export function tecladoCategorias(gastoId, categorias, categoriaElegidaId) {
  const teclado = new InlineKeyboard();
  categorias.forEach((cat, i) => {
    const marca = cat.id === categoriaElegidaId ? ' ✓' : '';
    teclado.text(`${cat.emoji} ${cat.nombre}${marca}`, `cat:${gastoId}:${cat.id}`);
    if (i % 2 === 1) teclado.row();
  });
  return teclado;
}

export function registrarHandlerTexto(bot) {
  bot.on('message:text', async (ctx) => {
    const texto = ctx.message.text.trim();
    if (texto.startsWith('/')) return; // comandos ya manejados antes

    const match = texto.match(REGEX_EFECTIVO);
    if (!match) {
      await ctx.reply(msjAyudaCorta(), { parse_mode: 'Markdown' });
      return;
    }

    const monto = Number(match[1].replace(',', '.'));
    const nota = match[2].trim();
    if (!(monto > 0)) {
      await ctx.reply(msjAyudaCorta(), { parse_mode: 'Markdown' });
      return;
    }

    try {
      const categorias = await listarCategorias();
      const categoria = categoriaPorKeywords(nota, categorias);
      const fila = await insertarGastoEfectivo({ monto, nota, categoriaId: categoria.id });
      const gasto = await obtenerGasto(fila.id);
      await ctx.reply(msjGastoEfectivo(gasto), {
        reply_markup: tecladoCategorias(gasto.id, categorias, categoria.id),
      });
    } catch (err) {
      console.error('Error registrando gasto en efectivo:', err);
      await ctx.reply(msjErrorGenerico());
    }
  });
}
