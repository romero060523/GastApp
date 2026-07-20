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

// Comparación en tiempo constante para no filtrar la longitud/contenido.
function passwordCorrecta(candidata) {
  const a = Buffer.from(String(candidata));
  const b = Buffer.from(config.dashboardPassword);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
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
