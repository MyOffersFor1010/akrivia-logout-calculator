/**
 * Background service worker (Manifest V3), v2.
 *
 * - Toolbar badge (updated every minute via chrome.alarms)
 * - Smart reminders: pre-logout (with snooze), target completed, break over
 *   limit, "on break for N min" nudge, forgot-to-punch-in; quiet hours.
 * - 60-day history in chrome.storage.local (live + calendar-filled days)
 * - Keyboard command to toggle the floating card
 * - Settings migration on update
 *
 * Nothing leaves the browser.
 */
'use strict';

importScripts('../shared/storage.js', '../shared/i18n.js');
const ST = self.AkriviaStorage;
const I18N = self.AkriviaI18n;
const t = I18N.t;

const A = {
  BADGE: 'badge-tick',
  REMINDER: 'notify-reminder',
  SNOOZE: 'notify-snooze',
  DONE: 'notify-done',
  BREAK: 'notify-break',
  NUDGE: 'notify-nudge',
  FORGOT: 'notify-forgot'
};
const STALE_MS = 18 * 3600 * 1000;
const ICON = chrome.runtime.getURL('icons/icon128.png');

const fmtShort = (sec) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + 'm';
};

/* ------------------------------- helpers -------------------------------- */

async function settingsNow() {
  const s = await ST.loadSettings();
  I18N.setLocale(s.language);
  return s;
}

async function getLiveState() {
  const { liveState } = await chrome.storage.local.get('liveState');
  if (!liveState || Date.now() - liveState.updatedAt > STALE_MS) return null;
  if (liveState.date !== ST.dateKey(new Date()) && Date.now() - liveState.logoutAt > 6 * 3600 * 1000) return null;
  return liveState;
}

async function flags(date) {
  const { notified } = await chrome.storage.local.get('notified');
  return notified && notified.date === date ? notified : { date };
}
async function setFlag(date, key, value) {
  const f = await flags(date);
  f[key] = value === undefined ? true : value;
  await chrome.storage.local.set({ notified: f });
}

function quiet(settings) {
  const d = new Date();
  return ST.inQuietHours(settings, d.getHours() * 60 + d.getMinutes());
}

async function notify(kind, title, message, buttons) {
  const settings = await settingsNow();
  if (quiet(settings)) return false;
  const opts = { type: 'basic', iconUrl: ICON, title, message, priority: 2 };
  if (buttons) opts.buttons = buttons;
  try {
    await chrome.notifications.create(kind + ':' + Date.now(), opts);
  } catch (_) {
    // Some platforms reject buttons; retry without them.
    try { delete opts.buttons; await chrome.notifications.create(kind + ':' + Date.now(), opts); } catch (__) { return false; }
  }
  return true;
}

function scheduleAt(name, when) {
  if (when && when > Date.now() + 1000) chrome.alarms.create(name, { when });
  else chrome.alarms.clear(name);
}

/* -------------------------------- badge --------------------------------- */

async function updateBadge() {
  const state = await getLiveState();
  if (!state) {
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: t('app.fullName') });
    return;
  }
  const now = Date.now();
  let remaining = state.status === 'break' ? state.remainingSec : Math.max(0, Math.round((state.logoutAt - now) / 1000));
  if (state.status === 'done') remaining = 0;
  let text;
  let color;
  if (remaining <= 0) {
    text = '✓';
    color = '#157347';
  } else {
    const h = Math.floor(remaining / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    text = h > 0 ? h + ':' + String(m).padStart(2, '0') : m + 'm';
    color = state.status === 'break' ? '#9a4d00' : '#5b4fcf';
  }
  await chrome.action.setBadgeBackgroundColor({ color });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  await chrome.action.setBadgeText({ text });
  await chrome.action.setTitle({
    title: remaining <= 0 ? t('badge.title.done')
      : t(state.status === 'break' ? 'badge.title.break' : 'badge.title.remaining', { time: state.labels.logout })
  });
}

/* ------------------------------- history -------------------------------- */

async function saveHistory(state) {
  const { history = {} } = await chrome.storage.local.get('history');
  history[state.date] = {
    date: state.date,
    firstIn: state.labels.firstIn,
    logout: state.labels.logout,
    workedSec: state.workedSec,
    breakSec: state.breakSec,
    breakCount: state.breakCount,
    targetWorkSec: state.targetWorkSec,
    overtimeSec: state.overtimeSec,
    status: state.status,
    profile: state.profileName,
    lateSec: state.lateSec || 0,
    needsRegularization: Boolean(state.needsRegularization),
    source: 'live',
    updatedAt: state.updatedAt
  };
  await chrome.storage.local.set({ history: prune(history) });
}

function prune(history) {
  const keys = Object.keys(history).sort();
  while (keys.length > ST.HISTORY_DAYS) delete history[keys.shift()];
  return history;
}

/** Fill days we never saw live with the calendar's daily hours. */
async function mergeCalendar(days) {
  if (!Array.isArray(days) || !days.length) return;
  const { history = {} } = await chrome.storage.local.get('history');
  let changed = false;
  for (const d of days) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !Number.isFinite(d.workedSec)) continue;
    const cur = history[d.date];
    if (cur && cur.source === 'live') continue;
    if (cur && cur.workedSec === d.workedSec) continue;
    history[d.date] = { date: d.date, workedSec: d.workedSec, calendarStatus: d.status || null, source: 'calendar', updatedAt: Date.now() };
    changed = true;
  }
  if (changed) await chrome.storage.local.set({ history: prune(history) });
}

/* ------------------------------ scheduling ------------------------------ */

async function handleState(state) {
  if (!state || typeof state.logoutAt !== 'number') return;
  const prev = (await chrome.storage.local.get('liveState')).liveState;
  await chrome.storage.local.set({ liveState: state });
  await saveHistory(state);
  const settings = await settingsNow();
  const date = state.date;

  // Logout moved later (more break): let the reminder fire again.
  if (prev && prev.date === date && state.logoutAt - prev.logoutAt > 60 * 1000 && state.status !== 'done') {
    await setFlag(date, 'reminder', false);
  }

  if (settings.notifyReminder && state.status === 'working') scheduleAt(A.REMINDER, state.logoutAt - settings.reminderMinutes * 60 * 1000);
  else chrome.alarms.clear(A.REMINDER);

  if (settings.notifyDone) {
    if (state.status === 'done') await fire('done');
    else if (state.status === 'working') scheduleAt(A.DONE, state.logoutAt);
    else chrome.alarms.clear(A.DONE);
  } else chrome.alarms.clear(A.DONE);

  if (state.status === 'break') {
    if (settings.notifyBreak && state.breakLimitAt) {
      if (state.breakLimitAt <= Date.now()) await fire('break');
      else scheduleAt(A.BREAK, state.breakLimitAt);
    }
    if (settings.notifyBreakNudge && state.breakStartAt) {
      const at = state.breakStartAt + settings.breakNudgeMinutes * 60 * 1000;
      if (at <= Date.now()) await fire('nudge');
      else scheduleAt(A.NUDGE, at);
    }
  } else {
    chrome.alarms.clear(A.BREAK);
    chrome.alarms.clear(A.NUDGE);
    await setFlag(date, 'break', false); // the next break can alert again
  }

  chrome.alarms.clear(A.FORGOT); // punches exist today
  await updateBadge();
}

async function handlePresence(msg) {
  const settings = await settingsNow();
  if (!settings.notifyForgotPunch || !msg || msg.date !== ST.dateKey(new Date())) return;
  await chrome.storage.local.set({ presence: { date: msg.date, at: Date.now(), shiftStartAt: msg.shiftStartAt, profileName: msg.profileName } });
  const due = msg.shiftStartAt + settings.lateGraceMinutes * 60 * 1000;
  if (due <= Date.now()) await fire('forgot');
  else scheduleAt(A.FORGOT, due);
}

/** Show a notification if it still applies and was not shown yet. */
async function fire(kind, opts) {
  const settings = await settingsNow();
  const now = Date.now();

  if (kind === 'forgot') {
    const { presence } = await chrome.storage.local.get('presence');
    const today = ST.dateKey(new Date());
    const live = await getLiveState();
    if (!presence || presence.date !== today || now - presence.at > 30 * 60 * 1000) return;
    if (live && live.date === today) return; // punched in meanwhile
    const f = await flags(today);
    if (f.forgot) return;
    const d = new Date(presence.shiftStartAt);
    const time = d.toLocaleTimeString(I18N.locale(), { hour: 'numeric', minute: '2-digit', hour12: settings.timeFormat !== '24' });
    if (await notify('forgot', t('notify.forgot.title'), t('notify.forgot.body', { profile: presence.profileName, time }))) await setFlag(today, 'forgot');
    return;
  }

  const state = await getLiveState();
  if (!state) return;
  const f = await flags(state.date);

  if (kind === 'reminder' || kind === 'snooze') {
    if (!settings.notifyReminder || state.status !== 'working') return;
    if (kind === 'reminder' && f.reminder) return;
    const mins = Math.max(1, Math.round((state.logoutAt - now) / 60000));
    const ok = await notify('reminder', t('notify.reminder.title', { mins }), t('notify.reminder.body', { time: state.labels.logout }),
      [{ title: t('notify.snooze5') }, { title: t('notify.snooze10') }]);
    if (ok) await setFlag(state.date, 'reminder');
  } else if (kind === 'done') {
    if (!settings.notifyDone || f.done) return;
    if (state.status !== 'done' && state.logoutAt > now + 30 * 1000) return;
    if (await notify('done', t('notify.done.title'), t('notify.done.body', { profile: state.profileName, time: state.labels.logout }))) await setFlag(state.date, 'done');
  } else if (kind === 'break') {
    if (!settings.notifyBreak || state.status !== 'break' || f.break) return;
    if (await notify('break', t('notify.breakOver.title'), t('notify.breakOver.body', { allowed: fmtShort(state.allowedBreakSec) }))) await setFlag(state.date, 'break');
  } else if (kind === 'nudge') {
    if (!settings.notifyBreakNudge || state.status !== 'break' || !state.breakStartAt) return;
    if (f.nudgeFor === state.breakStartAt) return; // once per break
    const mins = Math.round((now - state.breakStartAt) / 60000);
    if (await notify('nudge', t('notify.nudge.title', { mins }), t('notify.nudge.body', { time: state.labels.logout }))) await setFlag(state.date, 'nudgeFor', state.breakStartAt);
  }
}

/* -------------------------------- events --------------------------------- */

function ensureBadgeAlarm() {
  chrome.alarms.get(A.BADGE).then((a) => { if (!a) chrome.alarms.create(A.BADGE, { periodInMinutes: 1 }); }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(async (details) => {
  // Runs the v1 -> v2 migration (sync and local) and writes defaults.
  const settings = await ST.loadSettings();
  await chrome.storage.sync.set(settings);
  await ST.loadLocal();
  ensureBadgeAlarm();
  await updateBadge();
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#welcome') });
});

chrome.runtime.onStartup.addListener(() => { ensureBadgeAlarm(); updateBadge(); });

chrome.alarms.onAlarm.addListener((alarm) => {
  const map = { [A.REMINDER]: 'reminder', [A.SNOOZE]: 'snooze', [A.DONE]: 'done', [A.BREAK]: 'break', [A.NUDGE]: 'nudge', [A.FORGOT]: 'forgot' };
  if (alarm.name === A.BADGE) updateBadge();
  else if (map[alarm.name]) fire(map[alarm.name]).then(updateBadge).catch(() => {});
});

chrome.notifications.onButtonClicked.addListener((id, index) => {
  if (!id.startsWith('reminder:')) return;
  const minutes = index === 0 ? 5 : 10;
  chrome.alarms.create(A.SNOOZE, { when: Date.now() + minutes * 60 * 1000 });
  chrome.notifications.clear(id);
});

chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  chrome.tabs.query({ url: 'https://*.akriviahcm.com/*' }).then((tabs) => {
    if (tabs[0]) {
      chrome.tabs.update(tabs[0].id, { active: true });
      chrome.windows.update(tabs[0].windowId, { focused: true });
    } else {
      chrome.tabs.create({ url: ST.ATTENDANCE_URL });
    }
  }).catch(() => {});
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-card') return;
  const settings = await ST.loadSettings();
  await chrome.storage.sync.set({ showCard: !settings.showCard });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;
  const done = () => sendResponse({ ok: true });
  const fail = () => sendResponse({ ok: false });
  if (msg.type === 'state') { handleState(msg.state).then(done, fail); return true; }
  if (msg.type === 'presence') { handlePresence(msg).then(done, fail); return true; }
  if (msg.type === 'calendar') { mergeCalendar(msg.days).then(done, fail); return true; }
  if (msg.type === 'openOptions') { chrome.runtime.openOptionsPage(); done(); return false; }
  return false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  const off = (k) => changes[k] && changes[k].newValue === false;
  if (off('notifyReminder')) { chrome.alarms.clear(A.REMINDER); chrome.alarms.clear(A.SNOOZE); }
  if (off('notifyDone')) chrome.alarms.clear(A.DONE);
  if (off('notifyBreak')) chrome.alarms.clear(A.BREAK);
  if (off('notifyBreakNudge')) chrome.alarms.clear(A.NUDGE);
  if (off('notifyForgotPunch')) chrome.alarms.clear(A.FORGOT);
  if (changes.timeFormat || changes.language) updateBadge();
});

ensureBadgeAlarm();
