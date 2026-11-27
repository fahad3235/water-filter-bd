// Water Filter BD — Node unit tests for js/filter.js + js/data.js + js/i18n.js.
// Run from the project root:  node tests/test.js
// Exits non-zero if any check fails.
'use strict';
const F = require('../js/filter.js');
const D = require('../js/data.js');
const I = require('../js/i18n.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}

// ---- Date validation ----
check('valid date accepted', F.isValidDateStr('2026-11-27'));
check('2026-02-30 rejected', !F.isValidDateStr('2026-02-30'));
check('2026-02-29 rejected (not leap)', !F.isValidDateStr('2026-02-29'));
check('2028-02-29 accepted (leap)', F.isValidDateStr('2028-02-29'));
check('2026-13-01 rejected', !F.isValidDateStr('2026-13-01'));
check('2026-00-10 rejected', !F.isValidDateStr('2026-00-10'));
check('short string rejected', !F.isValidDateStr('2026-1-5'));
check('non-string rejected', !F.isValidDateStr(null) && !F.isValidDateStr(20261127));
check('slash format rejected', !F.isValidDateStr('2026/11/27'));

// ---- addMonths (calendar math, day clamping) ----
check('addMonths 2026-05-27 + 6 = 2026-11-27', F.addMonths('2026-05-27', 6) === '2026-11-27');
check('addMonths 2026-01-31 + 1 clamps to 2026-02-28', F.addMonths('2026-01-31', 1) === '2026-02-28');
check('addMonths 2028-01-31 + 1 clamps to 2028-02-29 (leap)', F.addMonths('2028-01-31', 1) === '2028-02-29');
check('addMonths 2026-11-27 + 24 = 2028-11-27', F.addMonths('2026-11-27', 24) === '2028-11-27');
check('addMonths 2026-12-15 + 1 rolls year', F.addMonths('2026-12-15', 1) === '2027-01-15');
check('addMonths bad date -> null', F.addMonths('2026-02-30', 6) === null);
check('daysBetween 2026-11-27 -> 2026-12-11 = 14', F.daysBetween('2026-11-27', '2026-12-11') === 14);
check('daysBetween same day = 0', F.daysBetween('2026-11-27', '2026-11-27') === 0);
check('daysBetween negative', F.daysBetween('2026-11-27', '2026-11-20') === -7);

// ---- due date + status ----
var S = { lastChanged: '2026-05-27', lifeMonths: 6 };
check('dueDate 6mo from 2026-05-27 = 2026-11-27', F.dueDate(S) === '2026-11-27');
check('dueDate RO membrane 24mo', F.dueDate({ lastChanged: '2025-11-27', lifeMonths: 24 }) === '2027-11-27');
check('dueDate missing lastChanged -> null', F.dueDate({ lifeMonths: 6 }) === null);
check('dueDate life 0 -> null', F.dueDate({ lastChanged: '2026-05-27', lifeMonths: 0 }) === null);
check('daysUntilDue on due day = 0', F.daysUntilDue(S, '2026-11-27') === 0);
check('daysUntilDue 14 days out', F.daysUntilDue(S, '2026-11-13') === 14);
check('status due today = due_soon', F.stageStatus(S, '2026-11-27') === 'due_soon');
check('status 14 days out = due_soon', F.stageStatus(S, '2026-11-13') === 'due_soon');
check('status 15 days out = ok', F.stageStatus(S, '2026-11-12') === 'ok');
check('status 1 day overdue = overdue', F.stageStatus(S, '2026-11-28') === 'overdue');
check('status far future = ok', F.stageStatus(S, '2026-06-01') === 'ok');
check('status unknown when no due date', F.stageStatus({ lifeMonths: 6 }, '2026-11-27') === 'unknown');

// ---- sort by due ----
var stages = [
  { name: 'b', lastChanged: '2026-10-27', lifeMonths: 6 },
  { name: 'a', lastChanged: '2026-05-27', lifeMonths: 6 },
  { name: 'c', lastChanged: '2026-01-27', lifeMonths: 6 }
];
var sorted = F.sortStagesByDue(stages, '2026-11-27');
check('sortStagesByDue earliest due first', sorted.map(function (s) { return s.name; }).join('') === 'cab');
check('sortStagesByDue does not mutate input', stages[0].name === 'b');

// ---- TDS bands (WHO palatability) ----
check('tds 0 = excellent', F.tdsBand(0) === 'excellent');
check('tds 299 = excellent', F.tdsBand(299) === 'excellent');
check('tds 300 = good', F.tdsBand(300) === 'good');
check('tds 599 = good', F.tdsBand(599) === 'good');
check('tds 600 = fair', F.tdsBand(600) === 'fair');
check('tds 899 = fair', F.tdsBand(899) === 'fair');
check('tds 900 = poor', F.tdsBand(900) === 'poor');
check('tds 1199 = poor', F.tdsBand(1199) === 'poor');
check('tds 1200 = unacceptable', F.tdsBand(1200) === 'unacceptable');
check('tds 5000 = unacceptable', F.tdsBand(5000) === 'unacceptable');
check('tds negative -> null', F.tdsBand(-1) === null);
check('tds NaN -> null', F.tdsBand('abc') === null);

// ---- validateUnit ----
var goodUnit = { name: 'Kitchen RO', type: 'ro', brand: 'Pureit', location: 'Kitchen', installDate: '2026-01-15', note: '' };
check('valid unit passes', F.validateUnit(goodUnit, '2026-11-27').length === 0);
check('unit empty name fails', F.validateUnit(Object.assign({}, goodUnit, { name: '  ' }), '2026-11-27').indexOf('name') !== -1);
check('unit 61-char name fails', F.validateUnit(Object.assign({}, goodUnit, { name: 'x'.repeat(61) }), '2026-11-27').indexOf('name') !== -1);
check('unit bad type fails', F.validateUnit(Object.assign({}, goodUnit, { type: 'magic' }), '2026-11-27').indexOf('type') !== -1);
check('unit future install fails', F.validateUnit(Object.assign({}, goodUnit, { installDate: '2027-01-01' }), '2026-11-27').indexOf('installDate') !== -1);
check('unit 2026-02-30 install fails', F.validateUnit(Object.assign({}, goodUnit, { installDate: '2026-02-30' }), '2026-11-27').indexOf('installDate') !== -1);
check('unit long brand fails', F.validateUnit(Object.assign({}, goodUnit, { brand: 'x'.repeat(61) }), '2026-11-27').indexOf('brand') !== -1);
check('unit long note fails', F.validateUnit(Object.assign({}, goodUnit, { note: 'x'.repeat(201) }), '2026-11-27').indexOf('note') !== -1);
check('all 6 unit types valid', F.UNIT_TYPES.every(function (t) {
  return F.validateUnit(Object.assign({}, goodUnit, { type: t }), '2026-11-27').length === 0;
}));

// ---- validateStage ----
var goodStage = { name: 'RO Membrane', lifeMonths: '24', lastChanged: '2026-05-27', costPerChange: '2500', note: '' };
check('valid stage passes', F.validateStage(goodStage, '2026-11-27').length === 0);
check('stage empty name fails', F.validateStage(Object.assign({}, goodStage, { name: '' }), '2026-11-27').indexOf('name') !== -1);
check('stage life 0 fails', F.validateStage(Object.assign({}, goodStage, { lifeMonths: '0' }), '2026-11-27').indexOf('lifeMonths') !== -1);
check('stage life 61 fails', F.validateStage(Object.assign({}, goodStage, { lifeMonths: '61' }), '2026-11-27').indexOf('lifeMonths') !== -1);
check('stage life 6.5 fails', F.validateStage(Object.assign({}, goodStage, { lifeMonths: '6.5' }), '2026-11-27').indexOf('lifeMonths') !== -1);
check('stage life abc fails', F.validateStage(Object.assign({}, goodStage, { lifeMonths: 'abc' }), '2026-11-27').indexOf('lifeMonths') !== -1);
check('stage future lastChanged fails', F.validateStage(Object.assign({}, goodStage, { lastChanged: '2026-12-01' }), '2026-11-27').indexOf('lastChanged') !== -1);
check('stage negative cost fails', F.validateStage(Object.assign({}, goodStage, { costPerChange: '-5' }), '2026-11-27').indexOf('costPerChange') !== -1);
check('stage empty cost ok', F.validateStage(Object.assign({}, goodStage, { costPerChange: '' }), '2026-11-27').length === 0);

// ---- validateChange / validateReading ----
var goodChange = { date: '2026-11-20', cost: '1200', shop: 'Filter House', note: '' };
check('valid change passes', F.validateChange(goodChange, '2026-11-27').length === 0);
check('change future date fails', F.validateChange(Object.assign({}, goodChange, { date: '2026-12-01' }), '2026-11-27').indexOf('date') !== -1);
check('change cost 0 passes', F.validateChange(Object.assign({}, goodChange, { cost: '0' }), '2026-11-27').length === 0);
check('change cost 1000001 fails', F.validateChange(Object.assign({}, goodChange, { cost: '1000001' }), '2026-11-27').indexOf('cost') !== -1);
check('change cost 12.5 fails', F.validateChange(Object.assign({}, goodChange, { cost: '12.5' }), '2026-11-27').indexOf('cost') !== -1);
var goodReading = { date: '2026-11-27', tds: '85', source: 'filtered', note: '' };
check('valid reading passes', F.validateReading(goodReading, '2026-11-27').length === 0);
check('reading tds 10001 fails', F.validateReading(Object.assign({}, goodReading, { tds: '10001' }), '2026-11-27').indexOf('tds') !== -1);
check('reading tds -1 fails', F.validateReading(Object.assign({}, goodReading, { tds: '-1' }), '2026-11-27').indexOf('tds') !== -1);
check('reading bad source fails', F.validateReading(Object.assign({}, goodReading, { source: 'river' }), '2026-11-27').indexOf('source') !== -1);
check('reading future date fails', F.validateReading(Object.assign({}, goodReading, { date: '2026-11-28' }), '2026-11-27').indexOf('date') !== -1);

// ---- aggregates ----
var changes = [
  { stageId: 's1', cost: 1200 },
  { stageId: 's1', cost: 800 },
  { stageId: 's2', cost: 2500 }
];
check('totalSpent 4500', F.totalSpent(changes) === 4500);
check('spentForStage s1 = 2000', F.spentForStage(changes, 's1') === 2000);
check('spentForStage s2 = 2500', F.spentForStage(changes, 's2') === 2500);
check('totalSpent empty = 0', F.totalSpent([]) === 0);
var readings = [
  { date: '2026-11-20', tds: 95, source: 'filtered' },
  { date: '2026-11-27', tds: 88, source: 'filtered' },
  { date: '2026-11-25', tds: 400, source: 'tap' }
];
check('latestReading picks newest date', F.latestReading(readings).tds === 88);
check('latestReading same-date tie breaks to most recent', F.latestReading([
  { date: '2026-11-27', tds: 88, source: 'filtered' },
  { date: '2026-11-27', tds: 95, source: 'filtered' }
]).tds === 95);
check('latestReading empty -> null', F.latestReading([]) === null);
var counts = F.countByStatus([
  { lastChanged: '2026-05-27', lifeMonths: 6 },
  { lastChanged: '2026-11-20', lifeMonths: 6 },
  { lastChanged: '2026-09-27', lifeMonths: 1 },
  { lifeMonths: 6 }
], '2026-11-27');
check('countByStatus 1 ok / 1 due_soon / 1 overdue / 1 unknown',
  counts.ok === 1 && counts.due_soon === 1 && counts.overdue === 1 && counts.unknown === 1);

// ---- templates ----
check('6 stage templates', F.STAGE_TEMPLATES.length === 6);
check('template lives within 1-60', F.STAGE_TEMPLATES.every(function (t) { return t.lifeMonths >= 1 && t.lifeMonths <= 60; }));
check('template ids unique', new Set(F.STAGE_TEMPLATES.map(function (t) { return t.id; })).size === 6);
check('sediment template life 6', F.STAGE_TEMPLATES.find(function (t) { return t.id === 'sediment'; }).lifeMonths === 6);
check('ro_membrane template life 24', F.STAGE_TEMPLATES.find(function (t) { return t.id === 'ro_membrane'; }).lifeMonths === 24);
check('uv_lamp template life 12', F.STAGE_TEMPLATES.find(function (t) { return t.id === 'uv_lamp'; }).lifeMonths === 12);

// ---- import validation ----
var goodImport = {
  app: 'water-filter-bd', version: 1, lang: 'en',
  units: [{ id: 'u1', name: 'Kitchen RO', type: 'ro', brand: '', location: '', installDate: '2026-01-15', note: '' }],
  stages: [{ id: 's1', unitId: 'u1', name: 'RO Membrane', lifeMonths: '24', lastChanged: '2026-05-27', costPerChange: '', note: '' }],
  changes: [{ id: 'c1', stageId: 's1', date: '2026-11-20', cost: '1200', shop: '', note: '' }],
  readings: [{ id: 'r1', date: '2026-11-27', tds: '88', source: 'filtered', note: '' }]
};
check('valid import passes', F.validateImport(JSON.parse(JSON.stringify(goodImport))) === null);
check('import wrong app fails', F.validateImport(Object.assign({}, goodImport, { app: 'other' })) === 'bad_header');
check('import version 2 fails', F.validateImport(Object.assign({}, goodImport, { version: 2 })) === 'bad_header');
check('import missing arrays fails', F.validateImport({ app: 'water-filter-bd', version: 1 }) === 'bad_shape');
check('import stage with unknown unit fails', (function () {
  var d = JSON.parse(JSON.stringify(goodImport));
  d.stages[0].unitId = 'nope';
  return F.validateImport(d) === 'bad_stage';
})());
check('import change with unknown stage fails', (function () {
  var d = JSON.parse(JSON.stringify(goodImport));
  d.changes[0].stageId = 'nope';
  return F.validateImport(d) === 'bad_change';
})());
check('import duplicate unit id fails', (function () {
  var d = JSON.parse(JSON.stringify(goodImport));
  d.units.push(JSON.parse(JSON.stringify(d.units[0])));
  return F.validateImport(d) === 'bad_unit';
})());
check('import bad reading fails', (function () {
  var d = JSON.parse(JSON.stringify(goodImport));
  d.readings[0].tds = '99999';
  return F.validateImport(d) === 'bad_reading';
})());
check('import null fails', F.validateImport(null) === 'bad_header');

// ---- formatting ----
check('Bengali digits 0123456789', F.toBnDigits('0123456789') === '০১২৩৪৫৬৭৮৯');
check('fmtNum en 4500', F.fmtNum(4500, 'en') === '4,500');
check('fmtNum bn 4500', F.fmtNum(4500, 'bn') === '৪,৫০০');
check('fmtTaka en', F.fmtTaka(1200, 'en') === '৳1,200');
check('fmtTaka bn', F.fmtTaka(1200, 'bn') === '৳১,২০০');

// ---- i18n parity ----
var enKeys = Object.keys(I.STR.en).sort();
var bnKeys = Object.keys(I.STR.bn).sort();
check('i18n key sets match EN/BN', JSON.stringify(enKeys) === JSON.stringify(bnKeys));
check('no empty EN strings', enKeys.every(function (k) { return I.STR.en[k].trim().length > 0; }));
check('no empty BN strings', bnKeys.every(function (k) { return I.STR.bn[k].trim().length > 0; }));
check('every template has EN+BN label', F.STAGE_TEMPLATES.every(function (t) {
  return I.STR.en[D.TEMPLATE_I18N[t.id]] && I.STR.bn[D.TEMPLATE_I18N[t.id]];
}));
check('every unit type has EN+BN label', F.UNIT_TYPES.every(function (t) {
  return I.STR.en[D.TYPE_I18N[t]] && I.STR.bn[D.TYPE_I18N[t]];
}));
check('TDS band keys exist EN+BN', ['excellent', 'good', 'fair', 'poor', 'unacceptable'].every(function (b) {
  var k = 'band' + b.charAt(0).toUpperCase() + b.slice(1);
  return I.STR.en[k] && I.STR.bn[k];
}));

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
