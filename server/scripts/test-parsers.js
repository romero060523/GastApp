// Corre los parsers de notificaciones sobre test/notificaciones/ y compara con lo
// esperado. Es LA validación de los parsers, igual que test-extractor lo es del
// extractor. Standalone: no toca la base ni la red, así que no necesita .env.
//
// Uso: pnpm run test-parsers
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsearNotificacion } from '../src/ingesta/parsers/index.js';
import { clasificarCorreo } from '../src/ingesta/parsers/correo/clasificacion.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../test/notificaciones');

async function leerJson(archivo) {
  try {
    return JSON.parse(await readFile(path.join(dir, archivo), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`${archivo} no es JSON válido: ${err.message}`);
  }
}

// Compara solo las claves presentes en `esperado`: los campos que no se declaran
// no se revisan, así un fixture puede fijar el monto sin atarse al destinatario.
function comparar(obtenido, esperado) {
  if (esperado === null) {
    return obtenido === null ? [] : ['esperaba null (no registrar) y devolvió un resultado'];
  }
  if (obtenido === null) return ['esperaba un resultado y devolvió null'];

  return Object.entries(esperado)
    .filter(([clave, valor]) => obtenido[clave] !== valor)
    .map(([clave, valor]) => `${clave}: esperaba ${JSON.stringify(valor)}, obtuvo ${JSON.stringify(obtenido[clave])}`);
}

const ejemplos = await leerJson('ejemplos.json');
if (!ejemplos) {
  console.error('No existe test/notificaciones/ejemplos.json');
  process.exit(1);
}

let fallos = 0;
console.log(`═══ ejemplos.json · ${ejemplos.length} caso(s) ═══\n`);

for (const caso of ejemplos) {
  const obtenido = parsearNotificacion(caso.noti);
  const errores = comparar(obtenido, caso.esperado);

  if (errores.length === 0) {
    console.log(`✔ ${caso.nombre}`);
    continue;
  }
  fallos++;
  console.log(`✘ ${caso.nombre}`);
  console.log(`   texto: ${[caso.noti.titulo, caso.noti.texto].filter(Boolean).join(' — ')}`);
  for (const e of errores) console.log(`   ${e}`);
  console.log(`   obtenido: ${JSON.stringify(obtenido)}`);
  console.log('');
}

// Clasificación de correos: qué ES cada correo antes de sacarle datos. Se prueba
// aparte porque es el filtro que decide si un correo llega siquiera a los parsers,
// y porque el BCP manda comprobantes, traspasos y publicidad por el mismo remitente.
const correos = await leerJson('correos-clasificacion.json');
if (correos) {
  console.log(`\n═══ correos-clasificacion.json · ${correos.length} caso(s) ═══\n`);
  for (const caso of correos) {
    const obtenido = clasificarCorreo(caso.noti);
    const errores = comparar(obtenido, caso.esperado);

    if (errores.length === 0) {
      console.log(`✔ ${caso.nombre}`);
      continue;
    }
    fallos++;
    console.log(`✘ ${caso.nombre}`);
    console.log(`   asunto: ${caso.noti.titulo}`);
    for (const e of errores) console.log(`   ${e}`);
    console.log(`   obtenido: ${JSON.stringify(obtenido)}`);
    console.log('');
  }
}

// Volcado real del celular (gitignoreado): sin `esperado`, solo se muestra qué
// entiende cada parser. Sirve para calibrar a ojo antes de fijar los fixtures.
const reales = await leerJson('reales.json');
const items = Array.isArray(reales) ? reales : reales?.items;
if (items?.length) {
  console.log(`\n═══ reales.json · ${items.length} notificación(es), solo exploratorio ═══\n`);
  let sinParsear = 0;
  for (const noti of items) {
    const r = parsearNotificacion(noti);
    if (!r) sinParsear++;
    const marca = r ? `${r.medio}/${r.direccion}` : 'SIN PARSER';
    console.log(`[${marca}] ${noti.fuente} · ${noti.remitente}`);
    console.log(`   ${[noti.titulo, noti.texto].filter(Boolean).join(' — ')}`);
    if (r) console.log(`   → ${r.moneda} ${r.monto} · ${r.destinatario ?? 'sin nombre'} · confianza ${r.confianza}`);
    console.log('');
  }
  const cobertura = Math.round(((items.length - sinParsear) / items.length) * 100);
  console.log(`Cobertura: ${items.length - sinParsear}/${items.length} (${cobertura}%)`);
}

console.log('');
if (fallos > 0) {
  console.error(`${fallos} caso(s) fallaron.`);
  process.exit(1);
}
console.log('Todos los ejemplos pasan.');
