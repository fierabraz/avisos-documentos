// Imitación mínima de los servicios de Google, para pruebas y para la demostración.
function crearGas({ ahora = () => new Date(), zona = 'America/Santiago' } = {}) {
  const props = {}, hojas = {}, correos = [], triggers = []; let cuota = 100;
  const celda = v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v;
  function hoja() {
    const f = [];
    return { f, getMaxRows: () => 1000, getLastRow: () => f.length, setFrozenRows() {}, deleteRow(n) { f.splice(n - 1, 1); },
      getRange: (r, c, n, m) => { const o = { setNumberFormat: () => o, setFontWeight: () => o,
        setValues(v) { v.forEach((x, i) => f[r - 1 + i] = x.map(celda)); return o; }, getValues: () => f.slice(r - 1, r - 1 + n).map(x => x.slice()) }; return o; } };
  }
  return { correos, props, hojas, triggers, setCuota: n => cuota = n, g: {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    Utilities: { getUuid: () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)),
      formatDate: (d, z) => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d) },
    Session: { getScriptTimeZone: () => zona },
    SpreadsheetApp: { getActive: () => ({ getSheetByName: n => hojas[n] || null, insertSheet: n => hojas[n] = hoja() }), flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: fn => { const t = { getHandlerFunction: () => fn, timeBased: () => t, everyDays: () => t, atHour: h => (t.h = h, t), create: () => triggers.push(t) }; return t; },
      getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/EJEMPLO/exec' }) },
    HtmlService: { createHtmlOutputFromFile: () => { const o = { setTitle: () => o, addMetaTag: () => o }; return o; } },
    MailApp: { getRemainingDailyQuota: () => cuota, sendEmail: m => { if (/falla/.test(m.to)) throw new Error('rechazado'); correos.push(m); cuota--; } },
    Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(ahora()); } }
  } };
}
if (typeof module !== 'undefined') module.exports = crearGas;
