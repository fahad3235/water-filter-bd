// Water Filter BD — app wiring (DOM). Depends on js/filter.js, js/i18n.js, js/data.js.
(function () {
  'use strict';

  var F = window.WaterFilter;
  var I18N = window.WaterFilterI18n.STR;
  var DATA = window.WaterFilterData;
  var LS_KEY = 'waterFilterBD.v1';

  var state = load();
  var activeTab = 'dashboard';
  var editingUnitId = null;
  var editingStageId = null;
  var selectedUnitId = null;

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return freshState();
      var d = JSON.parse(raw);
      if (d.app !== 'water-filter-bd' || d.version !== 1) return freshState();
      return {
        lang: d.lang === 'bn' ? 'bn' : 'en',
        units: Array.isArray(d.units) ? d.units : [],
        stages: Array.isArray(d.stages) ? d.stages : [],
        changes: Array.isArray(d.changes) ? d.changes : [],
        readings: Array.isArray(d.readings) ? d.readings : []
      };
    } catch (e) { return freshState(); }
  }
  function freshState() {
    return { lang: 'en', units: [], stages: [], changes: [], readings: [] };
  }
  function save() {
    localStorage.setItem(LS_KEY, JSON.stringify({
      app: 'water-filter-bd', version: 1, lang: state.lang,
      units: state.units, stages: state.stages,
      changes: state.changes, readings: state.readings
    }));
  }
  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1296).toString(36);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- i18n ----
  function t(key, vars) {
    var s = (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function num(n) { return F.fmtNum(n, state.lang); }
  function taka(n) { return F.fmtTaka(n, state.lang); }
  function dstr(s) { return state.lang === 'bn' ? F.toBnDigits(s) : s; }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
    document.documentElement.lang = state.lang === 'bn' ? 'bn' : 'en';
    document.getElementById('lang-btn').textContent = t('langBtn');
  }

  // ---- toast / errors ----
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }
  function showError(id, msg) {
    var el = document.getElementById(id);
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
  }
  function errFor(code) {
    var map = { name: 'errName', type: 'errType', installDate: 'errInstallDate', lastChanged: 'errLastChanged', lifeMonths: 'errLife', costPerChange: 'errCost', cost: 'errCost', tds: 'errTds', source: 'errSource', brand: 'errBrand', note: 'errNote', date: 'errDate', shop: 'errNote' };
    return t(map[code] || 'errName');
  }

  // ---- lookups ----
  function unitById(id) { return state.units.find(function (u) { return u.id === id; }); }
  function stagesForUnit(unitId) { return state.stages.filter(function (s) { return s.unitId === unitId; }); }
  function changesForStage(stageId) { return state.changes.filter(function (c) { return c.stageId === stageId; }); }
  function changesForUnit(unitId) {
    var ids = {};
    stagesForUnit(unitId).forEach(function (s) { ids[s.id] = true; });
    return state.changes.filter(function (c) { return ids[c.stageId]; });
  }

  // ---- tabs ----
  function showTab(name) {
    activeTab = name;
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'tab-' + name);
    });
    render();
  }

  // ---- render: dashboard ----
  var STATUS_KEY = { ok: 'statusOk', due_soon: 'statusDueSoon', overdue: 'statusOverdue', unknown: 'statusUnknown' };
  function statusBadge(status) {
    return '<span class="badge badge-' + status + '">' + esc(t(STATUS_KEY[status] || 'statusUnknown')) + '</span>';
  }
  function renderDashboard() {
    var today = F.todayStr();
    var counts = F.countByStatus(state.stages, today);
    document.getElementById('stat-units').textContent = num(state.units.length);
    document.getElementById('stat-due-soon').textContent = num(counts.due_soon);
    document.getElementById('stat-overdue').textContent = num(counts.overdue);
    document.getElementById('stat-spent').textContent = taka(F.totalSpent(state.changes));
    var latest = F.latestReading(state.readings.filter(function (r) { return r.source === 'filtered'; }));
    var tdsEl = document.getElementById('stat-tds');
    if (latest) {
      tdsEl.innerHTML = esc(num(latest.tds)) + ' <small>ppm · ' + esc(t('band' + F.tdsBand(latest.tds).charAt(0).toUpperCase() + F.tdsBand(latest.tds).slice(1))) + '</small>';
    } else {
      tdsEl.textContent = t('noTds');
    }
    var list = document.getElementById('reminders-list');
    if (state.stages.length === 0) {
      list.innerHTML = '<p class="empty">' + esc(t('remindersEmpty')) + '</p>';
      return;
    }
    var sorted = F.sortStagesByDue(state.stages, today);
    var due = sorted.filter(function (s) { return F.stageStatus(s, today) !== 'ok'; });
    var rest = sorted.filter(function (s) { return F.stageStatus(s, today) === 'ok'; }).slice(0, 3);
    var show = due.concat(rest);
    if (due.length === 0) {
      list.innerHTML = '<p class="empty ok-note">' + esc(t('remindersNoneDue')) + '</p>';
    } else {
      list.innerHTML = show.map(function (s) { return reminderRow(s, today); }).join('');
    }
    if (due.length === 0 && rest.length) {
      list.innerHTML += show.map(function (s) { return reminderRow(s, today); }).join('');
    }
  }
  function reminderRow(s, today) {
    var u = unitById(s.unitId);
    var days = F.daysUntilDue(s, today);
    var due = F.dueDate(s);
    var when = days === null ? '' : days < 0 ? t('overdueBy', { n: num(-days) }) : days === 0 ? t('dueToday') : t('dueIn', { n: num(days) });
    return '<div class="reminder ' + F.stageStatus(s, today) + '">' +
      '<div><strong>' + esc(s.name) + '</strong> <span class="muted">· ' + esc(u ? u.name : '') + '</span><br>' +
      '<span class="muted">' + esc(t('dueDateLabel')) + ': ' + esc(dstr(due || '')) + ' — ' + esc(when) + '</span></div>' +
      statusBadge(F.stageStatus(s, today)) + '</div>';
  }

  // ---- render: filters tab ----
  function renderUnits() {
    var q = (document.getElementById('unit-search').value || '').trim().toLowerCase();
    var dueOnly = document.getElementById('unit-filter-due').checked;
    var today = F.todayStr();
    var list = document.getElementById('unit-list');
    var units = state.units.filter(function (u) {
      if (q && (u.name + ' ' + (u.brand || '') + ' ' + (u.location || '')).toLowerCase().indexOf(q) === -1) return false;
      if (dueOnly) {
        var st = stagesForUnit(u.id);
        if (!st.some(function (s) { var x = F.stageStatus(s, today); return x === 'overdue' || x === 'due_soon'; })) return false;
      }
      return true;
    });
    if (state.units.length === 0) {
      list.innerHTML = '<p class="empty">' + esc(t('unitsEmpty')) + '</p>';
      return;
    }
    if (units.length === 0) {
      list.innerHTML = '<p class="empty">' + esc(t('remindersEmpty')) + '</p>';
      return;
    }
    list.innerHTML = units.map(function (u) {
      var st = stagesForUnit(u.id);
      var sorted = F.sortStagesByDue(st, today);
      var next = sorted.length ? sorted[0] : null;
      var nextTxt = next ? esc(t('dueDateLabel')) + ': ' + esc(dstr(F.dueDate(next) || '')) + ' ' + statusBadge(F.stageStatus(next, today)) : esc(t('stagesEmpty'));
      return '<article class="card unit-card">' +
        '<div class="card-head"><h3>' + esc(u.name) + '</h3>' +
        '<div><button class="btn small" data-edit-unit="' + esc(u.id) + '">' + esc(t('edit')) + '</button> ' +
        '<button class="btn small danger" data-del-unit="' + esc(u.id) + '">' + esc(t('delete')) + '</button></div></div>' +
        '<p class="muted">' + esc(t(DATA.TYPE_I18N[u.type] || 'typeRO')) +
        (u.brand ? ' · ' + esc(u.brand) : '') + (u.location ? ' · ' + esc(u.location) : '') + '</p>' +
        '<p class="muted">' + esc(t('installed')) + ': ' + esc(dstr(u.installDate)) + ' · ' + esc(t('stagesCount', { n: num(st.length) })) + '</p>' +
        (u.note ? '<p>' + esc(u.note) + '</p>' : '') +
        '<p>' + nextTxt + '</p></article>';
    }).join('');
  }

  // ---- render: cartridges tab ----
  function renderStages() {
    var sel = document.getElementById('stage-unit-select');
    var prev = selectedUnitId;
    sel.innerHTML = state.units.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === prev ? ' selected' : '') + '>' + esc(u.name) + '</option>';
    }).join('');
    if (!state.units.length) {
      selectedUnitId = null;
      document.getElementById('stage-list').innerHTML = '<p class="empty">' + esc(t('selectUnitFirst')) + '</p>';
      document.getElementById('change-list').innerHTML = '';
      document.getElementById('stages-for-label').textContent = '';
      return;
    }
    if (!prev || !unitById(prev)) selectedUnitId = state.units[0].id;
    sel.value = selectedUnitId;
    var u = unitById(selectedUnitId);
    document.getElementById('stages-for-label').textContent = t('stagesFor', { name: u.name });
    var today = F.todayStr();
    var st = F.sortStagesByDue(stagesForUnit(selectedUnitId), today);
    var list = document.getElementById('stage-list');
    if (!st.length) {
      list.innerHTML = '<p class="empty">' + esc(t('stagesEmpty')) + '</p>';
    } else {
      list.innerHTML = st.map(function (s) {
        var days = F.daysUntilDue(s, today);
        var when = days === null ? '' : days < 0 ? t('overdueBy', { n: num(-days) }) : days === 0 ? t('dueToday') : t('dueIn', { n: num(days) });
        return '<article class="card stage-card ' + F.stageStatus(s, today) + '">' +
          '<div class="card-head"><h3>' + esc(s.name) + '</h3>' + statusBadge(F.stageStatus(s, today)) + '</div>' +
          '<p class="muted">' + esc(t('lifeMonths')) + ': ' + esc(num(s.lifeMonths)) + ' · ' + esc(t('lastChangedLabel')) + ': ' + esc(dstr(s.lastChanged)) + '</p>' +
          '<p>' + esc(t('dueDateLabel')) + ': <strong>' + esc(dstr(F.dueDate(s) || '')) + '</strong> — ' + esc(when) + '</p>' +
          '<p class="muted">' + esc(t('spentOnStage', { cost: taka(F.spentForStage(state.changes, s.id)) })) +
          (s.costPerChange ? ' · ' + esc(t('costPerChange')) + ': ' + esc(taka(s.costPerChange)) : '') + '</p>' +
          (s.note ? '<p>' + esc(s.note) + '</p>' : '') +
          '<div><button class="btn small" data-log-change="' + esc(s.id) + '">' + esc(t('logChange')) + '</button> ' +
          '<button class="btn small" data-edit-stage="' + esc(s.id) + '">' + esc(t('edit')) + '</button> ' +
          '<button class="btn small danger" data-del-stage="' + esc(s.id) + '">' + esc(t('delete')) + '</button></div></article>';
      }).join('');
    }
    // change form stage options
    var cs = document.getElementById('change-stage');
    cs.innerHTML = st.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    // change log for this unit
    var ch = changesForUnit(selectedUnitId).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var cl = document.getElementById('change-list');
    if (!ch.length) {
      cl.innerHTML = '<p class="empty">' + esc(t('changesEmpty')) + '</p>';
    } else {
      cl.innerHTML = ch.map(function (c) {
        var s = state.stages.find(function (x) { return x.id === c.stageId; });
        return '<div class="log-row"><div><strong>' + esc(s ? s.name : '') + '</strong> — ' + esc(dstr(c.date)) +
          ' · ' + esc(taka(c.cost)) + (c.shop ? ' · ' + esc(c.shop) : '') + (c.note ? '<br><span class="muted">' + esc(c.note) + '</span>' : '') + '</div>' +
          '<button class="btn small danger" data-del-change="' + esc(c.id) + '">' + esc(t('delete')) + '</button></div>';
      }).join('');
    }
  }

  // ---- render: TDS tab ----
  function renderTds() {
    var list = document.getElementById('tds-list');
    var rows = state.readings.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!rows.length) {
      list.innerHTML = '<p class="empty">' + esc(t('readingsEmpty')) + '</p>';
      document.getElementById('tds-trend').textContent = '';
      return;
    }
    list.innerHTML = rows.map(function (r) {
      var band = F.tdsBand(r.tds);
      return '<div class="log-row"><div><strong>' + esc(num(r.tds)) + ' ppm</strong> · ' + esc(t(r.source === 'tap' ? 'sourceTap' : 'sourceFiltered')) +
        ' · ' + esc(dstr(r.date)) + ' ' + '<span class="badge badge-tds-' + band + '">' + esc(t('band' + band.charAt(0).toUpperCase() + band.slice(1))) + '</span>' +
        (r.note ? '<br><span class="muted">' + esc(r.note) + '</span>' : '') + '</div>' +
        '<button class="btn small danger" data-del-reading="' + esc(r.id) + '">' + esc(t('delete')) + '</button></div>';
    }).join('');
    var f = rows.filter(function (r) { return r.source === 'filtered'; });
    var trend = document.getElementById('tds-trend');
    if (f.length >= 2) {
      var diff = f[0].tds - f[1].tds;
      trend.textContent = t('tdsTrend') + ': ' + (diff < 0 ? t('tdsDown', { n: num(-diff) }) : diff > 0 ? t('tdsUp', { n: num(diff) }) : t('tdsSame'));
    } else trend.textContent = '';
  }

  function render() {
    applyI18n();
    renderDashboard(); // stats live on the dashboard tab but must stay current in every language
    if (activeTab === 'filters') renderUnits();
    if (activeTab === 'cartridges') renderStages();
    if (activeTab === 'tds') renderTds();
  }

  // ---- forms ----
  function bindForms() {
    // language
    document.getElementById('lang-btn').addEventListener('click', function () {
      state.lang = state.lang === 'en' ? 'bn' : 'en';
      save(); render();
    });
    // tabs
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    });
    // unit search / filter
    document.getElementById('unit-search').addEventListener('input', renderUnits);
    document.getElementById('unit-filter-due').addEventListener('change', renderUnits);

    // unit form
    document.getElementById('unit-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var u = {
        name: document.getElementById('unit-name').value.trim(),
        type: document.getElementById('unit-type').value,
        brand: document.getElementById('unit-brand').value.trim(),
        location: document.getElementById('unit-location').value.trim(),
        installDate: document.getElementById('unit-install').value,
        note: document.getElementById('unit-note').value.trim()
      };
      var errs = F.validateUnit(u);
      if (errs.length) { showError('unit-error', errFor(errs[0])); return; }
      showError('unit-error', '');
      if (editingUnitId) {
        var ex = unitById(editingUnitId);
        Object.assign(ex, u);
        editingUnitId = null;
        document.getElementById('unit-form-title').textContent = t('addUnit');
        toast(t('updated'));
      } else {
        u.id = uid('unit');
        state.units.push(u);
        toast(t('saved'));
      }
      save(); e.target.reset();
      document.getElementById('unit-install').value = F.todayStr();
      render();
    });
    document.getElementById('unit-cancel').addEventListener('click', function () {
      editingUnitId = null;
      document.getElementById('unit-form').reset();
      document.getElementById('unit-install').value = F.todayStr();
      document.getElementById('unit-form-title').textContent = t('addUnit');
      showError('unit-error', '');
    });

    // stage form
    document.getElementById('stage-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!selectedUnitId) { showError('stage-error', t('selectUnitFirst')); return; }
      var s = {
        name: document.getElementById('stage-name').value.trim(),
        lifeMonths: document.getElementById('stage-life').value.trim(),
        lastChanged: document.getElementById('stage-last').value,
        costPerChange: document.getElementById('stage-cost').value.trim(),
        note: document.getElementById('stage-note').value.trim()
      };
      var errs = F.validateStage(s);
      if (errs.length) { showError('stage-error', errFor(errs[0])); return; }
      showError('stage-error', '');
      s.lifeMonths = parseInt(s.lifeMonths, 10);
      s.costPerChange = s.costPerChange === '' ? null : parseInt(s.costPerChange, 10);
      if (editingStageId) {
        var ex = state.stages.find(function (x) { return x.id === editingStageId; });
        Object.assign(ex, s);
        editingStageId = null;
        toast(t('updated'));
      } else {
        s.id = uid('stage');
        s.unitId = selectedUnitId;
        state.stages.push(s);
        toast(t('saved'));
      }
      save(); e.target.reset();
      document.getElementById('stage-last').value = F.todayStr();
      render();
    });
    document.getElementById('stage-unit-select').addEventListener('change', function (e) {
      selectedUnitId = e.target.value;
      renderStages();
    });
    // quick-add templates
    document.querySelectorAll('.tpl-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!selectedUnitId) { showError('stage-error', t('selectUnitFirst')); return; }
        var tpl = F.STAGE_TEMPLATES.find(function (x) { return x.id === b.getAttribute('data-tpl'); });
        var u = unitById(selectedUnitId);
        var s = {
          id: uid('stage'), unitId: selectedUnitId,
          name: t(DATA.TEMPLATE_I18N[tpl.id]),
          lifeMonths: tpl.lifeMonths,
          lastChanged: u ? u.installDate : F.todayStr(),
          costPerChange: null, note: ''
        };
        state.stages.push(s);
        save(); render();
        toast(t('saved'));
      });
    });

    // change form
    document.getElementById('change-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = {
        stageId: document.getElementById('change-stage').value,
        date: document.getElementById('change-date').value,
        cost: document.getElementById('change-cost').value.trim(),
        shop: document.getElementById('change-shop').value.trim(),
        note: document.getElementById('change-note').value.trim()
      };
      var errs = F.validateChange(c);
      if (errs.length) { showError('change-error', errFor(errs[0])); return; }
      showError('change-error', '');
      c.cost = parseInt(c.cost, 10);
      c.id = uid('chg');
      state.changes.push(c);
      // move the stage's last-changed date forward
      var s = state.stages.find(function (x) { return x.id === c.stageId; });
      if (s) s.lastChanged = c.date;
      save(); e.target.reset();
      document.getElementById('change-date').value = F.todayStr();
      render();
      toast(t('changeDone'));
    });

    // tds form
    document.getElementById('tds-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = {
        date: document.getElementById('tds-date').value,
        tds: document.getElementById('tds-value').value.trim(),
        source: document.getElementById('tds-source').value,
        note: document.getElementById('tds-note').value.trim()
      };
      var errs = F.validateReading(r);
      if (errs.length) { showError('tds-error', errFor(errs[0])); return; }
      showError('tds-error', '');
      r.tds = parseInt(r.tds, 10);
      r.id = uid('tds');
      state.readings.push(r);
      save(); e.target.reset();
      document.getElementById('tds-date').value = F.todayStr();
      render();
      toast(t('saved'));
    });

    // delegated delete/edit buttons
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-del-unit],[data-edit-unit],[data-del-stage],[data-edit-stage],[data-log-change],[data-del-change],[data-del-reading]');
      if (!b) return;
      if (b.hasAttribute('data-del-unit')) {
        var uidDel = b.getAttribute('data-del-unit');
        if (!window.confirm(t('confirmDeleteUnit'))) return;
        state.stages = state.stages.filter(function (s) { return s.unitId !== uidDel; });
        state.changes = state.changes.filter(function (c) {
          return state.stages.some(function (s) { return s.id === c.stageId; });
        });
        state.units = state.units.filter(function (u) { return u.id !== uidDel; });
        if (selectedUnitId === uidDel) selectedUnitId = null;
        save(); render(); toast(t('deleted'));
      }
      if (b.hasAttribute('data-edit-unit')) {
        var u = unitById(b.getAttribute('data-edit-unit'));
        if (!u) return;
        editingUnitId = u.id;
        document.getElementById('unit-name').value = u.name;
        document.getElementById('unit-type').value = u.type;
        document.getElementById('unit-brand').value = u.brand || '';
        document.getElementById('unit-location').value = u.location || '';
        document.getElementById('unit-install').value = u.installDate;
        document.getElementById('unit-note').value = u.note || '';
        document.getElementById('unit-form-title').textContent = t('edit') + ': ' + u.name;
        document.getElementById('unit-name').focus();
      }
      if (b.hasAttribute('data-del-stage')) {
        var sid = b.getAttribute('data-del-stage');
        if (!window.confirm(t('confirmDeleteStage'))) return;
        state.stages = state.stages.filter(function (s) { return s.id !== sid; });
        state.changes = state.changes.filter(function (c) { return c.stageId !== sid; });
        save(); render(); toast(t('deleted'));
      }
      if (b.hasAttribute('data-edit-stage')) {
        var s = state.stages.find(function (x) { return x.id === b.getAttribute('data-edit-stage'); });
        if (!s) return;
        editingStageId = s.id;
        document.getElementById('stage-name').value = s.name;
        document.getElementById('stage-life').value = s.lifeMonths;
        document.getElementById('stage-last').value = s.lastChanged;
        document.getElementById('stage-cost').value = s.costPerChange == null ? '' : s.costPerChange;
        document.getElementById('stage-note').value = s.note || '';
        document.getElementById('stage-name').focus();
      }
      if (b.hasAttribute('data-log-change')) {
        document.getElementById('change-stage').value = b.getAttribute('data-log-change');
        document.getElementById('change-date').focus();
        document.getElementById('change-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (b.hasAttribute('data-del-change')) {
        var cid = b.getAttribute('data-del-change');
        if (!window.confirm(t('confirmDeleteChange'))) return;
        state.changes = state.changes.filter(function (c) { return c.id !== cid; });
        save(); render(); toast(t('deleted'));
      }
      if (b.hasAttribute('data-del-reading')) {
        var rid = b.getAttribute('data-del-reading');
        if (!window.confirm(t('confirmDeleteReading'))) return;
        state.readings = state.readings.filter(function (r) { return r.id !== rid; });
        save(); render(); toast(t('deleted'));
      }
    });

    // settings: export / import / erase
    document.getElementById('export-btn').addEventListener('click', function () {
      var payload = JSON.stringify({
        app: 'water-filter-bd', version: 1, lang: state.lang,
        units: state.units, stages: state.stages, changes: state.changes, readings: state.readings
      }, null, 2);
      var blob = new Blob([payload], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'water-filter-bd-export.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast(t('exportDone'));
    });
    document.getElementById('import-btn').addEventListener('click', function () {
      document.getElementById('import-file').click();
    });
    document.getElementById('import-file').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var err = F.validateImport(data);
          if (err) { toast(t('importBad')); return; }
          state.lang = data.lang === 'bn' ? 'bn' : 'en';
          state.units = data.units; state.stages = data.stages;
          state.changes = data.changes; state.readings = data.readings;
          selectedUnitId = null;
          save(); render();
          toast(t('importDone'));
        } catch (ex) { toast(t('importBad')); }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    document.getElementById('erase-btn').addEventListener('click', function () {
      var word = window.prompt(t('erasePrompt'));
      if (word === null) return;
      if (word.trim() !== 'DELETE') { toast(t('eraseWrong')); return; }
      var lang = state.lang;
      state = freshState();
      state.lang = lang;
      selectedUnitId = null; editingUnitId = null; editingStageId = null;
      save(); render();
      toast(t('eraseDone'));
    });
  }

  // ---- init ----
  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('unit-install').value = F.todayStr();
    document.getElementById('stage-last').value = F.todayStr();
    document.getElementById('change-date').value = F.todayStr();
    document.getElementById('tds-date').value = F.todayStr();
    bindForms();
    showTab('dashboard');
  });
})();
