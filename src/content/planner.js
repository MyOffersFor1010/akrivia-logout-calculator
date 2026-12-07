/**
 * What-if planner: pure functions on top of a calculate() result.
 */
(function (root) {
  'use strict';

  const DAY = 86400;

  /**
   * "Take a break of N minutes now."
   * @param {object} r calculate() result (live day)
   * @param {number} minutes
   * @param {{shiftSec?:number}} [o] gross-mode shift length
   */
  function breakNow(r, minutes, o) {
    if (!r || !r.ok) return null;
    const extra = Math.max(0, Math.round(Number(minutes) || 0)) * 60;
    const newBreakSec = r.breakSec + extra;
    let newLogoutSec;
    if (r.mode === 'gross') {
      const shiftSec = (o && o.shiftSec) || (r.logoutSec - r.firstInSec - Math.max(0, r.breakSec - r.allowedBreakSec));
      newLogoutSec = r.firstInSec + shiftSec + Math.max(0, newBreakSec - r.allowedBreakSec);
    } else {
      newLogoutSec = r.logoutSec + extra;
    }
    const overBySec = Math.max(0, newBreakSec - r.allowedBreakSec);
    return {
      minutes: extra / 60,
      alreadyDone: r.remainingSec <= 0,
      newLogoutSec,
      deltaSec: newLogoutSec - r.logoutSec,
      newBreakSec,
      breakLeftAfterSec: r.allowedBreakSec - newBreakSec,
      overLimit: overBySec > 0,
      overBySec
    };
  }

  /**
   * "If I leave at HH:MM": shortfall or overtime, assuming you keep working
   * from now (or return from your break now) until then.
   * @param {object} r calculate() result
   * @param {number} leaveSec clock time in day seconds
   */
  function leaveAt(r, leaveSec) {
    if (!r || !r.ok || !Number.isFinite(leaveSec)) return null;
    const now = r.nowSec;
    let t = leaveSec;
    while (t < now - DAY / 2) t += DAY;   // after midnight on a night shift
    while (t > now + DAY / 2) t -= DAY;
    const diffSec = t - r.logoutSec;       // > 0 overtime, < 0 shortfall
    return {
      leaveSec: t,
      inPast: t < now,
      diffSec,
      overtimeSec: Math.max(0, diffSec),
      shortfallSec: Math.max(0, -diffSec),
      workedAtLeaveSec: r.workedSec + Math.max(0, t - now)
    };
  }

  const api = { breakNow, leaveAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AkriviaPlanner = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
