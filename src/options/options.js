/**
 * Options page: every setting auto-saves to chrome.storage.sync on change.
 */
(function () {
  'use strict';

  const D = globalThis.AkriviaDefaults;
  const form = document.getElementById('form');
  const savedEl = document.getElementById('saved');
  let settings = D.withDefaults({});
  let savedTimer = null;

  function applyTheme() {
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function flash(text) {
    savedEl.textContent = text || 'Saved';
    savedEl.classList.add('show');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => savedEl.classList.remove('show'), 1400);
  }

  /** Write the settings into the form controls. */
  function fill() {
    form.querySelectorAll('[data-dur]').forEach((input) => {
      const total = Number(settings[input.dataset.dur]) || 0;
      input.value = input.dataset.part === 'h' ? Math.floor(total / 60) : total % 60;
    });
    for (const key of ['halfDay', 'notifyReminder', 'notifyDone', 'notifyBreak', 'showCard']) {
      form.elements[key].checked = Boolean(settings[key]);
    }
    form.elements.reminderMinutes.value = settings.reminderMinutes;
    form.elements.theme.value = settings.theme;
    form.querySelectorAll('input[name="mode"]').forEach((r) => { r.checked = r.value === settings.mode; });
    form.querySelectorAll('input[name="timeFormat"]').forEach((r) => { r.checked = r.value === String(settings.timeFormat); });
    form.elements.reminderMinutes.disabled = !settings.notifyReminder;
  }

  const clampInt = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

  /** Read the form back into a settings patch. */
  function read() {
    const patch = {};
    const durs = {};
    form.querySelectorAll('[data-dur]').forEach((input) => {
      const key = input.dataset.dur;
      durs[key] = durs[key] || { h: 0, m: 0 };
      durs[key][input.dataset.part] = input.dataset.part === 'h' ? clampInt(input.value, 0, 23) : clampInt(input.value, 0, 59);
    });
    for (const key of Object.keys(durs)) patch[key] = durs[key].h * 60 + durs[key].m;
    // A zero work target makes no sense; keep the previous value instead.
    for (const key of ['requiredMinutes', 'halfDayMinutes', 'shiftMinutes']) {
      if (!patch[key]) patch[key] = settings[key];
    }
    for (const key of ['halfDay', 'notifyReminder', 'notifyDone', 'notifyBreak', 'showCard']) {
      patch[key] = form.elements[key].checked;
    }
    patch.reminderMinutes = clampInt(form.elements.reminderMinutes.value, 1, 120);
    patch.theme = form.elements.theme.value;
    const mode = form.querySelector('input[name="mode"]:checked');
    patch.mode = mode ? mode.value : 'net';
    const fmt = form.querySelector('input[name="timeFormat"]:checked');
    patch.timeFormat = fmt ? fmt.value : '12';
    return patch;
  }

  async function save() {
    settings = Object.assign(settings, read());
    await chrome.storage.sync.set(settings);
    fill(); // normalise clamped values
    applyTheme();
    flash('Saved');
  }

  form.addEventListener('change', save);
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });

  document.getElementById('reset-position').addEventListener('click', async () => {
    await chrome.storage.local.remove('cardPos');
    flash('Card moved to the bottom-right');
  });

  document.getElementById('reset-settings').addEventListener('click', async () => {
    settings = D.withDefaults({});
    await chrome.storage.sync.set(settings);
    fill();
    applyTheme();
    flash('Defaults restored');
  });

  document.getElementById('clear-history').addEventListener('click', async () => {
    if (!window.confirm('Delete all stored daily summaries?')) return;
    await chrome.storage.local.remove(['history', 'liveState', 'notified']);
    flash('History cleared');
  });

  // Keep the page in sync when settings change elsewhere (e.g. the card's theme button).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    chrome.storage.sync.get(null).then((s) => {
      settings = D.withDefaults(s);
      fill();
      applyTheme();
    });
  });

  chrome.storage.sync.get(null).then((s) => {
    settings = D.withDefaults(s);
    fill();
    applyTheme();
  });
})();
