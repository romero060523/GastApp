CREATE TABLE categorias (
  id     SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  emoji  TEXT NOT NULL DEFAULT '📦'
);

CREATE TABLE gastos (
  id               SERIAL PRIMARY KEY,
  monto            NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  moneda           TEXT NOT NULL DEFAULT 'PEN' CHECK (moneda IN ('PEN','USD')),
  medio            TEXT NOT NULL CHECK (medio IN ('yape','plin','bcp','efectivo')),
  destinatario     TEXT,
  nro_operacion    TEXT,
  fecha_operacion  TIMESTAMPTZ NOT NULL,
  categoria_id     INT REFERENCES categorias(id) ON DELETE SET NULL,
  nota             TEXT,
  telegram_file_id TEXT,
  confianza        TEXT CHECK (confianza IN ('alta','media','baja')),
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (medio, nro_operacion)
);

CREATE INDEX idx_gastos_fecha ON gastos (fecha_operacion);
CREATE INDEX idx_gastos_categoria ON gastos (categoria_id);

INSERT INTO categorias (nombre, emoji) VALUES
  ('Comida','🍔'), ('Transporte','🚕'), ('Servicios','💡'), ('Hogar','🏠'),
  ('Salud','💊'), ('Entretenimiento','🎮'), ('Educación','📚'), ('Otros','📦');
