import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../config.js';

const MODELO = 'claude-haiku-4-5';

let cliente;
function obtenerCliente() {
  cliente ??= new Anthropic({ apiKey: config.anthropicApiKey });
  return cliente;
}

// Devuelve el texto crudo de la respuesta (debería ser JSON según el prompt).
export async function llamarAnthropic(imagenBase64, mimeType, prompt) {
  const respuesta = await obtenerCliente().messages.create({
    model: MODELO,
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: imagenBase64 } },
          { type: 'text', text: prompt },
        ],
      },
    ],
  });

  const bloque = respuesta.content.find((b) => b.type === 'text');
  if (!bloque) {
    throw new Error(`Anthropic sin texto en la respuesta (stop_reason: ${respuesta.stop_reason})`);
  }
  return bloque.text;
}
