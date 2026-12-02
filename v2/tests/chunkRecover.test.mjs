import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverFromChunkError, chunkRecoverOk, isChunkError, KEY } from '../engine/chunkRecover.js';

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
