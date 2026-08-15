// Vuelca lo que el sensor del celular capturó en la tabla `notificaciones`.
// Es el paso previo a escribir los parsers: sin los textos reales de Yape/Plin/BCP
// no hay regex que valga, y aquí se ve además qué apps notifican de verdad.
//
// Standalone como migrate.js: solo necesita DATABASE_URL. Un script de diagnóstico
// no debe exigir BOT_TOKEN ni las API keys (en local suelen estar vacías: los
// secretos viven en Render). Por eso el SQL va inline en vez de importar
// db/queries/notificaciones.js, que arrastraría todo config.js.
//
// Uso: pnpm run ver-notificaciones [--limit 50] [--estado sin_parsear] [--json]
import 'dotenv/config';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Falta DATABASE_URL (revisa server/.env.example)');
  process.exit(1);
}

function argumento(nombre, porDefecto = null) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i !== -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1]
    : porDefecto;
}

const limit = Math.min(Number(argumento('limit', 50)) || 50, 500);
const estado = argumento('estado');
const comoJson = process.argv.includes('--json');

function fechaLima(valor) {
  if (!valor) return '—';
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(valor));
}

const esLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
const cliente = new pg.Client({
  connectionString: databaseUrl,
  ssl: esLocal ? false : { rejectUnauthorized: true },
});

async function ver() {
  await cliente.connect();

  const { rows: resumen } = await cliente.query(
    `SELECT fuente, remitente, estado, COUNT(*)::int AS total,
            MIN(posted_en) AS primera, MAX(posted_en) AS ultima
     FROM notificaciones
     GROUP BY fuente, remitente, estado
     ORDER BY total DESC`,
  );

  const params = [];
  let where = '';
  if (estado) {
    params.push(estado);
    where = 'WHERE estado = $1';
  }
  params.push(limit);
  const { rows: items } = await cliente.query(
    `SELECT * FROM notificaciones ${where} ORDER BY creado_en DESC LIMIT $${params.length}`,
    params,
  );

  if (comoJson) {
    // Salida pegable tal cual, para revisar los textos sin reformatear a mano.
    console.log(JSON.stringify({ resumen, items }, null, 2));
    return;
  }

  if (resumen.length === 0) {
    console.log('No hay ningún aviso guardado todavía.');
    console.log('Revisa que el Apps Script de Gmail tenga su disparador instalado, que');
    console.log('URL_SERVER apunte al Render desplegado y que su API_KEY coincida con');
    console.log('INGESTA_API_KEY. Corre diagnostico() en el script para ver qué matchea');
    console.log('(docs/ingesta-correo.md).');
    return;
  }

  console.log('═══ Resumen por remitente ═══\n');
  for (const fila of resumen) {
    console.log(`[${fila.fuente}] ${fila.remitente}  (${fila.estado})  ×${fila.total}`);
    console.log(`   ${fechaLima(fila.primera)}  →  ${fechaLima(fila.ultima)}`);
  }

  const filtro = estado ? ` (estado=${estado})` : '';
  console.log(`\n═══ Últimas ${items.length}${filtro} ═══\n`);
  for (const n of items) {
    console.log(`── #${n.id}  ${fechaLima(n.posted_en)}  [${n.fuente}] ${n.remitente}  (${n.estado})`);
    if (n.titulo) console.log(`   título: ${n.titulo}`);
    console.log(`   texto:  ${n.texto}`);
    if (n.detalle) console.log(`   detalle: ${n.detalle}`);
    if (n.gasto_id) console.log(`   gasto:  #${n.gasto_id}`);
    console.log('');
  }
}

ver()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => cliente.end());
