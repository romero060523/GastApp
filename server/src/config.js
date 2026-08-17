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
  'INGESTA_API_KEY',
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

// Interruptor de la ingesta automática: 'sombra' guarda la notificación y lo que
// HABRÍA registrado, sin tocar gastos; 'registrar' crea el gasto y avisa por bot.
//
// Se normaliza porque el valor se escribe a mano en el panel de Render y un
// "Registrar" o un espacio de más tumbaba el arranque (exit 1 más abajo). El fallo
// era de los peores: Render deja corriendo el proceso ANTERIOR cuando el nuevo no
// levanta, así que el server seguía respondiendo en 'sombra' y parecía que la
// variable no hacía nada.
const ingestaModo = String(process.env.INGESTA_MODO ?? '').trim().toLowerCase() || 'sombra';
if (!['sombra', 'registrar'].includes(ingestaModo)) {
  console.error(`INGESTA_MODO inválido: "${ingestaModo}" (debe ser sombra o registrar)`);
  process.exit(1);
}

// Fallback LLM de la ingesta: si ningún parser reconoce la notificación, se le
// pregunta a Gemini sobre el texto. Apagado por defecto para no gastar la cuota
// del tier free, que la necesita el extractor de comprobantes.
const ingestaLlmFallback = ['1', 'true', 'si'].includes(
  String(process.env.INGESTA_LLM_FALLBACK ?? '').toLowerCase(),
);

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
  ingestaApiKey: process.env.INGESTA_API_KEY,
  ingestaModo,
  ingestaLlmFallback,
};
