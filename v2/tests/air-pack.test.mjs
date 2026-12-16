// The air pack (v2/living/airPack.js): its import tried again on a dropped line and nothing else, the loading screen's stages and
// compile count, the switch's call to the screen at a veiled pick (engine/activitySwitch.js covered), and the size check over a
// build's chunk graph (tools/lib/airPack.mjs). Behaviour only: the modules are called and their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAirPack, airStage, groupBuilt, AIR_PACK } from '../living/airPack.js';
import { createActivitySwitch } from '../engine/activitySwitch.js';
import { createPlayer } from '../engine/player.js';
import { activityRow } from '../engine/activities.js';
import { airPackFiles, airPackCheck } from '../../tools/lib/airPack.mjs';

const dropped = () => new TypeError('Failed to fetch dynamically imported module: http://x.test/assets/gliderPlay-AB.js');

test('the pack\'s import is tried again after each wait when the line drops, and its state says so while it waits', async () => {
  let n = 0;
  const waits = [], state = { retrying: false, retries: 0 }, seen = [];
  let crafts = 0;
  const pack = { ok: 1, loadCrafts: async () => { crafts++; } };
  const importer = async () => { n++; seen.push(state.retrying); if (n < 3) throw dropped(); return pack; };
  const mod = await loadAirPack({ importer, delays: [5, 6, 7], wait: async (ms) => { waits.push(ms); }, state });
  assert.equal(mod, pack); assert.equal(crafts, 1, 'the models loaded once the chunk was in');
  assert.equal(n, 3); assert.deepEqual(waits, [5, 6]);
  assert.deepEqual(seen, [false, true, true], 'retrying from the first drop');
  assert.equal(state.retries, 2); assert.equal(state.retrying, false, 'done: no longer retrying');
});

test('any other error is final at once; a line that never comes back gives up after the last wait', async () => {
  let n = 0;
  await assert.rejects(loadAirPack({ importer: async () => { n++; throw new SyntaxError('Unexpected token'); }, wait: async () => {}, state: { retrying: false, retries: 0 } }), /Unexpected token/);
  assert.equal(n, 1, 'a broken chunk is not fetched again');
  n = 0;
  const state = { retrying: false, retries: 0 };
  await assert.rejects(loadAirPack({ importer: async () => { n++; throw dropped(); }, delays: [1, 1, 1], wait: async () => {}, state }), /Failed to fetch/);
  assert.equal(n, 4); assert.equal(state.retrying, false);
});

test('the loading screen\'s stages: the bar only moves on, the compile count moves it inside its share, a retry says so', () => {
  const order = ['fetch', 'build', 'trees', 'launch'].map((stage) => airStage({ stage }));
  for (let i = 1; i < order.length; i++) { assert.ok(order[i].f >= order[i - 1].next - 1e-9, `${i}: starts where the last ends`); assert.ok(order[i].f < order[i].next); }
  assert.equal(order.at(-1).next, 1);
  const half = airStage({ stage: 'build', done: 3, total: 6 }), none = airStage({ stage: 'build', done: 0, total: 6 }), all = airStage({ stage: 'build', done: 6, total: 6 });
  assert.ok(none.f < half.f && half.f < all.f); assert.equal(all.f, all.next);
  assert.match(half.line, /3\/6$/);
  assert.match(airStage({ stage: 'fetch', retry: true }).line, /Trying again/);
  assert.notEqual(airStage({ stage: 'fetch' }).line, airStage({ stage: 'fetch', retry: true }).line);
});

test('a group\'s compiles: its own pipelines only, built of declared', () => {
  const names = { a: 'glider', b: 'glider', c: 'core', d: 'glider' }, built = new Set(['a', 'c']);
  const reg = { names: () => Object.keys(names), groupOf: (n) => names[n], has: (n) => built.has(n) };
  assert.deepEqual(groupBuilt(reg, 'glider'), { done: 1, total: 3 });
});

test('a veiled pick calls its row\'s screen as the veil falls, once a pick; a pick of another row never does', async () => {
  const feature = (n) => ({ on: n === 'playTessie' || n === 'playGlider' });
  const real = { glider: activityRow('glider').chunk, tessie: activityRow('tessie').chunk };
  activityRow('glider').chunk = async () => ({}); activityRow('tessie').chunk = async () => ({});
  try {
    const player = createPlayer({ boat: () => null }), veil = [];
    const thing = () => { const t = { active: false, swap() { t.active = true; return { ok: true }; }, back() { const w = t.active; t.active = false; return w; } }; return t; };
    const S = createActivitySwitch({ player, feature, win: null, veil: () => ({ veil: (op) => veil.push(op), dark: () => true }) });
    S.maker('glider', thing); S.maker('tessie', thing);
    const calls = [];
    S.covered('glider', () => calls.push(veil.at(-1)));
    await S.enter('tessie');
    assert.deepEqual(calls, [], 'Tessie: no veil, no screen');
    await S.enter('glider');
    assert.deepEqual(calls, [1], 'the glider: the screen called once, the veil already falling');
    S.leave(); await S.enter('glider');
    assert.equal(calls.length, 2, 'each pick');
  } finally { activityRow('glider').chunk = real.glider; activityRow('tessie').chunk = real.tessie; }
});

test('the pack in a build: the glider chunk\'s closure less what the boot already loaded; over the ceiling fails', () => {
  const code = new Map([
    ['index-A.js', 'import"./shared-B.js";const g=()=>import("./gliderPlay-C.js");'],
    ['shared-B.js', 'export const x=1;'],
    ['gliderPlay-C.js', 'import"./shared-B.js";import"./flight-D.js";const s="glider-solid";'],
    ['flight-D.js', 'export const f=2;'],
    ['tessiePlay-E.js', 'const t=1;'],
  ]);
  const files = airPackFiles({ code, entries: ['index-A.js'], mark: 'glider-solid' });
  assert.deepEqual(files.sort(), ['flight-D.js', 'gliderPlay-C.js'], 'the shared chunk is the boot\'s; Tessie\'s is not the pack');
  const bytes = (f) => ({ 'flight-D.js': 10e6, 'gliderPlay-C.js': 1e6 })[f];
  const ok = airPackCheck({ files, bytes, ceiling: AIR_PACK.ceilingBytes });
  assert.equal(ok.ok, true); assert.equal(ok.bytes, 11e6);
  const over = airPackCheck({ files, bytes: (f) => bytes(f) * 3, ceiling: AIR_PACK.ceilingBytes });
  assert.equal(over.ok, false); assert.match(over.line, /over/);
  assert.throws(() => airPackFiles({ code, entries: ['index-A.js'], mark: 'nowhere' }), /no chunk/);
});

test('the budget\'s report: the median, the 95th percentile and the counts over 33 and 100 ms; the layers the switch names are the page\'s', async () => {
  const { frameReport, LAYERS } = await import('../../tools/lib/airBudget.mjs');
  const ms = [...Array(90).fill(16.7), ...Array(8).fill(40), 120, 250];
  assert.deepEqual(frameReport(ms), { n: 100, median: 16.7, p95: 40, over33: 10, over100: 2, max: 250 });
  assert.deepEqual(frameReport([]), { n: 0, median: null, p95: null, over33: 0, over100: 0, max: null });
  const { parseV2Flags } = await import('../engine/flags.js');
  assert.equal(parseV2Flags(`?layers=${LAYERS.join(',')}`).layers.split(',').length, LAYERS.length);
  for (const l of ['forest', 'water', 'towns', 'glider', 'terrain']) assert.ok(LAYERS.includes(l), l);
});
