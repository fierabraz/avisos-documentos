/**
 * Avisos de documentos pendientes.
 * Los datos viven en esta hoja de cálculo y los correos salen de la cuenta que la instala.
 * Las funciones terminadas en "_" son privadas: la página no puede llamarlas.
 */
const HOJA = 'Pendientes';
const COLUMNAS = ['id', 'documento', 'accion', 'destino', 'responsable', 'correo', 'vence', 'notas', 'estado', 'creado', 'completado', 'ultimoAviso'];
const CONFIG_INICIAL = { activo: true, hora: 8, diasAntes: [3, 1, 0], diasCaduca: [30, 15, 7, 1, 0], insistirCada: 2, soloHabiles: true, resumenA: [], incluirEnlace: false };

/* ---------- Instalación ---------- */

/** Ejecutar una vez desde el editor. Se puede repetir sin perder datos. */
function instalar() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('config')) props.setProperty('config', JSON.stringify(CONFIG_INICIAL));
  hoja_();
  programar_(leerConfig_().hora);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Avisos')
    .addItem('Ver enlace para el equipo', 'verEnlace')
    .addItem('Enviar los avisos de hoy', 'enviarAvisosDiarios')
    .addToUi();
}

function verEnlace() {
  const ui = SpreadsheetApp.getUi();
  const url = enlace_();
  ui.alert(url ? 'Comparte este enlace solo con tu equipo:\n\n' + url
    : 'Primero implementa la aplicación web y abre una vez su dirección terminada en /exec. Después vuelve aquí.');
}

function programar_(hora) {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'enviarAvisosDiarios') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('enviarAvisosDiarios').timeBased().everyDays(1).atHour(hora).create();
}

/* ---------- Página ---------- */

function doGet() {
  const url = ScriptApp.getService().getUrl();
  if (/\/exec$/.test(url || '')) PropertiesService.getScriptProperties().setProperty('url', url);
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Documentos pendientes')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function apiCargar() {
  return estado_();
}

function apiGuardar(datos) {
  const limpio = validar_(datos);
  return conBloqueo_(() => {
    const previo = leer_().find(p => p.id === String(datos.id || ''));
    const p = Object.assign({ id: Utilities.getUuid(), estado: 'pendiente', creado: hoy_(), completado: '', ultimoAviso: '' }, previo, limpio);
    // Si cambia la fecha, el tipo o la persona, los avisos empiezan de nuevo.
    if (previo && (previo.vence !== p.vence || previo.accion !== p.accion || previo.correo !== p.correo)) p.ultimoAviso = '';
    escribir_(p);
    return estado_();
  });
}

function apiMarcar(id, listo) {
  return conBloqueo_(() => {
    const p = buscar_(id);
    p.estado = listo ? 'listo' : 'pendiente';
    p.completado = listo ? hoy_() : '';
    escribir_(p);
    return estado_();
  });
}

function apiBorrar(id) {
  return conBloqueo_(() => {
    hoja_().deleteRow(buscar_(id)._fila);
    return estado_();
  });
}

function apiConfig(c) {
  const entero = (v, min, max, nombre) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(nombre + ' debe ser un número entre ' + min + ' y ' + max + '.');
    return n;
  };
  const plazos = lista => {
    const dias = [...new Set((lista || []).map(d => entero(d, 0, 365, 'Cada día de aviso')))].sort((a, b) => b - a);
    if (!dias.length) throw new Error('Indica al menos un día de aviso.');
    return dias;
  };
  const correos = [...new Set((c.resumenA || []).map(x => String(x).trim().toLowerCase()).filter(Boolean))];
  correos.forEach(validarCorreo_);
  const config = {
    activo: !!c.activo,
    hora: entero(c.hora, 0, 23, 'La hora'),
    diasAntes: plazos(c.diasAntes),
    diasCaduca: plazos(c.diasCaduca),
    insistirCada: entero(c.insistirCada, 1, 30, 'La insistencia'),
    soloHabiles: !!c.soloHabiles,
    resumenA: correos,
    incluirEnlace: !!c.incluirEnlace
  };
  return conBloqueo_(() => {
    PropertiesService.getScriptProperties().setProperty('config', JSON.stringify(config));
    programar_(config.hora);
    return estado_();
  });
}

function apiVistaPrevia(id) {
  const p = buscar_(id);
  return { para: p.correo, asunto: asunto_([p], hoy_()), html: cuerpo_(p.responsable, [p], hoy_()) };
}

function apiAvisarAhora(id) {
  return conBloqueo_(() => {
    const p = buscar_(id);
    if (p.estado === 'listo') throw new Error('Este documento ya está listo.');
    enviar_(p.correo, p.responsable, [p], hoy_());
    p.ultimoAviso = hoy_();
    escribir_(p);
    return estado_();
  });
}

/* ---------- Avisos diarios ---------- */

function enviarAvisosDiarios() {
  conBloqueo_(() => {
    const cfg = leerConfig_();
    const hoy = hoy_();
    if (!cfg.activo) return;
    if (cfg.soloHabiles && [0, 6].includes(new Date(hoy + 'T12:00:00Z').getUTCDay())) return;

    const pendientes = leer_().filter(p => p.estado !== 'listo');
    const porCorreo = {};
    pendientes.filter(p => tocaAviso_(p, hoy, cfg)).forEach(p => (porCorreo[p.correo] = porCorreo[p.correo] || []).push(p));

    const errores = [];
    Object.keys(porCorreo).forEach(correo => {
      try {
        enviar_(correo, porCorreo[correo][0].responsable, porCorreo[correo], hoy);
        porCorreo[correo].forEach(p => { p.ultimoAviso = hoy; escribir_(p); });
      } catch (e) {
        errores.push(correo + ': ' + e.message);
      }
    });

    // El resumen sale una vez al día, aunque la función se ejecute de nuevo.
    const props = PropertiesService.getScriptProperties();
    const abiertos = pendientes.filter(p => dias_(hoy, p.vence) <= 7);
    if (cfg.resumenA.length && abiertos.length && props.getProperty('ultimoResumen') !== hoy) {
      try {
        mandar_(cfg.resumenA.join(','), 'Resumen: ' + asunto_(abiertos, hoy), '', abiertos, hoy);
        props.setProperty('ultimoResumen', hoy);
      } catch (e) {
        errores.push('resumen: ' + e.message);
      }
    }
    // Al fallar, Google avisa por correo al dueño de la hoja.
    if (errores.length) throw new Error('No se pudieron enviar algunos avisos. ' + errores.join(' | '));
  });
}

/**
 * Antes de vencer: un aviso por cada plazo configurado, con plazos propios para lo que caduca.
 * Si un día no se envió, el siguiente lo recupera. Después de vencer: insiste cada N días.
 */
function tocaAviso_(p, hoy, cfg) {
  if (p.estado === 'listo' || !p.vence || !p.correo) return false;
  const faltan = dias_(hoy, p.vence);
  if (faltan < 0) return !p.ultimoAviso || p.ultimoAviso <= p.vence || dias_(p.ultimoAviso, hoy) >= cfg.insistirCada;
  const plazos = (p.accion === 'renovar' ? cfg.diasCaduca : cfg.diasAntes).filter(d => d >= faltan);
  if (!plazos.length) return false;
  return !p.ultimoAviso || dias_(p.ultimoAviso, p.vence) > Math.min.apply(null, plazos);
}

function enviar_(correo, nombre, lista, hoy) {
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Se alcanzó el límite diario de correos de Google.');
  mandar_(correo, asunto_(lista, hoy), nombre, lista, hoy);
}

/**
 * Correo sencillo, con versión en texto y a nombre de la propia cuenta, para no parecer publicidad.
 * El enlace a script.google.com va apagado de inicio porque los filtros de correo suelen desconfiar de él.
 */
function mandar_(para, asunto, nombre, lista, hoy) {
  MailApp.sendEmail({ to: para, subject: asunto, body: textoPlano_(nombre, lista, hoy), htmlBody: cuerpo_(nombre, lista, hoy) });
}

function asunto_(lista, hoy) {
  if (lista.length === 1) {
    const plazo = plazo_(lista[0], hoy);
    return lista[0].documento + ': ' + plazo.charAt(0).toLowerCase() + plazo.slice(1);
  }
  const atrasados = lista.filter(p => dias_(hoy, p.vence) < 0).length;
  return lista.length + ' documentos por revisar' + (atrasados ? ', ' + atrasados + ' fuera de plazo' : '');
}

/** Partes comunes de las versiones en texto y en HTML. */
function partes_(nombre, lista, hoy) {
  return {
    saludo: nombre ? 'Hola ' + nombre + ', te recuerdo ' + (lista.length === 1 ? 'este documento' : 'estos documentos') + ':'
      : 'Estos documentos están fuera de plazo o su fecha llega en los próximos 7 días:',
    items: lista.slice().sort((a, b) => a.vence < b.vence ? -1 : 1).map(p => ({
      titulo: p.documento,
      lineas: [
        plazo_(p, hoy) + ' (' + p.vence.split('-').reverse().join('-') + ')',
        tarea_(p) + (nombre ? '' : ', a cargo de ' + p.responsable),
        p.notas
      ].filter(Boolean)
    })),
    url: leerConfig_().incluirEnlace ? enlace_() : ''
  };
}

function textoPlano_(nombre, lista, hoy) {
  const c = partes_(nombre, lista, hoy);
  return [c.saludo].concat(c.items.map(i => [i.titulo].concat(i.lineas).join('\n')), c.url ? 'Lista completa: ' + c.url : []).join('\n\n');
}

function cuerpo_(nombre, lista, hoy) {
  const c = partes_(nombre, lista, hoy);
  return '<p>' + esc_(c.saludo) + '</p>'
    + c.items.map(i => '<p><b>' + esc_(i.titulo) + '</b><br>' + i.lineas.map(esc_).join('<br>') + '</p>').join('')
    + (c.url ? '<p><a href="' + esc_(c.url) + '">Abrir la lista completa</a></p>' : '');
}

function tarea_(p) {
  const verbo = { subir: 'Subir', renovar: 'Renovar' }[p.accion] || 'Enviar';
  return verbo + (p.destino ? (p.accion === 'enviar' ? ' a ' : ' en ') + p.destino : '');
}

function plazo_(p, hoy) {
  const n = dias_(hoy, p.vence);
  const caduca = p.accion === 'renovar';
  if (n === -1) return caduca ? 'Caducó ayer' : 'Venció ayer';
  if (n < 0) return (caduca ? 'Caducó hace ' : 'Venció hace ') + -n + ' días';
  return (caduca ? 'Caduca ' : 'Vence ') + (n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días');
}

/* ---------- Datos ---------- */

function estado_() {
  return {
    hoy: hoy_(),
    zona: Session.getScriptTimeZone(),
    config: leerConfig_(),
    pendientes: leer_().map(p => { const c = Object.assign({}, p); delete c._fila; return c; })
  };
}

function hoja_() {
  const libro = SpreadsheetApp.getActive();
  let h = libro.getSheetByName(HOJA);
  if (!h) {
    h = libro.insertSheet(HOJA);
    h.getRange(1, 1, h.getMaxRows(), COLUMNAS.length).setNumberFormat('@');
    h.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}

function leer_() {
  const h = hoja_();
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  const zona = Session.getScriptTimeZone();
  return h.getRange(2, 1, n, COLUMNAS.length).getValues().map((fila, i) => {
    const p = { _fila: i + 2 };
    COLUMNAS.forEach((c, j) => {
      const v = fila[j];
      p[c] = Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, zona, 'yyyy-MM-dd') : String(v);
    });
    return p;
  }).filter(p => p.id);
}

function buscar_(id) {
  const p = leer_().find(x => x.id === String(id));
  if (!p) throw new Error('Ese documento ya no existe. Actualiza la página.');
  return p;
}

function escribir_(p) {
  const h = hoja_();
  // El apóstrofo inicial hace que Sheets guarde texto y nunca lo interprete como fórmula o fecha.
  const fila = COLUMNAS.map(c => p[c] ? "'" + p[c] : '');
  const n = p._fila || h.getLastRow() + 1;
  if (n > h.getMaxRows()) {
    h.insertRowsAfter(h.getMaxRows(), 200);
    h.getRange(n, 1, 200, COLUMNAS.length).setNumberFormat('@');
  }
  h.getRange(n, 1, 1, COLUMNAS.length).setValues([fila]);
}

function validar_(d) {
  d = d || {};
  const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const p = {
    documento: texto(d.documento, 200),
    accion: ['subir', 'renovar'].includes(d.accion) ? d.accion : 'enviar',
    destino: texto(d.destino, 200),
    responsable: texto(d.responsable, 100),
    correo: texto(d.correo, 200).toLowerCase(),
    vence: texto(d.vence, 10),
    notas: texto(d.notas, 1000)
  };
  if (!p.documento) throw new Error('Escribe el nombre del documento.');
  if (!p.responsable) throw new Error('Escribe quién es responsable.');
  validarCorreo_(p.correo);
  const f = new Date(p.vence + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vence) || isNaN(f) || f.toISOString().slice(0, 10) !== p.vence) throw new Error('Elige una fecha válida.');
  return p;
}

function validarCorreo_(c) {
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(c)) throw new Error('Este correo no es válido: ' + (c || '(vacío)'));
}

/* ---------- Utilidades ---------- */

function leerConfig_() {
  return Object.assign({}, CONFIG_INICIAL, JSON.parse(PropertiesService.getScriptProperties().getProperty('config') || '{}'));
}

function enlace_() {
  return PropertiesService.getScriptProperties().getProperty('url') || '';
}

function conBloqueo_(f) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = f();
    SpreadsheetApp.flush();
    return r;
  } finally {
    lock.releaseLock();
  }
}

function hoy_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function dias_(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
function esc_(s) { return String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); }
