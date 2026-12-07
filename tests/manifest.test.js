/**
 * Packaging checks: every file referenced by manifest.json (and by the extension pages)
 * exists, versions agree, and the release zip (manifest.json src icons LICENSE README.md)
 * contains everything the manifest needs.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const ROOT_PARTS = [__dirname, '..'];
const read = (rel) => fs.readFileSync(path.join(...ROOT_PARTS, ...rel.split('/')), 'utf8');
const exists = (rel) => { try { read(rel); return true; } catch (e) { return false; } };

const manifest = JSON.parse(read('manifest.json'));
const pkg = JSON.parse(read('package.json'));
const ZIPPED = ['manifest.json', 'src/', 'icons/', 'LICENSE', 'README.md'];

function referencedFiles() {
  const files = new Set();
  Object.values(manifest.icons || {}).forEach((f) => files.add(f));
  Object.values((manifest.action && manifest.action.default_icon) || {}).forEach((f) => files.add(f));
  if (manifest.action && manifest.action.default_popup) files.add(manifest.action.default_popup);
  if (manifest.options_ui) files.add(manifest.options_ui.page);
  if (manifest.background) files.add(manifest.background.service_worker);
  (manifest.content_scripts || []).forEach((cs) => (cs.js || []).concat(cs.css || []).forEach((f) => files.add(f)));
  (manifest.web_accessible_resources || []).forEach((w) => w.resources.forEach((f) => files.add(f)));
  return Array.from(files);
}

/** Local src/href references inside an extension page, resolved relative to the page. */
function pageRefs(pagePath) {
  const html = read(pagePath);
  const dir = pagePath.split('/').slice(0, -1);
  const out = [];
  const re = /(?:src|href)="([^"#:]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const parts = dir.slice();
    m[1].split('/').forEach((seg) => { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); });
    out.push(parts.join('/'));
  }
  return out;
}

test('manifest is MV3 with version 2.x and minimal permissions', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.ok(/^2\.\d+\.\d+$/.test(manifest.version), 'version ' + manifest.version);
  assert.deepEqual(manifest.permissions.slice().sort(), ['alarms', 'notifications', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['https://*.akriviahcm.com/*']);
});

test('package.json version matches manifest.json', () => {
  assert.equal(pkg.version, manifest.version);
});

test('every file referenced by the manifest exists', () => {
  const missing = referencedFiles().filter((f) => !exists(f));
  assert.deepEqual(missing, []);
});

test('every script and stylesheet referenced by popup and options pages exists', () => {
  const pages = [manifest.action.default_popup, manifest.options_ui.page];
  const missing = [];
  pages.forEach((p) => pageRefs(p).forEach((f) => { if (!exists(f)) missing.push(p + ' -> ' + f); }));
  assert.deepEqual(missing, []);
});

test('release zip contents cover every referenced file', () => {
  const uncovered = referencedFiles().filter((f) => !ZIPPED.some((z) => (z.endsWith('/') ? f.startsWith(z) : f === z)));
  assert.deepEqual(uncovered, []);
});

test('content scripts load shared modules before the code that uses them', () => {
  const js = manifest.content_scripts[0].js;
  const idx = (name) => js.findIndex((f) => f.endsWith(name));
  assert.ok(idx('storage.js') < idx('content.js'));
  assert.ok(idx('i18n.js') < idx('card.js'));
  assert.ok(idx('icons.js') < idx('dom.js'));
  assert.ok(idx('dom.js') < idx('card.js'));
  assert.ok(idx('card.js') < idx('content.js'));
  assert.equal(js[js.length - 1], 'src/content/content.js');
});
