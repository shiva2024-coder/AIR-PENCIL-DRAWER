const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('local styles and scripts exist', () => {
  const html = read('index.html');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (!/^https?:/.test(m[1])) assert.ok(fs.existsSync(path.join(root, m[1])), m[1]);
  }
});

test('every element referenced by the application exists', () => {
  const html = read('index.html');
  const js = read('app.js');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate element IDs');
  for (const m of js.matchAll(/getElementById\('([^']+)'\)/g)) {
    assert.ok(ids.includes(m[1]), m[1]);
  }
});
