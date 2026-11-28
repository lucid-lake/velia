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

// a first card's pick on another detail level reloads the page (v2/main.js reloadForPick). With site data blocked the pick's
// session store is the head's stand-in, which the reload empties: the pick rides in the address as ?birth=<pick> instead, the new
// load starts there, and that load drops it from the address so no later reload replays it
test('site data blocked: the head marks its stand-ins; a working store is not marked', () => {
  assert.deepEqual({ ...page({ blocked: true }).g.__veliaMemStore }, { localStorage: true, sessionStorage: true });
  assert.equal(page({ blocked: false }).g.__veliaMemStore, undefined);
});

test('site data blocked: a far pick survives its reload in the address, and only for that load', async () => {
  const { pickReloadHref, carriedBirthDropped, resolveStart } = await import('../sim/birthplace.js');
  const { parseV2Flags } = await import('../engine/flags.js');
  const { createSettings } = await import('../../src/ui/settings.js');
  const { CURRENT_WATERS } = await import('../../src/sim/waters/current.js');
  const before = 'https://velia.example/?hour=13&seed=1';
  const startOf = (href, storage) => resolveStart({ flags: parseV2Flags(new URL(href).search), settings: createSettings({ storage }), waters: CURRENT_WATERS, seed: 1 });

  // blocked: the reload's address carries the pick; the new load (a fresh, empty store in memory) starts at it
  const blocked = page({ blocked: true }).g;
  const next = pickReloadHref(before, 'vikingsholm', { carry: !!blocked.__veliaMemStore?.sessionStorage });
  assert.equal(new URL(next).searchParams.get('birth'), 'vikingsholm');
  assert.equal(new URL(next).searchParams.get('hour'), '13', 'the rest of the address kept');
  const fresh = page({ blocked: true }).g;   // the reloaded page: nothing kept in memory
  const s = startOf(next, fresh.localStorage);
  assert.deepEqual([s.id, s.source], ['vikingsholm', 'flag']);
  assert.equal(startOf(before, fresh.localStorage).source, 'first', 'without it the reload opens at the first visit\'s row (the bug)');
  // that load drops it: a later reload of the address starts as a fresh page would, never at the old pick again
  const after = carriedBirthDropped(next);
  assert.equal(new URL(after).searchParams.has('birth'), false);
  assert.equal(new URL(after).searchParams.get('seed'), '1');
  assert.equal(carriedBirthDropped(before), null, 'no ?birth=: the address is left alone');

  // a working store: the pick rides in storage as before; the address carries no ?birth= (an old one goes: it would win)
  assert.equal(new URL(pickReloadHref(before, 'vikingsholm', { carry: false })).searchParams.has('birth'), false);
  assert.equal(pickReloadHref(`${before}&birth=fannette`, 'vikingsholm', { carry: false }), before);
  assert.equal(new URL(pickReloadHref(`${before}&birth=fannette`, 'vikingsholm', { carry: true })).searchParams.getAll('birth').join(), 'vikingsholm');
});
