-- Método de pago por abono (Yape/Plin/BCP/efectivo), opcional. Mismo enum que
-- gastos.medio. Nullable: los abonos previos quedan sin medio (no muestran badge).
ALTER TABLE abonos
  ADD COLUMN medio TEXT CHECK (medio IN ('yape','plin','bcp','efectivo'));
