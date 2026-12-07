/**
 * What-if planner tests.
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const calc = require(path.join(__dirname, '..', 'src', 'content', 'calculator.js'));
const planner = require(path.join(__dirname, '..', 'src', 'content', 'planner.js'));

const at = (h, m, s) => h * 3600 + m * 60 + (s || 0);
const P = (h, m, s, type) => ({ sec: at(h, m, s), type });

// Sample day (newest first), currently punched in.
const SAMPLE = [
  P(13, 28, 55, 'in'), P(13, 26, 30, 'out'), P(13, 26, 6, 'in'), P(12, 58, 43, 'out'),
  P(12, 54, 3, 'in'), P(12, 44, 59, 'out'), P(12, 3, 14, 'in'), P(12, 2, 50, 'out'),
  P(10, 23, 27, 'in'), P(10, 12, 14, 'out'), P(10, 8, 45, 'in'), P(10, 8, 15, 'out'), P(8, 49, 48, 'in')
];

test('break now (net): logout moves by the break length, limit checked', () => {
  const r = calc.calculate(SAMPLE, { isToday: true, nowSec: at(15, 0) });
  assert.equal(calc.formatClock(r.logoutSec), '06:10:47 PM');
  const p5 = planner.breakNow(r, 5);
  assert.equal(calc.formatClock(p5.newLogoutSec), '06:15:47 PM');
  assert.equal(p5.overLimit, false);
  assert.equal(p5.breakLeftAfterSec, at(0, 4, 1));
  const p15 = planner.breakNow(r, 15);
  assert.equal(p15.overLimit, true);
  assert.equal(calc.formatDuration(p15.overBySec), '00h 05m 59s');
  assert.equal(planner.breakNow(r, 0).deltaSec, 0);
});

test('break now (gross): only break beyond the allowance moves logout', () => {
  const r = calc.calculate(SAMPLE, { isToday: true, nowSec: at(15, 0), mode: 'gross', shiftSec: at(9, 30) });
  assert.equal(calc.formatClock(r.logoutSec), '06:19:48 PM');
  const p5 = planner.breakNow(r, 5, { shiftSec: at(9, 30) });
  assert.equal(p5.deltaSec, 0); // still within the 1h allowance
  const p20 = planner.breakNow(r, 20, { shiftSec: at(9, 30) });
  assert.equal(calc.formatClock(p20.newLogoutSec), '06:30:47 PM');
});

test('leave at: shortfall and overtime', () => {
  const r = calc.calculate(SAMPLE, { isToday: true, nowSec: at(15, 0) });
  const early = planner.leaveAt(r, at(17, 30));
  assert.equal(calc.formatDuration(early.shortfallSec), '00h 40m 47s');
  assert.equal(early.overtimeSec, 0);
  const late = planner.leaveAt(r, at(18, 40, 47));
  assert.equal(late.overtimeSec, at(0, 30));
  assert.equal(late.workedAtLeaveSec, r.workedSec + at(3, 40, 47));
});

test('leave at: night shift past midnight', () => {
  const r = calc.calculate([P(22, 0, 0, 'in')], { isToday: true, nowSec: at(23, 0) });
  const p = planner.leaveAt(r, at(6, 30));
  assert.equal(p.leaveSec, at(30, 30));
  assert.equal(p.overtimeSec, 0);
  assert.equal(p.shortfallSec, 0);
});

test('on break now: planning a longer break', () => {
  const r = calc.calculate([P(13, 0, 0, 'out'), P(9, 0, 0, 'in')], { isToday: true, nowSec: at(13, 50) });
  const p = planner.breakNow(r, 15);
  assert.equal(calc.formatClock(p.newLogoutSec), '06:35:00 PM');
  assert.equal(p.overLimit, true);
  assert.equal(p.overBySec, at(0, 5));
});
