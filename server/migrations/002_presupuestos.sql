-- Presupuesto mensual (monto destinado). Una fila por mes con override propio;
-- el monto efectivo de un mes es el del override más reciente en o antes de ese
-- mes (ver obtenerPresupuesto), así el presupuesto "se pega" a los meses
-- siguientes sin re-ingresarlo. mes en formato 'YYYY-MM' (ordena bien como TEXT).
CREATE TABLE presupuestos (
  mes            TEXT PRIMARY KEY CHECK (mes ~ '^\d{4}-\d{2}$'),
  monto          NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
