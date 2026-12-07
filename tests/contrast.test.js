/**
 * WCAG 2.2 AA contrast check for the design tokens, in both themes.
 * Parses src/shared/tokens.css, so the test fails if a token change breaks contrast.
 * Run with: node --test tests/
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'tokens.css'), 'utf8');

function block(selectorRe) {
  const m = selectorRe.exec(css);
  if (!m) throw new Error('token block not found: ' + selectorRe);
  const start = css.indexOf('{', m.index) + 1;
  const end = css.indexOf('\n}', start);
  const vars = {};
  const re = /--alc-([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g;
  let v;
  const body = css.slice(start, end);
  while ((v = re.exec(body)) !== null) vars[v[1]] = v[2];
  return vars;
}

const light = block(/:root,\s*:host\s*\{/);
const dark = Object.assign({}, light, block(/\[data-theme="dark"\]\s*\{/));

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// [foreground, background, minimum ratio]
const PAIRS = [];
for (const fg of ['text', 'text-muted', 'accent', 'success', 'warning', 'danger', 'info']) {
  for (const bg of ['bg', 'surface', 'surface-raised']) PAIRS.push([fg, bg, 4.5]);
}
PAIRS.push(['on-accent', 'accent', 4.5]);
PAIRS.push(['accent', 'accent-soft', 4.5]);
PAIRS.push(['success', 'success-soft', 4.5]);
PAIRS.push(['warning', 'warning-soft', 4.5]);
PAIRS.push(['danger', 'danger-soft', 4.5]);
PAIRS.push(['info', 'info-soft', 4.5]);
PAIRS.push(['text', 'accent-soft', 4.5]);
PAIRS.push(['text-muted', 'accent-soft', 4.5]);
// Non-text UI (timeline fills, focus ring, borders of inputs) need 3:1 against the surface.
PAIRS.push(['work-fill', 'surface', 3]);
PAIRS.push(['break-fill', 'surface', 3]);
PAIRS.push(['accent', 'bg', 3]);

for (const [name, theme] of [['light', light], ['dark', dark]]) {
  test('WCAG AA contrast - ' + name + ' theme', () => {
    const failures = [];
    for (const [fg, bg, min] of PAIRS) {
      assert.ok(theme[fg], 'missing token --alc-' + fg);
      assert.ok(theme[bg], 'missing token --alc-' + bg);
      const r = ratio(theme[fg], theme[bg]);
      if (r < min) failures.push(fg + ' on ' + bg + ' = ' + r.toFixed(2) + ' (< ' + min + ')');
    }
    assert.equal(failures.length, 0, failures.join('; '));
  });
}
