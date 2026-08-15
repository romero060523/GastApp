// Router de la API REST del dashboard, montado bajo /api en index.js.
// login es público (con rate limit); todo lo demás exige Bearer JWT.
import { Router } from 'express';
import { login, limiteLogin, requiereAuth, requiereApiKey, limiteIngesta } from './auth.js';
import { rutasGastos } from './rutas/gastos.js';
import { rutasImagen } from './rutas/imagen.js';
import { rutasCategorias } from './rutas/categorias.js';
import { rutasResumen } from './rutas/resumen.js';
import { rutasPresupuesto } from './rutas/presupuesto.js';
import { rutasDeudas } from './rutas/deudas.js';
import { rutasIngesta, recibirNotificacion } from './rutas/ingesta.js';

export const apiRouter = Router();

apiRouter.post('/auth/login', limiteLogin, login);

// El sensor del celular no puede hacer login ni renovar un JWT: entra por API key,
// fuera del bloque protegido. Todo lo demás de /ingesta sí exige el JWT (abajo).
apiRouter.post('/ingesta/notificacion', limiteIngesta, requiereApiKey, recibirNotificacion);

apiRouter.use(requiereAuth);

// El proxy de imagen comparte prefijo con gastos (/gastos/:id/imagen).
apiRouter.use('/gastos', rutasImagen);
apiRouter.use('/gastos', rutasGastos);
apiRouter.use('/categorias', rutasCategorias);
apiRouter.use('/resumen', rutasResumen);
apiRouter.use('/presupuesto', rutasPresupuesto);
apiRouter.use('/deudas', rutasDeudas);
apiRouter.use('/ingesta', rutasIngesta);

// Errores no capturados en los handlers → {error} con status coherente.
apiRouter.use((err, _req, res, _next) => {
  console.error('Error en la API:', err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});
