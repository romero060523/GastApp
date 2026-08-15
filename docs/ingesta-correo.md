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
2. Rellenar `CONFIG`: `URL_SERVER` (el de Render, sin barra final) y `API_KEY`
   (el mismo valor que `INGESTA_API_KEY`).
3. Ejecutar **`diagnostico()`** una vez. Pide permisos de Gmail y escribe en el log qué
   correos matchean y **su texto plano exacto**, sin enviar nada. Ese texto es el que
   recibirá el server, así que es también el material para escribir los parsers.
4. Ejecutar **`instalarDisparador()`** una vez: crea el trigger cada 10 minutos.

`reiniciarMarca()` borra la marca de "último correo procesado" para re-enviar un rango.

Detalles que importan:

- Se recorren **mensajes, no hilos**: Gmail agrupa por asunto y todas las constancias de
  Plin comparten asunto, así que caen en el mismo hilo. Procesando por hilo solo entraría
  el primer pago de la serie.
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
GET  /api/ingesta/resumen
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

> **Estado actual: los parsers de correo están sin escribir** (`PARSERS_CORREO` vacío).
> Faltan los cuerpos en texto plano reales, que salen de `diagnostico()`. Hasta entonces
> los correos quedan en `error` con su texto crudo guardado — que es exactamente el
> material que hace falta — y se recuperan con `reprocesar`.

Validación:

```
pnpm run test-parsers
```

Compara `server/test/notificaciones/ejemplos.json` contra lo esperado y falla con exit 1.
Los casos marcados `REAL` salen de pagos verdaderos; el resto son sintéticos. Ver
`server/test/notificaciones/LEEME.md`.

## 7. Puesta en marcha

1. **Desplegar.** Sin esto no llega nada: el Apps Script POSTearía contra un 404.
2. Instalar el Apps Script (§4) y correr `diagnostico()`.
3. Escribir los parsers de correo con esos textos y sumarlos a `ejemplos.json`.
4. Dejarlo en `INGESTA_MODO=sombra` unos días y revisar:

   ```
   pnpm run ver-notificaciones
   pnpm run ver-notificaciones --json --limit 200 > test/notificaciones/reales.json
   pnpm run test-parsers
   ```

5. Cuando las sombras cuadren con lo que pagaste, `INGESTA_MODO=registrar` en Render.

## 8. Cosas a vigilar

- **Traspasos entre tus propias cuentas.** Un yapeo del BCP a tu cuenta de Interbank sale
  como un pago normal (`Enviado a: Andy Jheremy Romero P.`) pero no es un gasto. Hay que
  descartarlo por nombre del beneficiario.
- **Gasto duplicado captura ↔ correo.** Si mandas la captura de un pago que además llegó
  por correo, entran dos gastos. Aquí sí hay red: todos los correos traen número de
  operación, así que el `UNIQUE (medio, nro_operacion)` los caza — siempre que el
  comprobante escaneado haya dejado el mismo número.
- **La notificación de Android quedó desactivada de hecho.** Si algún día se activa el
  sensor de MacroDroid en paralelo, Plin entraría por dos vías y sí duplicaría.
