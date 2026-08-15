// Auth del dashboard: un solo usuario, password en env → JWT (exp 24 h).
import { timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';

// 5 intentos / 15 min sobre el login (spec 8).
export const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos, espera unos minutos.' },
});

// Ingesta automática: el sensor del celular manda muchas notificaciones seguidas
// (una por pago), pero nada que justifique una ráfaga. Tope amplio anti-bucle.
export const limiteIngesta = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas notificaciones, espera un momento.' },
});

// Comparación en tiempo constante para no filtrar la longitud/contenido.
function igualSeguro(candidata, esperada) {
  const a = Buffer.from(String(candidata));
  const b = Buffer.from(esperada);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function passwordCorrecta(candidata) {
  return igualSeguro(candidata, config.dashboardPassword);
}

export function login(req, res) {
  const { password } = req.body ?? {};
  if (!password || !passwordCorrecta(password)) {
    return res.status(401).json({ error: 'Contraseña incorrecta.' });
  }
  const token = jwt.sign({ sub: 'dashboard' }, config.jwtSecret, { expiresIn: '24h' });
  return res.json({ token });
}

// Middleware: exige Bearer JWT válido en todo /api/* menos login.
export function requiereAuth(req, res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Falta el token de autenticación.' });

  try {
    jwt.verify(token, config.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado.' });
  }
}

// Middleware de la ingesta: el sensor del celular no puede hacer login ni
// renovar un JWT de 24 h, así que usa una API key fija en X-API-Key.
export function requiereApiKey(req, res, next) {
  const key = req.get('x-api-key');
  if (!key || !igualSeguro(key, config.ingestaApiKey)) {
    return res.status(401).json({ error: 'API key inválida.' });
  }
  return next();
}
