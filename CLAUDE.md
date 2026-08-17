# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

GastApp: gestor de gastos personales de **un solo usuario**. Se envían capturas de
comprobantes de pago peruanos (Yape, Plin, BCP) a un bot de Telegram; un LLM con
visión extrae los datos y los registra en PostgreSQL (Neon); un dashboard Vue 3
en `web/` muestra resúmenes y permite editar. Infraestructura 100% en tiers gratuitos
(Render + Neon + Vercel). Idioma del producto y del código (comentarios,
identificadores, mensajes): **español**.

## Comandos

Package manager: **pnpm** (nunca npm; Render usa `pnpm install --frozen-lockfile`).
Los comandos del server se corren desde `server/`:

- `pnpm run dev` — server con `--watch`. En dev el bot entra en long polling
  (borra el webhook); en producción (`NODE_ENV=production`) solo webhook.
- `pnpm run migrate` — aplica los `.sql` pendientes de `migrations/` (tabla `_migrations`).
- `pnpm run test-extractor [--provider gemini|anthropic]` — corre el extractor
  sobre `server/test/comprobantes/` e imprime el JSON de cada captura. Es LA
  validación del extractor: hay que verificar los valores contra las imágenes
  (las capturas se pueden abrir con el tool Read), no solo que el script no falle.
- `pnpm run test-parsers` — corre los parsers de notificaciones sobre
  `server/test/notificaciones/`. Es LA validación de los parsers: `ejemplos.json`
  (versionado, textos inventados) se compara contra lo esperado y falla con exit 1;
  `reales.json` (gitignoreado, volcado del celular) es exploratorio e imprime el
  % de cobertura. No toca red ni base, así que corre sin `.env`.
- `pnpm run ver-notificaciones [--limit N] [--estado X] [--json]` — vuelca lo que
  el sensor capturó. Standalone como `migrate`: solo necesita `DATABASE_URL`, sin
  el resto del config (en local los secretos suelen estar vacíos, viven en Render).
- `pnpm run set-webhook` — registra el webhook en Telegram (tras cada deploy).

No hay linter ni framework de tests: la validación es `test-extractor`,
`test-parsers` y pruebas manuales por Telegram.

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

### Dashboard web (`web/`)

Los comandos del front se corren desde `web/`:

- `pnpm install` — la primera vez. pnpm 11 exige aprobar los build scripts
  nativos (`esbuild`, `@tailwindcss/oxide`, `vue-demi`) en el mapa `allowBuilds:`
  de `web/pnpm-workspace.yaml`; sin eso `pnpm build`/`dev` fallan con
  `ERR_PNPM_IGNORED_BUILDS`.
- `pnpm run dev` — Vite en http://localhost:5173. Proxea `/api` a
  `http://localhost:3000`, así que hay que tener el server corriendo en paralelo.
- `pnpm run build` — build de producción a `web/dist/`. **Es LA validación** del
  front: no hay linter ni tests; se verifica que compile + prueba visual en el
  navegador. `pnpm run preview` sirve ese `dist/`.

En producción se usa `VITE_API_URL` (ver `web/.env.example`) apuntando al server
en Render, incluyendo el `/api`.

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
  actual en Lima, agregado en SQL; incluye la línea de presupuesto), `/borrar`
  (último gasto con confirmación `del:si/del:no`) y `/presupuesto` (`/presupuesto
  1500` fija el mes actual, sin argumento muestra el vigente y cuánto queda).
  Todos los textos del bot viven en `mensajes.js`; `msjGasto()`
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
  `resumen` (`?mes=YYYY-MM`, todo agregado en SQL; devuelve también `presupuesto`),
  `presupuesto` (GET detalle del mes, PUT upsert del override, DELETE),
  `deudas` (CRUD de deudas + subrecurso `/:id/abonos` para pagos parciales;
  saldo/estado derivados, valida que el abono no exceda el saldo), `imagen`
  (proxy `getFile` + stream, sin exponer el token) e `ingesta` (notificaciones
  del celular). **Todo handler async va envuelto en `ah()`**
  (`asyncHandler.js`): Express 4 no reenvía el rechazo de un async al middleware
  de error y la request quedaría colgada.

`db/` usa `pg` con SQL plano parametrizado (`$1`) — **sin ORM** y sin
interpolar strings. `monto NUMERIC` llega de pg como string: `Number()` solo
para mostrar; agregaciones en SQL. Zona horaria de referencia: America/Lima
(sin DST, offset fijo -05:00).

La tabla `presupuestos` (`mes TEXT 'YYYY-MM'` PK, `monto`) guarda el presupuesto
mensual con **un override por mes**. El monto **efectivo** de un mes es el del
override más reciente *en o antes* de ese mes (`WHERE mes <= $1 ORDER BY mes DESC
LIMIT 1`), así el presupuesto "se pega" a los meses siguientes sin re-ingresarlo,
y un cambio en un mes futuro solo aplica de ahí en adelante. Lo leen tanto el bot
(`/presupuesto`, `/resumen`) como la API (`/api/presupuesto`, `resumen`), por eso
quedan sincronizados. `queries/presupuestos.js` centraliza esa lógica.

Las tablas `deudas` (`tipo` por_cobrar/por_pagar, `contraparte`, `monto`,
`fecha_vencimiento` opcional) y `abonos` (pagos parciales, `ON DELETE CASCADE`)
son un **ledger aparte de gastos**: prestar/pagar no es un gasto, así que no
tocan el resumen ni el presupuesto. El **saldo** (`monto − Σ abonos`), el
**estado** (pendiente/pagada) y **vencida** se derivan en SQL/JS, no se guardan
(`queries/deudas.js`). Las fechas son `DATE` (a nivel de día, default Lima) y se
devuelven como `'YYYY-MM-DD'` con `to_char` para no arrastrar zona horaria.
Cada abono guarda un `medio` opcional (mismo enum que `gastos.medio`), y el
listado admite búsqueda por contraparte (`?q=`).

La **ingesta automática** (`POST /api/ingesta/notificacion`) detecta pagos sin que
haya que mandar capturas. La **fuente es el correo**, y eso no fue una preferencia
sino una medición (14 ago 2026): Yape **no notifica los pagos enviados**, solo los
recibidos; el BCP tampoco notifica; únicamente Plin notifica al enviar. Lo que sí
llega siempre es el correo — Yape (solo si el monto pasa de S/ 10), la constancia
Plin de Interbank y los comprobantes BCP. Como el correo cubre todo lo que cubre la
notificación, usar ambas duplicaría los pagos de Plin con textos distintos que la
huella no puede emparejar: **fuente única, el correo**. `fuente` (`correo` |
`notificacion`) queda en el modelo para no atarnos a un solo canal.
**Los yapeos de S/ 10 o menos no dejan rastro en ningún lado** y siguen siendo
manuales (captura o texto al bot); por eso `foto.js` y `texto.js` no se tocan.

El puente es `integraciones/gmail-apps-script.gs`, un Apps Script que corre **dentro
del Gmail de Andy** y POSTea cada 10 min. Se eligió sobre consultar Gmail desde el
server porque evita guardar un refresh token de OAuth y porque Render free duerme y
no puede despertarse solo: aquí el POST es lo que lo despierta. Su `diagnostico()`
imprime el texto plano exacto de cada correo — es LA herramienta para escribir los
parsers.

Es la única ruta que **no** usa el JWT (ni el Apps Script ni el celular pueden hacer
login): entra por `X-API-Key` (`INGESTA_API_KEY`), montada antes de `requiereAuth`
en `router.js`, con rate limit propio. Guarda el texto **crudo** en
`notificaciones` — log de auditoría, materia prima para los parsers e idempotencia
vía `huella` UNIQUE (`sha256(fuente|remitente|titulo|texto|minuto(posted_en))`).
`postedEn` es obligatorio: si el server lo pusiera con `now()`, cada reenvío sería
un aviso nuevo. `remitente` guarda la dirección de correo o el package name de
Android según la fuente.
`gastos.origen` (`foto` | `texto` | `notificacion`) dice de dónde salió cada gasto.
Puesta en marcha y qué medir: `docs/ingesta-correo.md`.

- **`ingesta/`** — lo que convierte ese texto crudo en un gasto. `parsers/index.js`
  despacha **por fuente**: la notificación es prosa (`Plineaste S/ 2.00 a Diego H
  Alarcon V`) y el correo es una tabla de etiquetas.
  En `parsers/correo/` hay dos pasos. Primero `clasificacion.js` decide **qué es**
  el correo, porque el BCP manda comprobantes, traspasos entre cuentas propias,
  configuraciones y encuestas por el mismo remitente. Después `campos.js` extrae, y
  hay **tres estrategias porque cada banco convierte su HTML distinto**: BCP
  `Etiqueta *valor*` en la misma línea, Interbank etiqueta y valor en líneas
  separadas, Yape todo en un renglón. Nunca se toma "el primer S/": se pide el campo
  por nombre, que el comprobante de servicios trae cuatro montos (total, importe,
  cargo fijo, mora).
  El `medio` lo decide la **marca emisora**, nunca el destinatario — los datos
  reales lo confirman de la peor manera: la constancia Plin de Interbank trae
  `Destino: Yape` y el correo del BCP trae `Destino: Interbank`.
  `fallbackLlm.js` pregunta a Gemini sobre texto plano cuando ningún regex reconoce,
  apagado por defecto y con tope diario: esa cuota la necesita el extractor.
  `procesar.js` orquesta (parsear → ingreso se ignora → categoría → sombra o
  registrar → aviso del bot) y **nunca lanza**: lo llama un fire-and-forget desde la
  ruta, así que un throw suelto sería un unhandledRejection. El aviso va al final y
  con su propio `catch`: si Telegram falla, el gasto ya quedó guardado y no se
  revierte.

`INGESTA_MODO` (`sombra` | `registrar`) es el interruptor entre solo observar y
crear el gasto de verdad. En Render **no basta con cambiar la variable**: las env
vars se inyectan al *crear* un deploy, así que un "Restart service" relanza el
contenedor con la config del deploy viejo y el modo no cambia (comprobado el 17 ago
2026: el server reinició a las 09:00 y siguió mandando la notificación #42 a
`sombra`). Hace falta un deploy nuevo. Por eso el modo se anuncia al arrancar
(`Ingesta: modo REGISTRAR`) y `GET /api/ingesta/resumen` lo devuelve: en `sombra`
todo lo demás funciona igual —el correo llega y se parsea bien— y sin eso no hay
forma de saber con qué valor quedó el proceso. En `sombra` el aviso termina en estado `sombra` con el
gasto simulado en `detalle` — distinto de `ignorada`, que se descartó a propósito.
`POST /api/ingesta/:id/reprocesar` vuelve a correr los parsers sobre uno ya
guardado: tras corregir un regex el correo no se puede reenviar, la huella lo
rechazaría como repetido.

`error` está reservado para lo que hay que **mirar** (un formato nuevo). Un traspaso
propio o una publicidad del banco se reconocieron bien y se tiraron a propósito:
esos van a `ignorada` con su motivo, o el estado dejaría de servir para detectar
problemas reales. `motivoDescarte()` es lo que los separa, y se consulta **antes**
del fallback LLM para no gastar cuota confirmando algo ya decidido.

Tres trampas de deduplicación, todas con evidencia real:
- El `UNIQUE (medio, nro_operacion)` **sí** cubre el caso captura ↔ correo: todos los
  correos traen número de operación. Comprobado con el pago a TECSUP (op. 04609116),
  que ya estaba por foto y su correo quedó `ignorada` en vez de duplicarse.
- Pero solo cuando **ambos lados coinciden en `medio`**. Un pago hecho por Yape con la
  tarjeta BCP detrás llega dos veces con identidades distintas: la captura entra como
  `yape` con el nro. de operación de Yape, y el correo del banco como `bcp` con el suyo
  ("Realizaste un consumo … con tu Tarjeta de Débito BCP"). El UNIQUE no los cruza. Los
  tres consumos de S/ 5.63 en TUPAYBONOXS del 14 ago están así: registrados como `yape`
  por foto (gastos #58–60) y con su correo BCP a la misma hora en `notificaciones`.
  Por eso esas notificaciones viejas **no se reprocesan**.
- **No deduplicar por monto + ventana de tiempo**: hay tres consumos reales de
  S/ 5.63 en el mismo comercio con minutos de diferencia. Son tres gastos.

Pendiente conocido: un **yapeo a tu propia cuenta** (del BCP a tu Interbank) llega
igual que un pago normal y no se auto-etiqueta como los traspasos del BCP; solo lo
delata el nombre del beneficiario.

`bot/avisos.js` es el único sitio donde el bot habla sin que haya un update, así
que usa `bot.api.sendMessage` en vez de `ctx` (no necesita `bot.init()`: eso solo
llena `botInfo`). El botón Deshacer reusa el callback `del:si:<id>` de `/borrar`.
Ojo al armarlo: `tecladoCategorias()` cierra fila cada 2 botones, así que con un
número par de categorías ya dejó una fila abierta y un `row()` extra dejaría una
fila vacía que Telegram rechaza.

## Dashboard web (`web/`)

SPA Vue 3 (Composition API, `<script setup>`) + Vite + Pinia + vue-router +
Tailwind v4. Consume la API bajo `/api`. Todo en español. En `src/`:

- **`lib/`** — `api.js`: wrapper de `fetch` (no axios) con base URL
  (`VITE_API_URL` o `/api`), Bearer, 401 → logout, y la forma `{ error }` del
  server normalizada en un `ApiError` (`raw()` devuelve la Response cruda para el
  blob del proxy de imagen). `formato.js`: moneda `S/`, fechas en Lima, ida/vuelta
  con `datetime-local`. `paleta.js`: paleta categórica validada (accesibilidad
  CVD) del donut + acentos de marca de los medios.
- **`stores/`** — `auth` (token JWT en localStorage + guard de ruta), `tema`
  (claro/oscuro por clase `.dark`, persistido), `categorias` (cache + CRUD,
  compartido por el filtro de Gastos y la vista Categorías).
- **`assets/css/estilos.css`** — tokens del design system (hecho en **Stitch**,
  MCP) portados a Tailwind v4 con `@theme`; los colores semánticos usan `var()`
  para responder al tema (paletas claro/oscuro en `:root` y `.dark`).
- **`views/`** — `Login` (password → JWT), `Resumen` (KPIs + gráficos + medios +
  tarjeta de **presupuesto** con barra de progreso y modal fijar/editar/quitar),
  `Gastos` (tabla desktop / cards móvil, filtros con debounce, paginación,
  modales editar/imagen/borrar), `Deudas` (tarjetas te-deben/debes que además
  eligen la dirección, lista con saldo + barra de abonos, modales
  crear-editar/detalle-con-abonos/borrar), `Categorias` (CRUD). `AppLayout`
  envuelve las vistas protegidas (sidebar desktop / bottom-nav móvil).
- **`components/`** — `ui/` reutilizables (`Modal`, `Paginacion`), los de cada
  vista (`resumen/`, `gastos/`, `deudas/`, `categorias/`) y compartidos
  (`BadgeMedio`, `EmojiCategoria`).

Los **gráficos son SVG a mano** (sin librería): donut categórico con leyenda de
etiquetas directas, y barras de una serie que llenan su card vía `ResizeObserver`
(dibuja en píxeles reales para no distorsionar). Responsividad delicada: la card
del donut usa **container queries** (`@container`) para decidir donut arriba vs.
al lado según su propio ancho, no el del viewport.

La API **no permite crear gastos** desde el dashboard (entran solo por el bot),
por eso Gastos no tiene botón "Nuevo gasto"; y `GET /categorias` no trae conteo,
por eso Categorías no muestra "N gastos" y se apoya en el 409 del server al borrar.
**Excepción consciente**: las **deudas** sí se crean/editan desde el dashboard
(no nacen de un comprobante que escanear), es el único módulo con alta manual.

## Decisiones ya tomadas (no re-discutir)

- Bot por **webhook** en producción, nunca polling (Render free duerme;
  Telegram reintenta la entrega). Polling solo en dev.
- Las imágenes **no se almacenan**: se persiste `telegram_file_id` y se
  recupera on-demand. El `file_path` de `getFile` expira (~1 h): siempre
  re-llamar `getFile`, jamás guardar el path.
- No introducir ORM ni librerías grandes no acordadas.
- `config.js` valida el env al arrancar y sale con mensaje claro si falta algo
  (ver `server/.env.example`).
- Front sin librerías pesadas: `fetch` (no axios) y gráficos en **SVG a mano**
  (no Chart.js). Tailwind **v4** (config CSS-first con `@theme`, no v3 ni CDN).

## Estado y flujo de trabajo

Fases completadas: 1 (scaffolding), 2 (bot mínimo + efectivo), 3 (extractor),
4 (flujo de foto), 5 (`/resumen`, `/borrar`), 6 (API REST + JWT), 7 (dashboard
Vue 3 en `web/`: Login, Resumen, Gastos y Categorías, consume `/api`),
8 (presupuesto mensual: tabla `presupuestos`, `/presupuesto` en el bot,
`/api/presupuesto`, tarjeta de presupuesto en el dashboard),
9 (deploy: Render + Vercel + set-webhook),
10 (deudas y préstamos: tablas `deudas`/`abonos`, `/api/deudas`, vista Deudas
en el dashboard; ledger aparte, solo dashboard; incluye método de pago por
abono, búsqueda por contraparte y el detalle con avatar/chips/timeline según
los mockups de Stitch "Detalle Deuda").

Fase 11 (ingesta automática de pagos, **desde el correo**; ver
`docs/ingesta-correo.md`) **en producción desde el 17 ago 2026**: endpoint con API key,
`notificaciones`, `gastos.origen`, módulo `ingesta/`, aviso del bot y el Apps Script de
Gmail con su disparador cada 10 min, en `INGESTA_MODO=registrar`.

Arrancó apuntando a las notificaciones de Android y se **replanteó con datos
reales**: se midió que Yape no notifica los pagos enviados y el BCP tampoco, así
que la fuente pasó a ser el correo (§ ingesta automática, arriba). No repetir esa
discusión sin datos nuevos.

El Apps Script ya corre y el pipeline se validó contra **18 correos reales de
producción**: 10 movimientos reconocidos, 8 descartados a propósito, 0 sin parser.
Desde el **17 ago 2026 corre en `INGESTA_MODO=registrar`** y con el disparador del
Apps Script instalado, o sea **sin intervención**: correo de Plin de las 12:21 →
notificación #43 a los 5 min → gasto #72 (S/ 10.00, `origen: notificacion`, con la
fecha del correo y no la del proceso) → aviso del bot con su teclado de categorías; y
un "retiro de tu wardadito" de las 13:06 → `ignorada` solo, sin tocar gastos. Las 18 notificaciones del 14 ago siguen en `error` a
propósito: son de pagos ya registrados por captura y **no conviene reprocesarlas**
(ver la trampa del medio distinto, abajo).

Los `test/notificaciones/*.json` marcados `REAL` salen de pagos verdaderos;
el resto son sintéticos y hay que confirmarlos.

Pendientes de la fase 11, cada uno en su rama a partir de `feat/add-auto-ingest`:
descartar el yapeo a cuenta propia por nombre del beneficiario, categoría aprendida
por destinatario (`feat/add-learned-category`, migración 008) y vista Ingesta en el
dashboard (`feat/add-ingest-view`; los endpoints `reprocesar`/`ignorar` ya están).

**Cada fase o módulo va en su propia rama**, nunca directo en `main`, y se mergea
por PR (`feat/add-salary`, `feat/add-loan-debt`, `feat/add-auto-ingest`). Regla que
evita el conflicto típico: **una migración por rama**, numerada según el orden de
merge — dos ramas creando el mismo `00N_*.sql` a la vez es pelea segura.

Un commit por fase. **Los commits los hace Andy**: nunca ejecutar
`git commit`; solo redactar el mensaje sugerido (en español, sin tildes).
