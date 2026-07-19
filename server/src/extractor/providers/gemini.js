import { config } from '../../config.js';

const MODELO = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`;

// Devuelve el texto crudo de la respuesta (debería ser JSON según el prompt).
// Ante 429 (rate limit del tier free) espera y reintenta una vez.
export async function llamarGemini(imagenBase64, mimeType, prompt, reintento = false) {
  const res = await fetch(`${URL}?key=${config.geminiApiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inline_data: { mime_type: mimeType, data: imagenBase64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        response_mime_type: 'application/json',
        // Los tokens de razonamiento cuentan contra este límite: darle holgura
        // o el JSON sale truncado.
        maxOutputTokens: 8192,
      },
    }),
  });

  if (res.status === 429 && !reintento) {
    const cuerpo = await res.text().catch(() => '');
    const espera = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(cuerpo)?.[1];
    const segundos = Math.min(60, espera ? Math.ceil(Number(espera)) + 1 : 20);
    await new Promise((r) => setTimeout(r, segundos * 1000));
    return llamarGemini(imagenBase64, mimeType, prompt, true);
  }

  if (!res.ok) {
    const cuerpo = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${cuerpo.slice(0, 300)}`);
  }

  const data = await res.json();
  const candidato = data.candidates?.[0];
  // Gemini 3.x puede intercalar partes de razonamiento (thought): excluirlas
  const texto = candidato?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (candidato?.finishReason && candidato.finishReason !== 'STOP') {
    throw new Error(`Gemini terminó con finishReason=${candidato.finishReason}: ${(texto ?? '').slice(0, 200)}`);
  }
  if (!texto) {
    throw new Error(`Gemini sin texto en la respuesta: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return texto;
}
