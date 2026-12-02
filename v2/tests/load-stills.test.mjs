// The loading page's stills (v2/ui/loadStills.js): one per load, a new one each visit, the rest only on a slow load, no
// fireworks on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOAD_STILLS, STILLS_KEY, ROTATE, stillsFor, nextAfter, rotationFrom, rotates, installLoadStills } from '../ui/loadStills.js';

test('the turn: every still once, from the tea house, and a phone skips the fireworks', () => {
  const desk = stillsFor({ fireworks: true }), phone = stillsFor({ fireworks: false });
  assert.deepEqual(desk, LOAD_STILLS);
  assert.ok(!phone.includes('fireworks') && phone.length === 5);
  let id = 'marina'; const seen = [id];
  for (let i = 0; i < desk.length - 1; i++) { id = nextAfter(id, desk); seen.push(id); }
  assert.deepEqual(seen, desk, 'six visits show six stills');
  assert.equal(nextAfter('kayak', desk), 'teahouse', 'the tea house last (owner, 2026-12-01)');
  assert.equal(nextAfter('teahouse', desk), 'marina', 'then the turn starts again');
  assert.equal(nextAfter('tessie', phone), 'glassboat', 'a phone steps over the fireworks');
  assert.equal(nextAfter('fireworks', phone), 'marina', 'an id the device does not show: from the start');
  assert.deepEqual(rotationFrom('tessie', desk), ['fireworks', 'glassboat', 'kayak', 'teahouse', 'marina']);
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
    return { tag, style: {}, alt: '', decoding: '', src: '', complete: true, naturalWidth: 1920, children: [],
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      get className() { return [...cls].join(' '); }, set className(v) { cls.clear(); for (const c of v.split(' ')) cls.add(c); },
      setAttribute(k, v) { attrs[k] = v; }, getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { this.children.push(c); return c; } };
  };
  const first = mk('img'); first.className = 'lk-still on'; first.setAttribute('sizes', '100vw');
  const bg = mk('div'); bg.children.push(first);
  bg.querySelector = (s) => (s === '.lk-still' ? first : null);
  const root = { dataset: { state: 'company' }, querySelector: (s) => (s === '.lk-bg' ? bg : null) };
  const doc = { documentElement: { dataset: still ? { still } : {} }, createElement: mk };
  const q = []; let now = 0;
  const clock = (f, ms) => { q.push({ at: now + ms, f }); return q.length; };
  const run = (ms) => { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at); const n = q[0]; if (!n || n.at > end) break; q.shift(); now = n.at; n.f(); } now = end; };
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  return { root, doc, bg, first, clock, run, store, mem };
}

test('install: saves the next visit\'s still, fetches nothing more on a fast load', () => {
  const P = page('marina');
  const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {} });
  assert.equal(S.current, 'marina');
  assert.deepEqual(JSON.parse(P.mem.get(STILLS_KEY)), { next: 'tessie' });
  P.root.dataset.state = 'home';   // ready before 6 s
  P.run(30000);
  assert.equal(P.bg.children.length, 1, 'a fast load never fetches the others');
});

test('install: a slow load brings the others in after 6 s and cross-fades every 8 s; a phone never gets the fireworks', () => {
  const P = page('tessie');
  installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {}, fireworks: false });
  assert.deepEqual(JSON.parse(P.mem.get(STILLS_KEY)), { next: 'glassboat' });
  P.run(ROTATE.afterMs - 1);
  assert.equal(P.bg.children.length, 1);
  P.run(1);
  const srcs = P.bg.children.slice(1).map((i) => i.src);
  assert.equal(srcs.length, 4);
  assert.ok(srcs.every((s) => /^\/brand\/stills\/load-[a-z]+-1920\.webp$/.test(s)) && !srcs.some((s) => s.includes('fireworks')), srcs.join());
  assert.equal(srcs[0], '/brand/stills/load-glassboat-1920.webp', 'in turn after the first still');
  P.run(ROTATE.everyMs - ROTATE.afterMs);
  assert.ok(P.bg.children[1].classList.contains('on'), 'the first cross-fade at 8 s');
  P.run(ROTATE.fadeMs + 100);
  assert.ok(!P.first.classList.contains('on'), 'the one under it goes once the fade is over');
  P.run(ROTATE.everyMs);
  assert.ok(P.bg.children[2].classList.contains('on'), 'the next one 8 s later');
  P.root.dataset.state = 'home';
  P.run(ROTATE.everyMs * 3);
  assert.ok(!P.bg.children[3].classList.contains('on'), 'the turn stops when the card goes live');
});

test('install: an automated browser keeps the first still (the marina) and never rotates', () => {
  const P = page(null);
  const S = installLoadStills({ root: P.root, doc: P.doc, store: P.store, clock: P.clock, conn: {}, automated: true });
  assert.equal(S.current, 'marina');
  assert.equal(P.mem.get(STILLS_KEY), undefined);
  P.run(60000);
  assert.equal(P.bg.children.length, 1);
});
