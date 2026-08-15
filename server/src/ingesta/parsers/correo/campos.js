// Extracción de campos de los correos. Cada banco convierte su HTML a texto plano
// de una forma distinta, así que hay tres estrategias y no una. Todas verificadas
// contra correos reales (14 ago 2026, `diagnostico()` del Apps Script).

// Los nombres de etiqueta traen puntos, acentos y hasta 'º' ("Nº de operación").
function escapar(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * BCP — `Etiqueta *valor*` en la misma línea (los asteriscos son el negrita que
 * deja la conversión a texto plano). En el comprobante de servicios va todo
 * apelmazado en un renglón y la etiqueta lleva dos puntos:
 *   Empresa *TAMBO TDA MAR ROJO*
 *   Monto total: *S/ 1359.90* Tipo de cambio: **
 *
 * El cierre se ancla a `*` seguido de espacio o fin de línea; si no, un valor
 * enmascarado con asteriscos (`*************4022*`) cortaría donde no debe.
 */
export function campoAsteriscos(texto, etiqueta) {
  const re = new RegExp(`${escapar(etiqueta)}\\s*:?\\s*\\*(.*?)\\*(?=\\s|$)`);
  const valor = re.exec(texto)?.[1]?.trim();
  return valor || null;
}

/**
 * Interbank / Plin — etiqueta en una línea, valor en la siguiente:
 *   Destinatario
 *   Diego H Alarcon V
 *   Monto y moneda
 *   S/ 2.00
 */
export function campoLineaSiguiente(texto, etiqueta) {
  const lineas = String(texto).split('\n').map((l) => l.trim());
  const i = lineas.findIndex((l) => l === etiqueta);
  if (i === -1) return null;
  // Puede haber líneas en blanco entre la etiqueta y su valor.
  for (let j = i + 1; j < lineas.length; j++) {
    if (lineas[j]) return lineas[j];
  }
  return null;
}

/**
 * Yape — todos los campos en un solo renglón, sin separador entre valor y la
 * etiqueta siguiente:
 *   Yapero Andy Rom* Tu número de celular XXXXXXXXX478 Fecha y Hora de la
 *   operación 14 agosto 2026 - 08:09 p. m. Nombre del Beneficiario Diego Ala*
 *   Nº de operación 29803112
 *
 * Sin otra pista, el valor se corta con la siguiente etiqueta conocida. Por eso
 * hay que pasarle TODAS las etiquetas del correo, no solo la buscada.
 *
 * Va anclado a la línea (`[^\n]` + flag `m`) y eso no es un detalle: la ÚLTIMA
 * etiqueta ("Nº de operación") no tiene ninguna otra detrás, así que sin el ancla
 * el valor se comería todo el pie legal del correo hasta el final.
 */
export function campoEntreEtiquetas(texto, etiqueta, todasLasEtiquetas) {
  const otras = todasLasEtiquetas
    .filter((e) => e !== etiqueta)
    .map(escapar)
    .join('|');
  const re = new RegExp(`${escapar(etiqueta)}\\s+([^\\n]*?)(?:\\s*(?:${otras})|$)`, 'm');
  const valor = re.exec(texto)?.[1]?.trim();
  return valor || null;
}

/**
 * Monto que viene DESPUÉS de una etiqueta, no en la misma línea ni pegado a ella.
 * Yape lo pone así:
 *   *Monto de yapeo**
 *
 *   S/ 11.00
 *
 * Se busca desde la etiqueta en vez de tomar el primer "S/" del correo, que hoy
 * coincide por casualidad y dejaría de hacerlo en cuanto el banco meta cualquier
 * otra cifra más arriba.
 */
export function montoTrasEtiqueta(texto, etiqueta) {
  const i = String(texto).indexOf(etiqueta);
  return i === -1 ? null : String(texto).slice(i + etiqueta.length);
}
