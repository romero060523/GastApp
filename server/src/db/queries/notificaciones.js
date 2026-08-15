import { createHash } from 'node:crypto';
import { pool } from '../pool.js';

// Idempotencia: el sensor reintenta ante fallo de red, Android re-postea la misma
// notificación al actualizarla y el Apps Script puede re-leer un correo si el
// etiquetado falla. Se agrupa por minuto (ver 005_ingesta.sql).
export function huellaNotificacion({ fuente, remitente, titulo, texto, postedEn }) {
  const minuto = Math.floor(new Date(postedEn).getTime() / 60_000);
  return createHash('sha256')
    .update([fuente, remitente, titulo ?? '', texto, minuto].join('|'))
    .digest('hex');
}

// Devuelve la fila insertada, o null si la huella ya existía (reenvío).
export async function insertarNotificacion({ fuente, remitente, titulo, texto, postedEn, huella }) {
  const { rows } = await pool.query(
    `INSERT INTO notificaciones (fuente, remitente, titulo, texto, posted_en, huella)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (huella) DO NOTHING
     RETURNING *`,
    [fuente, remitente, titulo, texto, postedEn, huella],
  );
  return rows[0] ?? null;
}

export async function obtenerNotificacion(id) {
  const { rows } = await pool.query('SELECT * FROM notificaciones WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function marcarNotificacion(id, { estado, gastoId = null, detalle = null }) {
  const { rows } = await pool.query(
    `UPDATE notificaciones SET estado = $2, gasto_id = $3, detalle = $4
     WHERE id = $1 RETURNING *`,
    [id, estado, gastoId, detalle],
  );
  return rows[0] ?? null;
}

// Inspección desde el dashboard/curl: es LA herramienta para escribir los parsers.
export async function listarNotificaciones({ estado, limit = 50 } = {}) {
  const params = [];
  let where = '';
  if (estado) {
    params.push(estado);
    where = 'WHERE estado = $1';
  }
  params.push(limit);
  const { rows } = await pool.query(
    `SELECT * FROM notificaciones ${where} ORDER BY creado_en DESC LIMIT $${params.length}`,
    params,
  );
  return rows;
}

// Resumen por remitente: cuántas llegaron de cada app/correo y desde cuándo.
export async function resumenNotificaciones() {
  const { rows } = await pool.query(
    `SELECT fuente, remitente, estado, COUNT(*)::int AS total,
            MIN(posted_en) AS primera, MAX(posted_en) AS ultima
     FROM notificaciones
     GROUP BY fuente, remitente, estado
     ORDER BY total DESC`,
  );
  return rows;
}
