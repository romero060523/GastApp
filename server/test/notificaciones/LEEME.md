# Fixtures de los parsers de notificaciones

Dos juegos versionados, los dos los corre `pnpm run test-parsers`:

- **`ejemplos.json`** — parseo completo de las notificaciones de Android.
- **`correos-clasificacion.json`** — qué **es** cada correo (gasto, traspaso propio,
  ruido) antes de sacarle datos.

Los casos con el prefijo **`REAL`** salen de pagos y correos verdaderos (14 ago 2026) y
son los que mandan: si un cambio los rompe, el cambio está mal. Los demás son sintéticos
y hay que confirmarlos contra datos reales cuando aparezcan.

> ⚠️ Falta la **extracción de campos** de los correos (monto, beneficiario, nº de
> operación). Depende del texto plano exacto, que sale de `diagnostico()` en
> `integraciones/gmail-apps-script.gs`.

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
