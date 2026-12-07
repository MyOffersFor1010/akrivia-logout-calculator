/**
 * Attendance insights and the week summary: pure functions, no DOM.
 *
 * analyzeDay()  -> late-in, early-out and irregular punches (regularization)
 * weekSummary() -> Mon-Sun worked hours vs target, carry-over
 */
(function (root) {
  'use strict';

  const Calc = root.AkriviaCalc || (typeof require === 'function' ? require('./calculator.js') : null);
  const DAY = 86400;

  /**
   * @param {Array} rawPunches punches as parsed from the page (any order)
   * @param {object} result output of calculate()
   * @param {object} o
   * @param {number|null} o.shiftStartSec
   * @param {number|null} o.shiftEndSec
   * @param {number} [o.graceSec=600] late-in grace
   * @param {number} [o.accidentalSec=30] gap below which a punch pair looks accidental (0 = off)
   * @returns {{items: Array<{type:string, severity:'info'|'warning'|'danger', sec?:number, at?:number}>,
   *            lateSec:number, needsRegularization:boolean}}
   */
  function analyzeDay(rawPunches, result, o) {
    const opts = Object.assign({ shiftStartSec: null, shiftEndSec: null, graceSec: 600, accidentalSec: 30 }, o || {});
    const items = [];
    let lateSec = 0;
    if (!result || !result.ok) return { items, lateSec, needsRegularization: false };

    // Late in (only for shifts that start on this day's clock, after the first In's own day start).
    if (opts.shiftStartSec != null) {
      const diff = result.firstInSec - opts.shiftStartSec;
      if (diff > opts.graceSec && diff < DAY / 2) {
        lateSec = diff;
        items.push({ type: 'late', severity: 'warning', sec: diff });
      }
    }

    // Early out
    if (result.status === 'past' && result.actualOutSec != null) {
      const beforeEnd = opts.shiftEndSec != null ? opts.shiftEndSec - result.actualOutSec : 0;
      if (result.remainingSec > 0) items.push({ type: 'shortfall', severity: 'warning', sec: result.remainingSec });
      if (beforeEnd > 60) items.push({ type: 'earlyOut', severity: 'warning', sec: beforeEnd });
    } else if (result.status === 'break' && opts.shiftEndSec != null && result.nowSec >= opts.shiftEndSec - 3600) {
      // Near the end of the shift, a Punch Out may be the final one.
      items.push({ type: 'earlyOutRisk', severity: 'warning', sec: result.remainingSec });
    }

    // Irregular punches (looked at before collapsing)
    const chron = Calc.orderChronologically(rawPunches || []);
    let leadingOutSeen = false;
    for (let i = 0; i < chron.length; i++) {
      const p = chron[i];
      const prev = chron[i - 1];
      if (!prev) {
        if (p.type === 'out') { items.push({ type: 'leadingOut', severity: 'danger', at: p.t }); leadingOutSeen = true; }
        continue;
      }
      if (prev.type === p.type) {
        items.push({ type: p.type === 'in' ? 'duplicateIn' : 'duplicateOut', severity: 'danger', at: p.t });
      } else if (opts.accidentalSec > 0 && p.t - prev.t < opts.accidentalSec) {
        items.push({ type: 'accidental', severity: 'info', at: prev.t, sec: p.t - prev.t });
      }
    }
    if (result.status === 'past' && result.lastPunch.type === 'in') {
      items.push({ type: 'missingOut', severity: 'danger', at: result.lastPunch.t });
    }

    const regTypes = ['leadingOut', 'duplicateIn', 'duplicateOut', 'accidental', 'missingOut'];
    return {
      items,
      lateSec,
      leadingOut: leadingOutSeen,
      needsRegularization: items.some((i) => regTypes.includes(i.type))
    };
  }

  /* ------------------------------- week -------------------------------- */

  function parseKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }

  function toKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  /**
   * Monday-to-Sunday summary of the week that contains todayKey.
   * @param {Object<string, number>} workedByDate dateKey -> worked seconds
   * @param {object} o
   * @param {string} o.todayKey "YYYY-MM-DD"
   * @param {number} o.dailyTargetSec
   * @param {number} o.weeklyTargetSec
   * @param {number[]} o.workingDays 0 = Sunday ... 6 = Saturday
   */
  function weekSummary(workedByDate, o) {
    const today = parseKey(o.todayKey);
    const mondayOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today);
    monday.setDate(today.getDate() - mondayOffset);

    const days = [];
    let totalSec = 0;
    let carrySec = 0;
    let trackedDays = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = toKey(d);
      const working = (o.workingDays || []).includes(d.getDay());
      const worked = workedByDate && Number.isFinite(workedByDate[key]) ? workedByDate[key] : null;
      const isToday = key === o.todayKey;
      const isFuture = key > o.todayKey;
      if (worked != null && !isFuture) totalSec += worked;
      // Carry-over counts finished days that have data (today is still in progress).
      if (!isToday && !isFuture && worked != null) {
        carrySec += worked - (working ? o.dailyTargetSec : 0);
        trackedDays++;
      }
      days.push({ key, weekday: d.getDay(), working, workedSec: worked, targetSec: working ? o.dailyTargetSec : 0, isToday, isFuture });
    }
    const weeklyTargetSec = o.weeklyTargetSec;
    return {
      days,
      totalSec,
      weeklyTargetSec,
      remainingSec: Math.max(0, weeklyTargetSec - totalSec),
      progress: weeklyTargetSec > 0 ? Math.min(1, totalSec / weeklyTargetSec) : 0,
      carrySec,
      trackedDays
    };
  }

  const api = { analyzeDay, weekSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaInsights = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
