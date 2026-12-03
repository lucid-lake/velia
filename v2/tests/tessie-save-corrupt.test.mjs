// A corrupt Tessie save (v2/sim/tessieBounty.js) is never lost: its raw string is kept once at BOUNTY.key + '.corrupt' before the
// blank save replaces it, the event is logged, and a later bad read never overwrites that backup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNTY, blankSave, migrate, createTessieBounty } from '../sim/tessieBounty.js';

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; };
const BACKUP = `${BOUNTY.key}.corrupt`;
const quiet = (fn) => { const was = console.error, lines = []; console.error = (...a) => lines.push(a.join(' ')); try { fn(); } finally { console.error = was; } return lines; };

test('truncated JSON: the raw string goes to .corrupt, an error is logged, the store holds a fresh save', () => {
  const good = JSON.stringify({ ...blankSave(), xp: 340 });
  const bad = good.slice(0, 40);
  const store = memStore({ [BOUNTY.key]: bad }), errors = [];
  let st;
  const logged = quiet(() => { st = createTessieBounty({ storage: store, errors }).state(); });
  assert.equal(store.map.get(BACKUP), bad, 'the original string, byte for byte');
  assert.equal(st.xp, 0, 'play starts again from a blank save');
  assert.equal(JSON.parse(store.map.get(BOUNTY.key))._v, BOUNTY.v, 'the blank save is written');
  assert.equal(errors.length, 1); assert.match(errors[0], /unreadable/);
  assert.equal(logged.length, 1); assert.match(logged[0], /\.corrupt/);
});

test('a second bad read does not overwrite the backup', () => {
  const first = '{"_v":3,"xp":120,"byT', second = '{"_v":3,"xp":5';
  const store = memStore({ [BOUNTY.key]: first }), errors = [];
  quiet(() => createTessieBounty({ storage: store, errors }).state());
  store.map.set(BOUNTY.key, second);
  quiet(() => createTessieBounty({ storage: store, errors }).state());
  assert.equal(store.map.get(BACKUP), first, 'the first corrupt string stays');
  assert.equal(errors.length, 2); assert.match(errors[1], /already held/);
});

test('a missing or a good save makes no backup and logs nothing', () => {
  for (const init of [{}, { [BOUNTY.key]: JSON.stringify({ ...blankSave(), xp: 70 }) }]) {
    const store = memStore(init), errors = [];
    const logged = quiet(() => createTessieBounty({ storage: store, errors }).state());
    assert.equal(store.map.has(BACKUP), false); assert.deepEqual(errors, []); assert.deepEqual(logged, []);
  }
  assert.equal(migrate(null, null).corrupt, undefined);
  assert.equal(migrate('{oops', null).corrupt, true);
});

test('a store that refuses the backup still starts play and says so', () => {
  const m = new Map([[BOUNTY.key, '{"xp":']]);
  const store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (k === BACKUP) throw new Error('quota'); m.set(k, v); } };
  const errors = [];
  let st;
  quiet(() => { st = createTessieBounty({ storage: store, errors }).state(); });
  assert.equal(st.xp, 0); assert.match(errors[0], /backup failed: quota/);
});
