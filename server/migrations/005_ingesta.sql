-- Ingesta automatica: las notificaciones del celular (Yape/Plin/BCP) llegan por
-- HTTP y se guardan CRUDAS siempre, se hayan podido parsear o no. Esta tabla es
-- a la vez log de auditoria, materia prima para escribir los parsers y el
-- mecanismo de idempotencia (el sensor reintenta, asi que reenvia repetido).
CREATE TABLE notificaciones (
  id        SERIAL PRIMARY KEY,
  paquete   TEXT NOT NULL,                 -- package name de Android
  titulo    TEXT,
  texto     TEXT NOT NULL,
  posted_en TIMESTAMPTZ NOT NULL,          -- cuando la emitio el celular
  -- sha256(paquete|titulo|texto|minuto(posted_en)), calculada en el server.
  -- El bucket de 1 min absorbe los re-envios de Android (re-postea la misma
  -- notificacion al actualizarla) a costa de colapsar dos pagos identicos
  -- dentro del mismo minuto: preferimos perder uno raro antes que duplicar.
  huella    TEXT NOT NULL UNIQUE,
  estado    TEXT NOT NULL DEFAULT 'sin_parsear'
            CHECK (estado IN ('sin_parsear','ignorada','registrada','error')),
  gasto_id  INT REFERENCES gastos(id) ON DELETE SET NULL,
  detalle   TEXT,                          -- motivo de ignorada/error, o el gasto simulado en modo sombra
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notificaciones_creado ON notificaciones (creado_en DESC);

-- De donde salio cada gasto. 'foto' = captura al bot, 'texto' = efectivo por
-- mensaje, 'notificacion' = detectado automaticamente.
ALTER TABLE gastos ADD COLUMN origen TEXT NOT NULL DEFAULT 'foto'
  CHECK (origen IN ('foto','texto','notificacion'));

-- Los gastos en efectivo previos entraron por el handler de texto, no por foto.
UPDATE gastos SET origen = 'texto' WHERE medio = 'efectivo';
