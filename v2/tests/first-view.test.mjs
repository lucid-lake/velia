// The first view's readiness gate (engine/firstView.js): the loading card lifts only when every loader's check holds, or at the
// ceiling (and then it names the late ones); the groups it waits for leave out the ones that wait for their moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirstView, firstViewGroups, LATER_GROUPS } from '../engine/firstView.js';

test('the gate opens on the frame the last check holds, never before', () => {
  let towns = false, crew = false;
  const fv = createFirstView({ maxMs: 20000 }).need('towns', () => towns).need('crew', () => crew);
  assert.equal(fv.tick(0), false, 'not started: nothing opens');
  fv.start(1000);
  assert.equal(fv.tick(1100), false);
  crew = true;
  assert.equal(fv.tick(1200), false, 'the towns still out');
  towns = true;
  assert.equal(fv.tick(1700), true, 'opens on the frame the last one holds');
  assert.equal(fv.tick(1800), false, 'once');
  const s = fv.state();
  assert.equal(s.why, 'ready'); assert.equal(s.ms, 700); assert.deepEqual(s.at, { crew: 200, towns: 700 }); assert.deepEqual(s.late, []);
});

test('a check that held stays held (a level built, then out of view, does not shut the gate again)', () => {
  let a = true, b = false;
  const fv = createFirstView().need('a', () => a).need('b', () => b).start(0);
  fv.tick(10); a = false; b = true;
  assert.equal(fv.tick(20), true);
});

test('the ceiling lifts the card anyway and names the late loaders', () => {
  const said = [];
  const fv = createFirstView({ maxMs: 5000, warn: (m) => said.push(m) }).need('towns', () => true).need('buildings', () => false).start(0);
  assert.equal(fv.tick(4999), false);
  assert.equal(fv.tick(5000), true);
  assert.equal(fv.state().why, 'ceiling');
  assert.deepEqual(fv.state().late, ['buildings']);
  assert.match(said[0], /buildings/);
});

test('a tracked promise counts once it settles, a failed load too (it never holds the card)', async () => {
  let fail; const p = new Promise((_, no) => { fail = no; });
  const fv = createFirstView().track('shore', p).track('none', null).start(0);
  assert.equal(fv.tick(1), false);
  fail(new Error('404')); await p.catch(() => {}); await null;
  assert.equal(fv.tick(2), true);
});

test('a throwing check is not ready (and does not break the frame)', () => {
  const fv = createFirstView({ maxMs: 100, warn: () => {} }).need('x', () => { throw new Error('not yet'); }).start(0);
  assert.equal(fv.tick(50), false);
  assert.equal(fv.tick(100), true);
});

test('maxMs 0 (a capture): open at the start', () => {
  const fv = createFirstView({ maxMs: 0 }).need('towns', () => false).start(0);
  assert.equal(fv.open, true); assert.equal(fv.state().why, 'off');
});

test('the groups: the first view waits for every group but those that wait for their moment, which join when it is now', () => {
  const order = ['boatModels', 'kayaks', 'towns', 'night', 'storm', 'regatta', 'fireworks', 'sweep', 'under', 'birds'];
  assert.deepEqual(firstViewGroups(order, { modeGroups: ['regatta'] }), ['boatModels', 'kayaks', 'towns', 'birds']);
  assert.deepEqual(firstViewGroups(order, { modeGroups: ['regatta'], now: { night: true, regatta: true } }), ['boatModels', 'kayaks', 'towns', 'night', 'regatta', 'birds']);
  for (const g of ['night', 'storm', 'fireworks', 'under']) assert.ok(LATER_GROUPS.includes(g));
});

test('a check\'s own count: items() names the pending checks with theirs, clamped; a landed check drops out; no count reads null', () => {
  let tiles = 30, ground = false;
  const fv = createFirstView({ maxMs: 20000 })
    .need('pipelines', () => true, () => ({ done: 50, total: 118, unit: 'compiled' }))
    .need('ground', () => ground, () => ({ done: tiles, total: 80, unit: 'tiles' }))
    .need('shore', () => false, () => ({ done: 9, total: 0 }))   // no size known yet
    .need('towns', () => false)
    .start(0);
  fv.tick(10);
  assert.deepEqual(fv.names(), ['pipelines', 'ground', 'shore', 'towns']);
  assert.deepEqual(fv.items(), [
    { name: 'ground', done: 30, total: 80, unit: 'tiles' },
    { name: 'shore', done: null, total: null, unit: null },
    { name: 'towns', done: null, total: null, unit: null },
  ]);
  tiles = 95; assert.equal(fv.count('ground').done, 80, 'never past its total');
  assert.equal(fv.count('pipelines'), null, 'landed: no count');
  ground = true; fv.tick(20);
  assert.deepEqual(fv.items().map((x) => x.name), ['shore', 'towns']);
  const bad = createFirstView().need('x', () => false, () => { throw new Error('gone'); }).start(0);
  assert.equal(bad.count('x'), null, 'a count that throws reads as none');
});
