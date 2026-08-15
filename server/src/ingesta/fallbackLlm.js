// Red de seguridad de los parsers: si ningún regex reconoce la notificación, se le
// pregunta a Gemini. Va sobre TEXTO PLANO (nada de imágenes), así que es una llamada
// mucho más barata que el extractor de comprobantes.
//
// Apagado por defecto (INGESTA_LLM_FALLBACK=0) y con tope diario, porque el tier
// free de Gemini da ~20 requests/día y esa cuota es del extractor, que es el que
// de verdad la necesita. Su utilidad real es cubrir un cambio de wording de Yape
// sin tener que redeployar.
import { config } from '../config.js';

// Tope por día (hora de Lima). Pasado el tope la notificación queda en `error` y
// se reprocesa a mano; preferimos eso a quedarnos sin cuota para las capturas.
const MAX_POR_DIA = 10;

let diaActual = null;
let usadas = 0;

function diaLima() {
  return new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
}

function quedaCuota() {
  const hoy = diaLima();
  if (hoy !== diaActual) {
    diaActual = hoy;
    usadas = 0;
  }
  return usadas < MAX_POR_DIA;
}

const PROMPT = `Eres un clasificador de avisos de pago de apps y bancos peruanos.
El aviso puede ser una notificacion de Android o un correo (constancia o comprobante).
Te doy la fuente, el remitente, el titulo y el texto de UNO. Responde SOLO con JSON.

{
  "es_pago": true|false,
  "medio": "yape"|"plin"|"bcp"|null,
  "direccion": "enviado"|"recibido"|null,
  "monto": numero|null,
  "moneda": "PEN"|"USD",
  "destinatario": string|null
}

Reglas:
- "es_pago" es true solo si la notificacion informa un movimiento de dinero YA
  realizado. Promociones, estados de cuenta, avisos de seguridad, recordatorios de
  pago y saldos son false.
- "medio" se decide por la MARCA EMISORA del texto: "Yape"/"yapeaste" -> yape;
  "Plin"/"plineaste" -> plin (aunque la app sea Interbank, BBVA o Scotiabank);
  banca movil o tarjeta del BCP -> bcp. Nunca por el nombre del destinatario.
- Si la app es de otro banco (BBVA, Scotiabank, Interbank) y NO menciona Plin,
  "medio" es null.
- "direccion" es "enviado" cuando el dinero sale de tu cuenta (yapeaste, pagaste,
  consumo, transferiste) y "recibido" cuando entra (te yapearon, recibiste).
- "destinatario" es a quien le pagaste o el comercio. Si es un pago recibido, null.
- "monto" es un numero, sin simbolo ni separador de miles.`;

const MODELO = process.env.INGESTA_LLM_MODELO || 'gemini-3.1-flash-lite';
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`;

function limpiarJson(texto) {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const inicio = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  return inicio !== -1 && fin > inicio ? limpio.slice(inicio, fin + 1) : limpio;
}

// Normaliza la respuesta del modelo al mismo shape que devuelven los parsers, o
// null si no es un pago aprovechable. Nunca confía en el JSON tal cual.
function validar(cruda) {
  if (cruda?.es_pago !== true) return null;

  const medio = ['yape', 'plin', 'bcp'].includes(cruda.medio) ? cruda.medio : null;
  const direccion = ['enviado', 'recibido'].includes(cruda.direccion) ? cruda.direccion : null;
  const monto = Number(cruda.monto);
  if (!medio || !direccion || !Number.isFinite(monto) || monto <= 0) return null;

  return {
    medio,
    direccion,
    monto,
    moneda: cruda.moneda === 'USD' ? 'USD' : 'PEN',
    destinatario: typeof cruda.destinatario === 'string' && cruda.destinatario.trim()
      ? cruda.destinatario.trim()
      : null,
    nroOperacion: null,
    // Siempre baja: lo dedujo el modelo, no un patrón verificado.
    confianza: 'baja',
    parser: 'llm',
  };
}

/**
 * @returns {Promise<null | {medio, direccion, monto, moneda, destinatario, nroOperacion, confianza, parser}>}
 */
export async function parsearConLlm({ fuente, remitente, titulo, texto }) {
  if (!config.ingestaLlmFallback || !config.geminiApiKey) return null;
  if (!quedaCuota()) {
    console.warn(`Ingesta: tope diario del fallback LLM alcanzado (${MAX_POR_DIA}).`);
    return null;
  }
  usadas++;

  // Los correos vienen con pie legal y publicidad: recortamos para no mandar 40 KB
  // al modelo cuando los datos que importan están arriba del todo.
  const cuerpo = String(texto).slice(0, 4000);
  const entrada = `fuente: ${fuente}\nremitente: ${remitente}\ntitulo: ${titulo ?? '(sin titulo)'}\ntexto: ${cuerpo}`;
  const res = await fetch(`${URL}?key=${config.geminiApiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${PROMPT}\n\n---\n${entrada}` }] }],
      generationConfig: {
        temperature: 0,
        response_mime_type: 'application/json',
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  }

  const data = await res.json();
  // Gemini 3.x intercala partes de razonamiento (thought): hay que excluirlas.
  const salida = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  if (!salida) return null;

  try {
    return validar(JSON.parse(limpiarJson(salida)));
  } catch {
    // Sin reintento: si devolvió basura, es una notificación más para revisar a mano.
    console.warn(`Ingesta: el fallback LLM no devolvió JSON válido: ${salida.slice(0, 120)}`);
    return null;
  }
}
