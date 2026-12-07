/**
 * i18n coverage: every key used in the source exists in the English table.
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const I18N = require(path.join(__dirname, '..', 'src', 'shared', 'i18n.js'));
const ROOT = path.join(__dirname, '..');

const FILES = [
  'src/ui/card.js', 'src/ui/timeline.js', 'src/ui/weekchart.js', 'src/content/content.js',
  'src/background/service-worker.js', 'src/popup/popup.js', 'src/popup/popup.html',
  'src/options/options.js', 'src/options/options.html'
];

// Keys that are built dynamically ('status.' + tone, etc.)
const DYNAMIC = [
  'status.working', 'status.break', 'status.over', 'status.done', 'status.past', 'status.leave', 'status.holiday', 'status.weekoff', 'status.absent',
  'announce.working', 'announce.break', 'announce.over', 'announce.done',
  'insight.late', 'insight.shortfall', 'insight.earlyOut', 'insight.earlyOutRisk', 'insight.leadingOut',
  'insight.duplicateIn', 'insight.duplicateOut', 'insight.accidental', 'insight.missingOut',
  'state.leave.title', 'state.holiday.title', 'state.weekoff.title', 'state.absent.title',
  'theme.auto', 'theme.light', 'theme.dark', 'density.expanded', 'density.compact', 'density.pill',
  'tile.breaks.one', 'tile.breaks.other', 'tile.punches.one', 'tile.punches.other', 'month.belowDays.one', 'month.belowDays.other'
];

function usedKeys() {
  const keys = new Set(DYNAMIC);
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const res = [/\bt\(\s*'([a-zA-Z0-9_.]+)'/g, /\?\s*'([a-z]+\.[a-zA-Z0-9_.]+)'\s*:\s*'([a-z]+\.[a-zA-Z0-9_.]+)'/g, /data-i18n(?:-title|-aria)?="([a-zA-Z0-9_.]+)"/g];
    for (const re of res) {
      let m;
      while ((m = re.exec(src)) !== null) {
        for (const k of m.slice(1)) if (k && !k.endsWith('.')) keys.add(k);
      }
    }
  }
  return keys;
}

test('every i18n key used in the source exists in English', () => {
  const missing = Array.from(usedKeys()).filter((k) => !(k in I18N.STRINGS.en));
  assert.equal(missing.length, 0, 'missing: ' + missing.join(', '));
});

test('t() replaces placeholders and falls back to the key', () => {
  assert.equal(I18N.t('hero.toGo', { left: '2h 41m' }), '2h 41m to go');
  assert.equal(I18N.t('no.such.key'), 'no.such.key');
  I18N.setLocale('xx');
  assert.equal(I18N.locale(), 'en');
});
