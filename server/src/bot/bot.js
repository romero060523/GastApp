import { Bot } from 'grammy';
import { config } from '../config.js';
import { registrarComandos } from './comandos.js';
import { registrarHandlerFoto } from './foto.js';
import { registrarHandlerTexto } from './texto.js';
import { registrarCallbacks } from './callbacks.js';

export const bot = new Bot(config.botToken);

// Whitelist: cualquier update que no venga de Andy se ignora en silencio
// (sin responder). Aplica a mensajes, comandos y callbacks.
bot.use((ctx, next) => {
  if (ctx.from?.id !== config.allowedUserId) return;
  return next();
});

registrarComandos(bot);
registrarCallbacks(bot);
registrarHandlerFoto(bot);
registrarHandlerTexto(bot);

bot.catch((err) => {
  console.error('Error no manejado del bot:', err.error ?? err);
});
