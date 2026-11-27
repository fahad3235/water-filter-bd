// Headless-Chrome smoke test for Water Filter BD.
// Drives the Playwright-cached headless_shell over CDP with Node's built-in
// WebSocket (no npm deps). Run from the project root:
//   node tests/smoke.mjs [1280|390]
// Exits 0 only if every check passes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = path.join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell');
const PORT = 9236;
const WIDTH = parseInt(process.argv[2] || '1280', 10);
const HEIGHT = WIDTH <= 480 ? 844 : 800;
const URL = 'file://' + path.join(ROOT, 'index.html');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 15000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error('timeout waiting for ' + label);
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + PORT,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
let dialogText = 'DELETE'; // text the harness supplies to window.prompt
try {
  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      break;
    } catch { await sleep(250); }
  }
  if (!targets) throw new Error('DevTools endpoint never came up');

  const pageTarget = targets.find((t) => t.type === 'page');
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  const failedReqs = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.loadingFailed') {
      failedReqs.push(msg.params.errorText);
    }
    if (msg.method === 'Page.javascriptDialogOpening') {
      // Auto-answer window.prompt / window.confirm.
      send('Page.handleJavaScriptDialog', { accept: true, promptText: dialogText });
    }
  };
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('page JS error: ' + JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  const setVal = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("input", { bubbles: true }))`);
  };
  const setSel = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("change", { bubbles: true }))`);
  };
  const clickTab = async (tab) => {
    await evalJs(`document.querySelector('[data-tab="${tab}"]').click()`);
    await sleep(300);
  };
  const getStore = () => evalJs('JSON.parse(localStorage.getItem("waterFilterBD.v1") || "{}")');

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH <= 480 });
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'page load');
  await sleep(500);
  await evalJs('localStorage.clear()');
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload');
  await sleep(500);

  console.log(`smoke @ ${WIDTH}x${HEIGHT}: ${URL}`);
  check('page title', (await evalJs('document.title')).includes('Water Filter BD'));
  check('app heading rendered', (await evalJs('document.querySelector("h1").textContent')).includes('Water Filter BD'));
  check('tagline EN', (await evalJs('document.querySelector(".tagline").textContent')).includes('cartridges'));
  check('5 tabs', (await evalJs('document.querySelectorAll(".tab-btn").length')) === 5);
  check('5 dashboard stats', (await evalJs('document.querySelectorAll(".stat").length')) === 5);
  check('units stat 0', (await evalJs('document.getElementById("stat-units").textContent')) === '0');
  check('reminders empty state', (await evalJs('document.getElementById("reminders-list").textContent')).includes('No cartridges tracked yet'));
  check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests on load', failedReqs.length === 0, failedReqs.join(' | '));

  // ---- Filters: validation + add unit ----
  await clickTab('filters');
  check('units empty state', (await evalJs('document.getElementById("unit-list").textContent')).includes('No filter units yet'));
  await setVal('unit-name', 'Kitchen RO');
  await setSel('unit-type', 'ro');
  await setVal('unit-install', '2027-01-01');
  await evalJs('document.querySelector("#unit-form button[type=submit]").click()');
  await sleep(300);
  check('future install date shows error', (await evalJs('document.getElementById("unit-error").textContent')).length > 0);
  check('no unit stored after failed add', ((await getStore()).units || []).length === 0);
  await setVal('unit-install', '2026-01-15');
  await setVal('unit-brand', 'Pureit');
  await setVal('unit-location', 'Kitchen');
  await evalJs('document.querySelector("#unit-form button[type=submit]").click()');
  await sleep(400);
  check('unit card appears', (await evalJs('document.getElementById("unit-list").textContent')).includes('Kitchen RO'));
  check('unit brand shown', (await evalJs('document.getElementById("unit-list").textContent')).includes('Pureit'));
  check('unit stored', (await getStore()).units.length === 1 && (await getStore()).units[0].type === 'ro');
  await clickTab('dashboard');
  check('dashboard units stat 1', (await evalJs('document.getElementById("stat-units").textContent')) === '1');

  // ---- Filters: search ----
  await clickTab('filters');
  await setVal('unit-search', 'zzz');
  await sleep(300);
  check('search zzz hides unit', !(await evalJs('document.getElementById("unit-list").textContent')).includes('Kitchen RO'));
  await setVal('unit-search', 'kitchen');
  await sleep(300);
  check('search kitchen finds unit', (await evalJs('document.getElementById("unit-list").textContent')).includes('Kitchen RO'));
  await setVal('unit-search', '');

  // ---- Cartridges: quick-add sediment (install 2026-01-15 + 6mo = due 2026-07-15, overdue) ----
  await clickTab('cartridges');
  check('stages empty state', (await evalJs('document.getElementById("stage-list").textContent')).includes('No cartridges for this unit yet'));
  check('6 quick-add buttons', (await evalJs('document.querySelectorAll(".tpl-btn").length')) === 6);
  await evalJs('document.querySelector(\'.tpl-btn[data-tpl="sediment"]\').click()');
  await sleep(400);
  check('sediment stage appears', (await evalJs('document.getElementById("stage-list").textContent')).includes('Sediment Filter'));
  check('sediment due 2026-07-15 shown', (await evalJs('document.getElementById("stage-list").textContent')).includes('2026-07-15'));
  check('sediment overdue badge', (await evalJs('document.querySelectorAll(".badge-overdue").length')) >= 1);
  check('sediment stored with life 6', (await getStore()).stages[0].lifeMonths === 6);
  await evalJs('document.querySelector(\'.tpl-btn[data-tpl="ro_membrane"]\').click()');
  await sleep(400);
  check('RO membrane added, due 2028-01-15', (await evalJs('document.getElementById("stage-list").textContent')).includes('2028-01-15'));
  await clickTab('dashboard');
  check('dashboard overdue stat 1', (await evalJs('document.getElementById("stat-overdue").textContent')) === '1');
  check('reminder says overdue by 135 days', (await evalJs('document.getElementById("reminders-list").textContent')).includes('135'));

  // ---- Cartridges: custom stage validation + due-soon stage ----
  await clickTab('cartridges');
  await setVal('stage-name', 'Carbon Block');
  await setVal('stage-life', '0');
  await setVal('stage-last', '2026-06-01');
  await evalJs('document.querySelector("#stage-form button[type=submit]").click()');
  await sleep(300);
  check('life 0 shows stage error', (await evalJs('document.getElementById("stage-error").textContent')).length > 0);
  check('no stage added after failed submit', (await getStore()).stages.length === 2);
  await setVal('stage-life', '6');
  await evalJs('document.querySelector("#stage-form button[type=submit]").click()');
  await sleep(400);
  check('carbon stage added, due 2026-12-01', (await evalJs('document.getElementById("stage-list").textContent')).includes('2026-12-01'));
  await clickTab('dashboard');
  check('dashboard due-soon stat 1', (await evalJs('document.getElementById("stat-due-soon").textContent')) === '1');

  // ---- Replacement log: change sediment today -> due moves to 2027-05-27 ----
  await clickTab('cartridges');
  const sedId = (await getStore()).stages.find((s) => s.name === 'Sediment Filter').id;
  await setSel('change-stage', sedId);
  await setVal('change-date', '2026-11-27');
  await setVal('change-cost', '1200');
  await setVal('change-shop', 'Filter House');
  await evalJs('document.querySelector("#change-form button[type=submit]").click()');
  await sleep(400);
  check('change logged in list', (await evalJs('document.getElementById("change-list").textContent')).includes('Filter House'));
  check('change cost shown', (await evalJs('document.getElementById("change-list").textContent')).includes('৳1,200'));
  check('sediment last-changed moved to 2026-11-27', (await getStore()).stages.find((s) => s.id === sedId).lastChanged === '2026-11-27');
  check('sediment due now 2027-05-27', (await evalJs('document.getElementById("stage-list").textContent')).includes('2027-05-27'));
  await clickTab('dashboard');
  check('dashboard overdue stat 0 after change', (await evalJs('document.getElementById("stat-overdue").textContent')) === '0');
  check('dashboard spent ৳1,200', (await evalJs('document.getElementById("stat-spent").textContent')).includes('৳1,200'));

  // ---- TDS: readings + bands + trend ----
  await clickTab('tds');
  check('tds empty state', (await evalJs('document.getElementById("tds-list").textContent')).includes('No TDS readings yet'));
  await setVal('tds-date', '2026-11-27');
  await setVal('tds-value', '20000');
  await setSel('tds-source', 'filtered');
  await evalJs('document.querySelector("#tds-form button[type=submit]").click()');
  await sleep(300);
  check('tds 20000 shows error', (await evalJs('document.getElementById("tds-error").textContent')).length > 0);
  await setVal('tds-value', '88');
  await evalJs('document.querySelector("#tds-form button[type=submit]").click()');
  await sleep(400);
  check('reading 88 ppm shown', (await evalJs('document.getElementById("tds-list").textContent')).includes('88 ppm'));
  check('band Excellent shown', (await evalJs('document.getElementById("tds-list").textContent')).includes('Excellent'));
  await setVal('tds-date', '2026-11-26');
  await setVal('tds-value', '450');
  await setSel('tds-source', 'tap');
  await evalJs('document.querySelector("#tds-form button[type=submit]").click()');
  await sleep(400);
  check('tap reading band Good shown', (await evalJs('document.getElementById("tds-list").textContent')).includes('Good'));
  await setVal('tds-date', '2026-11-27');
  await setVal('tds-value', '95');
  await setSel('tds-source', 'filtered');
  await evalJs('document.querySelector("#tds-form button[type=submit]").click()');
  await sleep(400);
  check('trend up 7 ppm shown', (await evalJs('document.getElementById("tds-trend").textContent')).includes('7 ppm'));
  await clickTab('dashboard');
  check('dashboard latest TDS 95 ppm', (await evalJs('document.getElementById("stat-tds").textContent')).includes('95'));

  // ---- Delete a reading (confirm auto-accepted) ----
  await clickTab('tds');
  await evalJs('document.querySelector("[data-del-reading]").click()');
  await sleep(400);
  check('reading deleted, 2 remain', (await getStore()).readings.length === 2);

  // ---- Export / import ----
  await clickTab('settings');
  await evalJs('document.getElementById("export-btn").click()');
  await sleep(300);
  check('export toast shown', (await evalJs('document.getElementById("toast").textContent')).includes('exported'));
  await evalJs(`(() => {
    const f = new File([JSON.stringify({ app: 'wrong' })], 'bad.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('bad import rejected, units kept', (await getStore()).units.length === 1);
  await evalJs(`(() => {
    const payload = { app: 'water-filter-bd', version: 1, lang: 'en',
      units: [{ id: 'u-imp', name: 'Imported RO', type: 'ro', brand: '', location: '', installDate: '2026-03-01', note: '' }],
      stages: [{ id: 's-imp', unitId: 'u-imp', name: 'Carbon', lifeMonths: '6', lastChanged: '2026-09-01', costPerChange: '', note: '' }],
      changes: [], readings: [{ id: 'r-imp', date: '2026-11-27', tds: '70', source: 'filtered', note: '' }] };
    const f = new File([JSON.stringify(payload)], 'good.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('good import replaces units', (await getStore()).units.length === 1 && (await getStore()).units[0].name === 'Imported RO');
  check('good import replaces readings', (await getStore()).readings.length === 1);

  // ---- Reload persistence ----
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload 2');
  await sleep(500);
  check('imported unit survives reload', (await getStore()).units[0].name === 'Imported RO');
  await clickTab('filters');
  check('imported unit card after reload', (await evalJs('document.getElementById("unit-list").textContent')).includes('Imported RO'));

  // ---- Language toggle ----
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('BN tagline after toggle', (await evalJs('document.querySelector(".tagline").textContent')).includes('কার্ট্রিজ'));
  check('BN tab label', (await evalJs('document.querySelector(\'[data-tab="tds"]\').textContent')) === 'টিডিএস লগ');
  check('BN units stat uses Bengali digits', (await evalJs('document.getElementById("stat-units").textContent')) === '১');
  check('language persisted', (await getStore()).lang === 'bn');
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(400);
  check('back to EN tagline', (await evalJs('document.querySelector(".tagline").textContent')).includes('cartridges'));

  // ---- Erase (window.prompt via CDP dialog handler) ----
  await clickTab('settings');
  dialogText = 'nope';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('wrong erase word keeps data', (await getStore()).units.length === 1);
  dialogText = 'DELETE';
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(400);
  check('DELETE erases units', (await getStore()).units.length === 0);
  check('DELETE erases stages', (await getStore()).stages.length === 0);
  check('DELETE erases readings', (await getStore()).readings.length === 0);
  check('DELETE erases changes', (await getStore()).changes.length === 0);

  // ---- Layout / errors ----
  const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  check('no horizontal overflow', overflow === 0, 'overflow=' + overflow);
  check('no console errors during whole run', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests during whole run', failedReqs.length === 0, failedReqs.join(' | '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'tests', `smoke-${WIDTH}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log(`screenshot saved: tests/smoke-${WIDTH}.png`);
} catch (e) {
  console.log('  FAIL smoke harness error :: ' + (e && e.message ? e.message : e));
  fail++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  chrome.kill();
}

console.log(`\nsmoke @ ${WIDTH}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
