// Prompt base del extractor. {{CATEGORIAS}} se reemplaza con la lista real de la BD.

const PROMPT_BASE = `Eres un extractor de datos de comprobantes de pago peruanos. Recibes la captura
de pantalla de un comprobante de Yape, Plin o BCP (app o banca móvil).

Devuelve SOLO un objeto JSON válido, sin markdown ni texto adicional, con esta
forma exacta: { es_comprobante, direccion, medio, monto, moneda, destinatario,
fecha, nro_operacion, categoria_sugerida, confianza }.

Reglas:
- Si la imagen NO es un comprobante de pago: es_comprobante=false y el resto null.
- direccion: "enviado" si el usuario pagó/transfirió (ej. "¡Yapeaste!",
  "Enviado a", "Constancia de transferencia"); "recibido" si le pagaron
  (ej. "¡Te Yapearon!", "Recibiste").
- medio: exactamente "yape", "plin" o "bcp" (en minúsculas), según la app que
  EMITIÓ el comprobante. Decide SOLO por la marca del emisor: encabezado
  "¡Yapeaste!" o logo Yape → "yape"; logo Plin → "plin" (aunque la app sea
  Interbank, BBVA o Scotiabank); logo BCP o pantalla de la banca móvil BCP
  (ej. "Detalle de Movimiento", incluso si la operación es "Yapear a
  celular") → "bcp". IGNORA el campo "Destino"/"Entidad de destino": no
  indica el medio. Si el emisor es otro banco sin esas marcas (ej. cuenta de
  origen BBVA, "Envío a contactos"), medio=null aunque el destino sea Yape o
  Plin.
- monto: número con punto decimal, sin símbolo. "S/" = PEN, "$" o "US$" = USD.
- fecha: ISO 8601 con zona -05:00 (America/Lima). Si no es legible: null.
- nro_operacion: solo dígitos/caracteres del código, como string, sin espacios.
- categoria_sugerida: elige EXACTAMENTE una de: {{CATEGORIAS}}. Usa el
  destinatario y el contexto; si no hay señal clara, "Otros".
- confianza: "baja" si algún campo clave (monto, operación) fue difícil de leer.`;

export function construirPrompt(categorias) {
  const lista = categorias.map((c) => c.nombre).join(', ');
  return PROMPT_BASE.replace('{{CATEGORIAS}}', lista);
}
