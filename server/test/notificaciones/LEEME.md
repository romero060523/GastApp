# Fixtures de los parsers de notificaciones

`ejemplos.json` se versiona: son textos **inventados** (nombres y montos falsos) que
fijan el comportamiento esperado de los parsers.

> ⚠️ **Los textos de `ejemplos.json` son provisionales.** Se escribieron antes de tener
> una sola notificación real capturada, adivinando cómo redactan Yape, Plin y BCP. En
> cuanto lleguen notificaciones de verdad hay que corregirlos contra la salida de
> `pnpm run ver-notificaciones` — y ahí recién los parsers valen algo.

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
