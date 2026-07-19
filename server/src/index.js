import express from 'express';
import { config } from './config.js';

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Fase 2: webhook del bot en POST /webhook/:secret
// Fase 6: API REST bajo /api

app.listen(config.puerto, () => {
  console.log(`GastApp server escuchando en http://localhost:${config.puerto}`);
});
