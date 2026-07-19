// Corre el extractor sobre todas las capturas de test/comprobantes/ e imprime el JSON.
// Uso: pnpm run test-extractor [--provider gemini|anthropic]
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const flagProvider = process.argv.indexOf('--provider');
if (flagProvider !== -1 && process.argv[flagProvider + 1]) {
  process.env.EXTRACTOR_PROVIDER = process.argv[flagProvider + 1];
}

const { config } = await import('../src/config.js');
const { extraerComprobante } = await import('../src/extractor/index.js');
const { listarCategorias } = await import('../src/db/queries/categorias.js');
const { pool } = await import('../src/db/pool.js');

const dirComprobantes = path.join(path.dirname(fileURLToPath(import.meta.url)), '../test/comprobantes');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

const archivos = (await readdir(dirComprobantes)).filter((f) => MIME[path.extname(f).toLowerCase()]);
if (archivos.length === 0) {
  console.error('No hay imágenes en test/comprobantes/');
  process.exit(1);
}

const categorias = await listarCategorias();
console.log(`Provider: ${config.extractorProvider} · ${archivos.length} captura(s)\n`);

let fallos = 0;
let primera = true;
for (const archivo of archivos.sort()) {
  // Espaciar requests para no chocar con el rate limit del tier free
  if (!primera) await new Promise((r) => setTimeout(r, 12000));
  primera = false;

  const ruta = path.join(dirComprobantes, archivo);
  const base64 = (await readFile(ruta)).toString('base64');
  const mime = MIME[path.extname(archivo).toLowerCase()];

  process.stdout.write(`── ${archivo}\n`);
  const inicio = Date.now();
  try {
    const ext = await extraerComprobante(base64, mime, categorias);
    console.log(JSON.stringify(ext, null, 2));
    console.log(`   (${((Date.now() - inicio) / 1000).toFixed(1)}s)\n`);
  } catch (err) {
    fallos++;
    console.error(`   ERROR: ${err.message}\n`);
  }
}

await pool.end();
if (fallos > 0) {
  console.error(`${fallos} extracción(es) fallaron`);
  process.exit(1);
}
