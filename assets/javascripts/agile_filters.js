// Agile Board — chip-based filter engine.
// Hydrates filter chips from URL params, syncs hidden v[]/op/c[]/sort inputs
// into #query_form so the native Apply submit carries them. Does NOT touch
// Sortable drag (agile_board.js owns that).
(function () {
  'use strict';

  var OPTIONS = {};        // {status:[[id,name]], priority:[...], ...} from #filter-data
  var state = { v: {}, op: {} };   // active filter values: v[field]=['1','2'], op[field]='='

  // filter type definitions
  var TYPES = [
    { key: 'status_id',    label: 'Status',       options: 'status' },
    { key: 'priority_id',  label: 'Priority',     options: 'priority' },
    { key: 'tracker_id',   label: 'Tracker',      options: 'tracker' },
    { key: 'assigned_to_id', label: 'Assignee',   options: 'assignee' },
    { key: 'story_points', label: 'Story Points', sp: true },
    { key: 'difficulty',   label: 'Difficulty',   options: 'difficulty' }
  ];

  // ---------- URL parse ----------
  function parseURL() {
    var p = new URLSearchParams(location.search);
    var v = {}, op = {};
    p.forEach(function (val, key) {
      var m;
      if ((m = key.match(/^v\[(.+)\]\[\]$/))) { (v[m[1]] = v[m[1]] || []).push(val); }
      else if ((m = key.match(/^op\[(.+)\]$/))) { op[m[1]] = val; }
    });
    return { v: v, op: op };
  }

  function val2label(typeKey, val) {
    var t = TYPES.find(function (x) { return x.key === typeKey; });
    if (!t || !t.options) return val;
    var pair = (OPTIONS[t.options] || []).find(function (o) { return String(o[0]) === String(val); });
    return pair ? pair[1] : val;
  }

  function summarize(typeKey) {
    var vals = state.v[typeKey] || [];
    if (typeKey === 'story_points') {
      var op = state.op[typeKey] || '=';
      if (op === '!*') return 'no points';
      if (op === '*') return 'has points';
      return op + ' ' + (vals[0] || '') + (op === '><' && vals[1] ? '–' + vals[1] : '');
    }
    if (!vals.length) return 'any';
    return vals.map(function (v) { return val2label(typeKey, v); }).join(', ');
  }

  // ---------- render chips ----------
  function chipEl(t) {
    var el = document.createElement('div');
    el.className = 'chip active';
    el.dataset.type = t.key;
    // static skeleton only (hardcoded labels); dynamic summary set via textContent
    el.innerHTML = '<span class="k"></span><span class="v"></span><span class="car">▾</span><span class="cx" data-x title="Remove">×</span>';
    el.querySelector('.k').textContent = t.label;          // trusted (TYPES)
    el.querySelector('.v').textContent = summarize(t.key); // untrusted option names → textContent
    return el;
  }

  function renderChips() {
    var box = document.getElementById('filter-chips');
    if (!box) return;
    box.innerHTML = '';
    TYPES.forEach(function (t) {
      if ((state.v[t.key] && state.v[t.key].length) || (t.sp && state.op[t.key]) ||
          (state.v[t.key] !== undefined)) {
        // show chip if this type is active (has an entry in state.v, even empty for sp)
        if (state.v[t.key] !== undefined) box.appendChild(chipEl(t));
      }
    });
    // "+ Add filter"
    var add = document.createElement('div');
    add.className = 'chip add';
    add.dataset.add = '1';
    add.innerHTML = '+ Add filter';
    box.appendChild(add);
  }

  // ---------- hidden inputs sync ----------
  function syncInputs() {
    var box = document.getElementById('filter-inputs');
    if (!box) return;
    box.innerHTML = '';
    // filters
    Object.keys(state.v).forEach(function (field) {
      var op = state.op[field];
      if (op) {
        var oi = document.createElement('input');
        oi.type = 'hidden'; oi.name = 'op[' + field + ']'; oi.value = op;
        box.appendChild(oi);
      }
      (state.v[field] || []).forEach(function (val) {
        var vi = document.createElement('input');
        vi.type = 'hidden'; vi.name = 'v[' + field + '][]'; vi.value = val;
        box.appendChild(vi);
      });
    });
    // display fields (c[]) from .fchip.on
    var fc = document.querySelectorAll('#field-chips .fchip.on');
    fc.forEach(function (el) {
      var ci = document.createElement('input');
      ci.type = 'hidden'; ci.name = 'c[]'; ci.value = el.dataset.field;
      box.appendChild(ci);
    });
    var cnt = document.getElementById('fieldCount');
    if (cnt) cnt.textContent = fc.length;
  }

  function render() { renderChips(); syncInputs(); }

  // ---------- popovers ----------
  function closePopovers() {
    document.querySelectorAll('.chip-pop').forEach(function (p) { p.remove(); });
  }

  function openPopover(t, anchor) {
    closePopovers();
    var pop = document.createElement('div');
    pop.className = 'chip-pop';
    if (t.sp) {
      var op = state.op[t.key] || '=';
      var vals = state.v[t.key] || [];
      var row = document.createElement('div');
      row.className = 'sp-row';
      var sel = document.createElement('select');
      sel.dataset.spOp = '1';
      ['=','>=','<=','><','!*','*'].forEach(function (o) {
        var optEl = document.createElement('option');
        optEl.textContent = o; if (o === op) optEl.selected = true;
        sel.appendChild(optEl);
      });
      var inp0 = document.createElement('input');
      inp0.type = 'number'; inp0.step = '0.5'; inp0.dataset.spV0 = '1';
      inp0.value = vals[0] || ''; inp0.placeholder = 'pts';
      row.appendChild(sel); row.appendChild(inp0);
      pop.appendChild(row);
      if (op === '><') {
        var r2 = document.createElement('div');
        r2.className = 'sp-row';
        var inp1 = document.createElement('input');
        inp1.type = 'number'; inp1.step = '0.5'; inp1.dataset.spV1 = '1';
        inp1.value = vals[1] || ''; inp1.placeholder = 'to';
        r2.appendChild(inp1);
        pop.appendChild(r2);
      }
      pop.addEventListener('input', function () {
        var newOp = pop.querySelector('[data-sp-op]').value;
        state.op[t.key] = newOp;
        var v0 = pop.querySelector('[data-sp-v0]').value;
        var arr = v0 === '' ? [] : [v0];
        if (newOp === '><') {
          var v1 = pop.querySelector('[data-sp-v1]');
          if (!v1) { openPopover(t, anchor); return; }   // re-open to add 2nd input
          if (v1.value !== '') arr.push(v1.value);
        }
        state.v[t.key] = arr;
        // update chip summary in place
        var chip = document.querySelector('.chip[data-type="' + t.key + '"] .v');
        if (chip) chip.textContent = summarize(t.key);
        syncInputs();
      });
    } else {
      (OPTIONS[t.options] || []).forEach(function (opt) {
        var id = 'pop_' + t.key + '_' + opt[0];
        var lab = document.createElement('label');
        var checked = (state.v[t.key] || []).indexOf(String(opt[0])) !== -1;
        var cb = document.createElement('input');
        cb.type = 'checkbox'; cb.dataset.val = opt[0]; if (checked) cb.checked = true;
        lab.appendChild(cb);
        lab.appendChild(document.createTextNode(' ' + opt[1]));   // opt[1] = admin-editable name → text node
        lab.querySelector('input').addEventListener('change', function () {
          var arr = state.v[t.key] || [];
          if (this.checked) { if (arr.indexOf(String(opt[0])) === -1) arr.push(String(opt[0])); }
          else { arr = arr.filter(function (x) { return x !== String(opt[0]); }); }
          state.v[t.key] = arr;
          state.op[t.key] = '=';
          var chip = document.querySelector('.chip[data-type="' + t.key + '"] .v');
          if (chip) chip.textContent = summarize(t.key);
          syncInputs();
        });
        pop.appendChild(lab);
      });
    }
    anchor.appendChild(pop);
  }

  function openAddMenu(anchor) {
    closePopovers();
    var pop = document.createElement('div');
    pop.className = 'chip-pop';
    var added = 0;
    TYPES.forEach(function (t) {
      if (state.v[t.key] === undefined) {
        added++;
        var lab = document.createElement('label');
        lab.innerHTML = '<input type="checkbox"> ' + t.label;
        lab.querySelector('input').addEventListener('change', function () {
          if (this.checked) {
            state.v[t.key] = [];
            if (t.sp) state.op[t.key] = '=';
            render();
            var newChip = document.querySelector('.chip[data-type="' + t.key + '"]');
            if (newChip) openPopover(t, newChip);
          }
        });
        pop.appendChild(lab);
      }
    });
    if (!added) { pop.innerHTML = '<div class="sp-row" style="color:var(--text-3)">All filters added.</div>'; }
    anchor.appendChild(pop);
  }

  // ---------- events ----------
  function init() {
    try { OPTIONS = JSON.parse(document.getElementById('filter-data').textContent); }
    catch (e) { OPTIONS = {}; }

    var parsed = parseURL();
    state.v = parsed.v;
    state.op = parsed.op;
    // ensure any op without a v entry still shows (e.g. story_points !*)
    Object.keys(state.op).forEach(function (k) { if (state.v[k] === undefined) state.v[k] = []; });

    // display-field toggles
    var fcBox = document.getElementById('field-chips');
    if (fcBox) {
      fcBox.addEventListener('click', function (e) {
        var f = e.target.closest('.fchip');
        if (!f) return;
        e.preventDefault();
        f.classList.toggle('on');
        syncInputs();
      });
    }
    // close fields dropdown on outside click
    var dd = document.getElementById('fieldsDD');
    if (dd) {
      document.addEventListener('click', function (e) {
        if (dd.open && !dd.contains(e.target)) dd.open = false;
      });
    }

    // chip container delegation
    var chips = document.getElementById('filter-chips');
    if (chips) {
      chips.addEventListener('click', function (e) {
        if (e.target.closest('.chip-pop')) return;   // let popover-internal controls handle their own clicks
        var x = e.target.closest('[data-x]');
        if (x) {            // remove filter
          e.preventDefault(); e.stopPropagation();
          var chip = x.closest('.chip');
          if (chip) { delete state.v[chip.dataset.type]; delete state.op[chip.dataset.type]; render(); }
          return;
        }
        var add = e.target.closest('[data-add]');
        if (add) { e.stopPropagation(); openAddMenu(add); return; }
        var chip = e.target.closest('.chip[data-type]');
        if (chip) {
          e.stopPropagation();
          var t = TYPES.find(function (x) { return x.key === chip.dataset.type; });
          if (t) openPopover(t, chip);
        }
      });
    }

    // close popovers on outside click / Escape
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.chip-pop') && !e.target.closest('.chip') && !e.target.closest('[data-add]')) {
        closePopovers();
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePopovers(); });

    render();
  }

  // ---------- public helpers (called from ERB) ----------
  window.showQuerySaveForm = function () {
    var s = document.getElementById('query-save-section');
    if (s) { s.style.display = 'block'; var f = s.querySelector('input[type=text]'); if (f) f.focus(); }
  };
  window.hideQuerySaveForm = function () {
    var s = document.getElementById('query-save-section');
    if (s) s.style.display = 'none';
  };

  window.clearAgileFilters = function (form) {
    state = { v: {}, op: {} };
    // reset display fields to default
    document.querySelectorAll('#field-chips .fchip').forEach(function (el) {
      el.classList.toggle('on', ['id', 'subject', 'priority', 'assigned_to', 'story_points'].indexOf(el.dataset.field) !== -1);
    });
    render();
    if (form) form.submit();
  };

  window.saveCardPreferences = function () {
    var fields = Array.prototype.map.call(document.querySelectorAll('#field-chips .fchip.on'), function (el) { return el.dataset.field; });
    if (!fields.length) { alert('Select at least one field.'); return; }
    var projectId = window.projectIdentifier || (location.pathname.match(/projects\/([^/]+)/) || [])[1];
    fetch('/projects/' + projectId + '/agile_board/save_card_preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json',
                 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').getAttribute('content') },
      body: JSON.stringify({ card_fields: fields })
    }).then(function (r) { return r.json(); })
      .then(function (d) { if (!d.success) throw new Error(d.error || 'failed'); alert('Saved as your default card fields.'); })
      .catch(function (e) { alert('Could not save: ' + e.message); });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
