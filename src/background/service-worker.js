/**
 * Background service worker (Manifest V3).
 *
 * - Receives today's state from the content script.
 * - Keeps the toolbar badge up to date (every minute, via chrome.alarms).
 * - Schedules notifications: reminder before logout, target completed,
 *   break limit reached.
 * - Stores each day's summary in chrome.storage.local (history).
 *
 * Nothing leaves the browser.
 */
'use strict';

importScripts('../shared/defaults.js');
const D = self.AkriviaDefaults;

const ALARM_BADGE = 'badge-tick';
const ALARM_REMINDER = 'notify-reminder';
const ALARM_DONE = 'notify-done';
const ALARM_BREAK = 'notify-break';
const HISTORY_KEEP_DAYS = 45;
const STALE_MS = 18 * 3600 * 1000; // ignore state older than this
const ICON = chrome.runtime.getURL('icons/icon128.png');

/* ------------------------------- helpers -------------------------------- */

function todayKey(ms) {
  const d = new Date(ms || Date.now());
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

async function getSettings() {
  return D.withDefaults(await chrome.storage.sync.get(null));
}

async function getLiveState() {
  const { liveState } = await chrome.storage.local.get('liveState');
  if (!liveState || Date.now() - liveState.updatedAt > STALE_MS) return null;
  // A state from an earlier date is still valid during a night shift, but
  // not once its logout time is long past.
  if (liveState.date !== todayKey() && Date.now() - liveState.logoutAt > 6 * 3600 * 1000) return null;
  return liveState;
}

/** Notification flags so each notification fires at most once per day. */
async function wasNotified(kind, date) {
  const { notified } = await chrome.storage.local.get('notified');
  return Boolean(notified && notified.date === date && notified[kind]);
}

async function markNotified(kind, date) {
  const { notified } = await chrome.storage.local.get('notified');
  const next = notified && notified.date === date ? notified : { date };
  next[kind] = true;
  await chrome.storage.local.set({ notified: next });
}

async function clearNotified(kind, date) {
  const { notified } = await chrome.storage.local.get('notified');
  if (notified && notified.date === date && notified[kind]) {
    delete notified[kind];
    await chrome.storage.local.set({ notified });
  }
}

function notify(id, title, message) {
  return chrome.notifications.create(id + '-' + Date.now(), {
    type: 'basic',
    iconUrl: ICON,
    title,
    message,
    priority: 2
  }).catch(() => {});
}

/* -------------------------------- badge --------------------------------- */

async function updateBadge() {
  const state = await getLiveState();
  if (!state) {
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: 'Akrivia Logout & Break Calculator' });
    return;
  }
  const now = Date.now();
  // While punched in, count down to the logout time. On a break the
  // remaining work is frozen until you return.
  let remaining = state.status === 'break' ? state.remainingSec : Math.max(0, Math.round((state.logoutAt - now) / 1000));
  if (state.status === 'done') remaining = 0;

  let text;
  let color;
  if (remaining <= 0) {
    text = '✓';
    color = '#22a06b';
  } else {
    const h = Math.floor(remaining / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    text = h > 0 ? h + ':' + String(m).padStart(2, '0') : m + 'm';
    color = state.status === 'break' ? '#f08c2e' : '#5b4fcf';
  }
  await chrome.action.setBadgeBackgroundColor({ color });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  await chrome.action.setBadgeText({ text });
  await chrome.action.setTitle({
    title: remaining <= 0
      ? 'Target completed - you can log out'
      : 'Logout at ' + (state.labels && state.labels.logout) + (state.status === 'break' ? ' (if you return now)' : '')
  });
}

/* ------------------------------ scheduling ------------------------------ */

function scheduleAt(name, when) {
  if (when && when > Date.now() + 1000) chrome.alarms.create(name, { when });
  else chrome.alarms.clear(name);
}

async function handleState(state) {
  if (!state || typeof state.logoutAt !== 'number') return;
  const prev = (await chrome.storage.local.get('liveState')).liveState;
  await chrome.storage.local.set({ liveState: state });
  await saveHistory(state);

  const settings = await getSettings();
  const date = state.date;

  // Logout moved later (more break taken): allow the reminder again.
  if (prev && prev.date === date && state.logoutAt - prev.logoutAt > 60 * 1000 && state.status !== 'done') {
    await clearNotified('reminder', date);
    await clearNotified('done', date);
  }

  // Reminder N minutes before logout (only meaningful while working).
  if (settings.notifyReminder && state.status === 'working') {
    scheduleAt(ALARM_REMINDER, state.logoutAt - settings.reminderMinutes * 60 * 1000);
  } else {
    chrome.alarms.clear(ALARM_REMINDER);
  }

  // Target completed.
  if (settings.notifyDone) {
    if (state.status === 'done') await fire('done');
    else if (state.status === 'working') scheduleAt(ALARM_DONE, state.logoutAt);
    else chrome.alarms.clear(ALARM_DONE);
  } else {
    chrome.alarms.clear(ALARM_DONE);
  }

  // Break limit reached while on break.
  if (settings.notifyBreak && state.status === 'break' && state.breakLimitAt) {
    if (state.breakLimitAt <= Date.now()) await fire('break');
    else scheduleAt(ALARM_BREAK, state.breakLimitAt);
  } else {
    chrome.alarms.clear(ALARM_BREAK);
    if (state.status !== 'break') await clearNotified('break', date); // next break can notify again
  }

  await updateBadge();
}

/** Show a notification if it still applies and has not been shown today. */
async function fire(kind) {
  const state = await getLiveState();
  if (!state) return;
  const settings = await getSettings();
  if (await wasNotified(kind, state.date)) return;
  const now = Date.now();

  if (kind === 'reminder') {
    if (!settings.notifyReminder || state.status !== 'working') return;
    const mins = Math.max(1, Math.round((state.logoutAt - now) / 60000));
    await notify('reminder', mins + ' minute' + (mins === 1 ? '' : 's') + ' to logout', 'Your expected logout time is ' + state.labels.logout + '.');
  } else if (kind === 'done') {
    if (!settings.notifyDone || (state.status !== 'done' && state.logoutAt > now + 30 * 1000)) return;
    if (state.status === 'break') return;
    await notify('done', 'Target completed — you can log out', 'You reached your ' + (state.halfDay ? 'half-day ' : '') + 'target at ' + state.labels.logout + '.');
  } else if (kind === 'break') {
    if (!settings.notifyBreak || state.status !== 'break') return;
    await notify('break', 'Break limit reached', 'You have used your ' + Math.round(state.allowedBreakSec / 60) + ' min break allowance. Time to head back!');
  }
  await markNotified(kind, state.date);
}

/* -------------------------------- history -------------------------------- */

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
    halfDay: Boolean(state.halfDay),
    updatedAt: state.updatedAt
  };
  const keys = Object.keys(history).sort();
  while (keys.length > HISTORY_KEEP_DAYS) delete history[keys.shift()];
  await chrome.storage.local.set({ history });
}

/* -------------------------------- events --------------------------------- */

chrome.runtime.onInstalled.addListener(async () => {
  // Write defaults for any missing settings so every page sees the same values.
  const stored = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set(D.withDefaults(stored));
  chrome.alarms.create(ALARM_BADGE, { periodInMinutes: 1 });
  await updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_BADGE, { periodInMinutes: 1 });
  updateBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_BADGE) updateBadge();
  else if (alarm.name === ALARM_REMINDER) fire('reminder');
  else if (alarm.name === ALARM_DONE) fire('done').then(updateBadge);
  else if (alarm.name === ALARM_BREAK) fire('break');
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;
  if (msg.type === 'state') {
    handleState(msg.state).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'openOptions') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  // Turning a notification off cancels its pending alarm right away.
  if (area !== 'sync') return;
  if (changes.notifyReminder && changes.notifyReminder.newValue === false) chrome.alarms.clear(ALARM_REMINDER);
  if (changes.notifyDone && changes.notifyDone.newValue === false) chrome.alarms.clear(ALARM_DONE);
  if (changes.notifyBreak && changes.notifyBreak.newValue === false) chrome.alarms.clear(ALARM_BREAK);
});

// Make sure the badge alarm exists even if the worker was restarted.
chrome.alarms.get(ALARM_BADGE).then((a) => {
  if (!a) chrome.alarms.create(ALARM_BADGE, { periodInMinutes: 1 });
});

chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  chrome.tabs.query({ url: 'https://*.akriviahcm.com/*' }).then((tabs) => {
    if (tabs[0]) {
      chrome.tabs.update(tabs[0].id, { active: true });
      chrome.windows.update(tabs[0].windowId, { focused: true });
    }
  }).catch(() => {});
});
