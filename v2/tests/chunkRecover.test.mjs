import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverFromChunkError, chunkRecoverOk, isChunkError, KEY } from '../engine/chunkRecover.js';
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
