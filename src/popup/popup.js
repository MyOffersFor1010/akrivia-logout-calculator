/**
 * Toolbar popup: live summary of today (when the Akrivia tab is reporting),
 * the last 7 days of history, and shortcuts to settings.
 */
(function () {
  'use strict';

  const C = globalThis.AkriviaCalc;
  const D = globalThis.AkriviaDefaults;
  const FRESH_MS = 3 * 60 * 1000; // the content script reports at least once a minute
  const $ = (id) => document.getElementById(id);

  const CHIPS = {
    working: '\u{1F7E2} Working',
    break: '\u{1F7E0} On break',
    done: '✅ Done',
    none: 'No data'
  };

  let settings = D.withDefaults({});
  let live = null;
  let timer = null;

  function applyTheme() {
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  function clock(ms, seconds) {
    const d = new Date(ms);
    const sec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
    return C.formatClock(sec, { format: settings.timeFormat, seconds: seconds !== false });
  }

  function renderLive() {
    const fresh = live && Date.now() - live.updatedAt < FRESH_MS;
    $('summary').hidden = !fresh;
    $('empty').hidden = Boolean(fresh);
    const chip = $('status-chip');
    if (!fresh) {
      chip.dataset.status = 'none';
      chip.textContent = CHIPS.none;
      return;
    }
    const now = Date.now();
    const elapsed = Math.max(0, (now - live.updatedAt) / 1000);
    let worked = live.workedSec;
    let brk = live.breakSec;
    let status = live.status;
    let remaining = live.remainingSec;
    if (status === 'working') {
      worked += elapsed;
      remaining = Math.max(0, (live.logoutAt - now) / 1000);
      if (remaining <= 0) status = 'done';
    } else if (status === 'break') {
      brk += elapsed;
    }

    chip.dataset.status = status;
    chip.textContent = CHIPS[status] || CHIPS.none;

    const label = status === 'break' ? 'Logout if you return now' : status === 'done' ? 'Target completed' : 'Expected logout';
    $('summary-label').textContent = label;
    const logoutAt = status === 'break' ? now + remaining * 1000 : live.logoutAt;
    $('logout').textContent = clock(logoutAt);

    const cd = $('countdown');
    if (status === 'working') { cd.textContent = C.formatShort(remaining) + ' left'; cd.dataset.tone = ''; }
    else if (status === 'break') { cd.textContent = 'On break · ' + C.formatShort(remaining) + ' of work left'; cd.dataset.tone = 'break'; }
    else {
      const over = Math.max(0, worked - live.targetWorkSec);
      cd.textContent = 'You can log out' + (over > 60 ? ' · +' + C.formatShort(over) : '');
      cd.dataset.tone = 'done';
    }

    const pct = live.targetWorkSec > 0 ? Math.min(100, Math.round(worked / live.targetWorkSec * 100)) : 100;
    $('progress-bar').style.width = pct + '%';
    $('progress').setAttribute('aria-valuenow', String(pct));
    $('first-in').textContent = live.labels.firstIn.replace(/:\d{2}(\s|$)/, '$1');
    $('worked').textContent = C.formatDuration(worked, false);
    $('break').textContent = C.formatDuration(brk, false);
  }

  function renderHistory(history) {
    const rows = Object.values(history || {}).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 7);
    const table = $('history');
    const tbody = table.querySelector('tbody');
    tbody.textContent = '';
    table.hidden = !rows.length;
    $('history-empty').hidden = Boolean(rows.length);
    for (const r of rows) {
      const tr = document.createElement('tr');
      const d = new Date(r.date + 'T12:00:00');
      const cells = [
        d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
        String(r.firstIn || '').replace(/:\d{2}(\s|$)/, '$1'),
        C.formatDuration(r.workedSec, false),
        C.formatDuration(r.breakSec, false),
        String(r.logout || '').replace(/:\d{2}(\s|$)/, '$1')
      ];
      cells.forEach((text, i) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (i === 2 && r.targetWorkSec) td.className = r.workedSec >= r.targetWorkSec ? 'ok' : 'low';
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
  }

  function renderToggle() {
    $('toggle-card').textContent = settings.showCard ? 'Hide floating card' : 'Show floating card';
  }

  async function init() {
    const [synced, stored] = await Promise.all([
      chrome.storage.sync.get(null),
      chrome.storage.local.get(['liveState', 'history'])
    ]);
    settings = D.withDefaults(synced);
    live = stored.liveState || null;
    applyTheme();
    $('today-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    renderToggle();
    renderLive();
    renderHistory(stored.history);
    timer = setInterval(renderLive, 1000);

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.liveState) { live = changes.liveState.newValue || null; renderLive(); }
      if (area === 'local' && changes.history) renderHistory(changes.history.newValue);
      if (area === 'sync') {
        chrome.storage.sync.get(null).then((s) => { settings = D.withDefaults(s); applyTheme(); renderToggle(); renderLive(); });
      }
    });
  }

  $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('open-akrivia').addEventListener('click', () => chrome.tabs.create({ url: D.ATTENDANCE_URL }));
  $('toggle-card').addEventListener('click', () => {
    settings.showCard = !settings.showCard;
    chrome.storage.sync.set({ showCard: settings.showCard });
    renderToggle();
  });

  init();
})();
