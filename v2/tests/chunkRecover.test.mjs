import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverFromChunkError, chunkRecoverOk, isChunkError, importRetry, chunkUrl, KEY } from '../engine/chunkRecover.js';
import { showLoadFailed, FAILED_LINE } from '../engine/bootFail.js';

const env = (href = 'https://x.test/?mode=sail') => {
  const m = new Map(); const calls = [];
  return { calls, sessionStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) },
    location: { href, replace: (u) => calls.push(u) } };
};
const err = new TypeError('Failed to fetch dynamically imported module: https://x.test/assets/main-AB.js');

test('a chunk failure reloads once with a cache-busting query and keeps the other query', () => {
  const e = env();
  assert.equal(recoverFromChunkError(err, e), true);
  assert.equal(e.calls.length, 1);
  const u = new URL(e.calls[0]);
  assert.equal(u.searchParams.get('mode'), 'sail');
  assert.ok(u.searchParams.get('_r'));
});
test('a second failure does not loop', () => {
  const e = env();
  assert.equal(recoverFromChunkError(err, e), true);
  assert.equal(recoverFromChunkError(err, e), false);
  assert.equal(e.calls.length, 1);
});
test('a booted page clears the flag', () => {
  const e = env();
  recoverFromChunkError(err, e); chunkRecoverOk(e);
  assert.equal(e.sessionStorage.getItem(KEY), null);
  assert.equal(recoverFromChunkError(err, e), true);
});
test('other errors are left alone; a blocked store does not reload', () => {
  const e = env();
  assert.equal(recoverFromChunkError(new Error('boom'), e), false);
  assert.equal(isChunkError(new Error('boom')), false);
  const b = { sessionStorage: { getItem() { throw new Error('blocked'); } }, location: { href: 'https://x.test/', replace() { throw new Error('no'); } } };
  assert.equal(recoverFromChunkError(err, b), false);
});

// a small stand-in for the page: the shell's root and its hidden failure line (tools/loading_shell.py)
const fakePage = () => {
  const el = (tag) => { const a = new Map(), kids = [], ls = {}; return { tag, kids, hidden: tag === 'p', className: tag === 'p' ? 'lk-failed' : '', textContent: '',
    setAttribute: (k, v) => a.set(k, String(v)), removeAttribute: (k) => a.delete(k), hasAttribute: (k) => a.has(k), getAttribute: (k) => a.get(k) ?? null,
    appendChild(c) { kids.push(c); return c; }, addEventListener: (t, f) => { ls[t] = f; }, fire: (t) => ls[t]?.() }; };
  const root = el('div'), line = el('p'), reloads = [];
  root.querySelector = (sel) => (sel === 'p.lk-failed[hidden]' && line.hidden ? line : null);
  const store = new Map([[KEY, '1']]);
  return { root, line, reloads, store, env: { document: { getElementById: (id) => (id === 'lk-load' ? root : null), createElement: el },
    sessionStorage: { removeItem: (k) => store.delete(k) }, location: { reload: () => reloads.push(1) } } };
};
test('a load that cannot go on shows the card with one line and a Reload button', () => {
  const f = fakePage();
  assert.equal(showLoadFailed(f.env), true);
  assert.equal(f.root.hasAttribute('data-load-failed'), true);
  assert.equal(f.line.hidden, false);
  assert.equal(f.line.getAttribute('role'), 'alert');
  assert.match(f.line.textContent, new RegExp(FAILED_LINE));
  const b = f.line.kids[0];
  assert.equal(b.textContent, 'Reload');
  b.fire('click');
  assert.equal(f.reloads.length, 1);
  assert.equal(f.store.has(KEY), false, 'a press on Reload gives the chunk reload its one try again');
  assert.equal(showLoadFailed(f.env), true, 'a second call keeps the one line');
  assert.equal(f.line.kids.length, 1);
});
test('no shell, no failure card', () => {
  assert.equal(showLoadFailed({ document: { getElementById: () => null } }), false);
  assert.equal(showLoadFailed({}), false);
});

// importRetry: the card's UI chunks (ui/m4.js) and the air pack (living/airPack.js) tried again in place before any reload
const webkit = () => new TypeError('Importing a module script failed.');   // Safari's words: no address in them
const BASE = 'https://x.test/assets/main-AB.js';
test('a dropped chunk is asked for again at its own address with a fresh query (the build\'s and the dev server\'s import text)', async () => {
  const asked = [], waits = [];
  const viaFresh = (u) => { asked.push(u); if (asked.length < 3) throw webkit(); return { ok: u }; };
  const built = () => preload(() => import(`./sail-Bb4w-tUv.js`), []);   // Vite's preload call around the hashed chunk
  const preload = (f) => { asked.push('load'); throw webkit(); };
  const mod = await importRetry(built, { base: BASE, fresh: viaFresh, delays: [5, 6, 7], wait: async (ms) => { waits.push(ms); } });
  assert.deepEqual(asked, ['load', 'https://x.test/assets/sail-Bb4w-tUv.js?retry=1', 'https://x.test/assets/sail-Bb4w-tUv.js?retry=2']);
  assert.deepEqual(waits, [5, 6]); assert.deepEqual(mod, { ok: asked[2] });
  // the dev server's text: an absolute path, resolved against the page
  assert.equal(chunkUrl(() => import('/ui/front.js'), 'http://127.0.0.1:5174/ui/m4.js')?.href, 'http://127.0.0.1:5174/ui/front.js');
  assert.equal(chunkUrl(() => import('/ui/front.js'), null), null, 'no base: no address');
});
test('a module that came in is never fetched again: only then() runs again; any other error is final at once', async () => {
  let loads = 0, thens = 0;
  const mod = { m: 1 };
  const out = await importRetry(async () => { loads++; return mod; }, { base: BASE, fresh: () => { throw new Error('no second copy'); }, wait: async () => {},
    then: async (m) => { if (++thens < 2) throw new TypeError('Failed to fetch'); return m; } });
  assert.equal(out, mod); assert.deepEqual([loads, thens], [1, 2]);
  let n = 0;
  await assert.rejects(importRetry(async () => { n++; throw new SyntaxError('Unexpected token'); }, { wait: async () => {} }), /Unexpected token/);
  assert.equal(n, 1);
  n = 0;
  await assert.rejects(importRetry(async () => { n++; throw webkit(); }, { delays: [1, 1], wait: async () => {} }), /Importing a module script failed/);
  assert.equal(n, 3, 'no address in the load: the same load again, and the last error once the waits are spent');
});
