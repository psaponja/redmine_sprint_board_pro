// Sprint Board Pro — inline edit of Sprint / Story Points / Difficulty on the issue show page.
// Click the value -> input/select appears -> Enter/blur saves via update_issue -> Esc cancels.
(function () {
  'use strict';

  function init() {
    var container = document.getElementById('sbp-issue-fields');
    if (!container) return;

    var meta = document.querySelector('meta[name="csrf-token"]');
    var csrfToken = meta ? meta.content : null;
    var issueId = container.getAttribute('data-issue-id');
    var projectId = container.getAttribute('data-project-id');
    var lockVersion = container.getAttribute('data-lock-version');

    container.addEventListener('click', function (e) {
      var valueEl = e.target.closest('.js-inline-edit-value');
      if (!valueEl) return;
      if (valueEl.querySelector('input, select')) return; // already editing
      beginEdit(valueEl);
    });

    function beginEdit(valueEl) {
      var field = valueEl.getAttribute('data-field');
      var type = valueEl.getAttribute('data-type');
      var current = valueEl.getAttribute('data-value');
      // Snapshot the original (server-rendered) children so we can restore on cancel/error.
      var originalClone = valueEl.cloneNode(true);

      function restoreOriginal() {
        while (valueEl.firstChild) valueEl.removeChild(valueEl.firstChild);
        while (originalClone.firstChild) valueEl.appendChild(originalClone.firstChild);
      }

      var control;
      if (type === 'select') {
        control = document.createElement('select');
        var blank = document.createElement('option');
        blank.value = '';
        blank.textContent = field === 'sprint_id' ? 'Not assigned' : '-';
        control.appendChild(blank);
        var opts = [];
        try { opts = JSON.parse(valueEl.getAttribute('data-options')) || []; } catch (err) { opts = []; }
        opts.forEach(function (pair) {
          var o = document.createElement('option');
          o.value = pair[0];
          o.textContent = pair[1];
          if (String(pair[0]) === String(current)) o.selected = true;
          control.appendChild(o);
        });
      } else {
        control = document.createElement('input');
        control.type = 'number';
        control.min = '0';
        control.step = 'any';
        control.value = current || '';
      }
      control.className = 'js-inline-edit-control';

      valueEl.innerHTML = '';
      valueEl.appendChild(control);
      control.focus();
      if (typeof control.select === 'function') { try { control.select(); } catch (err) {} }

      var done = false;
      function finish(save) {
        if (done) return;
        done = true;
        if (save) {
          saveValue(valueEl, field, control.value, restoreOriginal);
        } else {
          restoreOriginal();
        }
      }

      control.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      });
      control.addEventListener('blur', function () { finish(true); });
    }

    function saveValue(valueEl, field, newValue, restoreOriginal) {
      var body = new URLSearchParams();
      body.append('id', issueId);
      body.append('lock_version', lockVersion);
      body.append(field, newValue);

      fetch('/projects/' + projectId + '/agile_board/update_issue', {
        method: 'POST',
        headers: {
          'X-CSRF-Token': csrfToken,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
        },
        body: body.toString()
      }).then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok || !data.success) throw data;
          return data;
        });
      }).then(function (data) {
        lockVersion = data.lock_version;
        container.setAttribute('data-lock-version', lockVersion);
        renderValue(valueEl, field, data);
      }).catch(function (data) {
        restoreOriginal();
        var msg = (data && data.error) ? data.error : 'Save failed';
        alert(msg);
      });
    }

    function renderValue(valueEl, field, data) {
      // Build nodes with DOM methods + textContent so server values are never parsed as HTML.
      while (valueEl.firstChild) valueEl.removeChild(valueEl.firstChild);
      if (field === 'sprint_id') {
        if (data.sprint_id) {
          var a = document.createElement('a');
          a.href = '/projects/' + projectId + '/sprints/' + encodeURIComponent(data.sprint_id);
          a.textContent = data.sprint_name || '';
          valueEl.appendChild(a);
        } else {
          valueEl.textContent = 'Not assigned';
        }
        valueEl.setAttribute('data-value', data.sprint_id || '');
      } else if (field === 'difficulty') {
        var d = data.difficulty;
        valueEl.textContent = d ? (d.charAt(0).toUpperCase() + d.slice(1)) : '-';
        valueEl.setAttribute('data-value', d || '');
      } else { // story_points
        valueEl.textContent = data.story_points ? String(data.story_points) : '-';
        valueEl.setAttribute('data-value', data.story_points || '');
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
