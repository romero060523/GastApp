# GastApp

Gestor de gastos personales. Se envían capturas de comprobantes (Yape, Plin, BCP)
a un bot de Telegram; un LLM con visión extrae los datos y los registra en
PostgreSQL; un dashboard web (Vue 3) muestra resúmenes y permite editar.
Uso personal (un solo usuario), infraestructura en tiers gratuitos
(Render + Neon + Vercel).

## Estructura

- `server/` — Node.js (Express + grammY): bot de Telegram, extractor LLM y API REST.
- `web/` — Dashboard Vue 3 + Vite + Tailwind (Fase 7).

## Setup local (server)

```sh
cd server
pnpm install
cp .env.example .env   # completar valores
pnpm run migrate       # crea tablas y seed de categorías en Neon
pnpm run dev           # levanta en http://localhost:3000 (GET /health)
```

Package manager: **pnpm**.
