/**
 * Parser tests (v2 additions: day status, calendar cells, month label,
 * uppercase text and alternate punch sources).
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const parser = require(path.join(__dirname, '..', 'src', 'content', 'parser.js'));

const at = (h, m, s) => h * 3600 + m * 60 + (s || 0);

test('parses uppercase text and WEB/MOBILE sources', () => {
  const text = 'Today\nGeneral Shift\n9:00AM - 6:30PM - 09hrs 30mins\nPUNCH LOGS\n3\n' +
    '02:00:00 PM PUNCH IN MOBILE\n01:00:00 PM PUNCH OUT WEB\n09:05:00 AM PUNCH IN BIOMETRIC';
  const page = parser.parseAttendanceText(text);
  assert.equal(page.found, true);
  assert.equal(page.punches.length, 3);
  assert.equal(page.punches[0].source, 'MOBILE');
  assert.equal(page.punches[1].source, 'WEB');
  assert.equal(page.punches[1].type, 'out');
  assert.equal(page.punches[2].sec, at(9, 5));
});

test('list items parse one punch each and skip noise', () => {
  const punches = parser.parsePunchLines(['01:26:30 PM  Punch Out  BIOMETRIC', 'Regularize', '08:49:48 AM Punch In BIOMETRIC 00h 02m 25s Break']);
  assert.equal(punches.length, 2);
  assert.equal(punches[1].source, 'BIOMETRIC');
});

test('a calendar "Today" button far above the punch logs is not "today"', () => {
  const lines = ['Today', 'Mon', 'Tue'].concat(Array.from({ length: 30 }, (_, i) => String(i + 1)));
  const text = lines.join('\n') + '\nMon, 01 Dec\nGeneral Shift\n9:00AM - 6:30PM - 09hrs 30mins\nPunch logs\n0';
  const page = parser.parseAttendanceText(text);
  assert.equal(page.isToday, false);
  assert.equal(page.punches.length, 0);
});

test('day status: leave / holiday / weekly off, legends ignored', () => {
  assert.equal(parser.parseDayStatus('Wed, 03 Dec\nOn Leave\nGeneral Shift'), 'leave');
  assert.equal(parser.parseDayStatus('Thu, 25 Dec\nHoliday - Christmas'), 'holiday');
  assert.equal(parser.parseDayStatus('Sun\nWeekly Off'), 'weekoff');
  assert.equal(parser.parseDayStatus('Apply leave\nGeneral Shift'), null);
  assert.equal(parser.parseDayStatus('P Present A Absent H Holiday WO Weekly Off L Leave legend line\nGeneral Shift'), null);
});

test('calendar cells and month label', () => {
  const cells = parser.parseCalendarCells(['1\nP\n08h 10m', '5 WO 00h 00m', '6\nWO', 'Mon', '25 H']);
  assert.equal(cells.length, 4);
  assert.deepEqual(cells[0], { day: 1, status: 'P', sec: at(8, 10) });
  assert.equal(cells[1].status, 'WO');
  assert.equal(cells[3].status, 'H');
  assert.deepEqual(parser.parseMonthLabel('Attendance\nDecember 2026\nMon Tue'), { month: 11, year: 2026 });
  assert.deepEqual(parser.parseMonthLabel("Sep '2025"), { month: 8, year: 2025 });
  assert.equal(parser.parseMonthLabel('no month here'), null);
});

test('shift info split over two lines', () => {
  const s = parser.parseShiftInfo('Night Shift\n9:00PM - 6:30AM\n09hrs 30mins');
  assert.equal(s.startSec, at(21, 0));
  assert.equal(s.endSec, at(6, 30));
  assert.equal(s.durationSec, at(9, 30));
  assert.equal(s.name, 'Night Shift');
});
