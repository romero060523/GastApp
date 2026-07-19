import pg from 'pg';
import { config } from '../config.js';

const esLocal = /localhost|127\.0\.0\.1/.test(config.databaseUrl);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: esLocal ? false : { rejectUnauthorized: true },
  max: 5, // Neon free: mantener pocas conexiones
  idleTimeoutMillis: 30_000,
});
