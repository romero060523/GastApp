// Router de la API REST del dashboard, montado bajo /api en index.js.
// login es público (con rate limit); todo lo demás exige Bearer JWT.
import { Router } from 'express';
import { login, limiteLogin, requiereAuth } from './auth.js';
import { rutasGastos } from './rutas/gastos.js';
import { rutasImagen } from './rutas/imagen.js';
import { rutasCategorias } from './rutas/categorias.js';
import { rutasResumen } from './rutas/resumen.js';
import { rutasPresupuesto } from './rutas/presupuesto.js';
import { rutasDeudas } from './rutas/deudas.js';

export const apiRouter = Router();

apiRouter.post('/auth/login', limiteLogin, login);

apiRouter.use(requiereAuth);

// El proxy de imagen comparte prefijo con gastos (/gastos/:id/imagen).
apiRouter.use('/gastos', rutasImagen);
apiRouter.use('/gastos', rutasGastos);
apiRouter.use('/categorias', rutasCategorias);
apiRouter.use('/resumen', rutasResumen);
apiRouter.use('/presupuesto', rutasPresupuesto);
apiRouter.use('/deudas', rutasDeudas);

// Errores no capturados en los handlers → {error} con status coherente.
apiRouter.use((err, _req, res, _next) => {
  console.error('Error en la API:', err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});
