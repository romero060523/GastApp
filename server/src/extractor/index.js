// extraerComprobante(): llama al LLM con visión y devuelve una Extraccion validada.
import { config } from '../config.js';
import { construirPrompt } from './prompt.js';
import { llamarGemini } from './providers/gemini.js';
import { llamarAnthropic } from './providers/anthropic.js';

const MEDIOS = ['yape', 'plin', 'bcp'];
const MONEDAS = ['PEN', 'USD'];
const CONFIANZAS = ['alta', 'media', 'baja'];

export class ErrorExtraccion extends Error {}

function llamarProvider(imagenBase64, mimeType, prompt) {
  return config.extractorProvider === 'anthropic'
    ? llamarAnthropic(imagenBase64, mimeType, prompt)
    : llamarGemini(imagenBase64, mimeType, prompt);
}

// Quita fences ```json ... ``` y cualquier texto alrededor del objeto JSON.
function limpiarJson(texto) {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const inicio = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  return inicio !== -1 && fin > inicio ? limpio.slice(inicio, fin + 1) : limpio;
}

function fechaAhoraLima() {
  // now() en ISO con offset -05:00 (Lima no tiene DST)
  const ahora = new Date(Date.now() - 5 * 3600_000);
  return ahora.toISOString().replace('Z', '-05:00');
}

function validar(cruda, categorias) {
  const ext = {
    es_comprobante: cruda.es_comprobante === true,
    direccion: ['enviado', 'recibido'].includes(cruda.direccion) ? cruda.direccion : null,
    medio: MEDIOS.includes(String(cruda.medio).toLowerCase()) ? String(cruda.medio).toLowerCase() : null,
    monto: null,
    moneda: MONEDAS.includes(cruda.moneda) ? cruda.moneda : 'PEN',
    destinatario: typeof cruda.destinatario === 'string' ? cruda.destinatario.trim() : null,
    fecha: typeof cruda.fecha === 'string' && !Number.isNaN(Date.parse(cruda.fecha)) ? cruda.fecha : null,
    nro_operacion: cruda.nro_operacion != null ? String(cruda.nro_operacion).replace(/\s+/g, '') : null,
    categoria_sugerida: 'Otros',
    confianza: CONFIANZAS.includes(cruda.confianza) ? cruda.confianza : 'baja',
  };

  if (!ext.es_comprobante) return ext;

  const monto = Number(cruda.monto);
  if (Number.isFinite(monto) && monto > 0) ext.monto = monto;

  if (categorias.some((c) => c.nombre === cruda.categoria_sugerida)) {
    ext.categoria_sugerida = cruda.categoria_sugerida;
  }

  // Comprobante enviado sin datos clave legibles → confianza baja
  if (ext.direccion === 'enviado') {
    if (ext.fecha === null) {
      ext.fecha = fechaAhoraLima();
      ext.confianza = 'baja';
    }
    if (ext.monto === null || ext.medio === null) ext.confianza = 'baja';
  }

  return ext;
}

export async function extraerComprobante(imagenBase64, mimeType, categorias) {
  const prompt = construirPrompt(categorias);

  let texto = await llamarProvider(imagenBase64, mimeType, prompt);
  let cruda;
  try {
    cruda = JSON.parse(limpiarJson(texto));
  } catch {
    // Reintento único ante JSON inválido
    texto = await llamarProvider(imagenBase64, mimeType, prompt);
    try {
      cruda = JSON.parse(limpiarJson(texto));
    } catch {
      throw new ErrorExtraccion(`El modelo no devolvió JSON válido: ${texto.slice(0, 200)}`);
    }
  }

  return validar(cruda, categorias);
}
