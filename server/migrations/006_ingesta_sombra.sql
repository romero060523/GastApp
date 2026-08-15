-- Modo sombra: la notificacion se parsea y se guarda el gasto que SE HABRIA
-- registrado, sin tocar la tabla gastos. Es el estado intermedio entre observar
-- (sin_parsear) y registrar de verdad, y hay que poder distinguirlo de 'ignorada':
-- una ignorada se descarto a proposito, una sombra esta esperando el visto bueno.
--
-- El CHECK de 005 se creo inline, asi que Postgres lo nombro notificaciones_estado_check.
ALTER TABLE notificaciones DROP CONSTRAINT IF EXISTS notificaciones_estado_check;

ALTER TABLE notificaciones ADD CONSTRAINT notificaciones_estado_check
  CHECK (estado IN ('sin_parsear','sombra','ignorada','registrada','error'));

-- El listado de la vista Ingesta filtra por estado y ordena por fecha.
CREATE INDEX IF NOT EXISTS idx_notificaciones_estado ON notificaciones (estado, creado_en DESC);
