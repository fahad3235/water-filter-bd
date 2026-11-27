// Water Filter BD — pure logic (no DOM). UMD: works in Node tests and browser.
// Dates are YYYY-MM-DD strings; all math is date-only (UTC) so no DST issues.
(function (root) {
  'use strict';

  var UNIT_TYPES = ['ro', 'uv', 'uf', 'carbon', 'gravity', 'tap'];
  var TDS_SOURCES = ['tap', 'filtered'];

  // Common cartridge / stage templates. lifeMonths are TYPICAL manufacturer
  // guidance values, shown as editable defaults in the UI — never a promise.
  var STAGE_TEMPLATES = [
    { id: 'sediment', lifeMonths: 6 },
    { id: 'carbon', lifeMonths: 6 },
    { id: 'ro_membrane', lifeMonths: 24 },
    { id: 'uv_lamp', lifeMonths: 12 },
    { id: 'post_carbon', lifeMonths: 12 },
    { id: 'mineral', lifeMonths: 12 }
  ];

  // WHO drinking-water palatability bands (TDS, mg/L ≈ ppm). General
  // taste guidance only — NOT a safety verdict; only a lab test can judge
  // safety. The UI and README say so.
  var TDS_BANDS = [
    { max: 300, id: 'excellent' },
    { max: 600, id: 'good' },
    { max: 900, id: 'fair' },
    { max: 1200, id: 'poor' },
    { max: Infinity, id: 'unacceptable' }
  ];

  var DUE_SOON_DAYS = 14;

  function isValidDateStr(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-');
    var y = +p[0], m = +p[1], d = +p[2];
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function todayStr() {
    var n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }

  function parseDate(s) { // -> {y,m,d} or null
    if (!isValidDateStr(s)) return null;
    var p = s.split('-');
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  function dateToUTC(s) {
    var p = parseDate(s);
    return p ? Date.UTC(p.y, p.m - 1, p.d) : NaN;
  }

  function daysBetween(a, b) { // whole days from a to b (b - a)
    return Math.round((dateToUTC(b) - dateToUTC(a)) / 86400000);
  }

  function addMonths(dateStr, months) {
    var p = parseDate(dateStr);
    if (!p) return null;
    var targetMonth = p.m - 1 + months;
    var y = p.y + Math.floor(targetMonth / 12);
    var m = ((targetMonth % 12) + 12) % 12;
    var lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var d = Math.min(p.d, lastDay);
    return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  // ---- Stages ----
  function dueDate(stage) {
    if (!stage || !isValidDateStr(stage.lastChanged)) return null;
    var life = parseInt(stage.lifeMonths, 10);
    if (!isFinite(life) || life < 1) return null;
    return addMonths(stage.lastChanged, life);
  }

  function daysUntilDue(stage, today) {
    var due = dueDate(stage);
    if (!due) return null;
    return daysBetween(today || todayStr(), due);
  }

  // 'ok' | 'due_soon' | 'overdue' | 'unknown'
  function stageStatus(stage, today) {
    var days = daysUntilDue(stage, today);
    if (days === null) return 'unknown';
    if (days < 0) return 'overdue';
    if (days <= DUE_SOON_DAYS) return 'due_soon';
    return 'ok';
  }

  function sortStagesByDue(stages, today) {
    var t = today || todayStr();
    return stages.slice().sort(function (a, b) {
      var da = daysUntilDue(a, t), db = daysUntilDue(b, t);
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  }

  // ---- TDS ----
  function tdsBand(tds) {
    var v = Number(tds);
    if (!isFinite(v) || v < 0) return null;
    for (var i = 0; i < TDS_BANDS.length; i++) {
      if (v < TDS_BANDS[i].max || (TDS_BANDS[i].max === Infinity)) return TDS_BANDS[i].id;
    }
    return 'unacceptable';
  }

  // ---- Validation ----
  function validateUnit(u, today) {
    var errs = [];
    if (!u || typeof u.name !== 'string' || u.name.trim().length === 0) errs.push('name');
    else if (u.name.trim().length > 60) errs.push('name');
    if (UNIT_TYPES.indexOf(u.type) === -1) errs.push('type');
    if (typeof u.brand !== 'string' || u.brand.length > 60) errs.push('brand');
    if (typeof u.location !== 'string' || u.location.length > 60) errs.push('location');
    if (!isValidDateStr(u.installDate)) errs.push('installDate');
    else if (daysBetween(u.installDate, today || todayStr()) < 0) errs.push('installDate');
    if (typeof u.note !== 'string' || u.note.length > 200) errs.push('note');
    return errs;
  }

  function validateStage(s, today) {
    var errs = [];
    if (!s || typeof s.name !== 'string' || s.name.trim().length === 0) errs.push('name');
    else if (s.name.trim().length > 60) errs.push('name');
    var life = parseInt(s.lifeMonths, 10);
    if (!isFinite(life) || life < 1 || life > 60 || String(life) !== String(s.lifeMonths).trim()) errs.push('lifeMonths');
    if (!isValidDateStr(s.lastChanged)) errs.push('lastChanged');
    else if (daysBetween(s.lastChanged, today || todayStr()) < 0) errs.push('lastChanged');
    if (s.costPerChange !== undefined && s.costPerChange !== null && s.costPerChange !== '') {
      var c = Number(s.costPerChange);
      if (!isFinite(c) || c < 0 || c > 1000000 || Math.floor(c) !== c) errs.push('costPerChange');
    }
    if (typeof s.note !== 'string' || s.note.length > 200) errs.push('note');
    return errs;
  }

  function validateChange(c, today) {
    var errs = [];
    if (!isValidDateStr(c.date)) errs.push('date');
    else if (daysBetween(c.date, today || todayStr()) < 0) errs.push('date');
    var cost = Number(c.cost);
    if (!isFinite(cost) || cost < 0 || cost > 1000000 || Math.floor(cost) !== cost) errs.push('cost');
    if (typeof c.shop !== 'string' || c.shop.length > 60) errs.push('shop');
    if (typeof c.note !== 'string' || c.note.length > 200) errs.push('note');
    return errs;
  }

  function validateReading(r, today) {
    var errs = [];
    if (!isValidDateStr(r.date)) errs.push('date');
    else if (daysBetween(r.date, today || todayStr()) < 0) errs.push('date');
    var t = Number(r.tds);
    if (!isFinite(t) || t < 0 || t > 10000 || Math.floor(t) !== t) errs.push('tds');
    if (TDS_SOURCES.indexOf(r.source) === -1) errs.push('source');
    if (typeof r.note !== 'string' || r.note.length > 200) errs.push('note');
    return errs;
  }

  // ---- Aggregates ----
  function totalSpent(changes) {
    return (changes || []).reduce(function (sum, c) { return sum + (Number(c.cost) || 0); }, 0);
  }

  function spentForStage(changes, stageId) {
    return totalSpent((changes || []).filter(function (c) { return c.stageId === stageId; }));
  }

  function latestReading(readings) {
    if (!readings || readings.length === 0) return null;
    // Newest date wins; ties break toward the most recently added entry.
    var best = null, bestIdx = -1;
    readings.forEach(function (r, i) {
      if (!best || r.date > best.date || (r.date === best.date && i > bestIdx)) { best = r; bestIdx = i; }
    });
    return best;
  }

  function countByStatus(stages, today) {
    var out = { ok: 0, due_soon: 0, overdue: 0, unknown: 0 };
    (stages || []).forEach(function (s) { out[stageStatus(s, today)]++; });
    return out;
  }

  // ---- Import validation (strict: whole file must be well-formed) ----
  function validateImport(data) {
    if (!data || typeof data !== 'object' || data.app !== 'water-filter-bd' || data.version !== 1) return 'bad_header';
    if (!Array.isArray(data.units) || !Array.isArray(data.stages) ||
        !Array.isArray(data.changes) || !Array.isArray(data.readings)) return 'bad_shape';
    var unitIds = {};
    for (var i = 0; i < data.units.length; i++) {
      var u = data.units[i];
      if (!u.id || typeof u.id !== 'string' || unitIds[u.id]) return 'bad_unit';
      unitIds[u.id] = true;
      if (validateUnit(u).length) return 'bad_unit';
    }
    var stageIds = {};
    for (var j = 0; j < data.stages.length; j++) {
      var s = data.stages[j];
      if (!s.id || typeof s.id !== 'string' || stageIds[s.id] || !unitIds[s.unitId]) return 'bad_stage';
      stageIds[s.id] = true;
      if (validateStage(s).length) return 'bad_stage';
    }
    for (var k = 0; k < data.changes.length; k++) {
      var c = data.changes[k];
      if (!c.id || typeof c.id !== 'string' || !stageIds[c.stageId]) return 'bad_change';
      if (validateChange(c).length) return 'bad_change';
    }
    for (var m = 0; m < data.readings.length; m++) {
      var r = data.readings[m];
      if (!r.id || typeof r.id !== 'string') return 'bad_reading';
      if (validateReading(r).length) return 'bad_reading';
    }
    return null; // null = valid
  }

  // ---- Formatting helpers (pure) ----
  function toBnDigits(s) {
    var map = { '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪', '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯' };
    return String(s).replace(/[0-9]/g, function (d) { return map[d]; });
  }

  function fmtNum(n, lang) {
    var s = Number(n).toLocaleString('en-US');
    return lang === 'bn' ? toBnDigits(s) : s;
  }

  function fmtTaka(n, lang) {
    return '৳' + fmtNum(n, lang);
  }

  var api = {
    UNIT_TYPES: UNIT_TYPES, TDS_SOURCES: TDS_SOURCES,
    STAGE_TEMPLATES: STAGE_TEMPLATES, TDS_BANDS: TDS_BANDS,
    DUE_SOON_DAYS: DUE_SOON_DAYS,
    isValidDateStr: isValidDateStr, todayStr: todayStr,
    daysBetween: daysBetween, addMonths: addMonths,
    dueDate: dueDate, daysUntilDue: daysUntilDue,
    stageStatus: stageStatus, sortStagesByDue: sortStagesByDue,
    tdsBand: tdsBand,
    validateUnit: validateUnit, validateStage: validateStage,
    validateChange: validateChange, validateReading: validateReading,
    totalSpent: totalSpent, spentForStage: spentForStage,
    latestReading: latestReading, countByStatus: countByStatus,
    validateImport: validateImport,
    toBnDigits: toBnDigits, fmtNum: fmtNum, fmtTaka: fmtTaka
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WaterFilter = api;
})(typeof window !== 'undefined' ? window : globalThis);
