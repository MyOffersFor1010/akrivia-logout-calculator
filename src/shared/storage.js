/**
 * Settings schema, migrations and shift profiles.
 *
 * The top half is pure (no chrome.* calls) and unit tested.
 * The bottom half wraps chrome.storage and is only used inside the extension.
 *
 * chrome.storage.sync  -> settings (schemaVersion 2)
 * chrome.storage.local -> cardPos, density, openSections, celebratedDate,
 *                         onboardingDone, liveState, history, notified
 */
(function (root) {
  'use strict';

  const SCHEMA_VERSION = 2;
  const DAY = 86400;
  const ATTENDANCE_URL = 'https://caliber.akriviahcm.com/time-attendance/UserAttendance';
  const HISTORY_DAYS = 60;

  /** Built-in shift profiles. Times are minutes after midnight. */
  const DEFAULT_PROFILES = [
    { id: 'general', name: 'General', match: 'general', weekdays: [], startMin: 540, endMin: 1110, requiredMinutes: 510, allowedBreakMinutes: 60, mode: 'net' },
    { id: 'half', name: 'Half Day', match: 'half', weekdays: [], startMin: 540, endMin: 810, requiredMinutes: 270, allowedBreakMinutes: 30, mode: 'net' },
    { id: 'night', name: 'Night Shift', match: 'night', weekdays: [], startMin: 1260, endMin: 390, requiredMinutes: 510, allowedBreakMinutes: 60, mode: 'net' },
    { id: 'saturday', name: 'Saturday', match: 'saturday', weekdays: [6], startMin: 540, endMin: 840, requiredMinutes: 270, allowedBreakMinutes: 30, mode: 'net' }
  ];

  const DEFAULT_SETTINGS = {
    schemaVersion: SCHEMA_VERSION,
    // Shift profiles
    profiles: DEFAULT_PROFILES,
    activeProfileId: 'auto',        // 'auto' or a profile id (manual override)
    // Insights
    lateGraceMinutes: 10,
    accidentalPunchSeconds: 30,     // punches closer than this look accidental (0 = off)
    // Week
    workingDays: [1, 2, 3, 4, 5],   // 0 = Sunday ... 6 = Saturday
    weeklyTargetMinutes: 0,         // 0 = daily target x working days
    // Reminders
    notifyReminder: true,
    reminderMinutes: 10,
    notifyDone: true,
    notifyBreak: true,              // break over limit
    notifyBreakNudge: true,
    breakNudgeMinutes: 20,
    notifyForgotPunch: true,
    quietHoursEnabled: false,
    quietStartMin: 1320,            // 22:00
    quietEndMin: 420,               // 07:00
    // Appearance
    theme: 'auto',                  // 'auto' | 'light' | 'dark'
    timeFormat: '12',               // '12' | '24'
    showCard: true,
    defaultDensity: 'expanded',     // 'expanded' | 'compact' | 'pill'
    snapToCorner: true,
    avoidButtons: true,
    language: 'en',
    // Developer
    debug: false
  };

  const V1_KEYS = ['requiredMinutes', 'allowedBreakMinutes', 'halfDay', 'halfDayMinutes', 'mode', 'shiftMinutes'];

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v, min, max, dflt) => (isNum(Number(v)) && v !== '' && v !== null ? Math.min(max, Math.max(min, Math.round(Number(v)))) : dflt);

  /** Validate one profile, filling gaps from a fallback. */
  function sanitizeProfile(p, fallback) {
    const f = fallback || DEFAULT_PROFILES[0];
    const src = p && typeof p === 'object' ? p : {};
    return {
      id: typeof src.id === 'string' && src.id ? src.id.slice(0, 40) : 'p' + Math.random().toString(36).slice(2, 8),
      name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 40) : f.name,
      match: typeof src.match === 'string' ? src.match.trim().slice(0, 40) : '',
      weekdays: Array.isArray(src.weekdays) ? src.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [],
      startMin: clamp(src.startMin, 0, 1439, f.startMin),
      endMin: clamp(src.endMin, 0, 1439, f.endMin),
      requiredMinutes: clamp(src.requiredMinutes, 1, 1439, f.requiredMinutes),
      allowedBreakMinutes: clamp(src.allowedBreakMinutes, 0, 600, f.allowedBreakMinutes),
      mode: src.mode === 'gross' ? 'gross' : 'net'
    };
  }

  /** Merge stored v2 values over the defaults and validate them. */
  function withDefaults(stored) {
    const s = clone(DEFAULT_SETTINGS);
    const src = stored && typeof stored === 'object' ? stored : {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (src[key] === undefined || key === 'profiles') continue;
      const d = DEFAULT_SETTINGS[key];
      if (typeof d === 'boolean') s[key] = Boolean(src[key]);
      else if (typeof d === 'number') s[key] = isNum(Number(src[key])) ? Number(src[key]) : d;
      else if (Array.isArray(d)) s[key] = Array.isArray(src[key]) ? src[key].slice() : d.slice();
      else s[key] = src[key];
    }
    if (Array.isArray(src.profiles) && src.profiles.length) {
      const seen = new Set();
      s.profiles = src.profiles.slice(0, 12).map((p, i) => sanitizeProfile(p, DEFAULT_PROFILES[i] || DEFAULT_PROFILES[0]))
        .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)));
    }
    if (s.activeProfileId !== 'auto' && !s.profiles.some((p) => p.id === s.activeProfileId)) s.activeProfileId = 'auto';
    if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto';
    if (!['12', '24'].includes(String(s.timeFormat))) s.timeFormat = '12';
    s.timeFormat = String(s.timeFormat);
    if (!['expanded', 'compact', 'pill'].includes(s.defaultDensity)) s.defaultDensity = 'expanded';
    s.workingDays = s.workingDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    s.reminderMinutes = clamp(s.reminderMinutes, 1, 120, 10);
    s.breakNudgeMinutes = clamp(s.breakNudgeMinutes, 1, 240, 20);
    s.lateGraceMinutes = clamp(s.lateGraceMinutes, 0, 240, 10);
    s.accidentalPunchSeconds = clamp(s.accidentalPunchSeconds, 0, 600, 30);
    s.weeklyTargetMinutes = clamp(s.weeklyTargetMinutes, 0, 10080, 0);
    s.quietStartMin = clamp(s.quietStartMin, 0, 1439, 1320);
    s.quietEndMin = clamp(s.quietEndMin, 0, 1439, 420);
    s.schemaVersion = SCHEMA_VERSION;
    return s;
  }

  /**
   * Migrate stored sync settings of any version to v2.
   * @returns {{settings: object, removeKeys: string[], migrated: boolean}}
   */
  function migrateSettings(stored) {
    const src = stored && typeof stored === 'object' ? stored : {};
    const version = Number(src.schemaVersion) || (Object.keys(src).length ? 1 : SCHEMA_VERSION);
    if (version >= SCHEMA_VERSION) return { settings: withDefaults(src), removeKeys: [], migrated: false };

    // v1 -> v2: the flat work settings become shift profiles.
    const s = withDefaults(src); // carries reminderMinutes, notify*, theme, timeFormat, showCard
    const profiles = clone(DEFAULT_PROFILES);
    const mode = src.mode === 'gross' ? 'gross' : 'net';
    const general = profiles[0];
    if (isNum(src.requiredMinutes)) general.requiredMinutes = src.requiredMinutes;
    if (isNum(src.allowedBreakMinutes)) general.allowedBreakMinutes = src.allowedBreakMinutes;
    if (isNum(src.shiftMinutes)) general.endMin = (general.startMin + src.shiftMinutes) % 1440;
    general.mode = mode;
    // v1 half-day used the same break allowance and was always net.
    const half = profiles[1];
    if (isNum(src.halfDayMinutes)) half.requiredMinutes = src.halfDayMinutes;
    if (isNum(src.allowedBreakMinutes)) half.allowedBreakMinutes = src.allowedBreakMinutes;
    for (const p of profiles.slice(2)) p.mode = mode;
    s.profiles = profiles.map((p) => sanitizeProfile(p));
    s.activeProfileId = src.halfDay ? 'half' : 'auto';
    return { settings: withDefaults(s), removeKeys: V1_KEYS.filter((k) => k in src), migrated: true };
  }

  /** Migrate chrome.storage.local values (v1 kept `minimized`). */
  function migrateLocal(local) {
    const src = local && typeof local === 'object' ? local : {};
    const patch = {};
    const removeKeys = [];
    if ('minimized' in src) {
      if (!src.density) patch.density = src.minimized ? 'pill' : 'expanded';
      removeKeys.push('minimized');
    }
    // v1 free positions ({left, top}) remain valid in v2, so cardPos is kept as is.
    if (src.liveState || src.history) patch.onboardingDone = true; // existing user: skip the welcome tour
    return { patch, removeKeys };
  }

  /**
   * Pick the shift profile for a day.
   * Order: manual override > page shift name > weekday > page start time > first profile.
   */
  function pickProfile(settings, pageShift, weekday) {
    const profiles = settings.profiles && settings.profiles.length ? settings.profiles : DEFAULT_PROFILES;
    if (settings.activeProfileId && settings.activeProfileId !== 'auto') {
      const manual = profiles.find((p) => p.id === settings.activeProfileId);
      if (manual) return { profile: manual, reason: 'manual' };
    }
    const text = pageShift ? ((pageShift.name || '') + ' ' + (pageShift.label || '')).toLowerCase() : '';
    if (text.trim()) {
      const byText = profiles.find((p) => p.match && text.includes(p.match.toLowerCase()));
      if (byText) return { profile: byText, reason: 'page' };
    }
    const byDay = profiles.find((p) => p.weekdays && p.weekdays.includes(weekday));
    if (byDay) return { profile: byDay, reason: 'weekday' };
    if (pageShift && pageShift.startSec != null) {
      const byTime = profiles.find((p) => p.startMin * 60 === pageShift.startSec);
      if (byTime) return { profile: byTime, reason: 'time' };
    }
    return { profile: profiles[0], reason: 'default' };
  }

  /**
   * Resolve everything the calculator and insights need for one day.
   * When the profile came from the page (or as the default), the page's own
   * shift window wins; a manual or weekday pick uses the profile's window.
   */
  function resolveConfig(settings, pageShift, weekday) {
    const { profile, reason } = pickProfile(settings, pageShift, weekday);
    const usePage = pageShift && (reason === 'page' || reason === 'default' || reason === 'time');
    const startSec = usePage && pageShift.startSec != null ? pageShift.startSec : profile.startMin * 60;
    let endSec = usePage && pageShift.endSec != null ? pageShift.endSec : profile.endMin * 60;
    if (endSec <= startSec) endSec += DAY;
    const shiftSec = usePage && pageShift.durationSec ? pageShift.durationSec : endSec - startSec;
    return {
      profile,
      reason,
      requiredSec: profile.requiredMinutes * 60,
      allowedBreakSec: profile.allowedBreakMinutes * 60,
      mode: profile.mode,
      shiftSec,
      shiftStartSec: startSec,
      shiftEndSec: endSec
    };
  }

  /** Daily and weekly targets in seconds. */
  function weeklyTargets(settings) {
    const base = (settings.profiles && settings.profiles[0]) || DEFAULT_PROFILES[0];
    const dailySec = base.requiredMinutes * 60;
    const days = (settings.workingDays || []).length;
    return {
      dailySec,
      weeklySec: settings.weeklyTargetMinutes > 0 ? settings.weeklyTargetMinutes * 60 : dailySec * days
    };
  }

  /** Is a time (minutes after midnight) inside the quiet hours window? Handles wrap-around. */
  function inQuietHours(settings, minuteOfDay) {
    if (!settings.quietHoursEnabled) return false;
    const a = settings.quietStartMin;
    const b = settings.quietEndMin;
    if (a === b) return false;
    return a < b ? minuteOfDay >= a && minuteOfDay < b : minuteOfDay >= a || minuteOfDay < b;
  }

  function dateKey(d) {
    const x = d instanceof Date ? d : new Date(d);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }

  /* ----------------------------- chrome I/O ------------------------------ */

  const hasChrome = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;

  /** Load settings, running (and persisting) the migration when needed. */
  async function loadSettings() {
    if (!hasChrome()) return withDefaults({});
    const stored = await chrome.storage.sync.get(null);
    const { settings, removeKeys, migrated } = migrateSettings(stored);
    if (migrated) {
      await chrome.storage.sync.set(settings);
      if (removeKeys.length) await chrome.storage.sync.remove(removeKeys);
    }
    return settings;
  }

  async function loadLocal(keys) {
    if (!hasChrome()) return {};
    const all = await chrome.storage.local.get(null);
    const { patch, removeKeys } = migrateLocal(all);
    if (Object.keys(patch).length) await chrome.storage.local.set(patch);
    if (removeKeys.length) await chrome.storage.local.remove(removeKeys);
    const merged = Object.assign({}, all, patch);
    removeKeys.forEach((k) => delete merged[k]);
    if (!keys) return merged;
    const out = {};
    keys.forEach((k) => { if (k in merged) out[k] = merged[k]; });
    return out;
  }

  async function saveSettings(patch) {
    if (!hasChrome()) return;
    await chrome.storage.sync.set(patch);
  }

  /** Debug logger: prints only when settings.debug is on. */
  function makeLogger(getSettings) {
    return function log() {
      try {
        const s = getSettings();
        if (s && s.debug) console.log.apply(console, ['[ALC]'].concat(Array.from(arguments)));
      } catch (_) { /* never throw */ }
    };
  }

  const api = {
    SCHEMA_VERSION,
    ATTENDANCE_URL,
    HISTORY_DAYS,
    DEFAULT_PROFILES,
    DEFAULT_SETTINGS,
    V1_KEYS,
    withDefaults,
    sanitizeProfile,
    migrateSettings,
    migrateLocal,
    pickProfile,
    resolveConfig,
    weeklyTargets,
    inQuietHours,
    dateKey,
    loadSettings,
    loadLocal,
    saveSettings,
    makeLogger
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
