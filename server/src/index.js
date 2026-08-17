import express from 'express';
import cors from 'cors';
import { webhookCallback } from 'grammy';
import { config } from './config.js';
import { bot } from './bot/bot.js';
import { apiRouter } from './api/router.js';

const app = express();
// Render termina TLS en su proxy: sin esto express-rate-limit ve siempre la IP
// del proxy y limita a todos los clientes juntos (un solo salto = 1).
app.set('trust proxy', 1);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// API REST del dashboard: CORS restringido a WEB_ORIGIN.
app.use('/api', cors({ origin: config.webOrigin }), apiRouter);

// Webhook de Telegram solo en producción: crear el webhookCallback marca el
// bot como "modo webhook" en grammY y bloquea bot.start() (polling de dev).
if (config.esProduccion) {
  // onTimeout 'return': si el handler tarda (Render free lento + latencia del
  // LLM), respondemos 200 a Telegram y seguimos procesando en background, en vez
  // de lanzar y tumbar el proceso (unhandledRejection -> crash-loop, porque
  // Telegram reenvia el update no confirmado). timeoutMilliseconds sube de 10s
  // default a 60s para dar margen a Gemini.
  const manejarWebhook = webhookCallback(bot, 'express', {
    onTimeout: 'return',
    timeoutMilliseconds: 60_000,
  });
  app.post('/webhook/:secret', (req, res, next) => {
    if (req.params.secret !== config.webhookSecret) return res.sendStatus(404);
    return manejarWebhook(req, res, next);
  });
}

app.listen(config.puerto, async () => {
  console.log(`GastApp server escuchando en http://localhost:${config.puerto}`);

  // El modo de ingesta se anuncia al arrancar porque es invisible de otra forma:
  // en 'sombra' todo funciona igual (llega el correo, se parsea bien) pero no se
  // crea el gasto ni avisa el bot, y sin este log no hay manera de saber con qué
  // valor quedó el proceso salvo deducirlo del estado de las notificaciones.
  console.log(
    config.ingestaModo === 'registrar'
      ? 'Ingesta: modo REGISTRAR (los pagos detectados se guardan como gasto)'
      : 'Ingesta: modo SOMBRA (solo se anota lo que se habria registrado)',
  );

  if (!config.esProduccion) {
    // Solo en dev: long polling (borra el webhook si estaba registrado).
    // En producción Telegram entrega al webhook (Render duerme; polling no sirve).
    await bot.init();
    console.log(`Bot @${bot.botInfo.username} en modo polling (dev)`);
    bot.start();
  }
});
