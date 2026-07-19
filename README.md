# GastApp

Gestor de gastos personales. Se envían capturas de comprobantes (Yape, Plin, BCP)
a un bot de Telegram; un LLM con visión extrae los datos y los registra en
PostgreSQL; un dashboard web (Vue 3) muestra resúmenes y permite editar.
Uso personal (un solo usuario), infraestructura en tiers gratuitos
(Render + Neon + Vercel).

## Qué hace hoy

- 📸 **Captura de comprobante** → el bot descarga la imagen, un LLM con visión
  (Gemini o Claude, intercambiable) extrae monto, medio, destinatario, fecha,
  nº de operación y sugiere categoría → se registra con botones inline para
  corregir la categoría.
- 🛡️ Rechaza lo que no corresponde: fotos que no son comprobantes, apps de
  bancos no soportados, comprobantes **recibidos** (ingresos, no gastos) y
  duplicados (mismo medio + nº de operación).
- 💵 **Efectivo por texto**: `15 menú` → S/ 15.00 con nota "menú" y categoría
  por keywords.
- Pendiente: `/resumen` y `/borrar` (fase 5), API REST (fase 6), dashboard
  (fase 7), deploy (fase 8).

## Estructura

- `server/` — Node.js ≥ 20 (Express + grammY): bot de Telegram, extractor LLM
  y API REST. Webhook en producción, long polling en dev.
- `web/` — Dashboard Vue 3 + Vite + Tailwind (Fase 7, aún no existe).

## Setup local (server)

```sh
cd server
pnpm install
cp .env.example .env   # completar valores
pnpm run migrate       # crea tablas y seed de categorías en Neon
pnpm run dev           # levanta en http://localhost:3000 (GET /health)
```

Package manager: **pnpm**.

## Probar el extractor

Colocar capturas reales en `server/test/comprobantes/` (carpeta gitignoreada:
contienen datos personales) y correr:

```sh
pnpm run test-extractor                        # provider por defecto (gemini)
pnpm run test-extractor --provider anthropic   # requiere ANTHROPIC_API_KEY
```

Imprime el JSON extraído de cada captura. Ojo con el tier free de Gemini: el
modelo default (`gemini-3.5-flash`) tiene 20 requests/día; para iterar se puede
usar otro modelo con `GEMINI_MODEL` (ej. `gemini-3.1-flash-lite`).

## Documentación para Claude Code

Las convenciones del proyecto y la arquitectura están en [CLAUDE.md](CLAUDE.md).
