# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

GastApp: gestor de gastos personales de **un solo usuario**. Se envían capturas de
comprobantes de pago peruanos (Yape, Plin, BCP) a un bot de Telegram; un LLM con
visión extrae los datos y los registra en PostgreSQL (Neon); un dashboard Vue 3
(pendiente) mostrará resúmenes. Infraestructura 100% en tiers gratuitos
(Render + Neon + Vercel). Idioma del producto y del código (comentarios,
identificadores, mensajes): **español**.

## Comandos

Package manager: **pnpm** (nunca npm; Render usa `pnpm install --frozen-lockfile`).
Todo se corre desde `server/`:

- `pnpm run dev` — server con `--watch`. En dev el bot entra en long polling
  (borra el webhook); en producción (`NODE_ENV=production`) solo webhook.
- `pnpm run migrate` — aplica los `.sql` pendientes de `migrations/` (tabla `_migrations`).
- `pnpm run test-extractor [--provider gemini|anthropic]` — corre el extractor
  sobre `server/test/comprobantes/` e imprime el JSON de cada captura. Es LA
  validación del extractor: hay que verificar los valores contra las imágenes
  (las capturas se pueden abrir con el tool Read), no solo que el script no falle.
- `pnpm run set-webhook` — registra el webhook en Telegram (tras cada deploy).

No hay linter ni framework de tests: la validación es `test-extractor` más
pruebas manuales por Telegram.

`server/test/comprobantes/` está **gitignoreada** (capturas reales con datos
personales). Cubre: Yape (normal, con comentario, pago con código), BCP (2
constancias + detalle sin hora), Plin desde app Interbank, y negativos (BBVA →
`medio: null`, "¡Te Yapearon!" → `recibido`, meme → `es_comprobante: false`).

### Cuotas Gemini (tier free)

El modelo default `gemini-3.5-flash` tiene **20 requests/día** (reset ~2 am
Lima; el "retry in Ns" del 429 es engañoso, la cuota es diaria). Para iterar
sin quemarla: `$env:GEMINI_MODEL='gemini-3.1-flash-lite'` (cuota diaria
separada, validado sobre todo el set de capturas). `gemini-2.5-flash` ya no
está disponible para cuentas nuevas (404).

## Arquitectura

Un solo proceso Node ≥20 (ESM) en `server/src/index.js` con tres áreas:

- **`bot/`** (grammY) — `bot.js` aplica un middleware de whitelist silencioso
  (updates que no vienen de `ALLOWED_USER_ID` se ignoran sin responder; aplica
  a todo). `foto.js` es el flujo principal: descarga vía `getFile` → extractor →
  rechazos (no comprobante o `medio: null` → ❌; `recibido` → 📥) → duplicado
  por `(medio, nro_operacion)` (SELECT previo + captura del error 23505 de
  UNIQUE por carrera) → INSERT → confirmación con inline keyboard de categorías
  (`callback_data = "cat:<gastoId>:<catId>"`). `texto.js` registra efectivo
  ("15 menú") con categoría por keywords. `comandos.js` tiene `/resumen` (mes
  actual en Lima, agregado en SQL) y `/borrar` (último gasto con confirmación
  `del:si/del:no`). Todos los textos del bot viven en `mensajes.js`; `msjGasto()`
  despacha el formato según `medio === 'efectivo'` porque los callbacks de
  categoría re-renderizan ambos tipos.
- **`extractor/`** — `extraerComprobante(imagenBase64, mimeType, categorias)`
  con provider intercambiable (`EXTRACTOR_PROVIDER=gemini|anthropic`).
  `validar()` en `index.js` es la red de seguridad: fuerza enums, monto > 0,
  categoría existente (fallback "Otros"), y si falta fecha usa now() Lima con
  `confianza='baja'`. El JSON se parsea defensivamente (quita fences, reintento
  único). En `prompt.js` la regla más delicada es `medio`: se decide por la
  **marca emisora** del comprobante ("¡Yapeaste!" → yape; logo Plin → plin
  aunque la app sea Interbank/BBVA/Scotiabank; pantallas de banca móvil BCP →
  bcp incluso "Yapear a celular"), NUNCA por el campo "Destino"/"Entidad de
  destino" (aparece también en comprobantes legítimos de Yape). Banco no
  soportado (ej. BBVA) → `medio: null`. Si tocas el prompt, re-valida con
  `test-extractor`.
- **`api/`** — REST para el dashboard bajo `/api` (montado en `index.js` con
  CORS restringido a `WEB_ORIGIN`). `router.js` deja `auth/login` público (con
  rate limit) y protege todo lo demás con `requiereAuth` (Bearer JWT). `auth.js`
  compara contra `DASHBOARD_PASSWORD` en tiempo constante y firma un JWT (24 h).
  Rutas en `rutas/`: `gastos` (listado con filtros + paginación, PATCH de campos
  editables, DELETE), `categorias` (CRUD; DELETE bloquea si tiene gastos),
  `resumen` (`?mes=YYYY-MM`, todo agregado en SQL) e `imagen` (proxy `getFile` +
  stream, sin exponer el token). **Todo handler async va envuelto en `ah()`**
  (`asyncHandler.js`): Express 4 no reenvía el rechazo de un async al middleware
  de error y la request quedaría colgada.

`db/` usa `pg` con SQL plano parametrizado (`$1`) — **sin ORM** y sin
interpolar strings. `monto NUMERIC` llega de pg como string: `Number()` solo
para mostrar; agregaciones en SQL. Zona horaria de referencia: America/Lima
(sin DST, offset fijo -05:00).

## Decisiones ya tomadas (no re-discutir)

- Bot por **webhook** en producción, nunca polling (Render free duerme;
  Telegram reintenta la entrega). Polling solo en dev.
- Las imágenes **no se almacenan**: se persiste `telegram_file_id` y se
  recupera on-demand. El `file_path` de `getFile` expira (~1 h): siempre
  re-llamar `getFile`, jamás guardar el path.
- No introducir ORM ni librerías grandes no acordadas.
- `config.js` valida el env al arrancar y sale con mensaje claro si falta algo
  (ver `server/.env.example`).

## Estado y flujo de trabajo

Fases completadas: 1 (scaffolding), 2 (bot mínimo + efectivo), 3 (extractor),
4 (flujo de foto), 5 (`/resumen`, `/borrar`), 6 (API REST + JWT). Pendientes:
7 (dashboard Vue 3 + Vite + Pinia + Tailwind v4 en `web/`, consume `/api`),
8 (deploy: Render + Vercel + set-webhook).

Un commit por fase. **Los commits los hace Andy**: nunca ejecutar
`git commit`; solo redactar el mensaje sugerido (en español, sin tildes).
