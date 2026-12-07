/**
 * Content script entry point.
 *
 * 1. Reads the attendance page (text + ARIA roles, never hashed class names).
 * 2. Runs the pure calculator.
 * 3. Renders the floating card (ui.js) and reports today's state to the
 *    service worker for the badge, notifications and history.
 *
 * Load order (manifest): defaults.js, parser.js, calculator.js, ui.js, content.js
 */
(function () {
  'use strict';

  if (window.__akriviaLogoutCalc) return; // guard against double injection
  window.__akriviaLogoutCalc = true;

  const P = globalThis.AkriviaParser;
  const C = globalThis.AkriviaCalc;
  const UI = globalThis.AkriviaUI;
  const D = globalThis.AkriviaDefaults;

  const SCAN_DEBOUNCE_MS = 400;
  const SCAN_MAX_WAIT_MS = 2000;
  const REPORT_EVERY_MS = 60 * 1000;

  let settings = D.withDefaults({});
  let local = { cardPos: null, minimized: false };
  let css = '';
  let ui = null;
  let page = null;          // last parse: { found, punches, isToday, shift, month }
  let tickTimer = null;
  let lastReport = { key: '', at: 0 };
  let dead = false;         // extension was reloaded/removed: stop everything quietly

  /* --------------------------- chrome helpers --------------------------- */

  function alive() {
    try {
      return !dead && Boolean(chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  function shutdown() {
    dead = true;
    clearInterval(tickTimer);
    if (observer) observer.disconnect();
    if (ui) { ui.destroy(); ui = null; }
  }

  function send(message) {
    if (!alive()) { shutdown(); return Promise.resolve(null); }
    try {
      return chrome.runtime.sendMessage(message).catch(() => null);
    } catch (_) {
      shutdown();
      return Promise.resolve(null);
    }
  }

  function saveLocal(patch) {
    if (!alive()) return;
    Object.assign(local, patch);
    chrome.storage.local.set(patch).catch(() => {});
  }

  function saveSettings(patch) {
    if (!alive()) return;
    Object.assign(settings, patch);
    chrome.storage.sync.set(patch).catch(() => {});
  }

  /* ---------------------------- page reading ---------------------------- */

  function isAttendanceRoute() {
    return /time-attendance/i.test(location.pathname) || /useratt/i.test(location.href);
  }

  /** Find the punch log list: role="list" named "Timeline", else any list of punches. */
  function findTimelineItems() {
    const lists = Array.from(document.querySelectorAll('[role="list"], ul, ol'));
    const named = lists.filter((el) => {
      const label = (el.getAttribute('aria-label') || '') + ' ' + labelledByText(el);
      return /timeline/i.test(label);
    });
    const candidates = named.length ? named : lists;
    for (const list of candidates) {
      if (ui && ui.host.contains(list)) continue;
      let items = Array.from(list.querySelectorAll('[role="listitem"]'));
      if (!items.length) items = Array.from(list.children);
      const texts = items.map((li) => li.innerText || li.textContent || '');
      const punches = P.parsePunchLines(texts);
      if (punches.length) return { punches, list };
    }
    return null;
  }

  function labelledByText(el) {
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    return ids.map((id) => {
      const ref = document.getElementById(id);
      return ref ? ref.textContent : '';
    }).join(' ');
  }

  /** Leaf elements in the calendar whose whole text is "NNh NNm". */
  function collectMonthCells(excludeEl) {
    const scope = document.querySelector('[role="grid"], table') || document.body;
    const out = [];
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;
    let guard = 0;
    while (node && guard++ < 20000) {
      if (node.childElementCount === 0 && !(excludeEl && excludeEl.contains(node))) {
        const t = (node.textContent || '').trim();
        if (t.length <= 10 && /^\d{1,3}\s*h\s*\d{1,2}\s*m$/i.test(t)) out.push(t);
      }
      node = walker.nextNode();
    }
    return out;
  }

  function scanPage() {
    const body = document.body;
    if (!body) return { found: false, punches: [] };
    const text = body.innerText || '';
    const parsed = P.parseAttendanceText(text);
    const timeline = findTimelineItems();

    // Prefer the structured list; fall back to the text scan after "Punch logs".
    if (timeline && timeline.punches.length >= parsed.punches.length) {
      parsed.punches = timeline.punches;
      parsed.found = true;
    }
    const targetSec = (settings.halfDay ? settings.halfDayMinutes : settings.requiredMinutes) * 60;
    parsed.month = P.parseMonthHours(collectMonthCells(timeline && timeline.list), targetSec);
    return parsed;
  }

  /* ----------------------------- calculation ---------------------------- */

  function nowDaySeconds() {
    const d = new Date();
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
  }

  function compute() {
    if (!page || !page.found) return { state: 'notfound' };
    if (!page.punches.length) return { state: 'empty', isToday: page.isToday };
    const shiftSec = page.shift && page.shift.durationSec ? page.shift.durationSec : settings.shiftMinutes * 60;
    const result = C.calculate(page.punches, {
      isToday: page.isToday,
      nowSec: Math.floor(nowDaySeconds()),
      requiredSec: settings.requiredMinutes * 60,
      allowedBreakSec: settings.allowedBreakMinutes * 60,
      halfDay: settings.halfDay,
      halfDaySec: settings.halfDayMinutes * 60,
      mode: settings.mode,
      shiftSec
    });
    if (!result.ok) return { state: 'empty', isToday: page.isToday };
    return { state: 'ok', result, shiftSec };
  }

  function update() {
    if (dead) return;
    const out = compute();
    const model = Object.assign({ settings, month: page && page.month, shift: page && page.shift }, out);
    if (ui) ui.render(model);
    if (out.state === 'ok' && out.result.isLive) report(out.result);
    ensureTicking(out.state === 'ok' && out.result.isLive);
  }

  function ensureTicking(live) {
    if (live && !tickTimer) tickTimer = setInterval(update, 1000);
    else if (!live && tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }

  /* ------------------------ report to the worker ------------------------ */

  function localDateKey(ms) {
    const d = new Date(ms);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function report(r) {
    const nowMs = Date.now();
    const baseMs = nowMs - r.nowSec * 1000; // midnight of the selected day
    const toMs = (sec) => Math.round(baseMs + sec * 1000);
    const fmt = settings.timeFormat;
    const key = [r.status, Math.round(r.logoutSec / 15), r.breaks.length, r.punches.length, settings.timeFormat].join('|');
    if (key === lastReport.key && nowMs - lastReport.at < REPORT_EVERY_MS) return;
    lastReport = { key, at: nowMs };

    send({
      type: 'state',
      state: {
        date: localDateKey(baseMs + 1000),
        status: r.status,
        mode: r.mode,
        halfDay: settings.halfDay,
        updatedAt: nowMs,
        firstInAt: toMs(r.firstInSec),
        logoutAt: toMs(r.logoutSec),
        workedSec: Math.round(r.workedSec),
        breakSec: Math.round(r.breakSec),
        breakCount: r.breaks.length,
        remainingSec: Math.round(r.remainingSec),
        overtimeSec: Math.round(r.overtimeSec),
        targetWorkSec: Math.round(r.targetWorkSec),
        allowedBreakSec: r.allowedBreakSec,
        breakLeftSec: Math.round(r.breakLeftSec),
        breakLimitAt: r.breakLimitSec != null ? toMs(r.breakLimitSec) : null,
        labels: {
          firstIn: C.formatClock(r.firstInSec, { format: fmt }),
          logout: C.formatClock(r.logoutSec, { format: fmt }),
          logoutShort: C.formatClock(r.logoutSec, { format: fmt, seconds: false })
        }
      }
    });
  }

  /* ------------------------------- actions ------------------------------ */

  async function copySummary() {
    const out = compute();
    const text = out.state === 'ok'
      ? C.buildSummaryText(out.result, { format: settings.timeFormat, dateLabel: out.result.isLive ? new Date().toDateString() : 'past day' })
      : 'No punch data available.';
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // Fallback for when the async clipboard API is blocked.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (__) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  function onAction(action, value) {
    switch (action) {
      case 'position': saveLocal({ cardPos: value }); break;
      case 'minimized': saveLocal({ minimized: value }); break;
      case 'theme': saveSettings({ theme: value }); break;
      case 'halfDay': saveSettings({ halfDay: Boolean(value) }); lastReport.key = ''; update(); break;
      case 'settings': send({ type: 'openOptions' }); break;
      case 'copy': return copySummary();
      default: break;
    }
    return undefined;
  }

  /* --------------------------- card lifecycle --------------------------- */

  function shouldShowCard() {
    return settings.showCard && (isAttendanceRoute() || Boolean(page && page.found));
  }

  function syncCard() {
    if (shouldShowCard()) {
      if (!ui) ui = UI.create({ css, onAction, position: local.cardPos, minimized: local.minimized });
    } else if (ui) {
      ui.destroy();
      ui = null;
    }
  }

  function rescan() {
    if (dead) return;
    page = scanPage();
    syncCard();
    lastReport.key = ''; // data may have changed: report on next update
    update();
  }

  /* ------------------------- MutationObserver (SPA) ------------------------- */

  let debounceTimer = null;
  let firstPendingAt = 0;
  let lastHref = location.href;

  function scheduleScan() {
    const now = Date.now();
    if (!firstPendingAt) firstPendingAt = now;
    clearTimeout(debounceTimer);
    // Debounce, but never wait longer than SCAN_MAX_WAIT_MS on a busy page.
    const wait = now - firstPendingAt >= SCAN_MAX_WAIT_MS ? 0 : SCAN_DEBOUNCE_MS;
    debounceTimer = setTimeout(() => {
      firstPendingAt = 0;
      rescan();
    }, wait);
  }

  const observer = new MutationObserver((mutations) => {
    if (dead) return;
    const hostEl = ui && ui.host;
    const relevant = mutations.some((m) => !hostEl || (m.target !== hostEl && !hostEl.contains(m.target)));
    if (!relevant && location.href === lastHref) return;
    lastHref = location.href;
    scheduleScan();
  });

  /* ------------------------------- startup ------------------------------ */

  async function loadCss() {
    try {
      const res = await fetch(chrome.runtime.getURL('src/content/styles.css'));
      return res.ok ? await res.text() : '';
    } catch (_) {
      return '';
    }
  }

  async function init() {
    const [synced, stored, styleText] = await Promise.all([
      chrome.storage.sync.get(null).catch(() => ({})),
      chrome.storage.local.get(['cardPos', 'minimized']).catch(() => ({})),
      loadCss()
    ]);
    settings = D.withDefaults(synced);
    local = { cardPos: stored.cardPos || null, minimized: Boolean(stored.minimized) };
    css = styleText;

    chrome.storage.onChanged.addListener((changes, area) => {
      if (!alive()) { shutdown(); return; }
      if (area === 'sync') {
        let changed = false;
        for (const key of Object.keys(changes)) {
          if (key in settings) { settings[key] = changes[key].newValue !== undefined ? changes[key].newValue : D.DEFAULT_SETTINGS[key]; changed = true; }
        }
        if (changed) rescan(); // also re-evaluates card visibility and month targets
      } else if (area === 'local') {
        if ('cardPos' in changes) {
          local.cardPos = changes.cardPos.newValue || null;
          if (!local.cardPos && ui) ui.resetPosition();
        }
      }
    });

    // Recalculate immediately when the tab becomes visible again (timers may be throttled).
    document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });

    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    rescan();
  }

  init().catch(() => {
    // Never surface errors on the host page; the card simply stays hidden.
  });
})();
