import 'dotenv/config';

const esProduccion = process.env.NODE_ENV === 'production';

// Variables obligatorias siempre
const obligatorias = [
  'BOT_TOKEN',
  'ALLOWED_USER_ID',
  'WEBHOOK_SECRET',
  'DATABASE_URL',
  'DASHBOARD_PASSWORD',
  'JWT_SECRET',
];

// Solo necesarias en producción (en dev hay defaults o no aplican)
if (esProduccion) {
  obligatorias.push('PUBLIC_URL', 'WEB_ORIGIN');
}

const provider = process.env.EXTRACTOR_PROVIDER || 'gemini';
if (!['gemini', 'anthropic'].includes(provider)) {
  console.error(`EXTRACTOR_PROVIDER inválido: "${provider}" (debe ser gemini o anthropic)`);
  process.exit(1);
}
obligatorias.push(provider === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY');

const faltantes = obligatorias.filter((v) => !process.env[v]);
if (faltantes.length > 0) {
  console.error('Faltan variables de entorno:\n' + faltantes.map((v) => `  - ${v}`).join('\n'));
  console.error('Revisa server/.env.example');
  process.exit(1);
}

const allowedUserId = Number(process.env.ALLOWED_USER_ID);
if (!Number.isInteger(allowedUserId)) {
  console.error('ALLOWED_USER_ID debe ser un número (tu Telegram user ID)');
  process.exit(1);
}

export const config = {
  esProduccion,
  puerto: Number(process.env.PORT) || 3000,
  botToken: process.env.BOT_TOKEN,
  allowedUserId,
  webhookSecret: process.env.WEBHOOK_SECRET,
  publicUrl: process.env.PUBLIC_URL || '',
  databaseUrl: process.env.DATABASE_URL,
  extractorProvider: provider,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  dashboardPassword: process.env.DASHBOARD_PASSWORD,
  jwtSecret: process.env.JWT_SECRET,
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:5173',
};
