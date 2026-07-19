// Registra el webhook del bot en Telegram: PUBLIC_URL + /webhook/ + WEBHOOK_SECRET
// Correr tras el primer deploy en Render: pnpm run set-webhook
import 'dotenv/config';

const { BOT_TOKEN, PUBLIC_URL, WEBHOOK_SECRET } = process.env;
const faltantes = ['BOT_TOKEN', 'PUBLIC_URL', 'WEBHOOK_SECRET'].filter((v) => !process.env[v]);
if (faltantes.length > 0) {
  console.error('Faltan variables: ' + faltantes.join(', '));
  process.exit(1);
}

const url = `${PUBLIC_URL.replace(/\/$/, '')}/webhook/${WEBHOOK_SECRET}`;
const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url, drop_pending_updates: false }),
});
const data = await res.json();

if (!data.ok) {
  console.error('setWebhook falló:', data.description);
  process.exit(1);
}
console.log(`Webhook registrado: ${PUBLIC_URL.replace(/\/$/, '')}/webhook/***`);
