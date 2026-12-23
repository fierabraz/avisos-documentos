/**
 * Avisos de documentos pendientes.
 * Los datos viven en esta hoja de cálculo y los correos salen de la cuenta que la instala.
 * Las funciones terminadas en "_" son privadas: la página no puede llamarlas.
 */
const HOJA = 'Pendientes';
const COLUMNAS = ['id', 'documento', 'accion', 'destino', 'responsable', 'correo', 'vence', 'notas', 'estado', 'creado', 'completado', 'ultimoAviso'];
const CONFIG_INICIAL = { activo: true, hora: 8, diasAntes: [3, 1, 0], insistirCada: 2, soloHabiles: true, resumenA: [] };

/* ---------- Instalación ---------- */

/** Ejecutar una vez desde el editor. Se puede repetir sin perder datos. */
function instalar() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('clave')) props.setProperty('clave', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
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

function apiCargar(clave) {
  autorizar_(clave);
  return estado_();
}

function apiGuardar(clave, datos) {
  autorizar_(clave);
  const limpio = validar_(datos);
  return conBloqueo_(() => {
    const previo = leer_().find(p => p.id === String(datos.id || ''));
    const p = Object.assign({ id: Utilities.getUuid(), estado: 'pendiente', creado: hoy_(), completado: '', ultimoAviso: '' }, previo, limpio);
    // Si cambia la fecha o la persona, los avisos empiezan de nuevo.
    if (previo && (previo.vence !== p.vence || previo.correo !== p.correo)) p.ultimoAviso = '';
    escribir_(p);
    return estado_();
  });
}

function apiMarcar(clave, id, listo) {
  autorizar_(clave);
  return conBloqueo_(() => {
    const p = buscar_(id);
    p.estado = listo ? 'listo' : 'pendiente';
    p.completado = listo ? hoy_() : '';
    escribir_(p);
    return estado_();
  });
}

function apiBorrar(clave, id) {
  autorizar_(clave);
  return conBloqueo_(() => {
    hoja_().deleteRow(buscar_(id)._fila);
    return estado_();
  });
}

function apiConfig(clave, c) {
  autorizar_(clave);
  const entero = (v, min, max, nombre) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(nombre + ' debe ser un número entre ' + min + ' y ' + max + '.');
    return n;
  };
  const dias = [...new Set((c.diasAntes || []).map(d => entero(d, 0, 60, 'Cada día de aviso')))].sort((a, b) => b - a);
  if (!dias.length) throw new Error('Indica al menos un día de aviso.');
  const correos = [...new Set((c.resumenA || []).map(x => String(x).trim().toLowerCase()).filter(Boolean))];
  correos.forEach(validarCorreo_);
  const config = {
    activo: !!c.activo,
    hora: entero(c.hora, 0, 23, 'La hora'),
    diasAntes: dias,
    insistirCada: entero(c.insistirCada, 1, 30, 'La insistencia'),
    soloHabiles: !!c.soloHabiles,
    resumenA: correos
  };
  return conBloqueo_(() => {
    PropertiesService.getScriptProperties().setProperty('config', JSON.stringify(config));
    programar_(config.hora);
    return estado_();
  });
}

function apiVistaPrevia(clave, id) {
  autorizar_(clave);
  const p = buscar_(id);
  return { para: p.correo, asunto: asunto_([p], hoy_()), html: cuerpo_(p.responsable, [p], hoy_()) };
}

function apiAvisarAhora(clave, id) {
  autorizar_(clave);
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
        MailApp.sendEmail({ to: cfg.resumenA.join(','), subject: 'Resumen: ' + asunto_(abiertos, hoy), htmlBody: cuerpo_('', abiertos, hoy), name: 'Documentos pendientes' });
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
 * Antes de vencer: un aviso por cada plazo configurado (por ejemplo 3, 1 y 0 días antes).
 * Si un día no se envió, el siguiente lo recupera. Después de vencer: insiste cada N días.
 */
function tocaAviso_(p, hoy, cfg) {
  if (p.estado === 'listo' || !p.vence || !p.correo) return false;
  const faltan = dias_(hoy, p.vence);
  if (faltan < 0) return !p.ultimoAviso || p.ultimoAviso <= p.vence || dias_(p.ultimoAviso, hoy) >= cfg.insistirCada;
  const plazos = cfg.diasAntes.filter(d => d >= faltan);
  if (!plazos.length) return false;
  return !p.ultimoAviso || dias_(p.ultimoAviso, p.vence) > Math.min.apply(null, plazos);
}

function enviar_(correo, nombre, lista, hoy) {
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Se alcanzó el límite diario de correos de Google.');
  MailApp.sendEmail({ to: correo, subject: asunto_(lista, hoy), htmlBody: cuerpo_(nombre, lista, hoy), name: 'Documentos pendientes' });
}

function asunto_(lista, hoy) {
  const atrasados = lista.filter(p => dias_(hoy, p.vence) < 0).length;
  if (lista.length === 1) return (atrasados ? 'Atrasado: ' : 'Pendiente: ') + accion_(lista[0]) + ' ' + lista[0].documento;
  return lista.length + ' documentos pendientes' + (atrasados ? ', ' + atrasados + (atrasados === 1 ? ' atrasado' : ' atrasados') : '');
}

function cuerpo_(nombre, lista, hoy) {
  const filas = lista.slice().sort((a, b) => a.vence < b.vence ? -1 : 1).map(p => {
    const n = dias_(hoy, p.vence);
    return '<tr><td style="padding:14px 0;border-top:1px solid #d5dada">'
      + '<div style="font-size:17px;font-weight:600">' + esc_(p.documento) + '</div>'
      + '<div style="color:#4b5558">' + accion_(p) + (p.destino ? (p.accion === 'subir' ? ' en ' : ' a ') + esc_(p.destino) : '')
      + (nombre ? '' : ' · ' + esc_(p.responsable)) + '</div>'
      + '<div style="font-weight:600;color:' + (n < 0 ? '#b3261e' : '#0b5d63') + '">' + plazo_(n) + ' (' + p.vence.split('-').reverse().join('-') + ')</div>'
      + (p.notas ? '<div style="color:#4b5558">' + esc_(p.notas) + '</div>' : '') + '</td></tr>';
  }).join('');
  const url = enlace_();
  return '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#14161a;max-width:560px">'
    + '<p>' + (nombre ? 'Hola ' + esc_(nombre) + ', tienes esto pendiente:' : 'Esto está atrasado o vence en los próximos 7 días:') + '</p>'
    + '<table width="100%" cellspacing="0" cellpadding="0">' + filas + '</table>'
    + (url ? '<p style="margin-top:20px"><a href="' + esc_(url) + '" style="background:#0b5d63;color:#fff;padding:12px 18px;text-decoration:none;display:inline-block">Abrir la lista y marcar como listo</a></p>' : '')
    + '</div>';
}

function accion_(p) { return p.accion === 'subir' ? 'Subir' : 'Enviar'; }
function plazo_(n) {
  if (n < -1) return 'Atrasado hace ' + -n + ' días';
  if (n === -1) return 'Venció ayer';
  if (n === 0) return 'Vence hoy';
  if (n === 1) return 'Vence mañana';
  return 'Vence en ' + n + ' días';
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
    accion: d.accion === 'subir' ? 'subir' : 'enviar',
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vence) || isNaN(f) || f.toISOString().slice(0, 10) !== p.vence) throw new Error('Elige una fecha límite válida.');
  return p;
}

function validarCorreo_(c) {
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(c)) throw new Error('Este correo no es válido: ' + (c || '(vacío)'));
}

/* ---------- Utilidades ---------- */

function autorizar_(clave) {
  const real = PropertiesService.getScriptProperties().getProperty('clave');
  if (!real || String(clave || '') !== real) throw new Error('CLAVE');
}

function leerConfig_() {
  return Object.assign({}, CONFIG_INICIAL, JSON.parse(PropertiesService.getScriptProperties().getProperty('config') || '{}'));
}

function enlace_() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('url');
  return url ? url + '?k=' + props.getProperty('clave') : '';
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
