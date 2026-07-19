// Corre las migraciones .sql pendientes de server/migrations/ en orden.
// Standalone: solo necesita DATABASE_URL (no requiere el resto del config).
import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Falta DATABASE_URL (revisa server/.env.example)');
  process.exit(1);
}

const dirMigraciones = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const esLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);

const cliente = new pg.Client({
  connectionString: databaseUrl,
  ssl: esLocal ? false : { rejectUnauthorized: true },
});

async function migrar() {
  await cliente.connect();
  await cliente.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      nombre      TEXT PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const archivos = (await readdir(dirMigraciones)).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await cliente.query('SELECT nombre FROM _migrations');
  const aplicadas = new Set(rows.map((r) => r.nombre));

  let corridas = 0;
  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) continue;
    const sql = await readFile(path.join(dirMigraciones, archivo), 'utf8');
    console.log(`Aplicando ${archivo}...`);
    try {
      await cliente.query('BEGIN');
      await cliente.query(sql);
      await cliente.query('INSERT INTO _migrations (nombre) VALUES ($1)', [archivo]);
      await cliente.query('COMMIT');
      corridas++;
    } catch (err) {
      await cliente.query('ROLLBACK');
      throw new Error(`Falló ${archivo}: ${err.message}`);
    }
  }

  console.log(corridas === 0 ? 'Nada pendiente: la BD ya está al día.' : `Listo: ${corridas} migración(es) aplicada(s).`);
}

migrar()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => cliente.end());
