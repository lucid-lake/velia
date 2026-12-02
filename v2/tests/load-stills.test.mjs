// The loading page's stills (v2/ui/loadStills.js): one per load, a new one each visit, the rest only on a slow load, no
// fireworks on a phone.
import { test } from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { LOAD_STILLS, FIRST_STILL, STILLS_KEY, ROTATE, stillsFor, nextAfter, rotationFrom, rotates, installLoadStills, placeFor, showPlace } from '../ui/loadStills.js';

test('the turn: only the stills at the bar, from the glass boat; a phone shows the glass boat alone', () => {
  const desk = stillsFor({ fireworks: true }), phone = stillsFor({ fireworks: false });
  assert.deepEqual(desk, ['glassboat', 'emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow']);
  assert.deepEqual(desk, LOAD_STILLS);
  assert.equal(FIRST_STILL, 'glassboat', 'a first visit gets the glass boat');
  assert.deepEqual(phone, ['glassboat'], 'a phone: the glass boat only');
  assert.equal(nextAfter('glassboat', desk), 'emerald');
  assert.equal(nextAfter('emerald', desk), 'fireworks');
  assert.equal(nextAfter('fireworks', desk), 'tessie');
  assert.equal(nextAfter('tessie', desk), 'milkyway');
  assert.equal(nextAfter('milkyway', desk), 'rainbow');
  assert.equal(nextAfter('rainbow', desk), 'glassboat', 'then the turn starts again');
  assert.equal(nextAfter('glassboat', phone), 'glassboat', 'a phone keeps the glass boat');
  assert.equal(nextAfter('fireworks', phone), 'glassboat', 'an id the device does not show: from the start');
  for (const gone of ['marina', 'kayak', 'teahouse']) {
    assert.ok(!desk.includes(gone), `${gone} is out of the turn`);
    assert.equal(nextAfter(gone, desk), 'glassboat', `a save from before (${gone}): from the start`);
  }
  assert.deepEqual(rotationFrom('glassboat', desk), ['emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow']);
  assert.deepEqual(rotationFrom('glassboat', phone), [], 'a phone has nothing to rotate to');
});

test('a slow load rotates; Save-Data, a slow link, reduced motion and an automated browser keep one still', () => {
  assert.equal(rotates({}), true);
  assert.equal(rotates({ effectiveType: '4g' }), true);
  for (const o of [{ saveData: true }, { effectiveType: '3g' }, { effectiveType: 'slow-2g' }, { effectiveType: '2g' }, { reducedMotion: true }, { automated: true }]) assert.equal(rotates(o), false, JSON.stringify(o));
});

// a small DOM: <html data-still>, #lk-load with .lk-bg > img.lk-still
function page(still) {
  const mk = (tag) => {
    const cls = new Set(); const attrs = {};
    return { tag, style: {}, dataset: {}, alt: '', decoding: '', src: '', complete: true, naturalWidth: 1920, children: [],
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      get className() { return [...cls].join(' '); }, set className(v) { cls.clear(); for (const c of v.split(' ')) cls.add(c); },
      setAttribute(k, v) { attrs[k] = v; }, getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { this.children.push(c); return c; } };
  };
  const first = mk('img'); first.className = 'lk-still on'; first.setAttribute('sizes', '100vw');
  const bg = mk('div'); bg.children.push(first);
  bg.querySelector = (s) => (s === '.lk-still' ? first : null);
  const label = { dataset: { places: JSON.stringify({ glassboat: ['Emerald Bay \u00b7 Lake Tahoe', '38\u00b057\u2032 N 120\u00b006\u2032 W'], emerald: ['Test Cove \u00b7 Lake Tahoe', '39\u00b000\u2032 N 120\u00b000\u2032 W'] }) } };
  const b = { textContent: '' }, span = { textContent: '' };
  label.querySelector = (s) => (s === 'b' ? b : s === 'span' ? span : null);
  const root = { dataset: { state: 'company' }, querySelector: (s) => (s === '.lk-bg' ? bg : s === '.lk-plabel' ? label : null) };
  const doc = { documentElement: { dataset: still ? { still } : {} }, createElement: mk };
  const q = []; let now = 0;
  const clock = (f, ms) => { q.push({ at: now + ms, f }); return q.length; };
  const run = (ms) => { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; q.shift(); now = n.at; n.f(); } now = end; };
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  return { root, doc, bg, first, clock, run, store, mem, b, span };
}

test('install: saves the next visit\'s still, fetches nothing more on a fast load', () => {
  const P = page('glassboat');
  const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {} });
  assert.equal(S.current, 'glassboat');
  assert.deepEqual(JSON.parse(P.mem.get(STILLS_KEY)), { next: 'emerald' });
  P.root.dataset.state = 'home';   // ready before 6 s
  P.run(30000);
  assert.equal(P.bg.children.length, 1, 'a fast load never fetches the others');
});

test('install: a slow load on a desktop brings the others in after 6 s and cross-fades every 8 s', () => {
  const P = page('glassboat');
  installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {} });
  P.run(ROTATE.afterMs - 1);
  assert.equal(P.bg.children.length, 1);
  P.run(1);
  const srcs = P.bg.children.slice(1).map((i) => i.src);
  assert.deepEqual(srcs, ['/brand/stills/load-emerald-1920.webp', '/brand/stills/load-fireworks-1920.webp', '/brand/stills/load-tessie-1920.webp', '/brand/stills/load-milkyway-1920.webp', '/brand/stills/load-rainbow-1920.webp'], 'the others, in turn');
  P.run(ROTATE.everyMs - ROTATE.afterMs);
  assert.ok(P.bg.children[1].classList.contains('on'), 'the first cross-fade at 8 s');
  P.run(ROTATE.fadeMs + 100);
  assert.ok(!P.first.classList.contains('on'), 'the one under it goes once the fade is over');
  P.run(ROTATE.everyMs);
  assert.ok(P.bg.children[2].classList.contains('on'), 'the fireworks 8 s later');
  P.run(ROTATE.everyMs);
  assert.ok(P.bg.children[3].classList.contains('on'), 'Tessie at last light next');
  P.run(ROTATE.everyMs);
  assert.ok(P.bg.children[4].classList.contains('on'), 'the Milky Way next');
  P.run(ROTATE.everyMs);
  assert.ok(P.bg.children[5].classList.contains('on'), 'then the double rainbow');
  P.run(ROTATE.everyMs);
  assert.ok(P.first.classList.contains('on'), 'then the glass boat comes back');
  P.root.dataset.state = 'home';
  P.run(ROTATE.everyMs * 3);
  assert.ok(P.first.classList.contains('on') && P.bg.children.length === 6, 'the turn stops when the card goes live');
});

test('install: a phone shows the glass boat alone, never the fireworks, and never rotates', () => {
  for (const saved of ['glassboat', 'emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow', 'marina']) {
    const P = page(saved);
    const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {}, fireworks: false });
    assert.equal(S.current, 'glassboat', `saved ${saved}`);
    assert.equal(S.rotating, false);
    assert.deepEqual(JSON.parse(P.mem.get(STILLS_KEY)), { next: 'glassboat' });
    P.run(60000);
    assert.equal(P.bg.children.length, 1, 'nothing more fetched');
  }
});

test('install: an automated browser keeps the first still (the glass boat) and never rotates', () => {
  const P = page(null);
  const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {}, automated: true });
  assert.equal(S.current, 'glassboat');
  assert.equal(P.mem.get(STILLS_KEY), undefined);
  P.run(60000);
  assert.equal(P.bg.children.length, 1);
});

test('every still in the turn has its three files, the shell script knows the same ids, and a phone fetches only the glass boat', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  for (const id of LOAD_STILLS) for (const w of [960, 1280, 1920]) {
    const n = statSync(resolve(root, `brand/stills/load-${id}-${w}.webp`)).size;
    assert.ok(n > 5_000 && n < 260_000, `load-${id}-${w}.webp is ${n} B`);
  }
  const py = readFileSync(resolve(root, 'tools/loading_shell.py'), 'utf8');
  const ids = /STILL_IDS = \(([^)]*)\)/.exec(py)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(ids, [...LOAD_STILLS], 'tools/loading_shell.py STILL_IDS matches LOAD_STILLS');
});

test('place captions: data-driven by still id; the caption follows the picture; an id with no entry changes nothing', () => {
  const P = page('glassboat');
  assert.equal(placeFor(P.root, 'emerald').name, 'Test Cove \u00b7 Lake Tahoe');
  assert.equal(placeFor(P.root, 'fireworks'), null);
  assert.equal(showPlace(P.root, 'fireworks'), false);
  assert.equal(P.b.textContent, '');
  assert.equal(showPlace(P.root, 'emerald'), true);
  assert.equal(P.b.textContent, 'Test Cove \u00b7 Lake Tahoe');
  assert.match(P.span.textContent, /39/);
  // a slow load turns to the next still: its caption comes on with it
  const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {} });
  P.run(ROTATE.afterMs + 100 + ROTATE.everyMs);
  assert.equal(S.shown.dataset.still, 'emerald');
  assert.equal(P.b.textContent, 'Test Cove \u00b7 Lake Tahoe');
  assert.equal(placeFor({ querySelector: () => null }, 'glassboat'), null);
});
