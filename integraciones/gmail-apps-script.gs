/**
 * GastApp — puente Gmail → API de ingesta.
 *
 * Corre DENTRO de la cuenta de Gmail de Andy (script.google.com), no en el server.
 * Cada pocos minutos busca los correos de Yape/Plin/BCP y los POSTea al endpoint
 * /api/ingesta/notificacion, que ya existe.
 *
 * Por qué así y no consultando Gmail desde el server:
 *   - No hay que guardar un refresh token de OAuth en ningún lado: el script ya
 *     corre como Andy.
 *   - Google hostea el disparador. Render free duerme y no puede despertarse solo,
 *     así que si el server tuviera que consultar Gmail haría falta ademas un cron
 *     externo. Aquí el POST es el que despierta a Render.
 *   - Es gratis y son ~40 lineas.
 *
 * INSTALACIÓN
 *   1. script.google.com → Nuevo proyecto → pegar este archivo.
 *   2. Rellenar CONFIG (la URL de Render y la INGESTA_API_KEY).
 *   3. Ejecutar `diagnostico()` una vez: pide permisos y muestra en el log qué
 *      correos matchean y con qué texto. NO envía nada. Sirve para ajustar CONSULTA.
 *   4. Ejecutar `instalarDisparador()` una vez: crea el trigger cada 10 minutos.
 */

var CONFIG = {
  // Sin barra final. Ej: 'https://gastapp.onrender.com'
  URL_SERVER: 'https://TU-APP.onrender.com',

  // El mismo valor que INGESTA_API_KEY en Render.
  API_KEY: 'PEGA-AQUI-TU-INGESTA_API_KEY',

  // Qué correos levantar. Se filtra por REMITENTE, que es lo único estable.
  // Dominios confirmados el 14 ago 2026 con diagnostico():
  //   YAPE Notificaciones            <notificaciones@yape.pe>
  //   BCP Notificaciones             <notificaciones@notificacionesbcp.com.pe>
  //   Interbank Servicio al Cliente  <servicioalcliente@netinterbank.com.pe>
  //
  // Se usa el dominio y no el nombre visible porque `from:bcp` arrastraba también
  // "Encuestas BCP <experienciabcp@express.sea1.medallia.com>", que es publicidad.
  //
  // A propósito NO se filtra por asunto. El de Yape es "Por tu seguridad, te
  // notificaremos por cada yapeo que realices" — genérico, idéntico en todos, y el
  // dato está en el cuerpo. Y el BCP usa "Constancia de ..." también para cosas que
  // no son pagos ("Constancia de Configuración de Tarjeta").
  //
  // Dentro de esos tres dominios la consulta sigue siendo ANCHA porque los dos
  // errores no cuestan igual: un falso negativo pierde un gasto para siempre,
  // mientras que un falso positivo solo queda como 'error' en la tabla sin tocar
  // nada. El filtro de verdad son los parsers, no esta consulta.
  CONSULTA: 'from:(yape.pe OR notificacionesbcp.com.pe OR netinterbank.com.pe)',

  // Los correos llegan a la pestaña "Notificaciones" de Gmail, pero eso no hay que
  // mencionarlo: GmailApp.search busca en todo el correo, no solo en la bandeja.

  // Cuántos días mirar hacia atrás la PRIMERA vez. Después arranca desde el último
  // correo procesado.
  DIAS_PRIMERA_VEZ: 2,

  // Tope de HILOS por ejecución, para no pasarse del límite de 6 min de Apps
  // Script. Ojo que un hilo puede traer muchos mensajes (ver buscarMensajes).
  MAX_HILOS_POR_CORRIDA: 25,

  // Solo para diagnostico(): cuántos días atrás mirar y cuánto cuerpo imprimir.
  // El recorte es porque lo que hace falta para escribir los parsers es la
  // estructura `etiqueta: valor` del principio; abajo solo queda el pie legal, y
  // el registro de ejecución de Apps Script se corta si el log es enorme.
  DIAS_DIAGNOSTICO: 7,
  MAX_CHARS_DIAGNOSTICO: 2000,
};

var CLAVE_ULTIMO_TS = 'gastapp_ultimo_ts';

/** Función del disparador. Es la única que envía. */
function enviarCorreosNuevos() {
  var props = PropertiesService.getScriptProperties();
  var desde = Number(props.getProperty(CLAVE_ULTIMO_TS)) ||
    (Date.now() - CONFIG.DIAS_PRIMERA_VEZ * 86400000);

  // Gmail `after:` va en segundos y redondea hacia abajo, así que puede devolver
  // correos ya enviados. No importa: el server los deduplica por huella y
  // responde {"estado":"repetida"}.
  var mensajes = buscarMensajes(desde);
  if (mensajes.length === 0) {
    Logger.log('Sin correos nuevos desde ' + new Date(desde));
    return;
  }

  var maxTs = desde;
  var enviados = 0;
  var fallos = 0;

  for (var i = 0; i < mensajes.length; i++) {
    var msg = mensajes[i];
    var ts = msg.getDate().getTime();
    if (ts <= desde) continue;

    var resultado = postear(msg);
    if (resultado.ok) {
      enviados++;
      // Solo avanzamos la marca con lo que el server confirmó haber recibido: si
      // falla la red, ese correo se reintenta en la próxima corrida.
      if (ts > maxTs) maxTs = ts;
    } else {
      fallos++;
      Logger.log('FALLO ' + resultado.codigo + ' en "' + msg.getSubject() + '": ' + resultado.cuerpo);
    }
  }

  props.setProperty(CLAVE_ULTIMO_TS, String(maxTs));
  Logger.log('Enviados: ' + enviados + ' · fallos: ' + fallos + ' · marca: ' + new Date(maxTs));
}

/** Busca y aplana los hilos en mensajes, ordenados del más viejo al más nuevo. */
function buscarMensajes(desdeMs) {
  var consulta = CONFIG.CONSULTA + ' after:' + Math.floor(desdeMs / 1000);
  var hilos = GmailApp.search(consulta, 0, CONFIG.MAX_HILOS_POR_CORRIDA);

  // Se recorren los MENSAJES, no los hilos. Confirmado con datos reales: el asunto
  // de Yape ("Por tu seguridad, te notificaremos por cada yapeo que realices") y el
  // de Interbank ("Constancia de Pago Plin") son idénticos en cada pago, así que
  // Gmail mete TODOS los yapeos en un mismo hilo. Procesando por hilo solo entraría
  // el primer pago de la serie y nunca más.
  //
  // Por eso mismo un hilo puede traer cientos de mensajes; el filtro `ts <= desde`
  // de la función que llama es el que evita reenviarlos todos.
  var mensajes = [];
  var porHilo = GmailApp.getMessagesForThreads(hilos);
  for (var i = 0; i < porHilo.length; i++) {
    for (var j = 0; j < porHilo[i].length; j++) mensajes.push(porHilo[i][j]);
  }

  mensajes.sort(function (a, b) { return a.getDate() - b.getDate(); });
  return mensajes;
}

function postear(msg) {
  var payload = {
    fuente: 'correo',
    remitente: msg.getFrom(),
    titulo: msg.getSubject(),
    // getPlainBody() convierte el HTML a texto; es lo que leen los parsers.
    texto: msg.getPlainBody(),
    postedEn: msg.getDate().getTime(),
  };

  var res = UrlFetchApp.fetch(CONFIG.URL_SERVER + '/api/ingesta/notificacion', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-API-Key': CONFIG.API_KEY },
    payload: JSON.stringify(payload),
    // Sin esto, un 4xx/5xx lanza y corta la corrida entera a la mitad.
    muteHttpExceptions: true,
  });

  var codigo = res.getResponseCode();
  return { ok: codigo >= 200 && codigo < 300, codigo: codigo, cuerpo: res.getContentText().slice(0, 200) };
}

/**
 * Muestra qué correos matchean y su texto plano, SIN enviar nada.
 * Es la herramienta para ajustar CONSULTA y para escribir los parsers: el texto
 * que imprime aquí es exactamente el que recibirá el server.
 */
function diagnostico() {
  var desde = Date.now() - CONFIG.DIAS_DIAGNOSTICO * 86400000;
  var mensajes = buscarMensajes(desde);

  if (mensajes.length === 0) {
    Logger.log('Ningún correo matcheó en los últimos ' + CONFIG.DIAS_DIAGNOSTICO + ' días.');
    Logger.log('Sube DIAS_DIAGNOSTICO, o revisa CONSULTA: ' + CONFIG.CONSULTA);
    return;
  }

  Logger.log('=== ' + mensajes.length + ' mensaje(s) desde ' + new Date(desde) + ' ===');

  for (var i = 0; i < mensajes.length; i++) {
    var m = mensajes[i];
    var cuerpo = m.getPlainBody();
    var recortado = cuerpo.length > CONFIG.MAX_CHARS_DIAGNOSTICO;

    Logger.log('\n════════ #' + (i + 1) + ' ════════');
    Logger.log('De:     ' + m.getFrom());
    Logger.log('Asunto: ' + m.getSubject());
    Logger.log('Fecha:  ' + m.getDate());
    Logger.log('Largo:  ' + cuerpo.length + ' chars' + (recortado ? ' (se muestran los primeros ' + CONFIG.MAX_CHARS_DIAGNOSTICO + ')' : ''));
    Logger.log('--- texto plano ---\n' + cuerpo.slice(0, CONFIG.MAX_CHARS_DIAGNOSTICO));
  }
}

/** Crea el disparador cada 10 minutos. Ejecutar UNA vez. */
function instalarDisparador() {
  var existentes = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existentes.length; i++) {
    if (existentes[i].getHandlerFunction() === 'enviarCorreosNuevos') {
      ScriptApp.deleteTrigger(existentes[i]);
    }
  }
  ScriptApp.newTrigger('enviarCorreosNuevos').timeBased().everyMinutes(10).create();
  Logger.log('Disparador instalado: cada 10 minutos.');
}

/** Reinicia la marca de "último correo procesado". Útil para re-enviar un rango. */
function reiniciarMarca() {
  PropertiesService.getScriptProperties().deleteProperty(CLAVE_ULTIMO_TS);
  Logger.log('Marca borrada: la próxima corrida mirará ' + CONFIG.DIAS_PRIMERA_VEZ + ' días atrás.');
}
