// Ingesta automática: recibe los avisos de pago de Yape/Plin/BCP. La fuente
// principal es el CORREO (un Apps Script en el Gmail de Andy; ver
// docs/ingesta-correo.md); la notificación de Android queda soportada porque
// Plin sí notifica, aunque hoy no aporta nada que el correo no traiga.
// Guarda el texto crudo, responde rápido y recién después lo procesa
// (parsers → gasto → aviso del bot).
import { Router } from 'express';
import { config } from '../../config.js';
import {
  huellaNotificacion,
  insertarNotificacion,
  listarNotificaciones,
  marcarNotificacion,
  obtenerNotificacion,
  resumenNotificaciones,
} from '../../db/queries/notificaciones.js';
import { procesarNotificacion } from '../../ingesta/procesar.js';
import { ah } from '../asyncHandler.js';

export const rutasIngesta = Router();

const ESTADOS = ['sin_parsear', 'sombra', 'ignorada', 'registrada', 'error'];
const FUENTES = ['correo', 'notificacion'];
// El cuerpo de un correo es mucho más largo que el texto de una notificación:
// los comprobantes traen tabla de datos, pie legal y publicidad. Guardamos todo
// (es el material con el que se escriben y corrigen los parsers) y con holgura,
// que para un solo usuario el costo es nulo.
const MAX = { remitente: 320, titulo: 500, texto: 40_000 };

function texto(v, max) {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
}

// Acepta ISO ('2026-08-11T10:00:00-05:00') o epoch en milisegundos.
function fechaHora(v) {
  if (v == null || v === '') return null;
  const ms = typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : Date.parse(String(v));
  return Number.isFinite(ms) ? new Date(ms) : null;
}

// POST /api/ingesta/notificacion  (auth por X-API-Key, montado fuera del JWT)
// Siempre 202 salvo payload inválido: el sensor no debe reintentar por gusto.
export const recibirNotificacion = ah(async (req, res) => {
  const b = req.body ?? {};

  // 'correo' por defecto: es la fuente principal. El sensor de Android manda
  // fuente: 'notificacion' explícitamente.
  const fuente = FUENTES.includes(b.fuente) ? b.fuente : 'correo';

  // Remitente del correo, o package name de Android según la fuente.
  const remitente = texto(b.remitente, MAX.remitente);
  if (!remitente) return res.status(400).json({ error: 'remitente es obligatorio.' });

  const cuerpo = texto(b.texto, MAX.texto);
  if (!cuerpo) return res.status(400).json({ error: 'texto es obligatorio.' });

  // Obligatoria a propósito: la huella se calcula con ella, así que si el server
  // la inventara con now(), un reenvío entraría como aviso nuevo.
  const postedEn = fechaHora(b.postedEn);
  if (!postedEn) {
    return res.status(400).json({ error: 'postedEn es obligatorio (ISO 8601 o epoch en ms).' });
  }

  const titulo = texto(b.titulo, MAX.titulo);
  const huella = huellaNotificacion({ fuente, remitente, titulo, texto: cuerpo, postedEn });

  const fila = await insertarNotificacion({ fuente, remitente, titulo, texto: cuerpo, postedEn, huella });
  if (!fila) return res.status(202).json({ estado: 'repetida' });

  console.log(`Ingesta: aviso #${fila.id} (${fuente}) de ${remitente}`);
  res.status(202).json({ estado: 'guardada', id: fila.id });

  // Procesamos DESPUÉS de responder: el celular no tiene por qué esperar al
  // fallback LLM ni a que Render despierte. procesarNotificacion no lanza, pero el
  // .catch() queda por si acaso — un rechazo suelto aquí sería unhandledRejection.
  // Si el proceso muere a medias, la notificación queda 'sin_parsear' y se
  // recupera con POST /api/ingesta/:id/reprocesar.
  procesarNotificacion(fila).catch((err) => {
    console.error(`Ingesta: fallo procesando la notificación #${fila.id}:`, err);
  });
});

// GET /api/ingesta?estado=&limit=  (JWT del dashboard)
// Es la herramienta de trabajo de la fase A: de aquí salen los textos reales
// con los que se escriben los parsers.
rutasIngesta.get('/', ah(async (req, res) => {
  const estado = ESTADOS.includes(req.query.estado) ? req.query.estado : undefined;
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const items = await listarNotificaciones({ estado, limit });
  res.json({ items });
}));

// GET /api/ingesta/resumen  →  cuántas llegaron por app y en qué estado
//
// Devuelve además el `modo` con el que está corriendo el proceso. Es la forma de
// comprobar desde fuera qué valor tomó INGESTA_MODO sin entrar a los logs de
// Render: si aquí dice 'sombra' cuando en el panel pusiste 'registrar', el
// problema está en la variable (nombre mal escrito o deploy que no llegó a
// levantar), no en los parsers.
rutasIngesta.get('/resumen', ah(async (_req, res) => {
  res.json({ modo: config.ingestaModo, items: await resumenNotificaciones() });
}));

// POST /api/ingesta/:id/reprocesar  (JWT del dashboard)
// Vuelve a correr los parsers sobre una notificación ya guardada. Es la salida
// para las que quedaron en 'error' o 'sin_parsear': tras corregir un regex o
// cambiar INGESTA_MODO no hay que pedirle al celular que la reenvíe (no podría,
// la huella la rechazaría como repetida).
rutasIngesta.post('/:id/reprocesar', ah(async (req, res) => {
  const noti = await obtenerNotificacion(Number(req.params.id));
  if (!noti) return res.status(404).json({ error: 'Notificación no encontrada.' });

  // Aquí sí esperamos el resultado: quien lo pidió quiere ver en qué terminó.
  const resultado = await procesarNotificacion(noti);
  return res.json(resultado);
}));

// POST /api/ingesta/:id/ignorar  →  descartarla a mano, para que deje de figurar
// como pendiente de revisar.
rutasIngesta.post('/:id/ignorar', ah(async (req, res) => {
  const fila = await marcarNotificacion(Number(req.params.id), {
    estado: 'ignorada',
    detalle: 'Ignorada a mano desde el dashboard.',
  });
  if (!fila) return res.status(404).json({ error: 'Notificación no encontrada.' });
  return res.json(fila);
}));
