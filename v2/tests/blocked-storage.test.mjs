// A browser set to block cookies and site data throws on every read of localStorage and sessionStorage. The page's head script
// (v2/index.html, the first script to run) puts a store held in memory in their place, so the start does not stop on the first
// reader (the settings store, the waters, the vessel) and the player's choices last this page only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const head = html.match(/<script>([\s\S]*?)<\/script>/)[1];   // the head's plain script (before every module)

function page({ blocked }) {
  const g = { location: { search: '' }, performance: { now: () => 0 }, document: { documentElement: { dataset: {}, classList: { add() {} } } } };
  g.window = g;
  const real = { getItem: () => 'kept', setItem() {}, removeItem() {}, clear() {}, key: () => null, length: 0 };
  for (const k of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(g, k, { configurable: true, get() { if (blocked) throw Object.assign(new Error('Access is denied for this document.'), { name: 'SecurityError' }); return real; } });
  }
  vm.runInNewContext(head, g);
  return { g, real };
}

test('site data blocked: both stores read and write in memory, and the settings store opens', async () => {
  const { g } = page({ blocked: true });
  for (const k of ['localStorage', 'sessionStorage']) {
    const s = g[k];   // no throw
    assert.equal(s.getItem('lakeshore.settings.v1'), null);
    s.setItem('a', 1); s.setItem('b', 'two');
    assert.equal(s.getItem('a'), '1');
    assert.equal(s.length, 2);
    assert.equal(s.key(1), 'b');
    s.removeItem('a'); assert.equal(s.getItem('a'), null); assert.equal(s.length, 1);
    s.clear(); assert.equal(s.length, 0);
  }
  const { createSettings } = await import('../../src/ui/settings.js');
  const st = createSettings({ storage: g.localStorage });
  st.set('proMode', true);
  assert.equal(createSettings({ storage: g.localStorage }).get('proMode'), true);   // kept for the page
});

test('a working store is left as it is', () => {
  const { g, real } = page({ blocked: false });
  assert.equal(g.localStorage, real);
  assert.equal(g.sessionStorage, real);
});
