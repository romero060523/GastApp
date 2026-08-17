# Ingesta automática de pagos

El objetivo es dejar de mandar capturas al bot: cuando pagas, el server se entera solo,
registra el gasto y el bot pasa de ser la puerta de entrada a ser el **aviso** ("detecté
un pago y lo registré"), con botones para corregir la categoría o deshacer.

El pipeline arranca en **modo sombra**: parsea y anota qué *habría* registrado, sin tocar
`gastos`. Recién cuando los datos cuadren se pasa a `registrar`.

## 1. Qué deja rastro y qué no (medido, no supuesto)

Se probó con pagos reales el 14 de agosto de 2026:

| Pago | Notificación Android | Correo |
|---|---|---|
| Plin enviado | ✅ `Plineaste S/ 2.00 a Diego H Alarcon V` | ✅ Constancia de Pago Plin (Interbank) |
| Yape enviado **> S/ 10** | ❌ | ✅ ¡Acabas de yapear exitosamente! |
| Yape enviado **≤ S/ 10** | ❌ | ❌ **sin rastro** |
| Yape recibido | ✅ (no es gasto) | — |
| BCP yapeo a celular | ❌ | ✅ |
| BCP pago de servicios | ❌ | ✅ |
| **BCP consumo con tarjeta** | ❌ | ✅ `Realizaste un consumo de S/ 5.63 … en TUPAYBONOXS` |

El consumo con tarjeta de débito **sí llega por correo y sin monto mínimo** (ese
S/ 5.63 lo demuestra). El umbral de S/ 10 es solo de Yape, se configura en la app, y sus
opciones son **10 / 50 / 100 / 500**: ya está en el mínimo, así que ese hueco es
**irreducible**. Los yapeos de S/ 10 o menos se registran a mano (captura o texto al
bot) y no hay nada que afinar ahí.

De ahí salen las dos decisiones de diseño:

- **La fuente principal es el correo.** Es la única que cubre Yape y BCP.
- **No se usan las dos a la vez.** Plin sale por ambas vías con textos distintos, así
  que la huella no lo detectaría como repetido y el mismo pago entraría dos veces. El
  correo cubre todo lo que cubre la notificación, así que la notificación no aporta
  nada; se deja soportada en el modelo para no atarnos a un solo canal.
- **Los yapeos de S/ 10 o menos siguen siendo manuales**: para esos se manda la captura
  al bot o se escribe el gasto, como hasta ahora.

## 2. Variables de entorno

En `server/.env` (local) y en Render (producción):

```
INGESTA_API_KEY=           # string aleatorio largo, p. ej. `openssl rand -hex 32`
INGESTA_MODO=sombra        # sombra | registrar
INGESTA_LLM_FALLBACK=0     # 1 = preguntarle a Gemini cuando ningun parser reconoce
INGESTA_LLM_MODELO=        # opcional, default gemini-3.1-flash-lite
```

`INGESTA_API_KEY` es obligatoria: el server no arranca sin ella.

El fallback LLM está **apagado** por defecto y tiene tope de 10 llamadas por día: la
cuota del tier free de Gemini (~20 req/día) la necesita el extractor de comprobantes.

## 3. Migraciones

```
cd server
pnpm run migrate
```

- `005_ingesta.sql` — tabla `notificaciones` y `gastos.origen`.
- `006_ingesta_sombra.sql` — estado `sombra` e índice por estado.
- `007_ingesta_correo.sql` — `paquete` → `remitente` y columna `fuente`.

## 4. El puente Gmail → server

`integraciones/gmail-apps-script.gs` es un Google Apps Script que corre **dentro de tu
Gmail**, no en el server. Cada 10 minutos busca los correos de pago y los POSTea.

Se eligió sobre consultar Gmail desde el server porque no hay que guardar un refresh
token de OAuth en ningún lado (el script ya corre como tú), y porque Render free duerme
y **no puede despertarse solo**: si el server tuviera que ir a buscar los correos haría
falta además un cron externo. Aquí el POST es el que lo despierta.

Instalación:

1. [script.google.com](https://script.google.com) → Nuevo proyecto → pegar el archivo.
2. Ejecutar **`diagnostico()`**: en la barra de arriba hay un desplegable con las
   funciones del archivo — se elige `diagnostico` y se pulsa **Ejecutar**. No hace falta
   haber rellenado `CONFIG` todavía: esta función solo lee Gmail y escribe en el
   **Registro de ejecución**, no envía nada.

   La primera vez Google pide permisos y avisa que la app "no está verificada" (es
   normal, es tu propio script): *Configuración avanzada → Ir a (nombre del proyecto)
   → Permitir*.

   El log trae el **texto plano exacto** de cada correo, que es lo que recibirá el
   server y por tanto el material para escribir los parsers. Se controla con
   `DIAS_DIAGNOSTICO` y `MAX_CHARS_DIAGNOSTICO`.
3. Rellenar `CONFIG`: `URL_SERVER` (el de Render, sin barra final) y `API_KEY`
   (el mismo valor que `INGESTA_API_KEY`).
4. Ejecutar **`instalarDisparador()`** igual que antes: crea el trigger cada 10 minutos.
   Desde ahí corre solo `enviarCorreosNuevos()`, que es la única que envía.

`reiniciarMarca()` borra la marca de "último correo procesado" para re-enviar un rango.

La consulta (`CONFIG.CONSULTA`) filtra por **remitente**, no por asunto, y va
deliberadamente ancha: `from:(yape OR interbank OR bcp)`. Remitentes confirmados:
*YAPE Notificaciones*, *Interbank Servicio al Cliente*, *BCP Notificaciones*.

No se filtra por asunto porque el asunto no distingue nada. El de Yape es
"Por tu seguridad, te notificaremos por cada yapeo que realices" — genérico e idéntico
en todos los pagos; el dato ("¡Acabas de yapear exitosamente!") está en el **cuerpo**.
Y el BCP usa "Constancia de …" también para cosas que no son pagos
("Constancia de Configuración de Tarjeta"). Los dos errores tampoco cuestan igual: un
falso negativo pierde un gasto para siempre, un falso positivo solo queda en `error`
sin tocar nada. **El filtro de verdad son los parsers, no la consulta.**

Los correos llegan a la pestaña **Notificaciones** de Gmail, pero eso no afecta:
`GmailApp.search` busca en todo el correo, no solo en la bandeja, así que no hace falta
poner `category:updates`.

Detalles que importan:

- Se recorren **mensajes, no hilos**. Confirmado: el asunto de Yape y el de Interbank
  ("Constancia de Pago Plin") son idénticos en cada pago, así que Gmail mete **todos**
  los yapeos en un mismo hilo. Procesando por hilo solo entraría el primer pago de la
  serie y nunca más. Por lo mismo un hilo puede traer cientos de mensajes, y el corte
  por fecha es lo que evita reenviarlos.
- La marca de avance solo sube con lo que el server confirmó recibir: si falla la red,
  ese correo se reintenta en la siguiente corrida.
- `after:` de Gmail va en segundos y redondea hacia abajo, así que reenvía alguno ya
  procesado. No importa: el server responde `{"estado":"repetida"}`.

## 5. El endpoint

```
POST /api/ingesta/notificacion
Header: X-API-Key: <INGESTA_API_KEY>
Body:   { "fuente": "correo"|"notificacion", "remitente": "...", "titulo": "...",
          "texto": "...", "postedEn": "<ISO 8601 o epoch ms>" }
→ 202 { "estado": "guardada", "id": 1 }  |  202 { "estado": "repetida" }
```

Va **fuera** del JWT (ni el Apps Script ni el celular pueden hacer login ni renovar un
token de 24 h) y con rate limit propio de 60/min. Responde el 202 **antes** de parsear.

`postedEn` es **obligatorio a propósito**: la huella de deduplicación se calcula con él.
Si el server lo inventara con `now()`, cada reenvío entraría como aviso nuevo.

Con el Bearer JWT del dashboard:

```
GET  /api/ingesta?estado=&limit=50     # sin_parsear|sombra|ignorada|registrada|error
GET  /api/ingesta/resumen              # {modo, items}: el modo es el del proceso vivo
POST /api/ingesta/:id/reprocesar       # vuelve a correr los parsers sobre uno guardado
POST /api/ingesta/:id/ignorar
```

`reprocesar` es la salida para los que quedaron en `error`: tras corregir un regex no
hace falta que el correo se reenvíe — no podría, la huella lo rechazaría.

## 6. Los parsers

En `server/src/ingesta/parsers/`. El despacho es **por fuente**, porque las dos redactan
distinto:

- **Notificación**: prosa corta (`Plineaste S/ 2.00 a Diego H Alarcon V`). Regex de prosa.
- **Correo**: tabla de `etiqueta: valor` (`Nombre del Beneficiario → Diego Ala*`,
  `Monto total → S/ 120.00`). Hay que extraer por etiqueta: en el comprobante de servicios
  conviven cuatro montos (total, importe, cargo fijo, mora) y agarrar "el primer S/" da
  el valor equivocado.

En todos, el `medio` lo decide la **marca emisora**, nunca el destinatario. Los datos
reales lo confirman de la peor manera posible: la constancia de Plin de Interbank trae
`Destino: Yape`, y el correo del BCP trae `Destino: Interbank`. Deducir el medio de ese
campo daría mal los dos.

### Clasificación previa (`parsers/correo/clasificacion.js`)

El BCP manda por el **mismo remitente** comprobantes de pago, traspasos entre cuentas
propias, avisos de configuración y estados de cuenta. Antes de sacarle datos a un correo
hay que decidir qué es, o un "Constancia de no adeudo" con un monto adentro entraría
como gasto. `clasificarCorreo()` devuelve `{medio, tipo, esGasto}`, o `null` si no
reconoce nada (queda para revisar a mano, que es mejor que adivinar).

Tres cosas que los correos reales enseñaron y están fijadas en los tests:

- **El asunto miente.** `Constancia de recepción de Yapeo a celular` es un yapeo
  **enviado**: el "recepción" se refiere a la constancia, no al dinero. El cuerpo manda.
- **Los traspasos propios se auto-etiquetan**: `Constancia de Transferencia Entre mis
  Cuentas` y `Realizaste un retiro de tu wardadito` (sí, el BCP lo escribe así). Se
  descartan **antes** de mirar los marcadores de gasto, porque también dicen
  "Realizaste una transferencia".
- **`monto de yapeo` no sirve como marcador** aunque sea una etiqueta del comprobante:
  aparece igual en `Cambios en monto de yapeo alto`, que no es un pago. El marcador
  bueno es `acabas de yapear`.

### Extracción de campos (`parsers/correo/campos.js`)

Los tres bancos convierten su HTML a texto plano de forma distinta, así que hay tres
estrategias y no una:

| Banco | Estructura | Extractor |
|---|---|---|
| BCP | `Etiqueta *valor*` en la misma línea | `campoAsteriscos` |
| Interbank / Plin | etiqueta y valor en **líneas separadas** | `campoLineaSiguiente` |
| Yape | **todo en un renglón**: `Etiqueta valor Etiqueta valor…` | `campoEntreEtiquetas` |

Nunca se toma "el primer S/ del correo": se pide el campo por su nombre. El comprobante
de servicios trae cuatro montos (total, importe, cargo fijo, mora) y el de una
transferencia trae el monto y el tipo de cambio.

Dos anclajes que parecen manías y no lo son:

- `campoAsteriscos` cierra en `*` seguido de espacio o fin de línea, porque los valores
  enmascarados llevan asteriscos dentro (`*************4022*`).
- `campoEntreEtiquetas` va anclado a la línea. La última etiqueta de Yape
  (`Nº de operación`) no tiene ninguna otra detrás, así que sin el ancla el valor se
  comería todo el pie legal del correo.

**Resultado sobre datos de producción** (18 correos reales, agosto 2026): 10 movimientos
reconocidos, 8 descartados a propósito, **0 sin parser**.

Validación:

```
pnpm run test-parsers
```

Corre dos juegos: `ejemplos.json` (parseo completo de notificaciones) y
`correos-clasificacion.json` (qué es cada correo). Falla con exit 1. Los casos marcados
`REAL` salen de correos y pagos verdaderos; el resto son sintéticos. Ver
`server/test/notificaciones/LEEME.md`.

## 7. Puesta en marcha

1. **Desplegar.** Sin esto no llega nada: el Apps Script POSTearía contra un 404.
2. Instalar el Apps Script (§4) y correr `diagnostico()`.
3. Los correos que llegaron antes de tener parsers quedan en `error`. No hace falta
   reenviarlos (la huella los rechazaría): se recuperan con
   `POST /api/ingesta/:id/reprocesar`.
4. Dejarlo en `INGESTA_MODO=sombra` unos días y revisar:

   ```
   pnpm run ver-notificaciones
   pnpm run ver-notificaciones --json --limit 200 > test/notificaciones/reales.json
   pnpm run test-parsers
   ```

5. Cuando las sombras cuadren con lo que pagaste, `INGESTA_MODO=registrar` en Render.

   **Confirma que el cambio tomó efecto**, no lo des por hecho: `GET /api/ingesta/resumen`
   devuelve el `modo` con el que está corriendo el proceso, y el server lo imprime al
   arrancar (`Ingesta: modo REGISTRAR`). Si ahí sigue diciendo sombra, el problema está
   en la variable —nombre mal escrito, o el deploy no llegó a levantar— y no en los
   parsers: en sombra todo lo demás funciona igual (el correo llega y se parsea bien),
   solo que no se crea el gasto ni avisa el bot. Las notificaciones que quedaron en
   `sombra` **no se convierten solas** al cambiar el modo: hay que pasarles
   `reprocesar`.

## 8. Cosas a vigilar

- **Traspasos entre tus propias cuentas.** Los del BCP se descartan solos porque el
  asunto los nombra (`Transferencia Entre mis Cuentas`), pero **un yapeo a tu propia
  cuenta no**: llega como pago normal y solo se distingue por el beneficiario
  (`Enviado a: Andy Jheremy Romero P.`). Falta el descarte por nombre.
- **Gasto duplicado captura ↔ correo: resuelto y comprobado.** Todos los correos traen
  número de operación, así que el `UNIQUE (medio, nro_operacion)` los caza. Verificado
  con un caso real: el pago a TECSUP (op. 04609116) ya estaba registrado por foto y,
  al llegar su correo, la notificación quedó `ignorada` apuntando a ese gasto en vez de
  duplicarlo.
- **No deduplicar por monto + ventana de tiempo.** Tentador, pero los datos reales lo
  desmienten: hay tres consumos de S/ 5.63 en el mismo comercio con minutos de
  diferencia y números de operación distintos. Son tres gastos, no uno.
- **La notificación de Android quedó desactivada de hecho.** Si algún día se activa el
  sensor de MacroDroid en paralelo, Plin entraría por dos vías y sí duplicaría.
