/**
 * Insights and week summary tests.
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const calc = require(path.join(__dirname, '..', 'src', 'content', 'calculator.js'));
const insights = require(path.join(__dirname, '..', 'src', 'content', 'insights.js'));

const at = (h, m, s) => h * 3600 + m * 60 + (s || 0);
const P = (h, m, s, type) => ({ sec: at(h, m, s), type });
const SHIFT = { shiftStartSec: at(9, 0), shiftEndSec: at(18, 30), graceSec: 600, accidentalSec: 30 };

function analyze(punches, calcOpts, opts) {
  const r = calc.calculate(punches, calcOpts);
  return { r, a: insights.analyzeDay(punches, r, Object.assign({}, SHIFT, opts || {})) };
}

test('sample day: on time, but the 24s Out->In pair looks accidental', () => {
  const sample = [P(8, 49, 48, 'in'), P(10, 8, 15, 'out'), P(10, 8, 45, 'in'), P(12, 2, 50, 'out'), P(12, 3, 14, 'in')];
  const { a } = analyze(sample, { isToday: true, nowSec: at(13, 0) });
  assert.equal(a.lateSec, 0);
  const acc = a.items.filter((i) => i.type === 'accidental');
  assert.equal(acc.length, 1);
  assert.equal(acc[0].sec, 24);
  assert.equal(a.needsRegularization, true);
  // Turning the check off removes it.
  const { a: off } = analyze(sample, { isToday: true, nowSec: at(13, 0) }, { accidentalSec: 0 });
  assert.equal(off.needsRegularization, false);
});

test('late in beyond the grace time', () => {
  const { a } = analyze([P(9, 16, 0, 'in')], { isToday: true, nowSec: at(10, 0) });
  assert.equal(a.lateSec, at(0, 16));
  assert.equal(a.items[0].type, 'late');
  const { a: grace } = analyze([P(9, 8, 0, 'in')], { isToday: true, nowSec: at(10, 0) });
  assert.equal(grace.lateSec, 0);
});

test('past day: early out, shortfall and missing Out', () => {
  const { a } = analyze([P(9, 0, 0, 'in'), P(17, 0, 0, 'out')], { isToday: false });
  const types = a.items.map((i) => i.type);
  assert.ok(types.includes('earlyOut'));
  assert.ok(types.includes('shortfall'));
  assert.equal(a.items.find((i) => i.type === 'earlyOut').sec, at(1, 30));

  const { a: open } = analyze([P(9, 0, 0, 'in'), P(13, 0, 0, 'out'), P(14, 0, 0, 'in')], { isToday: false });
  assert.ok(open.items.some((i) => i.type === 'missingOut'));
  assert.equal(open.needsRegularization, true);
});

test('odd punch count and duplicates need regularization', () => {
  const { a } = analyze([P(9, 0, 0, 'in'), P(9, 5, 0, 'in'), P(13, 0, 0, 'out'), P(13, 2, 0, 'out'), P(14, 0, 0, 'in')], { isToday: true, nowSec: at(15, 0) });
  const types = a.items.map((i) => i.type);
  assert.ok(types.includes('duplicateIn'));
  assert.ok(types.includes('duplicateOut'));
  assert.equal(a.needsRegularization, true);
  const { a: lead } = analyze([P(6, 0, 0, 'out'), P(9, 0, 0, 'in')], { isToday: true, nowSec: at(10, 0) });
  assert.equal(lead.leadingOut, true);
});

test('on break near shift end warns about an early out', () => {
  // 8h worked (target 8h30m), on break since 17:00, now 17:40 (within 1h of the 18:30 shift end)
  const { a, r } = analyze([P(9, 0, 0, 'in'), P(17, 0, 0, 'out')], { isToday: true, nowSec: at(17, 40) });
  assert.equal(r.status, 'break');
  assert.ok(a.items.some((i) => i.type === 'earlyOutRisk'));
  const { a: lunch } = analyze([P(9, 0, 0, 'in'), P(13, 0, 0, 'out')], { isToday: true, nowSec: at(13, 10) });
  assert.equal(lunch.items.some((i) => i.type === 'earlyOutRisk'), false);
});

test('night shift across midnight is not late', () => {
  const night = [P(6, 0, 0, 'out'), P(2, 30, 0, 'in'), P(2, 0, 0, 'out'), P(21, 5, 0, 'in')];
  const { a } = analyze(night, { isToday: false }, { shiftStartSec: at(21, 0), shiftEndSec: at(30, 30) });
  assert.equal(a.lateSec, 0);
  assert.equal(a.needsRegularization, false);
});

test('week summary: totals, carry-over and today in progress', () => {
  // Wednesday 2026-12-09
  const worked = { '2026-12-07': at(9, 0), '2026-12-08': at(8, 0), '2026-12-09': at(4, 0) };
  const w = insights.weekSummary(worked, { todayKey: '2026-12-09', dailyTargetSec: at(8, 30), weeklyTargetSec: at(42, 30), workingDays: [1, 2, 3, 4, 5] });
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].key, '2026-12-07');
  assert.equal(w.days[2].isToday, true);
  assert.equal(w.days[5].working, false);
  assert.equal(w.totalSec, at(21, 0));
  assert.equal(w.carrySec, 0); // +30m Monday, -30m Tuesday
  assert.equal(w.remainingSec, at(21, 30));
  assert.equal(w.trackedDays, 2);
});

test('week summary: Sunday belongs to the week that started on Monday', () => {
  const w = insights.weekSummary({}, { todayKey: '2026-12-13', dailyTargetSec: 1, weeklyTargetSec: 5, workingDays: [1, 2, 3, 4, 5] });
  assert.equal(w.days[0].key, '2026-12-07');
  assert.equal(w.days[6].key, '2026-12-13');
});
