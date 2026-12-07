/**
 * Options page: sectioned settings with auto-save, shift profile editor,
 * live card preview, data export / backup / restore, and first-run onboarding.
 */
(function () {
  'use strict';

  const ST = globalThis.AkriviaStorage;
  const I18N = globalThis.AkriviaI18n;
  const C = globalThis.AkriviaCalc;
  const INS = globalThis.AkriviaInsights;
  const D = globalThis.AkriviaDom;
  const t = I18N.t;
  const $ = (id) => document.getElementById(id);
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

  let settings = ST.withDefaults({});
  let history = {};
  let preview = null;
  let toastTimer = null;

  /* ------------------------------- helpers ------------------------------- */

  const minToTime = (min) => String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  const timeToMin = (v) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(v || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const dayName = (d, style) => new Date(2026, 1, 1 + d).toLocaleDateString(I18N.locale(), { weekday: style || 'short' }); // 2026-02-01 is a Sunday

  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 1600);
  }

  function applyTheme() {
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function fillIcons(rootEl) {
    (rootEl || document).querySelectorAll('[data-icon]').forEach((el) => {
      el.replaceChildren(D.icon(el.dataset.icon, Number(el.dataset.size) || 16));
    });
  }

  async function save(patch, message) {
    settings = ST.withDefaults(Object.assign({}, settings, patch || {}));
    await chrome.storage.sync.set(settings);
    applyTheme();
    renderPreview();
    renderWeeklyHint();
    toast(message || t('toast.saved'));
  }

  function confirmDialog(title, text, okLabel) {
    return new Promise((resolve) => {
      const dlg = $('confirm');
      $('confirm-title').textContent = title;
      $('confirm-text').textContent = text;
      $('confirm-ok').textContent = okLabel;
      dlg.returnValue = '';
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
      dlg.showModal();
    });
  }

  function download(name, mime, text) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = D.h('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* --------------------------- simple fields ---------------------------- */

  function fillFields() {
    document.querySelectorAll('[data-key]').forEach((el) => {
      const key = el.dataset.key;
      const v = settings[key];
      if (el.type === 'checkbox') el.checked = Boolean(v);
      else if (el.type === 'radio') el.checked = String(v) === el.value;
      else if (el.dataset.kind === 'time') el.value = minToTime(v);
      else el.value = String(v);
    });
    document.querySelectorAll('[data-dur]').forEach((el) => {
      const total = Number(settings[el.dataset.dur]) || 0;
      el.value = el.dataset.part === 'h' ? Math.floor(total / 60) : total % 60;
    });
    $('reminderMinutes').disabled = !settings.notifyReminder;
    $('breakNudgeMinutes').disabled = !settings.notifyBreakNudge;
    document.querySelectorAll('[data-key="quietStartMin"], [data-key="quietEndMin"]').forEach((el) => { el.disabled = !settings.quietHoursEnabled; });
    renderWorkingDays();
    renderProfileSelect();
    renderWeeklyHint();
  }

  function readField(el) {
    const key = el.dataset.key;
    if (el.type === 'checkbox') return Boolean(el.checked);
    if (el.type === 'radio') return el.value;
    if (el.dataset.kind === 'time') return timeToMin(el.value);
    if (el.type === 'number') return Number(el.value);
    return key === 'timeFormat' ? String(el.value) : el.value;
  }

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.closest('.op-profiles') || el.closest('#break-allowances') || el.closest('dialog')) return;
    if (el.dataset.key) {
      const value = readField(el);
      if (value === null || (typeof value === 'number' && !Number.isFinite(value))) return;
      save({ [el.dataset.key]: value }).then(fillFields);
    } else if (el.dataset.dur) {
      const parts = document.querySelectorAll('[data-dur="' + el.dataset.dur + '"]');
      let total = 0;
      parts.forEach((p) => { total += p.dataset.part === 'h' ? (Number(p.value) || 0) * 60 : (Number(p.value) || 0); });
      save({ [el.dataset.dur]: total }).then(fillFields);
    }
  });

  function renderWorkingDays() {
    const box = $('working-days');
    D.clear(box);
    DAY_ORDER.forEach((d) => {
      const input = D.h('input', { type: 'checkbox', value: String(d), 'aria-label': dayName(d, 'long') });
      input.checked = settings.workingDays.includes(d);
      input.addEventListener('change', () => {
        const days = Array.from(box.querySelectorAll('input:checked')).map((i) => Number(i.value));
        save({ workingDays: days });
      });
      box.appendChild(D.h('label', { class: 'op-day' }, input, D.h('span', { text: dayName(d) })));
    });
  }

  function renderProfileSelect() {
    const sel = $('activeProfileId');
    D.clear(sel);
    sel.appendChild(D.h('option', { value: 'auto', text: t('options.auto') }));
    settings.profiles.forEach((p) => sel.appendChild(D.h('option', { value: p.id, text: p.name })));
    sel.value = settings.activeProfileId;
    const lang = $('language');
    D.clear(lang);
    I18N.locales().forEach((l) => lang.appendChild(D.h('option', { value: l.code, text: l.name })));
    lang.value = settings.language;
  }

  function renderWeeklyHint() {
    const tg = ST.weeklyTargets(Object.assign({}, settings, { weeklyTargetMinutes: 0 }));
    $('weekly-hint').textContent = t('options.weeklyHint', { auto: C.formatShort(tg.weeklySec), days: settings.workingDays.length });
  }

  /* ------------------------------ profiles ------------------------------ */

  function saveProfiles(profiles, msg) {
    return save({ profiles }, msg).then(() => { renderProfiles(); renderAllowances(); renderProfileSelect(); });
  }

  function renderProfiles() {
    const list = $('profile-list');
    D.clear(list);
    settings.profiles.forEach((p, index) => {
      const update = (patch) => {
        const profiles = settings.profiles.map((x) => (x.id === p.id ? Object.assign({}, x, patch) : x));
        saveProfiles(profiles);
      };
      const name = D.h('input', { class: 'alc-input', type: 'text', value: p.name, maxlength: '40', 'aria-label': t('options.profileName') });
      name.addEventListener('change', () => update({ name: name.value }));
      const del = D.h('button', { class: 'alc-icon-btn', type: 'button', 'aria-label': t('options.deleteProfile', { name: p.name }), title: t('options.deleteProfile', { name: p.name }), disabled: settings.profiles.length <= 1 }, D.icon('trash', 16));
      del.addEventListener('click', async () => {
        if (await confirmDialog(t('options.deleteProfile', { name: p.name }), t('options.deleteProfileText'), t('options.delete'))) {
          saveProfiles(settings.profiles.filter((x) => x.id !== p.id), t('toast.deleted'));
        }
      });
      const field = (labelKey, control) => D.h('label', null, t(labelKey), control);
      const match = D.h('input', { class: 'alc-input', type: 'text', value: p.match, maxlength: '40', placeholder: 'e.g. night' });
      match.addEventListener('change', () => update({ match: match.value }));
      const start = D.h('input', { class: 'alc-input', type: 'time', value: minToTime(p.startMin) });
      start.addEventListener('change', () => { const v = timeToMin(start.value); if (v != null) update({ startMin: v }); });
      const end = D.h('input', { class: 'alc-input', type: 'time', value: minToTime(p.endMin) });
      end.addEventListener('change', () => { const v = timeToMin(end.value); if (v != null) update({ endMin: v }); });
      const reqH = D.h('input', { class: 'alc-input', type: 'number', min: '0', max: '23', value: String(Math.floor(p.requiredMinutes / 60)), 'aria-label': t('options.hours') });
      const reqM = D.h('input', { class: 'alc-input', type: 'number', min: '0', max: '59', value: String(p.requiredMinutes % 60), 'aria-label': t('options.minutes') });
      const reqChange = () => update({ requiredMinutes: (Number(reqH.value) || 0) * 60 + (Number(reqM.value) || 0) });
      reqH.addEventListener('change', reqChange);
      reqM.addEventListener('change', reqChange);
      const brk = D.h('input', { class: 'alc-input', type: 'number', min: '0', max: '600', value: String(p.allowedBreakMinutes) });
      brk.addEventListener('change', () => update({ allowedBreakMinutes: Number(brk.value) || 0 }));
      const mode = D.h('select', { class: 'alc-select' },
        D.h('option', { value: 'net', text: t('mode.net') }), D.h('option', { value: 'gross', text: t('mode.gross') }));
      mode.value = p.mode;
      mode.addEventListener('change', () => update({ mode: mode.value }));
      const days = D.h('div', { class: 'op-days', role: 'group', 'aria-label': t('options.autoDays') });
      DAY_ORDER.forEach((d) => {
        const cb = D.h('input', { type: 'checkbox', 'aria-label': dayName(d, 'long') });
        cb.checked = p.weekdays.includes(d);
        cb.addEventListener('change', () => {
          const wd = Array.from(days.querySelectorAll('input')).map((x, i) => (x.checked ? DAY_ORDER[i] : null)).filter((x) => x !== null);
          update({ weekdays: wd });
        });
        days.appendChild(D.h('label', { class: 'op-day' }, cb, D.h('span', { text: dayName(d).slice(0, 2) })));
      });
      const head = D.h('div', { class: 'op-profile-head' }, name,
        index === 0 ? D.h('span', { class: 'alc-badge op-profile-badge', 'data-tone': 'info', text: t('options.primary') }) : null, del);
      list.appendChild(D.h('article', { class: 'op-profile', 'aria-label': p.name }, head,
        D.h('div', { class: 'op-profile-grid' },
          field('options.start', start), field('options.end', end),
          D.h('label', null, t('options.required'), D.h('span', { class: 'op-dur' }, reqH, 'h', reqM, 'm')),
          field('options.allowedBreak', brk),
          field('options.mode', mode), field('options.match', match)),
        D.h('div', null, D.h('div', { class: 'alc-label', text: t('options.autoDays'), style: 'margin-bottom:4px' }), days)));
    });
  }

  function renderAllowances() {
    const box = $('break-allowances');
    D.clear(box);
    settings.profiles.forEach((p) => {
      const input = D.h('input', { class: 'alc-input', type: 'number', min: '0', max: '600', value: String(p.allowedBreakMinutes), 'aria-label': p.name });
      input.addEventListener('change', () => {
        saveProfiles(settings.profiles.map((x) => (x.id === p.id ? Object.assign({}, x, { allowedBreakMinutes: Number(input.value) || 0 }) : x)));
      });
      box.append(D.h('span', { text: p.name }), input);
    });
  }

  $('add-profile').addEventListener('click', () => {
    const base = settings.profiles[0] || ST.DEFAULT_PROFILES[0];
    const p = Object.assign({}, base, { id: 'p' + Date.now().toString(36), name: t('options.newProfile'), match: '', weekdays: [] });
    saveProfiles(settings.profiles.concat([p]), t('toast.added')).then(() => {
      const inputs = $('profile-list').querySelectorAll('.op-profile-head .alc-input');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
  });
  $('reset-profiles').addEventListener('click', async () => {
    if (await confirmDialog(t('options.resetProfiles'), t('options.resetProfilesText'), t('options.resetBtn'))) {
      settings.activeProfileId = 'auto';
      saveProfiles(JSON.parse(JSON.stringify(ST.DEFAULT_PROFILES)), t('toast.restored'));
    }
  });

  /* ------------------------------- preview ------------------------------- */

  const at = (h, m, s) => h * 3600 + m * 60 + (s || 0);
  const SAMPLE = [[13, 28, 55, 'in'], [13, 26, 30, 'out'], [13, 26, 6, 'in'], [12, 58, 43, 'out'], [12, 54, 3, 'in'], [12, 44, 59, 'out'],
    [12, 3, 14, 'in'], [12, 2, 50, 'out'], [10, 23, 27, 'in'], [10, 12, 14, 'out'], [10, 8, 45, 'in'], [10, 8, 15, 'out'], [8, 49, 48, 'in']]
    .map(([h, m, s, type]) => ({ sec: at(h, m, s), type }));
  const SAMPLE_SHIFT = { name: 'General Shift', startSec: at(9, 0), endSec: at(18, 30), durationSec: at(9, 30) };

  function previewModel() {
    const config = ST.resolveConfig(settings, SAMPLE_SHIFT, 2);
    const result = C.calculate(SAMPLE, { isToday: true, nowSec: at(15, 2, 10), requiredSec: config.requiredSec, allowedBreakSec: config.allowedBreakSec, mode: config.mode, shiftSec: config.shiftSec });
    const insights = INS.analyzeDay(SAMPLE, result, { shiftStartSec: config.shiftStartSec, shiftEndSec: config.shiftEndSec, graceSec: settings.lateGraceMinutes * 60, accidentalSec: settings.accidentalPunchSeconds });
    const tg = ST.weeklyTargets(settings);
    const today = new Date();
    const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const worked = {};
    [at(8, 45), at(8, 20), at(9, 5)].forEach((sec, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); worked[ST.dateKey(d)] = sec; });
    worked[ST.dateKey(today)] = result.workedSec;
    const week = INS.weekSummary(worked, { todayKey: ST.dateKey(today), dailyTargetSec: tg.dailySec, weeklyTargetSec: tg.weeklySec, workingDays: settings.workingDays });
    return { state: 'ok', settings: Object.assign({}, settings), locale: I18N.locale(), result, config, insights, week, month: { days: 5, totalSec: at(41, 10), avgSec: at(8, 14), belowTarget: 2, targetSec: config.requiredSec }, isToday: true };
  }

  async function initPreview() {
    const files = ['src/shared/tokens.css', 'src/ui/components.css', 'src/ui/card.css'];
    const css = (await Promise.all(files.map((f) => fetch(chrome.runtime.getURL(f)).then((r) => r.text()).catch(() => '')))).join('\n');
    preview = globalThis.AkriviaCard.create({
      css,
      t,
      mount: $('preview'),
      density: settings.defaultDensity,
      openSections: { plan: false, week: true, breaks: false, month: false },
      onAction: (action, value) => {
        if (action === 'theme') save({ theme: value }).then(fillFields);
        if (action === 'density') { /* preview only */ }
        if (action === 'copy') return Promise.resolve(true);
        return undefined;
      }
    });
    renderPreview();
  }

  let lastDensity = null;
  function renderPreview() {
    if (!preview) return;
    if (lastDensity !== settings.defaultDensity) { lastDensity = settings.defaultDensity; preview.setDensity(settings.defaultDensity); }
    preview.render(previewModel());
  }

  /* --------------------------------- data -------------------------------- */

  function historyRows() {
    return Object.values(history).filter((r) => r && r.date).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function renderHistoryCount() {
    $('history-count').textContent = t('options.historyCount', { n: historyRows().length, max: ST.HISTORY_DAYS });
  }

  function toCsv(rows) {
    const cols = ['date', 'profile', 'firstIn', 'logout', 'workedSec', 'breakSec', 'breakCount', 'targetWorkSec', 'overtimeSec', 'lateSec', 'needsRegularization', 'status', 'source'];
    const esc = (v) => {
      const s = v === undefined || v === null ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return [cols.join(',')].concat(rows.map((r) => cols.map((c) => esc(r[c])).join(','))).join('\r\n');
  }

  $('export-csv').addEventListener('click', () => download('attendance-history.csv', 'text/csv', toCsv(historyRows())));
  $('export-json').addEventListener('click', () => download('attendance-history.json', 'application/json', JSON.stringify(historyRows(), null, 2)));
  $('backup').addEventListener('click', () => {
    const payload = { app: 'akrivia-logout-calculator', exportedAt: new Date().toISOString(), version: chrome.runtime.getManifest().version, settings };
    download('logout-calculator-settings.json', 'application/json', JSON.stringify(payload, null, 2));
  });
  $('restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = data && data.settings ? data.settings : data;
      if (!incoming || typeof incoming !== 'object') throw new Error('bad file');
      const { settings: migrated } = ST.migrateSettings(incoming);
      if (!(await confirmDialog(t('options.restoreTitle'), t('options.restoreText'), t('options.restoreBtn')))) return;
      settings = migrated;
      await save({}, t('toast.restored'));
      fillFields();
      renderProfiles();
      renderAllowances();
    } catch (_) {
      toast(t('toast.restoreFailed'));
    }
  });
  $('clear-history').addEventListener('click', async () => {
    if (await confirmDialog(t('options.clearHistory'), t('options.clearHistoryText'), t('options.clear'))) {
      await chrome.storage.local.remove(['history', 'liveState', 'notified', 'presence']);
      history = {};
      renderHistoryCount();
      toast(t('toast.cleared'));
    }
  });
  $('reset-all').addEventListener('click', async () => {
    if (await confirmDialog(t('options.reset'), t('options.resetText'), t('options.resetBtn'))) {
      settings = ST.withDefaults({});
      await chrome.storage.sync.clear();
      await save({}, t('toast.restored'));
      fillFields();
      renderProfiles();
      renderAllowances();
    }
  });
  $('reset-position').addEventListener('click', async () => {
    await chrome.storage.local.remove('cardPos');
    toast(t('toast.positionReset'));
  });
  $('change-shortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

  /* ------------------------------ onboarding ----------------------------- */

  let step = 1;
  function showStep(n) {
    step = n;
    const dlg = $('welcome');
    dlg.querySelectorAll('[data-step]').forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
    dlg.querySelectorAll('.op-steps i').forEach((d, i) => d.classList.toggle('is-on', i < n));
    $('w-back').hidden = n === 1;
    $('w-next').textContent = n === 3 ? t('welcome.done') : t('welcome.next');
    if (n === 2) {
      const g = settings.profiles[0];
      $('w-start').value = minToTime(g.startMin);
      $('w-end').value = minToTime(g.endMin);
      $('w-required').value = minToTime(g.requiredMinutes);
      $('w-break').value = String(g.allowedBreakMinutes);
    }
  }
  async function finishWelcome() {
    await chrome.storage.local.set({ onboardingDone: true });
    $('welcome').close();
    if (location.hash === '#welcome') window.history.replaceState(null, '', location.pathname);
  }
  async function saveWelcomeShift() {
    const g = Object.assign({}, settings.profiles[0]);
    const s = timeToMin($('w-start').value);
    const e = timeToMin($('w-end').value);
    const r = timeToMin($('w-required').value);
    if (s != null) g.startMin = s;
    if (e != null) g.endMin = e;
    if (r) g.requiredMinutes = r;
    g.allowedBreakMinutes = Math.max(0, Number($('w-break').value) || 0);
    await saveProfiles([g].concat(settings.profiles.slice(1)));
    fillFields();
  }
  $('w-next').addEventListener('click', async () => {
    if (step === 2) await saveWelcomeShift();
    if (step === 3) finishWelcome(); else showStep(step + 1);
  });
  $('w-back').addEventListener('click', () => showStep(Math.max(1, step - 1)));
  $('w-skip').addEventListener('click', finishWelcome);
  $('welcome').addEventListener('cancel', () => { chrome.storage.local.set({ onboardingDone: true }); });
  $('replay-welcome').addEventListener('click', () => { showStep(1); $('welcome').showModal(); });

  /* ------------------------------ navigation ----------------------------- */

  function initNav() {
    const links = Array.from(document.querySelectorAll('.op-nav a'));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + en.target.id)));
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    document.querySelectorAll('.op-sec').forEach((s) => observer.observe(s));
  }

  /* -------------------------------- init -------------------------------- */

  async function init() {
    settings = await ST.loadSettings();
    I18N.setLocale(settings.language);
    I18N.apply(document);
    fillIcons();
    const local = await ST.loadLocal(['history', 'onboardingDone']);
    history = local.history || {};
    applyTheme();
    const v = 'v' + chrome.runtime.getManifest().version;
    $('nav-version').textContent = v;
    $('about-version').textContent = v;
    fillFields();
    renderProfiles();
    renderAllowances();
    renderHistoryCount();
    initNav();
    initPreview();
    try {
      const cmds = await chrome.commands.getAll();
      const toggle = cmds.find((c) => c.name === 'toggle-card');
      $('shortcut-key').textContent = toggle && toggle.shortcut ? toggle.shortcut : t('options.noShortcut');
    } catch (_) { /* commands API unavailable */ }

    if (location.hash === '#welcome' || !local.onboardingDone) { showStep(1); $('welcome').showModal(); }

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.history) { history = changes.history.newValue || {}; renderHistoryCount(); }
      if (area === 'sync' && changes.theme && changes.theme.newValue !== settings.theme) {
        ST.loadSettings().then((s) => { settings = s; applyTheme(); fillFields(); renderPreview(); });
      }
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); renderPreview(); });
  }

  init();
})();
