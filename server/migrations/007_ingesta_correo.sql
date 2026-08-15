-- La fuente de la ingesta cambia: se comprobo con datos reales que Yape NO notifica
-- los pagos enviados y BCP tampoco; solo Plin notifica. Lo que si llega siempre es
-- el correo (Yape >S/10, constancia Plin de Interbank, y los comprobantes BCP tanto
-- de "Yapear a celular" como de pago de servicios).
--
-- Como el correo cubre TODO lo que cubre la notificacion (Plin sale por ambas vias),
-- usar las dos duplicaria el mismo pago con textos distintos, que la huella no puede
-- detectar. Fuente unica: el correo. La notificacion queda soportada en el modelo
-- porque no cuesta nada y evita atarnos a un solo canal.
--
-- Por eso 'paquete' (package name de Android) pasa a llamarse 'remitente': ahora
-- guarda el package name O la direccion de correo, segun de donde venga.
ALTER TABLE notificaciones RENAME COLUMN paquete TO remitente;

ALTER TABLE notificaciones ADD COLUMN fuente TEXT NOT NULL DEFAULT 'correo'
  CHECK (fuente IN ('notificacion','correo'));

-- La huella pasa a incluir la fuente (ver queries/notificaciones.js). La tabla esta
-- vacia, asi que no hay huellas viejas que recalcular.
