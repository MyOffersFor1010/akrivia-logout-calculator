/**
 * Shared default settings for every part of the extension
 * (content scripts, popup, options page and service worker).
 *
 * Settings live in chrome.storage.sync. Per-device UI state such as the
 * card position lives in chrome.storage.local.
 */
(function (root) {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    requiredMinutes: 510,      // 8h 30m net work (excluding breaks)
    allowedBreakMinutes: 60,   // 1h 00m allowed break
    halfDay: false,            // use the half-day target instead
    halfDayMinutes: 270,       // 4h 30m half-day target
    mode: 'net',               // 'net' | 'gross'
    shiftMinutes: 570,         // 9h 30m fallback for gross mode when the page has no shift info
    reminderMinutes: 10,       // remind N minutes before logout
    notifyReminder: true,
    notifyDone: true,
    notifyBreak: true,
    theme: 'auto',             // 'auto' | 'light' | 'dark'
    timeFormat: '12',          // '12' | '24'
    showCard: true
  });

  const ATTENDANCE_URL = 'https://caliber.akriviahcm.com/time-attendance/UserAttendance';

  /** Merge stored values over the defaults, ignoring unknown keys. */
  function withDefaults(stored) {
    const out = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      out[key] = stored && stored[key] !== undefined ? stored[key] : DEFAULT_SETTINGS[key];
    }
    return out;
  }

  const api = { DEFAULT_SETTINGS, ATTENDANCE_URL, withDefaults };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaDefaults = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
