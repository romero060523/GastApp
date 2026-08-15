// Piezas compartidas por los parsers de notificaciones. Cada marca (Yape, Plin,
// BCP) redacta distinto, pero el monto, la dirección y el nombre se reconocen casi
// igual en todas: aquí vive esa parte y allá solo lo específico de cada una.

// Minúsculas y sin tildes, para que los marcadores se puedan escribir planos.
export function normalizar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

// Texto completo sobre el que buscamos: el título suele traer la marca
// ("¡Yapeaste!") y el cuerpo el monto y el nombre.
export function textoCompleto({ titulo, texto }) {
  return [titulo, texto].filter(Boolean).join(' — ');
}

// Convierte el número tal como lo escribe el banco. El último separador manda: si
// le siguen 1 o 2 dígitos es el decimal, y cualquier otro separador es de miles.
//
//   "7.90"     → 7.9        "1,660.00" → 1660
//   "1359.90"  → 1359.9     "1,660"    → 1660
//   "25,50"    → 25.5       "10"       → 10
//
// Antes esto se hacía con alternativas dentro del regex y el BCP lo rompía: como
// escribe los miles SIN coma ("Monto total: *S/ 1359.90*"), la primera alternativa
// casaba "135" y se daba por satisfecha. Un pago de S/ 1359.90 entraba como S/ 135.
function aNumero(crudo) {
  const limpio = String(crudo).trim().replace(/[.,]+$/, '');
  const decimal = Math.max(limpio.lastIndexOf(','), limpio.lastIndexOf('.'));
  const digitosTrasSeparador = decimal === -1 ? -1 : limpio.length - decimal - 1;

  const normalizado = digitosTrasSeparador >= 1 && digitosTrasSeparador <= 2
    ? `${limpio.slice(0, decimal).replace(/[.,]/g, '')}.${limpio.slice(decimal + 1)}`
    : limpio.replace(/[.,]/g, '');

  const n = Number(normalizado);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Primer monto con símbolo de moneda. Se exige el símbolo a propósito: los textos
// traen otros números (últimos 4 dígitos de la tarjeta, nro. de operación) y un
// \d+ suelto los confundiría con el importe. El número se captura entero y se
// interpreta después, en aNumero(): decidir separadores dentro del regex fue justo
// lo que provocó el bug de los miles.
const REGEX_MONTO = /(US\$|S\/\.?|\$)\s*(\d[\d.,]*)/i;

export function montoDe(texto) {
  const m = REGEX_MONTO.exec(String(texto ?? ''));
  if (!m) return null;
  const monto = aNumero(m[2]);
  if (monto === null) return null;
  return { monto, moneda: m[1].toUpperCase().startsWith('S/') ? 'PEN' : 'USD' };
}

// Marcadores de dirección. Van normalizados (sin tildes, en minúscula).
const MARCAS_ENVIADO = [
  'yapeaste', 'plineaste', 'enviaste', 'pagaste', 'transferiste', 'compraste',
  'pago exitoso', 'pago realizado', 'pago efectuado', 'transferencia exitosa',
  'transferencia realizada', 'operacion exitosa', 'se realizo el pago',
  'consumo', 'cargo en tu', 'compra en',
];
const MARCAS_RECIBIDO = [
  'te yapearon', 'te plinearon', 'recibiste', 'te envio', 'te enviaron',
  'te transfirio', 'te transfirieron', 'te depositaron', 'abono en tu',
  'abono de', 'has recibido', 'ingreso en tu',
];

// Puntúa ambos lados y gana el que tenga más marcadores; empate o cero → null
// (el que llama decide: sin dirección no se registra nada).
export function direccionDe(texto) {
  const norm = normalizar(texto);
  const cuenta = (marcas) => marcas.filter((m) => norm.includes(m)).length;
  const enviado = cuenta(MARCAS_ENVIADO);
  const recibido = cuenta(MARCAS_RECIBIDO);
  if (enviado === recibido) return null;
  return enviado > recibido ? 'enviado' : 'recibido';
}

// Número de operación / constancia, si el texto lo trae (Yape a veces sí).
const REGEX_OPERACION = /(?:operaci[oó]n|constancia|c[oó]digo de seguridad|n[°º.]?\s*op\.?)\D{0,12}(\d{5,})/i;

export function nroOperacionDe(texto) {
  return REGEX_OPERACION.exec(String(texto ?? ''))?.[1] ?? null;
}

// Nombre propio después de una preposición: "a Juan Pérez", "para JUAN P.".
// Hasta 4 palabras capitalizadas seguidas; corta en la primera minúscula, que en
// estos textos siempre marca el fin del nombre ("a Juan Pérez por tu compra").
const PALABRA_NOMBRE = '[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.]*';
const REGEX_NOMBRE = new RegExp(`${PALABRA_NOMBRE}(?:\\s+${PALABRA_NOMBRE}){0,3}`);

// Un punto tras 2+ letras cierra la frase ("...La Esquina. Operación 123"); tras
// una sola letra es una inicial y el nombre sigue ("Juan P. Pérez").
const LETRA = 'A-Za-zÁÉÍÓÚÑáéíóúñ';
const FIN_DE_FRASE = new RegExp(`(?<=[${LETRA}]{2}\\.)\\s+`);
const PUNTO_FINAL = new RegExp(`(?<=[${LETRA}]{2})\\.$`);

export function nombreTrasPreposicion(texto, preposiciones = ['a favor de', 'para', 'a']) {
  const cadena = String(texto ?? '');
  for (const prep of preposiciones) {
    const re = new RegExp(`\\b${prep}\\s+(${REGEX_NOMBRE.source})`);
    const crudo = re.exec(cadena)?.[1];
    if (!crudo) continue;
    const nombre = crudo.split(FIN_DE_FRASE)[0].replace(PUNTO_FINAL, '').trim();
    // Un solo carácter no es un nombre; suele ser ruido del recorte.
    if (nombre.length > 1) return nombre;
  }
  return null;
}

// Fábrica de parsers: las tres marcas comparten el esqueleto y se diferencian en
// los marcadores. `ajustar` es el gancho para las rarezas de cada una.
//
// `reconoce()` decide si el aviso es de esta marca. El remitente manda cuando
// coincide, pero NO es requisito: Plin vive dentro de la app del banco (Interbank,
// BBVA, Scotiabank) y ahí el package name no dice nada — igual que en el extractor,
// la marca la define el texto emisor, nunca el destinatario.
//
// Confirmado con datos reales: la constancia Plin de Interbank trae
// "Destino: Yape" y el correo de BCP trae "Destino: Interbank". Si el medio se
// dedujera de ese campo, los dos saldrían mal.
export function crearParser({ medio, remitentes = [], marcas, preposiciones, ajustar }) {
  const marcasNorm = marcas.map(normalizar);

  function reconoce(noti) {
    if (remitentes.some((r) => noti.remitente?.includes(r))) return true;
    const norm = normalizar(textoCompleto(noti));
    return marcasNorm.some((m) => norm.includes(m));
  }

  function parsear(noti) {
    if (!reconoce(noti)) return null;

    const completo = textoCompleto(noti);
    const importe = montoDe(completo);
    const direccion = direccionDe(completo);
    if (!importe || !direccion) return null;

    const destinatario = direccion === 'enviado'
      ? nombreTrasPreposicion(completo, preposiciones)
      : null;

    const resultado = {
      medio,
      direccion,
      monto: importe.monto,
      moneda: importe.moneda,
      destinatario,
      nroOperacion: nroOperacionDe(completo),
      // Sin nombre el gasto entra igual, pero marcado para que se revise.
      confianza: direccion === 'recibido' || destinatario ? 'alta' : 'baja',
      parser: medio,
    };

    return ajustar ? ajustar(resultado, noti) : resultado;
  }

  return { medio, remitentes, reconoce, parsear };
}
