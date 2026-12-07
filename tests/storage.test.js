/**
 * Settings migration (v1 -> v2) and shift profile tests.
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const S = require(path.join(__dirname, '..', 'src', 'shared', 'storage.js'));

const V1 = {
  requiredMinutes: 480,
  allowedBreakMinutes: 45,
  halfDay: true,
  halfDayMinutes: 240,
  mode: 'gross',
  shiftMinutes: 540,
  reminderMinutes: 15,
  notifyReminder: false,
  notifyDone: true,
  notifyBreak: false,
  theme: 'dark',
  timeFormat: '24',
  showCard: false
};

test('v1 settings migrate to v2 profiles without losing values', () => {
  const { settings, removeKeys, migrated } = S.migrateSettings(V1);
  assert.equal(migrated, true);
  assert.equal(settings.schemaVersion, 2);
  const general = settings.profiles.find((p) => p.id === 'general');
  assert.equal(general.requiredMinutes, 480);
  assert.equal(general.allowedBreakMinutes, 45);
  assert.equal(general.mode, 'gross');
  assert.equal(general.endMin, 540 + 540); // 9:00 + 9h shift = 18:00
  const half = settings.profiles.find((p) => p.id === 'half');
  assert.equal(half.requiredMinutes, 240);
  assert.equal(half.mode, 'net');
  assert.equal(settings.activeProfileId, 'half'); // v1 half-day toggle was on
  assert.equal(settings.reminderMinutes, 15);
  assert.equal(settings.notifyReminder, false);
  assert.equal(settings.notifyBreak, false);
  assert.equal(settings.theme, 'dark');
  assert.equal(settings.timeFormat, '24');
  assert.equal(settings.showCard, false);
  assert.deepEqual(removeKeys.sort(), S.V1_KEYS.slice().sort());
});

test('fresh install and v2 data are not migrated', () => {
  const fresh = S.migrateSettings({});
  assert.equal(fresh.migrated, false);
  assert.equal(fresh.settings.profiles.length, 4);
  const again = S.migrateSettings(fresh.settings);
  assert.equal(again.migrated, false);
  assert.deepEqual(again.settings, fresh.settings);
});

test('local migration: minimized -> density pill', () => {
  const { patch, removeKeys } = S.migrateLocal({ minimized: true, cardPos: { left: 10, top: 20 }, history: {} });
  assert.equal(patch.density, 'pill');
  assert.equal(patch.onboardingDone, true);
  assert.deepEqual(removeKeys, ['minimized']);
});

test('withDefaults validates bad values', () => {
  const s = S.withDefaults({ theme: 'neon', reminderMinutes: -5, activeProfileId: 'missing', profiles: [{ id: 'x', name: '', requiredMinutes: 'abc' }] });
  assert.equal(s.theme, 'auto');
  assert.equal(s.reminderMinutes, 1);
  assert.equal(s.activeProfileId, 'auto');
  assert.equal(s.profiles[0].requiredMinutes, 510);
  assert.equal(s.profiles[0].name, 'General');
});

test('profile auto-pick: manual > page text > weekday > start time > default', () => {
  const s = S.withDefaults({});
  assert.equal(S.pickProfile(s, { name: 'General Shift' }, 6).profile.id, 'general');
  assert.equal(S.pickProfile(s, { name: 'Night Shift' }, 2).profile.id, 'night');
  assert.equal(S.pickProfile(s, null, 6).profile.id, 'saturday');
  assert.equal(S.pickProfile(s, { name: 'Shift A', startSec: 21 * 3600 }, 2).profile.id, 'night');
  assert.equal(S.pickProfile(s, null, 2).reason, 'default');
  const manual = Object.assign({}, s, { activeProfileId: 'half' });
  assert.equal(S.pickProfile(manual, { name: 'General Shift' }, 2).profile.id, 'half');
});

test('resolveConfig uses the page shift window and handles night shifts', () => {
  const s = S.withDefaults({});
  const c = S.resolveConfig(s, { name: 'General Shift', startSec: 9 * 3600, endSec: 18.5 * 3600, durationSec: 9.5 * 3600 }, 2);
  assert.equal(c.requiredSec, 510 * 60);
  assert.equal(c.shiftSec, 9.5 * 3600);
  const n = S.resolveConfig(Object.assign({}, s, { activeProfileId: 'night' }), null, 2);
  assert.equal(n.shiftStartSec, 21 * 3600);
  assert.equal(n.shiftEndSec, 30.5 * 3600);
  assert.equal(n.shiftSec, 9.5 * 3600);
});

test('weekly target and quiet hours', () => {
  const s = S.withDefaults({});
  assert.equal(S.weeklyTargets(s).weeklySec, 510 * 60 * 5);
  const q = Object.assign({}, s, { quietHoursEnabled: true, quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
  assert.equal(S.inQuietHours(q, 23 * 60), true);
  assert.equal(S.inQuietHours(q, 6 * 60), true);
  assert.equal(S.inQuietHours(q, 12 * 60), false);
  assert.equal(S.inQuietHours(s, 23 * 60), false);
});
