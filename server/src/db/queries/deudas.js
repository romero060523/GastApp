import { pool } from '../pool.js';

// Columnas de una deuda + saldo/abonado/vencida calculados en SQL. Las fechas
// (DATE) salen como 'YYYY-MM-DD' con to_char para no arrastrar zona horaria.
const SELECT_DEUDA = `
  SELECT d.id, d.tipo, d.contraparte, d.monto, d.moneda, d.descripcion,
         to_char(d.fecha, 'YYYY-MM-DD') AS fecha,
         to_char(d.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento,
         d.creado_en,
         COALESCE(ab.abonado, 0) AS abonado,
         (d.monto - COALESCE(ab.abonado, 0)) AS saldo,
         (d.fecha_vencimiento IS NOT NULL
          AND d.fecha_vencimiento < (now() AT TIME ZONE 'America/Lima')::date
          AND (d.monto - COALESCE(ab.abonado, 0)) > 0) AS vencida
  FROM deudas d
  LEFT JOIN (SELECT deuda_id, SUM(monto) AS abonado FROM abonos GROUP BY deuda_id) ab
    ON ab.deuda_id = d.id`;

// Normaliza los tipos NUMERIC (string en pg) a Number y deriva el estado.
function mapDeuda(r) {
  const saldo = Number(r.saldo);
  return {
    id: r.id,
    tipo: r.tipo,
    contraparte: r.contraparte,
    monto: Number(r.monto),
    moneda: r.moneda,
    descripcion: r.descripcion,
    fecha: r.fecha,
    fecha_vencimiento: r.fecha_vencimiento,
    creado_en: r.creado_en,
    abonado: Number(r.abonado),
    saldo,
    estado: saldo > 0 ? 'pendiente' : 'pagada',
    vencida: r.vencida,
  };
}

// Listado con filtros opcionales (tipo, estado). Pendientes primero, luego por
// vencimiento más próximo. El estado se filtra en JS por ser derivado.
export async function listarDeudas({ tipo, estado, q } = {}) {
  const params = [];
  const cond = [];
  if (tipo) {
    params.push(tipo);
    cond.push(`d.tipo = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    cond.push(`d.contraparte ILIKE $${params.length}`);
  }
  const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `${SELECT_DEUDA}
     ${where}
     ORDER BY (d.monto - COALESCE(ab.abonado, 0)) > 0 DESC,
              d.fecha_vencimiento ASC NULLS LAST,
              d.creado_en DESC`,
    params,
  );
  let items = rows.map(mapDeuda);
  if (estado === 'pendiente' || estado === 'pagada') {
    items = items.filter((d) => d.estado === estado);
  }
  return items;
}

// Totales globales (ambas direcciones), independientes del filtro del listado.
export async function totalesDeudas() {
  const { rows } = await pool.query(
    `SELECT d.tipo,
            SUM(d.monto - COALESCE(ab.abonado, 0)) AS saldo,
            COUNT(*) FILTER (WHERE (d.monto - COALESCE(ab.abonado, 0)) > 0) AS pendientes
     FROM deudas d
     LEFT JOIN (SELECT deuda_id, SUM(monto) AS abonado FROM abonos GROUP BY deuda_id) ab
       ON ab.deuda_id = d.id
     GROUP BY d.tipo`,
  );
  const totales = {
    por_cobrar: { saldo: 0, pendientes: 0 },
    por_pagar: { saldo: 0, pendientes: 0 },
  };
  for (const r of rows) {
    totales[r.tipo] = { saldo: Number(r.saldo), pendientes: Number(r.pendientes) };
  }
  return totales;
}

export async function obtenerDeuda(id) {
  const { rows } = await pool.query(`${SELECT_DEUDA} WHERE d.id = $1`, [id]);
  if (!rows[0]) return null;
  const deuda = mapDeuda(rows[0]);
  const { rows: abonos } = await pool.query(
    `SELECT id, monto, to_char(fecha, 'YYYY-MM-DD') AS fecha, nota, medio
     FROM abonos WHERE deuda_id = $1 ORDER BY fecha DESC, id DESC`,
    [id],
  );
  deuda.abonos = abonos.map((a) => ({
    id: a.id,
    monto: Number(a.monto),
    fecha: a.fecha,
    nota: a.nota,
    medio: a.medio,
  }));
  return deuda;
}

export async function crearDeuda({ tipo, contraparte, monto, moneda, descripcion, fecha, fechaVencimiento }) {
  const { rows } = await pool.query(
    `INSERT INTO deudas (tipo, contraparte, monto, moneda, descripcion, fecha, fecha_vencimiento)
     VALUES ($1, $2, $3, COALESCE($4, 'PEN'), $5,
             COALESCE($6::date, (now() AT TIME ZONE 'America/Lima')::date), $7::date)
     RETURNING id`,
    [tipo, contraparte, monto, moneda ?? null, descripcion ?? null, fecha ?? null, fechaVencimiento ?? null],
  );
  return obtenerDeuda(rows[0].id);
}

const CAMPOS_EDITABLES = ['tipo', 'contraparte', 'monto', 'descripcion', 'fecha', 'fecha_vencimiento'];

export async function actualizarDeuda(id, campos) {
  const sets = [];
  const params = [];
  for (const campo of CAMPOS_EDITABLES) {
    if (campo in campos) {
      params.push(campos[campo]);
      const cast = campo === 'fecha' || campo === 'fecha_vencimiento' ? '::date' : '';
      sets.push(`${campo} = $${params.length}${cast}`);
    }
  }
  if (sets.length === 0) return obtenerDeuda(id);
  params.push(id);
  const res = await pool.query(
    `UPDATE deudas SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`,
    params,
  );
  if (!res.rows[0]) return null;
  return obtenerDeuda(id);
}

export async function eliminarDeuda(id) {
  const { rows } = await pool.query('DELETE FROM deudas WHERE id = $1 RETURNING id', [id]);
  return rows[0] ?? null;
}

// Saldo pendiente de una deuda (o null si no existe): para validar el abono.
export async function saldoDeuda(id) {
  const { rows } = await pool.query(
    `SELECT d.monto - COALESCE((SELECT SUM(monto) FROM abonos WHERE deuda_id = d.id), 0) AS saldo
     FROM deudas d WHERE d.id = $1`,
    [id],
  );
  return rows[0] ? Number(rows[0].saldo) : null;
}

export async function agregarAbono(deudaId, { monto, fecha, nota, medio }) {
  await pool.query(
    `INSERT INTO abonos (deuda_id, monto, fecha, nota, medio)
     VALUES ($1, $2, COALESCE($3::date, (now() AT TIME ZONE 'America/Lima')::date), $4, $5)`,
    [deudaId, monto, fecha ?? null, nota ?? null, medio ?? null],
  );
  return obtenerDeuda(deudaId);
}

export async function eliminarAbono(deudaId, abonoId) {
  const { rows } = await pool.query(
    'DELETE FROM abonos WHERE id = $1 AND deuda_id = $2 RETURNING id',
    [abonoId, deudaId],
  );
  return rows[0] ?? null;
}
