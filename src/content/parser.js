/**
 * Pure text parsers for the Akrivia attendance page.
 *
 * Nothing in this file touches the DOM: every function takes plain strings
 * and returns plain objects, so it can be unit tested in Node.
 * content.js is responsible for collecting the text from the page.
 */
(function (root) {
  'use strict';

  const DAY = 86400;

  // "01:28:55 PM  Punch In  BIOMETRIC" (AM/PM optional so 24h layouts still work).
  // Case-insensitive because innerText follows CSS text-transform (e.g. "PUNCH IN").
  const PUNCH_RE = /(\d{1,2}):(\d{2}):(\d{2})(?:\s*([AP])\.?\s*M\.?)?\s*Punch\s*(In|Out)\b/gi;
  // Optional source written right after the punch type: BIOMETRIC, WEB, MOBILE ...
  const SOURCE_RE = /^\s{1,4}([A-Z][A-Z_-]{1,19})\b/;

  // "9:00AM - 6:30PM • 09hrs 30mins"
  // Separators are matched loosely (any short run of non-digits) so dashes and
  // bullets in any encoding work.
  const SHIFT_RE = /(\d{1,2}(?::\d{2})?\s*[AP]M)[^\d\n]{1,5}(\d{1,2}(?::\d{2})?\s*[AP]M)[^\d\n]{0,6}(\d{1,2})\s*hrs?\s*(?:(\d{1,2})\s*mins?)?/i;

  /** Convert clock parts to seconds since midnight. */
  function toDaySeconds(h, m, s, ampm) {
    let hours = Number(h) % 24;
    if (ampm) {
      hours = Number(h) % 12;
      if (ampm.toUpperCase() === 'P') hours += 12;
    }
    return hours * 3600 + Number(m) * 60 + Number(s || 0);
  }

  /** Convert "9:00AM" / "6:30 PM" to seconds since midnight, or null. */
  function parseClock(text) {
    const m = /(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*([AP])M/i.exec(text || '');
    if (!m) return null;
    return toDaySeconds(m[1], m[2] || 0, m[3] || 0, m[4]);
  }

  /**
   * Extract every punch from a block of text, in the order they appear.
   * @param {string} text
   * @returns {{sec:number, type:'in'|'out', source:string|null, label:string}[]}
   */
  function parsePunchText(text) {
    const out = [];
    if (!text) return out;
    PUNCH_RE.lastIndex = 0;
    let m;
    while ((m = PUNCH_RE.exec(text)) !== null) {
      const sec = toDaySeconds(m[1], m[2], m[3], m[4]);
      if (!Number.isFinite(sec) || sec >= DAY || Number(m[2]) > 59 || Number(m[3]) > 59) continue;
      const src = SOURCE_RE.exec(text.slice(PUNCH_RE.lastIndex, PUNCH_RE.lastIndex + 30));
      out.push({
        sec,
        type: m[5].toLowerCase() === 'in' ? 'in' : 'out',
        source: src && src[1] !== 'BREAK' ? src[1] : null,
        label: m[0].replace(/\s+/g, ' ').trim()
      });
    }
    return out;
  }

  /**
   * Parse a list of individual list-item texts (one punch per item).
   * Items that do not look like a punch are skipped.
   */
  function parsePunchLines(lines) {
    const out = [];
    for (const line of lines || []) {
      const found = parsePunchText(String(line));
      if (found.length) out.push(found[0]);
    }
    return out;
  }

  /** Parse "09hrs 30mins" / "9 hrs" into seconds, or null. */
  function parseShiftDuration(text) {
    const m = /(\d{1,2})\s*hrs?\s*(?:(\d{1,2})\s*mins?)?/i.exec(text || '');
    if (!m) return null;
    return Number(m[1]) * 3600 + Number(m[2] || 0) * 60;
  }

  /**
   * Parse the whole visible page text (document.body.innerText).
   * Only the text after the "Punch logs" heading is searched for punches.
   *
   * @param {string} text
   * @returns {{
   *   found: boolean, punches: Array, isToday: boolean, logCount: number|null,
   *   shift: null | {name:string|null, startSec:number|null, endSec:number|null, durationSec:number}
   * }}
   */
  function parseAttendanceText(text) {
    const result = { found: false, punches: [], isToday: false, logCount: null, shift: null };
    if (!text) return result;

    const idx = text.search(/Punch\s*logs/i);
    if (idx === -1) return result;
    result.found = true;

    const after = text.slice(idx);
    const count = /Punch\s*logs\s*\(?\s*(\d{1,3})\b/i.exec(after);
    if (count) result.logCount = Number(count[1]);
    result.punches = parsePunchText(after);

    // Context just above the punch logs: shift details and the "Today" marker.
    const before = text.slice(Math.max(0, idx - 1500), idx);
    result.shift = parseShiftInfo(before);
    result.isToday = detectToday(before);
    return result;
  }

  /** Find the last shift description in a block of text. */
  function parseShiftInfo(text) {
    if (!text) return null;
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      // The range and the duration may be on one line or split across two.
      const joined = lines[i] + ' ' + (lines[i + 1] || '');
      const m = SHIFT_RE.exec(lines[i]) || SHIFT_RE.exec(joined);
      if (m) {
        const prev = lines[i - 1] || '';
        return {
          name: /shift/i.test(prev) ? prev : (/shift/i.test(lines[i]) ? lines[i].split(/\d/)[0].trim() : null),
          startSec: parseClock(m[1]),
          endSec: parseClock(m[2]),
          durationSec: Number(m[3]) * 3600 + Number(m[4] || 0) * 60,
          label: m[0].replace(/\s+/g, ' ').trim()
        };
      }
    }
    return null;
  }

  /**
   * The page shows a "Today" heading right above the shift details only when
   * today is the selected day. Look for a standalone "Today" line close to the
   * punch logs (a calendar "Today" button further up the page is ignored).
   */
  function detectToday(textBeforePunchLogs) {
    const lines = (textBeforePunchLogs || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const recent = lines.slice(-12);
    return recent.some((l) => /^today\b/i.test(l) && l.length <= 40);
  }

  /**
   * Summarise the month from the hours shown in the calendar cells ("08h 10m").
   * Zero-hour cells (absent, holiday, weekly off, future days) are ignored.
   *
   * @param {string[]} cellTexts texts of elements that contain only an "NNh NNm" value
   * @param {number} targetSec daily target in seconds
   */
  function parseMonthHours(cellTexts, targetSec) {
    const days = [];
    for (const raw of cellTexts || []) {
      const m = /^\s*(\d{1,3})\s*h\s*(\d{1,2})\s*m\s*$/i.exec(String(raw));
      if (!m) continue;
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60;
      if (sec > 0 && sec < DAY) days.push(sec);
    }
    const totalSec = days.reduce((a, b) => a + b, 0);
    return {
      days: days.length,
      totalSec,
      avgSec: days.length ? Math.round(totalSec / days.length) : 0,
      belowTarget: days.filter((d) => d < targetSec).length,
      targetSec
    };
  }

  const api = {
    parsePunchText,
    parsePunchLines,
    parseAttendanceText,
    parseShiftInfo,
    parseShiftDuration,
    parseMonthHours,
    detectToday,
    parseClock,
    toDaySeconds
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
