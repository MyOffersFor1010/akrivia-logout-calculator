/**
 * Content script entry point (v2).
 *
 * - Reads the attendance page with text + ARIA roles (never hashed class names),
 *   only after debounced DOM mutations.
 * - Runs the pure modules: parser -> calculator -> insights / week.
 * - Drives the card with a single 1-second tick (live days only).
 * - Reports today's state to the service worker (badge, reminders, history).
 *
 * Never throws into the page: every entry point is wrapped, and logging
 * happens only with the "debug" setting on ([ALC] prefix).
 */
(function () {
  'use strict';

  if (window.__akriviaLogoutCalc) return; // guard against double injection
  window.__akriviaLogoutCalc = true;

  const P = globalThis.AkriviaParser;
  const C = globalThis.AkriviaCalc;
  const INS = globalThis.AkriviaInsights;
  const ST = globalThis.AkriviaStorage;
  const I18N = globalThis.AkriviaI18n;
  const Card = globalThis.AkriviaCard;
  const t = I18N.t;

  const SCAN_DEBOUNCE_MS = 400;
  const SCAN_MAX_WAIT_MS = 2000;
  const LOADING_GRACE_MS = 4000;      // show the skeleton this long before "couldn't read"
  const REPORT_EVERY_MS = 60 * 1000;
  const PRESENCE_EVERY_MS = 5 * 60 * 1000;

  let settings = ST.withDefaults({});
  let local = { cardPos: null, density: null, openSections: {}, celebratedDate: null };
  let history = {};
  let css = '';
  let card = null;
  let page = null;
  let tickTimer = null;
  let loadingTimer = null;
  let startedAt = Date.now();
  let lastReport = { key: '', at: 0 };
  let lastPresence = 0;
  let lastCalendarKey = '';
  let celebratePending = false;
  let dead = false;
  const log = ST.makeLogger(() => settings);

  /** Run fn, swallowing (and optionally logging) any error. */
  function safe(fn) {
    return function () {
      try {
        const out = fn.apply(this, arguments);
        if (out && typeof out.catch === 'function') out.catch((e) => log('async error', e));
        return out;
      } catch (e) {
        log('error', e);
        return undefined;
      }
    };
  }

  /* --------------------------- chrome helpers --------------------------- */

  function alive() {
    try { return !dead && Boolean(chrome.runtime && chrome.runtime.id); } catch (_) { return false; }
  }

  function send(message) {
    if (!alive()) { shutdown(); return Promise.resolve(null); }
    try { return chrome.runtime.sendMessage(message).catch(() => null); } catch (_) { shutdown(); return Promise.resolve(null); }
  }

  function saveLocal(patch) {
    Object.assign(local, patch);
    if (alive()) chrome.storage.local.set(patch).catch(() => {});
  }

  function saveSettings(patch) {
    Object.assign(settings, patch);
    if (alive()) chrome.storage.sync.set(patch).catch(() => {});
  }

  /* ---------------------------- page reading ---------------------------- */

  function isAttendanceRoute() {
    return /time-attendance/i.test(location.pathname) || /useratt/i.test(location.href);
  }

  function labelledByText(el) {
    return (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      .map((id) => { const n = document.getElementById(id); return n ? n.textContent : ''; }).join(' ');
  }

  /** The punch log list: role="list" named "Timeline", else any list of punches. */
  function findTimeline() {
    const lists = Array.from(document.querySelectorAll('[role="list"], ul, ol'));
    const named = lists.filter((el) => /timeline/i.test((el.getAttribute('aria-label') || '') + ' ' + labelledByText(el)));
    for (const list of named.length ? named : lists) {
      if (card && card.host.contains(list)) continue;
      let items = Array.from(list.querySelectorAll('[role="listitem"]'));
      if (!items.length) items = Array.from(list.children);
      const punches = P.parsePunchLines(items.map((li) => li.innerText || li.textContent || ''));
      if (punches.length) return { punches, list };
    }
    return null;
  }

  /** Calendar cells: prefer ARIA grid cells, then table cells. */
  function collectCalendar(exclude) {
    const cells = Array.from(document.querySelectorAll('[role="gridcell"], td')).filter((c) => !(exclude && exclude.contains(c)));
    const texts = cells.slice(0, 80).map((c) => c.innerText || c.textContent || '');
    const parsed = P.parseCalendarCells(texts);
    // Fallback: leaf elements that are exactly "NNh NNm".
    let hours = parsed.map((c) => c.sec).filter((s) => s > 0).map((s) => Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm');
    if (!hours.length) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
      let node = walker.currentNode;
      let guard = 0;
      while (node && guard++ < 20000) {
        if (node.childElementCount === 0 && !(exclude && exclude.contains(node))) {
          const tx = (node.textContent || '').trim();
          if (tx.length <= 10 && /^\d{1,3}\s*h\s*\d{1,2}\s*m$/i.test(tx)) hours.push(tx);
        }
        node = walker.nextNode();
      }
    }
    return { cells: parsed, hours };
  }

  function scanPage() {
    const body = document.body;
    if (!body) return { found: false, punches: [] };
    const text = body.innerText || '';
    const parsed = P.parseAttendanceText(text);
    const timeline = findTimeline();
    if (timeline && timeline.punches.length >= parsed.punches.length) {
      parsed.punches = timeline.punches;
      parsed.found = true;
    }
    const cal = collectCalendar(timeline && timeline.list);
    parsed.calendar = cal.cells;
    parsed.calendarHours = cal.hours;
    parsed.monthLabel = P.parseMonthLabel(text);
    log('scan', { found: parsed.found, punches: parsed.punches.length, isToday: parsed.isToday, shift: parsed.shift, dayStatus: parsed.dayStatus });
    return parsed;
  }

  /* ----------------------------- calculation ---------------------------- */

  function nowDaySeconds() {
    const d = new Date();
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  }

  function todayKey() { return ST.dateKey(new Date()); }

  function buildWeek(liveResult) {
    const worked = {};
    for (const k of Object.keys(history || {})) {
      if (Number.isFinite(history[k].workedSec)) worked[k] = history[k].workedSec;
    }
    if (liveResult && liveResult.isLive) worked[todayKey()] = liveResult.workedSec;
    const targets = ST.weeklyTargets(settings);
    return INS.weekSummary(worked, { todayKey: todayKey(), dailyTargetSec: targets.dailySec, weeklyTargetSec: targets.weeklySec, workingDays: settings.workingDays });
  }

  function compute() {
    const base = { settings, locale: I18N.locale() };
    if (!page) return Object.assign(base, { state: 'loading' });
    if (!page.found) {
      return Object.assign(base, { state: Date.now() - startedAt < LOADING_GRACE_MS ? 'loading' : 'notfound' });
    }
    const config = ST.resolveConfig(settings, page.shift, new Date().getDay());
    if (!page.punches.length) {
      return Object.assign(base, { state: page.dayStatus ? 'leave' : 'empty', dayStatus: page.dayStatus, isToday: page.isToday, config });
    }
    const result = C.calculate(page.punches, {
      isToday: page.isToday,
      nowSec: nowDaySeconds(),
      requiredSec: config.requiredSec,
      allowedBreakSec: config.allowedBreakSec,
      mode: config.mode,
      shiftSec: config.shiftSec,
      halfDay: false
    });
    if (!result.ok) return Object.assign(base, { state: 'empty', isToday: page.isToday, config });
    const insights = INS.analyzeDay(page.punches, result, {
      shiftStartSec: config.shiftStartSec,
      shiftEndSec: config.shiftEndSec,
      graceSec: settings.lateGraceMinutes * 60,
      accidentalSec: settings.accidentalPunchSeconds
    });
    const month = P.parseMonthHours(page.calendarHours || [], config.requiredSec);
    let celebrate = false;
    if (result.isLive && result.status === 'done' && local.celebratedDate !== todayKey() && !celebratePending) {
      celebrate = true;
      celebratePending = true;
    }
    return Object.assign(base, { state: 'ok', result, config, insights, week: buildWeek(result), month, isToday: page.isToday, celebrate });
  }

  const update = safe(function update() {
    if (dead) return;
    const model = compute();
    if (card) card.render(model);
    if (model.state === 'ok' && model.result.isLive) report(model);
    if (model.state === 'empty' && model.isToday) reportPresence(model);
    if (model.state === 'loading' && !loadingTimer) {
      // Flip to "couldn't read punch logs" once the grace period is over.
      const wait = Math.max(50, LOADING_GRACE_MS - (Date.now() - startedAt) + 50);
      loadingTimer = setTimeout(() => { loadingTimer = null; update(); }, wait);
    }
    ensureTicking(model.state === 'ok' && model.result.isLive);
  });

  /** A single 1-second tick, only while a live day is visible. */
  function ensureTicking(live) {
    const want = live && !document.hidden && !dead;
    if (want && !tickTimer) tickTimer = setInterval(update, 1000);
    else if (!want && tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }

  /* ------------------------ report to the worker ------------------------ */

  function buildSummary(model) {
    const r = model.result;
    const f = settings.timeFormat;
    const clock = (s) => C.formatClock(s, { format: f }) + C.dayOffsetLabel(s);
    const lines = [
      t('summary.title', { date: r.isLive ? new Date().toLocaleDateString(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'short' }) : t('status.past') }),
      t('summary.firstIn', { v: clock(r.firstInSec) }),
      t('summary.worked', { v: C.formatDuration(r.workedSec) }),
      t('summary.break', { v: C.formatDuration(r.breakSec), n: r.breaks.length }),
      r.status === 'past' && r.actualOutSec != null ? t('summary.loggedOut', { v: clock(r.actualOutSec) }) : t('summary.logout', { v: clock(r.logoutSec) }),
      t('summary.profile', { v: model.config.profile.name, target: C.formatDuration(r.targetWorkSec, false) })
    ];
    if (r.overtimeSec > 0) lines.push(t('summary.overtime', { v: C.formatDuration(r.overtimeSec) }));
    else if (r.status !== 'past') lines.push(t('summary.remaining', { v: C.formatDuration(r.remainingSec) }));
    if (model.insights && model.insights.needsRegularization) lines.push(t('summary.regularize'));
    return lines.join('\n');
  }

  function report(model) {
    const r = model.result;
    const nowMs = Date.now();
    const baseMs = nowMs - r.nowSec * 1000; // midnight of the selected day
    const toMs = (sec) => Math.round(baseMs + sec * 1000);
    const f = settings.timeFormat;
    const key = [r.status, Math.round(r.logoutSec / 15), r.breaks.length, r.punches.length, f, model.config.profile.id, r.breakExceeded].join('|');
    if (key === lastReport.key && nowMs - lastReport.at < REPORT_EVERY_MS) return;
    lastReport = { key, at: nowMs };
    send({
      type: 'state',
      state: {
        date: ST.dateKey(baseMs + 1000),
        status: r.status,
        mode: r.mode,
        profileId: model.config.profile.id,
        profileName: model.config.profile.name,
        updatedAt: nowMs,
        firstInAt: toMs(r.firstInSec),
        logoutAt: toMs(r.logoutSec),
        shiftStartAt: toMs(model.config.shiftStartSec),
        workedSec: Math.round(r.workedSec),
        breakSec: Math.round(r.breakSec),
        breakCount: r.breaks.length,
        remainingSec: Math.round(r.remainingSec),
        overtimeSec: Math.round(r.overtimeSec),
        targetWorkSec: Math.round(r.targetWorkSec),
        allowedBreakSec: r.allowedBreakSec,
        breakLeftSec: Math.round(r.breakLeftSec),
        breakStartAt: r.currentBreakStartSec != null ? toMs(r.currentBreakStartSec) : null,
        breakLimitAt: r.breakLimitSec != null ? toMs(r.breakLimitSec) : null,
        progress: r.progress,
        lateSec: model.insights.lateSec,
        needsRegularization: model.insights.needsRegularization,
        summaryText: buildSummary(model),
        labels: {
          firstIn: C.formatClock(r.firstInSec, { format: f }),
          logout: C.formatClock(r.logoutSec, { format: f }),
          logoutShort: C.formatClock(r.logoutSec, { format: f, seconds: false })
        }
      }
    });
    syncCalendar();
  }

  /** Tell the worker we're on Akrivia today with no punches (forgot-to-punch-in nudge). */
  function reportPresence(model) {
    const now = Date.now();
    if (now - lastPresence < PRESENCE_EVERY_MS || !model.config) return;
    lastPresence = now;
    const mid = new Date(); mid.setHours(0, 0, 0, 0);
    send({ type: 'presence', date: todayKey(), shiftStartAt: mid.getTime() + model.config.shiftStartSec * 1000, profileName: model.config.profile.name });
  }

  /** Send the current month's calendar hours so history/week can fill in days. */
  function syncCalendar() {
    if (!page || !page.monthLabel || !page.calendar || !page.calendar.length) return;
    const now = new Date();
    if (page.monthLabel.month !== now.getMonth() || page.monthLabel.year !== now.getFullYear()) return;
    const days = page.calendar.filter((c) => c.sec > 0 && c.day < now.getDate())
      .map((c) => ({ date: ST.dateKey(new Date(now.getFullYear(), now.getMonth(), c.day)), workedSec: c.sec, status: c.status }));
    const key = JSON.stringify(days);
    if (!days.length || key === lastCalendarKey) return;
    lastCalendarKey = key;
    send({ type: 'calendar', days });
  }

  /* ------------------------------- actions ------------------------------ */

  async function copySummary() {
    const model = compute();
    const text = model.state === 'ok' ? buildSummary(model) : t('summary.none');
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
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
      case 'density': saveLocal({ density: value }); break;
      case 'sections': saveLocal({ openSections: value }); break;
      case 'theme': saveSettings({ theme: value }); break;
      case 'profile': saveSettings({ activeProfileId: value }); lastReport.key = ''; update(); break;
      case 'settings': send({ type: 'openOptions' }); break;
      case 'celebrated': saveLocal({ celebratedDate: todayKey() }); celebratePending = false; break;
      case 'retry': startedAt = 0; rescan(); break;
      case 'open-attendance':
        if (/useratt/i.test(location.href)) rescan();
        else location.href = ST.ATTENDANCE_URL;
        break;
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
      if (!card) {
        card = Card.create({
          css,
          t,
          onAction: safe(onAction),
          position: local.cardPos,
          density: local.density || settings.defaultDensity,
          openSections: local.openSections
        });
      }
    } else if (card) {
      card.destroy();
      card = null;
    }
  }

  const rescan = safe(function rescan() {
    if (dead) return;
    page = scanPage();
    syncCard();
    lastReport.key = '';
    update();
    if (card) card.reposition();
  });

  /* ------------------------- MutationObserver (SPA) ------------------------- */

  let debounceTimer = null;
  let firstPendingAt = 0;
  let lastHref = location.href;

  function scheduleScan() {
    const now = Date.now();
    if (!firstPendingAt) firstPendingAt = now;
    clearTimeout(debounceTimer);
    const wait = now - firstPendingAt >= SCAN_MAX_WAIT_MS ? 0 : SCAN_DEBOUNCE_MS;
    debounceTimer = setTimeout(() => { firstPendingAt = 0; rescan(); }, wait);
  }

  const observer = new MutationObserver(safe((mutations) => {
    if (dead) return;
    const hostEl = card && card.host;
    const relevant = mutations.some((m) => !hostEl || (m.target !== hostEl && !hostEl.contains(m.target)));
    if (!relevant && location.href === lastHref) return;
    if (location.href !== lastHref) { lastHref = location.href; startedAt = Date.now(); }
    scheduleScan();
  }));

  const onVisibility = safe(() => { if (!document.hidden) update(); else ensureTicking(false); });

  const onStorage = safe((changes, area) => {
    if (!alive()) { shutdown(); return; }
    if (area === 'sync') {
      chrome.storage.sync.get(null).then(safe((s) => {
        settings = ST.withDefaults(s);
        I18N.setLocale(settings.language);
        rescan();
      })).catch(() => {});
    } else if (area === 'local') {
      if (changes.history) { history = changes.history.newValue || {}; update(); }
      if ('cardPos' in changes && !changes.cardPos.newValue) {
        local.cardPos = null;
        if (card) card.resetPosition();
      }
    }
  });

  function shutdown() {
    if (dead) return;
    dead = true;
    clearInterval(tickTimer);
    tickTimer = null;
    clearTimeout(debounceTimer);
    clearTimeout(loadingTimer);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    try { chrome.storage.onChanged.removeListener(onStorage); } catch (_) { /* context gone */ }
    if (card) { card.destroy(); card = null; }
  }

  /* ------------------------------- startup ------------------------------ */

  async function loadCss() {
    const files = ['src/shared/tokens.css', 'src/ui/components.css', 'src/ui/card.css'];
    const parts = await Promise.all(files.map((f) => fetch(chrome.runtime.getURL(f)).then((r) => (r.ok ? r.text() : '')).catch(() => '')));
    return parts.join('\n');
  }

  async function init() {
    const [s, l, styleText] = await Promise.all([
      ST.loadSettings().catch(() => ST.withDefaults({})),
      ST.loadLocal(['cardPos', 'density', 'openSections', 'celebratedDate', 'history']).catch(() => ({})),
      loadCss()
    ]);
    settings = s;
    I18N.setLocale(settings.language);
    local = { cardPos: l.cardPos || null, density: l.density || null, openSections: l.openSections || {}, celebratedDate: l.celebratedDate || null };
    history = l.history || {};
    css = styleText;
    startedAt = Date.now();

    chrome.storage.onChanged.addListener(onStorage);
    document.addEventListener('visibilitychange', onVisibility);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

    // Show the skeleton right away on the attendance route, then read the page.
    if (shouldShowCard()) { syncCard(); update(); }
    rescan();
  }

  init().catch((e) => log('init failed', e));
})();
