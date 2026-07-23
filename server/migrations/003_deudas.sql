-- Deudas y préstamos: ledger independiente de gastos (prestar/pagar NO es gasto).
-- Dos direcciones: 'por_cobrar' (te deben) y 'por_pagar' (debes). El saldo y el
-- estado se DERIVAN de los abonos (saldo = monto - Σ abonos), no se guardan.
-- Fechas a nivel de día (DATE): las deudas son manuales, sin hora. Default en Lima.
CREATE TABLE deudas (
  id                SERIAL PRIMARY KEY,
  tipo              TEXT NOT NULL CHECK (tipo IN ('por_cobrar','por_pagar')),
  contraparte       TEXT NOT NULL,
  monto             NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  moneda            TEXT NOT NULL DEFAULT 'PEN' CHECK (moneda IN ('PEN','USD')),
  descripcion       TEXT,
  fecha             DATE NOT NULL DEFAULT (now() AT TIME ZONE 'America/Lima')::date,
  fecha_vencimiento DATE,
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Abonos (pagos parciales) de una deuda. Al borrar la deuda se borran sus abonos.
CREATE TABLE abonos (
  id        SERIAL PRIMARY KEY,
  deuda_id  INT NOT NULL REFERENCES deudas(id) ON DELETE CASCADE,
  monto     NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  fecha     DATE NOT NULL DEFAULT (now() AT TIME ZONE 'America/Lima')::date,
  nota      TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_abonos_deuda ON abonos (deuda_id);
CREATE INDEX idx_deudas_tipo ON deudas (tipo);
