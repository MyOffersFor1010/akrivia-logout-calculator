/**
 * Pure attendance calculator: no DOM, no chrome.* APIs.
 *
 * All times are "day seconds": seconds since local midnight of the selected
 * day. Values can go above 86400 for night shifts that cross midnight.
 */
(function (root) {
  'use strict';

  const DAY = 86400;

  const CALC_DEFAULTS = {
    isToday: false,        // live timers only run for today
    nowSec: null,          // current time in day seconds (required when isToday)
    requiredSec: 8.5 * 3600,
    allowedBreakSec: 3600,
    halfDay: false,
    halfDaySec: 4.5 * 3600,
    mode: 'net',           // 'net' | 'gross'
    shiftSec: 9.5 * 3600   // gross mode shift duration
  };

  /**
   * Put punches in chronological order and assign absolute times (`t`).
   * Akrivia lists punches newest first, but the order is detected from the
   * data instead of being assumed. After that, a time that goes backwards
   * means the shift crossed midnight, so a day is added from there on.
   */
  function orderChronologically(punches) {
    const list = (punches || []).filter((p) => p && Number.isFinite(p.sec) && (p.type === 'in' || p.type === 'out'));
    if (list.length < 2) return list.map((p) => Object.assign({}, p, { t: p.sec }));

    let inc = 0;
    let dec = 0;
    for (let i = 1; i < list.length; i++) {
      if (list[i].sec > list[i - 1].sec) inc++;
      else if (list[i].sec < list[i - 1].sec) dec++;
    }
    const asc = dec > inc ? list.slice().reverse() : list.slice();

    let offset = 0;
    let prev = -Infinity;
    return asc.map((p) => {
      let t = p.sec + offset;
      if (t < prev) {
        offset += DAY;
        t += DAY;
      }
      prev = t;
      return Object.assign({}, p, { t });
    });
  }

  /**
   * Collapse duplicate consecutive punches of the same type:
   * keep the first In and the last Out of each run.
   * A leading Out (for example the end of yesterday's night shift) is dropped.
   */
  function collapsePunches(chronological) {
    const kept = [];
    const notes = [];
    for (const p of chronological) {
      const last = kept[kept.length - 1];
      if (!last) {
        if (p.type === 'out') {
          notes.push('Ignored a Punch Out before the first Punch In.');
          continue;
        }
        kept.push(p);
      } else if (last.type === p.type) {
        if (p.type === 'out') kept[kept.length - 1] = p; // keep the last Out
        notes.push('Merged duplicate Punch ' + (p.type === 'in' ? 'In' : 'Out') + '.');
      } else {
        kept.push(p);
      }
    }
    return { punches: kept, notes };
  }

  /**
   * Main calculation.
   * @param {Array<{sec:number,type:'in'|'out'}>} rawPunches punches in page order
   * @param {object} options see CALC_DEFAULTS
   */
  function calculate(rawPunches, options) {
    const o = Object.assign({}, CALC_DEFAULTS, options || {});
    const { punches, notes } = collapsePunches(orderChronologically(rawPunches));
    if (!punches.length) return { ok: false, reason: 'no-punches', notes };

    const first = punches[0];
    const last = punches[punches.length - 1];
    const live = Boolean(o.isToday) && Number.isFinite(o.nowSec);

    let now = live ? o.nowSec : last.t;
    if (live) {
      // After midnight on a night shift, "now" belongs to the next day.
      while (now < last.t - DAY / 2) now += DAY;
      // Clock skew: never let "now" be earlier than the last punch.
      if (now < last.t) now = last.t;
    }

    const work = [];
    const breaks = [];
    for (let i = 1; i < punches.length; i++) {
      const a = punches[i - 1];
      const b = punches[i];
      const seg = { start: a.t, end: b.t, dur: b.t - a.t, ongoing: false };
      if (a.type === 'in' && b.type === 'out') work.push(seg);
      else if (a.type === 'out' && b.type === 'in') breaks.push(seg);
    }
    if (live && now > last.t) {
      const seg = { start: last.t, end: now, dur: now - last.t, ongoing: true };
      if (last.type === 'in') work.push(seg);
      else breaks.push(seg);
    }

    const sum = (segs) => segs.reduce((acc, s) => acc + s.dur, 0);
    const workedSec = sum(work);
    const breakSec = sum(breaks);

    // Half-day always uses its own net target.
    const mode = o.halfDay ? 'net' : (o.mode === 'gross' ? 'gross' : 'net');
    const requiredSec = o.halfDay ? o.halfDaySec : o.requiredSec;

    let logoutSec;
    let targetWorkSec;
    if (mode === 'gross') {
      const extraBreak = Math.max(0, breakSec - o.allowedBreakSec);
      logoutSec = first.t + o.shiftSec + extraBreak;
      // Work still needed if no further break is taken.
      targetWorkSec = Math.max(0, logoutSec - first.t - breakSec);
    } else {
      targetWorkSec = requiredSec;
      logoutSec = first.t + requiredSec + breakSec;
    }

    const remainingSec = Math.max(0, targetWorkSec - workedSec);
    const overtimeSec = Math.max(0, workedSec - targetWorkSec);
    const breakLeftSec = o.allowedBreakSec - breakSec;
    const onBreak = live && last.type === 'out';
    const ongoingBreak = onBreak ? breaks[breaks.length - 1] : null;

    let status;
    if (!live) status = 'past';
    else if (remainingSec <= 0) status = 'done';
    else if (onBreak) status = 'break';
    else status = 'working';

    let longestIdx = -1;
    breaks.forEach((b, i) => {
      if (longestIdx === -1 || b.dur > breaks[longestIdx].dur) longestIdx = i;
    });

    return {
      ok: true,
      mode,
      status,
      isLive: live,
      nowSec: now,
      punches,
      notes,
      firstInSec: first.t,
      lastPunch: { t: last.t, type: last.type },
      // On a past day the actual logout is the last Punch Out, if any.
      actualOutSec: last.type === 'out' ? last.t : null,
      workSegments: work,
      breaks: breaks.map((b, i) => Object.assign({}, b, { longest: i === longestIdx && breaks.length > 1 })),
      workedSec,
      breakSec,
      requiredSec,
      targetWorkSec,
      remainingSec,
      overtimeSec,
      progress: targetWorkSec > 0 ? Math.min(1, workedSec / targetWorkSec) : 1,
      logoutSec,
      allowedBreakSec: o.allowedBreakSec,
      breakLeftSec,
      breakExceeded: breakLeftSec < 0,
      currentBreakSec: ongoingBreak ? ongoingBreak.dur : 0,
      currentBreakStartSec: ongoingBreak ? ongoingBreak.start : null,
      // When the break limit is (or was) reached during the ongoing break.
      breakLimitSec: ongoingBreak ? now + breakLeftSec : null
    };
  }

  /* ----------------------------- formatting ----------------------------- */

  const pad = (n) => String(n).padStart(2, '0');

  /** 3059 -> "00h 50m 59s" (or "00h 50m" without seconds). */
  function formatDuration(sec, withSeconds) {
    const neg = sec < 0;
    const s = Math.abs(Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const text = pad(h) + 'h ' + pad(m) + 'm' + (withSeconds === false ? '' : ' ' + pad(r) + 's');
    return neg ? '-' + text : text;
  }

  /** Compact duration: "2h 41m", "41m", "35s". */
  function formatShort(sec) {
    const s = Math.max(0, Math.round(Math.abs(sec)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return h + 'h ' + pad(m) + 'm';
    if (m > 0) return m + 'm';
    return s + 's';
  }

  /**
   * Day seconds -> clock text. 65447 -> "06:10:47 PM" (12h) / "18:10:47" (24h).
   * @param {number} sec
   * @param {{format?:'12'|'24', seconds?:boolean}} [opts]
   */
  function formatClock(sec, opts) {
    const o = Object.assign({ format: '12', seconds: true }, opts || {});
    const s = ((Math.round(sec) % DAY) + DAY) % DAY;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const tail = o.seconds ? ':' + pad(r) : '';
    if (o.format === '24') return pad(h) + ':' + pad(m) + tail;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return pad(h12) + ':' + pad(m) + tail + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  /** "+1 day" marker for times past midnight. */
  function dayOffsetLabel(sec) {
    const d = Math.floor(sec / DAY);
    return d > 0 ? ' (+' + d + 'd)' : '';
  }

  /** Plain-text summary for the clipboard. */
  function buildSummaryText(r, opts) {
    const o = Object.assign({ format: '12', dateLabel: '' }, opts || {});
    if (!r || !r.ok) return 'No punch data available.';
    const clock = (s) => formatClock(s, { format: o.format }) + dayOffsetLabel(s);
    const lines = [
      'Attendance summary' + (o.dateLabel ? ' - ' + o.dateLabel : ''),
      'First In:        ' + clock(r.firstInSec),
      'Worked:          ' + formatDuration(r.workedSec),
      'Total break:     ' + formatDuration(r.breakSec) + ' (' + r.breaks.length + ' break' + (r.breaks.length === 1 ? '' : 's') + ')',
      (r.status === 'past' && r.actualOutSec != null ? 'Logged out:      ' + clock(r.actualOutSec) : 'Expected logout: ' + clock(r.logoutSec)),
      'Target:          ' + formatDuration(r.targetWorkSec, false) + ' (' + r.mode + ')'
    ];
    if (r.overtimeSec > 0) lines.push('Overtime:        ' + formatDuration(r.overtimeSec));
    else if (r.status !== 'past') lines.push('Remaining:       ' + formatDuration(r.remainingSec));
    return lines.join('\n');
  }

  const api = {
    DAY,
    CALC_DEFAULTS,
    orderChronologically,
    collapsePunches,
    calculate,
    formatDuration,
    formatShort,
    formatClock,
    dayOffsetLabel,
    buildSummaryText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
