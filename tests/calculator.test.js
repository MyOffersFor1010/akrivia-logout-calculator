/**
 * Unit tests for the pure parser and calculator.
 * Run with:  node --test tests/
 * (Node 18+; no dependencies.)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const calc = require(path.join(__dirname, '..', 'src', 'content', 'calculator.js'));
const parser = require(path.join(__dirname, '..', 'src', 'content', 'parser.js'));

// Real sample day, as the page shows it: newest first.
const SAMPLE_PAGE_TEXT = [
  'Today',
  'General Shift',
  '9:00AM - 6:30PM • 09hrs 30mins',
  'Punch logs',
  '13',
  '01:28:55 PM\tPunch In\tBIOMETRIC\t00h 02m 25s Break',
  '01:26:30 PM\tPunch Out\tBIOMETRIC',
  '01:26:06 PM\tPunch In\tBIOMETRIC\t00h 27m 23s Break',
  '12:58:43 PM\tPunch Out\tBIOMETRIC',
  '12:54:03 PM\tPunch In\tBIOMETRIC\t00h 09m 04s Break',
  '12:44:59 PM\tPunch Out\tBIOMETRIC',
  '12:03:14 PM\tPunch In\tBIOMETRIC\t00h 00m 24s Break',
  '12:02:50 PM\tPunch Out\tBIOMETRIC',
  '10:23:27 AM\tPunch In\tBIOMETRIC\t00h 11m 13s Break',
  '10:12:14 AM\tPunch Out\tBIOMETRIC',
  '10:08:45 AM\tPunch In\tBIOMETRIC\t00h 00m 30s Break',
  '10:08:15 AM\tPunch Out\tBIOMETRIC',
  '08:49:48 AM\tPunch In\tBIOMETRIC'
].join('\n');

const at = (h, m, s) => h * 3600 + m * 60 + (s || 0);
const P = (h, m, s, type) => ({ sec: at(h, m, s), type });

test('parser reads the sample day from page text', () => {
  const page = parser.parseAttendanceText(SAMPLE_PAGE_TEXT);
  assert.equal(page.found, true);
  assert.equal(page.isToday, true);
  assert.equal(page.logCount, 13);
  assert.equal(page.punches.length, 13);
  assert.equal(page.punches[0].type, 'in');
  assert.equal(page.punches[0].sec, at(13, 28, 55));
  assert.equal(page.punches[0].source, 'BIOMETRIC');
  assert.equal(page.punches[12].sec, at(8, 49, 48));
  assert.equal(page.shift.durationSec, at(9, 30));
  assert.equal(page.shift.startSec, at(9, 0));
  assert.equal(page.shift.endSec, at(18, 30));
});

test('sample day (past): break 00h 50m 59s, logout 06:10:47 PM', () => {
  const page = parser.parseAttendanceText(SAMPLE_PAGE_TEXT);
  const r = calc.calculate(page.punches, { isToday: false });
  assert.equal(r.ok, true);
  assert.equal(r.status, 'past');
  assert.equal(calc.formatDuration(r.breakSec), '00h 50m 59s');
  assert.equal(calc.formatClock(r.logoutSec), '06:10:47 PM');
  assert.equal(calc.formatClock(r.firstInSec), '08:49:48 AM');
  assert.equal(r.breaks.length, 6);
  assert.equal(r.breaks.find((b) => b.longest).dur, at(0, 27, 23));
  console.log('  Sample day -> break', calc.formatDuration(r.breakSec), '| logout', calc.formatClock(r.logoutSec));
});

test('sample day (today, punched in at 2:00 PM): live worked time, same logout', () => {
  const page = parser.parseAttendanceText(SAMPLE_PAGE_TEXT);
  const r = calc.calculate(page.punches, { isToday: true, nowSec: at(14, 0, 0) });
  assert.equal(r.status, 'working');
  assert.equal(calc.formatDuration(r.breakSec), '00h 50m 59s');
  assert.equal(calc.formatClock(r.logoutSec), '06:10:47 PM');
  // 14:00:00 - 08:49:48 - 50:59 = 4h 19m 13s
  assert.equal(calc.formatDuration(r.workedSec), '04h 19m 13s');
  assert.equal(r.remainingSec, at(18, 10, 47) - at(14, 0, 0));
  assert.equal(calc.formatShort(r.remainingSec), '4h 10m');
});

test('on break: break grows live and logout moves', () => {
  const punches = [P(13, 0, 0, 'out'), P(9, 0, 0, 'in')]; // newest first
  const r = calc.calculate(punches, { isToday: true, nowSec: at(13, 20, 0) });
  assert.equal(r.status, 'break');
  assert.equal(r.currentBreakSec, at(0, 20));
  assert.equal(r.breakSec, at(0, 20));
  assert.equal(calc.formatClock(r.logoutSec), '05:50:00 PM');
  assert.equal(r.breakLimitSec, at(14, 0, 0));
});

test('duplicates collapse: first In and last Out of each run', () => {
  const punches = [P(9, 0, 0, 'in'), P(9, 0, 30, 'in'), P(12, 0, 0, 'out'), P(12, 5, 0, 'out'), P(13, 0, 0, 'in'), P(18, 0, 0, 'out')];
  const r = calc.calculate(punches, { isToday: false });
  assert.equal(r.punches.length, 4);
  assert.equal(r.breakSec, at(0, 55));
  assert.equal(r.workedSec, at(3, 5) + at(5, 0));
  assert.equal(r.actualOutSec, at(18, 0));
});

test('night shift crossing midnight', () => {
  // Newest first: 06:00 AM Out, 02:30 AM In, 02:00 AM Out, 10:00 PM In
  const punches = [P(6, 0, 0, 'out'), P(2, 30, 0, 'in'), P(2, 0, 0, 'out'), P(22, 0, 0, 'in')];
  const r = calc.calculate(punches, { isToday: false });
  assert.equal(r.firstInSec, at(22, 0));
  assert.equal(r.breakSec, at(0, 30));
  assert.equal(r.workedSec, at(7, 30));
  assert.equal(calc.formatClock(r.logoutSec), '07:00:00 AM');
  assert.equal(calc.dayOffsetLabel(r.logoutSec), ' (+1d)');
});

test('odd punch count / leading Out is ignored', () => {
  const punches = [P(10, 0, 0, 'in'), P(8, 0, 0, 'out'), P(7, 0, 0, 'in')].reverse(); // ascending input
  const r = calc.calculate([P(6, 0, 0, 'out')].concat(punches), { isToday: false });
  assert.equal(r.firstInSec, at(7, 0));
  assert.equal(r.notes.length > 0, true);
});

test('gross mode: shift + break beyond allowed', () => {
  const page = parser.parseAttendanceText(SAMPLE_PAGE_TEXT);
  const r = calc.calculate(page.punches, { isToday: false, mode: 'gross', shiftSec: page.shift.durationSec });
  // 08:49:48 + 9h30m (break 50m59s is within the 1h allowance)
  assert.equal(calc.formatClock(r.logoutSec), '06:19:48 PM');
  const r2 = calc.calculate(page.punches, { isToday: false, mode: 'gross', shiftSec: at(9, 30), allowedBreakSec: at(0, 30) });
  // 20m59s over the 30m allowance
  assert.equal(calc.formatClock(r2.logoutSec), '06:40:47 PM');
});

test('half-day target', () => {
  const r = calc.calculate([P(9, 0, 0, 'in')], { isToday: true, nowSec: at(10, 0), halfDay: true });
  assert.equal(calc.formatClock(r.logoutSec), '01:30:00 PM');
  assert.equal(r.status, 'working');
});

test('done and overtime', () => {
  const r = calc.calculate([P(9, 0, 0, 'in')], { isToday: true, nowSec: at(18, 0) });
  assert.equal(r.status, 'done');
  assert.equal(r.overtimeSec, at(0, 30));
});

test('24h format and month summary', () => {
  assert.equal(calc.formatClock(at(18, 10, 47), { format: '24' }), '18:10:47');
  const m = parser.parseMonthHours(['08h 10m', '09h 05m', '00h 00m', 'P', '07h 30m'], at(8, 30));
  assert.equal(m.days, 3);
  assert.equal(m.belowTarget, 2);
  assert.equal(calc.formatDuration(m.totalSec, false), '24h 45m');
});

test('missing punch logs is reported, not thrown', () => {
  assert.equal(parser.parseAttendanceText('Some other page').found, false);
  assert.equal(calc.calculate([], {}).ok, false);
});
