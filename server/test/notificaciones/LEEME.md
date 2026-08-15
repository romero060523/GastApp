# Fixtures de los parsers de notificaciones

Dos juegos versionados, los dos los corre `pnpm run test-parsers`:

- **`ejemplos.json`** — notificaciones de Android.
- **`correos-ejemplos.json`** — correos. `"esperado": null` cubre a la vez el ruido, los
  traspasos entre cuentas propias y lo que no se reconoce: lo que se prueba es que **no
  se registre nada**; el porqué lo explica `clasificarCorreo()`.

Los dos pasan por el mismo `parsearNotificacion()`, porque el despacho por fuente es
parte de lo que se prueba.

Los casos con el prefijo **`REAL`** son cuerpos verdaderos capturados el 14 ago 2026, con
su espaciado exacto y solo los nombres de terceros cambiados. **Son los que mandan**: si
un cambio los rompe, el cambio está mal. Su estructura literal es el test — por ejemplo
`S/ 1359.90` (miles sin coma, como los escribe el BCP) existe porque esa forma rompía el
parseo de montos y lo devolvía como `135`.

`reales.json` está **gitignoreado**: es el volcado del celular y trae nombres de
contactos. Se genera con:

```
pnpm run ver-notificaciones --json --limit 200 > test/notificaciones/reales.json
```

`pnpm run test-parsers` corre ambos si existen. Formato de cada entrada:

```json
{
  "nombre": "yape-enviado",
  "noti": { "paquete": "...", "titulo": "...", "texto": "..." },
  "esperado": { "medio": "yape", "direccion": "enviado", "monto": 25, "...": "..." }
}
```

`"esperado": null` significa "este parser NO debe registrar nada" (ruido, banco no
soportado, promoción). Los campos ausentes en `esperado` no se comparan.
