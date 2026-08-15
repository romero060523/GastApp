// Mensajes que el bot envía por iniciativa propia, sin que Andy haya escrito nada.
// Todo lo demás del bot responde a un update y usa `ctx`; aquí no hay update, así
// que se llama a `bot.api` directo. No necesita bot.init(): esa llamada solo sirve
// para llenar botInfo, y sendMessage no la usa. Funciona igual en webhook y polling.
import { config } from '../config.js';
import { bot } from './bot.js';
import { msjGastoAutomatico } from './mensajes.js';
import { tecladoCategorias } from './texto.js';

export async function avisarGastoAutomatico(gasto, categorias) {
  const teclado = tecladoCategorias(gasto.id, categorias, gasto.categoria_id);

  // tecladoCategorias cierra fila cada 2 botones: con un número par de categorías
  // deja una fila vacía ya abierta, y un row() extra dejaría una fila vacía suelta
  // en medio del teclado, que Telegram rechaza.
  if (teclado.inline_keyboard.at(-1)?.length) teclado.row();
  teclado.text('🗑 Deshacer', `del:si:${gasto.id}`);

  await bot.api.sendMessage(config.allowedUserId, msjGastoAutomatico(gasto), {
    reply_markup: teclado,
  });
}
