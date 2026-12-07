/**
 * Toolbar popup: mini dashboard (today's ring and logout time, week progress,
 * quick actions, history with filters and export).
 */
(function () {
  'use strict';

  const C = globalThis.AkriviaCalc;
  const ST = globalThis.AkriviaStorage;
  const INS = globalThis.AkriviaInsights;
  const I18N = globalThis.AkriviaI18n;
  const D = globalThis.AkriviaDom;
  const t = I18N.t;
  const $ = (id) => document.getElementById(id);
  const FRESH_MS = 3 * 60 * 1000;

  let settings = ST.withDefaults({});
  let live = null;
  let history = {};
  let filter = 'all';
  const ring = globalThis.AkriviaRing.create({ size: 88 });
  $('ring-slot').appendChild(ring.el);

  const short = (s) => C.formatShort(s);

  function applyTheme() {
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function clockMs(ms, seconds) {
    const d = new Date(ms);
    return C.formatClock(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(), { format: settings.timeFormat, seconds: Boolean(seconds) });
  }

  function fillIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.replaceChildren(D.icon(el.dataset.icon, 16));
    });
  }

  /** Current numbers, extrapolated from the last report. */
  function liveNumbers() {
    if (!live || Date.now() - live.updatedAt > FRESH_MS) return null;
    const now = Date.now();
    const elapsed = Math.max(0, (now - live.updatedAt) / 1000);
    const n = { status: live.status, worked: live.workedSec, brk: live.breakSec, remaining: live.remainingSec, logoutAt: live.logoutAt };
    if (n.status === 'working') {
      n.worked += elapsed;
      n.remaining = Math.max(0, (live.logoutAt - now) / 1000);
      if (n.remaining <= 0) n.status = 'done';
    } else if (n.status === 'break') {
      n.brk += elapsed;
      n.logoutAt = now + n.remaining * 1000;
    }
    n.breakLeft = live.allowedBreakSec - n.brk;
    n.over = n.breakLeft < 0 && n.status !== 'done';
    n.tone = n.status === 'done' ? 'done' : n.over ? 'over' : n.status;
    return n;
  }

  function renderToday() {
    const n = liveNumbers();
    $('today').hidden = !n;
    $('no-live').hidden = Boolean(n);
    const chip = $('chip');
    if (!n) {
      chip.dataset.tone = 'idle';
      $('chip-text').textContent = t('status.unknown');
      return;
    }
    chip.dataset.tone = n.tone;
    $('chip-text').textContent = n.status === 'break' ? t('status.break') + ' · ' + short(live.breakStartAt ? (Date.now() - live.breakStartAt) / 1000 : 0)
      : t('status.' + (n.status === 'done' ? 'done' : n.over ? 'over' : 'working'));
    document.querySelector('.pp-hero').dataset.tone = n.tone;
    const label = n.status === 'break' ? t('hero.label.break') : n.status === 'done' ? t('hero.label.done') : t('hero.label.working');
    $('today-label').textContent = label;
    D.setText($('logout'), clockMs(n.logoutAt, false));
    let sentence;
    if (n.status === 'working') sentence = t('hero.toGo', { left: short(n.remaining) }) + ' · ' + (n.over ? t('hero.breakOver', { over: short(-n.breakLeft) }) : t('hero.onTrack'));
    else if (n.status === 'break') sentence = t('popup.workLeft', { dur: short(n.remaining) });
    else {
      const ot = Math.max(0, n.worked - live.targetWorkSec);
      sentence = ot >= 60 ? t('hero.doneOvertime', { ot: short(ot) }) : t('hero.done');
    }
    D.setText($('sentence'), sentence);
    const progress = live.targetWorkSec > 0 ? Math.min(1, n.worked / live.targetWorkSec) : 1;
    ring.update({
      progress,
      breakRatio: live.allowedBreakSec > 0 ? n.brk / live.allowedBreakSec : 0,
      tone: n.tone,
      value: Math.round(progress * 100) + '%',
      caption: t('ring.ofTarget'),
      label: t('ring.label', { pct: Math.round(progress * 100), target: short(live.targetWorkSec), used: short(n.brk), allowed: short(live.allowedBreakSec) })
    });
    D.setText($('first-in'), String(live.labels.firstIn).replace(/:\d{2}(\s|$)/, '$1'));
    D.setText($('worked'), C.formatDuration(n.worked, false));
    D.setText($('break'), C.formatDuration(n.brk, false));
  }

  function renderWeek() {
    const worked = {};
    for (const k of Object.keys(history)) if (Number.isFinite(history[k].workedSec)) worked[k] = history[k].workedSec;
    const n = liveNumbers();
    if (n && live.date === ST.dateKey(new Date())) worked[live.date] = n.worked;
    const tg = ST.weeklyTargets(settings);
    const w = INS.weekSummary(worked, { todayKey: ST.dateKey(new Date()), dailyTargetSec: tg.dailySec, weeklyTargetSec: tg.weeklySec, workingDays: settings.workingDays });
    D.setText($('week-text'), t('week.progress', { worked: short(w.totalSec), target: short(w.weeklyTargetSec) }));
    const carry = $('week-carry');
    carry.dataset.tone = w.carrySec >= 60 ? 'success' : w.carrySec <= -60 ? 'danger' : '';
    D.setText(carry, w.carrySec >= 60 ? t('week.carrySurplus', { dur: short(w.carrySec) }) : w.carrySec <= -60 ? t('week.carryDeficit', { dur: short(-w.carrySec) }) : t('week.carryEven'));
    const pct = Math.round(w.progress * 100);
    const bar = $('week-bar');
    bar.firstElementChild.style.width = pct + '%';
    bar.dataset.tone = pct >= 100 ? 'done' : '';
    bar.setAttribute('aria-valuenow', String(pct));
    const key = JSON.stringify(w.days.map((d) => [d.key, Math.round((d.workedSec || 0) / 60)])) + document.documentElement.dataset.theme;
    const chart = $('week-chart');
    if (chart.dataset.key !== key) {
      chart.dataset.key = key;
      globalThis.AkriviaWeekChart.render(chart, w, { t, locale: I18N.locale() });
    }
  }

  function historyRows() {
    return Object.values(history).filter((r) => r && r.date).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function matches(r) {
    if (filter === 'all') return true;
    if (filter === 'irregular') return Boolean(r.needsRegularization || r.lateSec > 0);
    if (!r.targetWorkSec) return false;
    return filter === 'met' ? r.workedSec >= r.targetWorkSec : r.workedSec < r.targetWorkSec;
  }

  function renderHistory() {
    const all = historyRows();
    const rows = all.filter(matches);
    const box = $('hist');
    D.clear(box);
    $('hist-empty').hidden = rows.length > 0;
    D.setText($('hist-empty'), all.length ? t('popup.noMatch') : t('popup.historyEmpty'));
    for (const r of rows) {
      const [y, m, d] = r.date.split('-').map(Number);
      const day = new Date(y, m - 1, d).toLocaleDateString(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'short' });
      const sub = r.source === 'calendar' ? t('popup.fromCalendar')
        : String(r.firstIn || '').replace(/:\d{2}(\s|$)/, '$1') + ' → ' + String(r.logout || '').replace(/:\d{2}(\s|$)/, '$1') + ' · ' + t('popup.breakShort', { dur: short(r.breakSec || 0) });
      const flags = D.h('span', { class: 'pp-hist-flags' });
      if (r.lateSec > 0) flags.appendChild(D.h('span', { class: 'alc-badge', 'data-tone': 'warning', title: t('badge.late', { dur: short(r.lateSec) }), text: t('popup.flag.late') }));
      if (r.needsRegularization) flags.appendChild(D.h('span', { class: 'alc-badge', 'data-tone': 'danger', title: t('badge.regularize'), text: t('popup.flag.reg') }));
      const tone = r.targetWorkSec ? (r.workedSec >= r.targetWorkSec ? 'success' : 'danger') : '';
      box.appendChild(D.h('div', { class: 'pp-hist-row', role: 'listitem' },
        D.h('span', { class: 'pp-hist-day', text: day }, D.h('span', { class: 'pp-hist-sub', text: sub })),
        flags,
        D.h('span', { class: 'pp-hist-worked', 'data-tone': tone, text: C.formatDuration(r.workedSec || 0, false) })));
    }
  }

  /* -------------------------------- export -------------------------------- */

  function download(name, mime, text) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = D.h('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function toCsv(rows) {
    const cols = ['date', 'profile', 'firstIn', 'logout', 'workedSec', 'breakSec', 'breakCount', 'targetWorkSec', 'overtimeSec', 'lateSec', 'needsRegularization', 'status', 'source'];
    const esc = (v) => {
      const s = v === undefined || v === null ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const head = cols.concat(['worked', 'break']).join(',');
    const lines = rows.map((r) => cols.map((c) => esc(r[c])).concat([C.formatDuration(r.workedSec || 0), C.formatDuration(r.breakSec || 0)]).join(','));
    return [head].concat(lines).join('\r\n');
  }

  /* -------------------------------- wiring -------------------------------- */

  async function init() {
    I18N.apply(document);
    fillIcons();
    settings = await ST.loadSettings();
    I18N.setLocale(settings.language);
    const local = await ST.loadLocal(['liveState', 'history']);
    live = local.liveState || null;
    history = local.history || {};
    applyTheme();
    $('today-date').textContent = new Date().toLocaleDateString(I18N.locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    $('version').textContent = t('popup.version', { v: chrome.runtime.getManifest().version });
    renderCardToggle();
    renderToday();
    renderWeek();
    renderHistory();
    setInterval(renderToday, 1000);

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.liveState) { live = changes.liveState.newValue || null; renderToday(); renderWeek(); }
        if (changes.history) { history = changes.history.newValue || {}; renderWeek(); renderHistory(); }
      } else if (area === 'sync') {
        ST.loadSettings().then((s) => { settings = s; applyTheme(); renderCardToggle(); renderToday(); renderWeek(); });
      }
    });
  }

  function renderCardToggle() {
    $('act-card-text').textContent = settings.showCard ? t('action.hideCard') : t('action.showCard');
    const ico = $('act-card').querySelector('.ico');
    ico.replaceChildren(D.icon(settings.showCard ? 'eyeOff' : 'eye', 16));
  }

  $('act-card').addEventListener('click', () => {
    settings.showCard = !settings.showCard;
    chrome.storage.sync.set({ showCard: settings.showCard });
    renderCardToggle();
  });
  $('act-copy').addEventListener('click', async () => {
    const label = $('act-copy').querySelector('[data-i18n]');
    const text = live && live.summaryText ? live.summaryText : t('summary.none');
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch (_) { ok = false; }
    label.textContent = ok ? t('toast.copied') : t('toast.copyFailed');
    setTimeout(() => { label.textContent = t('action.copy'); }, 1500);
  });
  $('act-open').addEventListener('click', async () => {
    const tabs = await chrome.tabs.query({ url: 'https://*.akriviahcm.com/*' }).catch(() => []);
    if (tabs[0]) { chrome.tabs.update(tabs[0].id, { active: true }); chrome.windows.update(tabs[0].windowId, { focused: true }); }
    else chrome.tabs.create({ url: ST.ATTENDANCE_URL });
  });
  $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  document.querySelectorAll('input[name="filter"]').forEach((r) => r.addEventListener('change', () => { filter = r.value; renderHistory(); }));
  $('export-csv').addEventListener('click', () => download('attendance-history.csv', 'text/csv', toCsv(historyRows())));
  $('export-json').addEventListener('click', () => download('attendance-history.json', 'application/json', JSON.stringify(historyRows(), null, 2)));

  init();
})();
