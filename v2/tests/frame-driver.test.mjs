// The live loop's driver (v2/engine/frameDriver.js) and the page harness's core (v2/tests/pages/lib/harness.mjs):
// on the test clock advance(60) is 60 s of frames whatever the machine's frame rate; the live driver hands frames to the
// display; until() fails within its budget and names its step; a frame time cannot be compared, only budgeted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameDriver, STEP_S } from '../engine/frameDriver.js';
import { pollUntil, frameMs } from './pages/lib/harness.mjs';

// a page loop as main.js wires it: each tick runs the frame (dt from the driver's clock, capped as the live loop caps it)
// and schedules the next one; `cost` ms of wall time pass per frame on the fake wall clock
function loop(d, { wall, cost }) {
  const seen = { frames: 0, sim: 0 };
  let prev = d.now();
  const tick = () => { const now = d.now(), dt = Math.min(0.25, (now - prev) / 1000); prev = now; seen.sim += dt; seen.frames++; wall.ms += cost; d.schedule(tick); };
  d.schedule(tick);
  return seen;
}

test('advance(60) at 5 fps (200 ms a frame) moves 60 s of frame time in 1800 frames', async () => {
  const wall = { ms: 1000 };
  const d = createFrameDriver({ test: true, settle: async () => {}, clock: () => wall.ms, raf: () => assert.fail('no display frames on the test clock') });
  const seen = loop(d, { wall, cost: 200 });
  const r = await d.advance(60);
  assert.equal(r.frames, Math.round(60 / STEP_S));
  assert.equal(seen.frames, r.frames);
  assert.ok(Math.abs(seen.sim - 60) < 1e-9, `sim ${seen.sim}`);
  assert.ok(Math.abs(r.seconds - 60) < 1e-9);
  assert.equal(wall.ms - 1000, r.frames * 200, 'the wall clock ran 6 minutes; the frames never saw it');
});

test('no frame without advance; the last step is the rest; calls queue in order', async () => {
  const wall = { ms: 0 };
  const d = createFrameDriver({ test: true, settle: async () => {}, clock: () => wall.ms });
  const seen = loop(d, { wall, cost: 0 });
  assert.equal(seen.frames, 0);
  const [a, b] = await Promise.all([d.advance(0.05), d.advance(0.1)]);
  assert.equal(a.frames, 2, '1/30 + the rest of 0.05');
  assert.ok(Math.abs(b.now - 150) < 1e-9 && b.frames === 3);
  assert.ok(Math.abs(seen.sim - 0.15) < 1e-9);
});

test('the loop\'s end stops advance short; bad input rejects; a live page has no advance', async () => {
  const d = createFrameDriver({ test: true, settle: async () => {}, clock: () => 0 });
  let n = 0;
  d.schedule(function tick() { if (++n < 3) d.schedule(tick); });
  const r = await d.advance(1);
  assert.equal(r.frames, 3);
  assert.ok(r.seconds < 0.11);
  await assert.rejects(d.advance(-1), /seconds ≥ 0/);
  const ticks = [];
  const live = createFrameDriver({ settle: async () => {}, raf: (f) => ticks.push(f), clock: () => 42 });
  live.schedule(() => {});
  assert.equal(ticks.length, 1);
  assert.equal(live.now(), 42);
  await assert.rejects(live.advance(1), /testclock/);
});

test('until on a false predicate throws within its test-time budget and names the step', async () => {
  let sailed = 0, evals = 0;
  const err = await pollUntil({ evaluate: async () => { evals++; return false; }, sail: async (s) => { sailed += s; }, pred: null, what: 'the anchor down', within: 2, step: 0.5 }).catch((e) => e);
  assert.match(err.message, /^until the anchor down: not within 2 s of test time \(sailed 2\.00 s/);
  assert.equal(sailed, 2);
  assert.equal(evals, 5);
});

test('until throws on its wall budget, returns the first truthy snapshot, and needs a name', async () => {
  let ms = 0;
  const err = await pollUntil({ evaluate: async () => null, sail: async () => { ms += 1000; }, what: 'a load', timeout: 3000, now: () => ms }).catch((e) => e);
  assert.match(err.message, /^until a load: not within 3 s of wall time/);
  let k = 0;
  assert.deepEqual(await pollUntil({ evaluate: async () => (++k >= 3 ? { k } : null), sail: async () => {}, what: 'k' }), { k: 3 });
  await assert.rejects(pollUntil({ evaluate: async () => true }), /needs \{ what \}/);
});

test('a frame time reads as text and refuses to be a check', () => {
  const v = frameMs(1.25);
  assert.equal(`${v}`, '1.250 ms');
  assert.throws(() => v < 1.5, /budget/);
  assert.equal(`${frameMs(null)}`, 'n/a');
});

test('side loops (the chart\'s) run on the same test frames after the main tick, at the same time; caf drops one; live: the display\'s', async () => {
  const d = createFrameDriver({ test: true, settle: async () => {}, clock: () => 0 });
  const order = [];
  let mainT = 0;
  d.schedule(function tick() { mainT = d.now(); order.push('main'); d.schedule(tick); });
  let sideN = 0;
  const side = (t) => { sideN++; order.push(t === mainT && d.side.now() === mainT ? 'side' : 'side?'); d.side.raf(side); };
  d.side.raf(side);
  const dropped = d.side.raf(() => order.push('dropped')); d.side.caf(dropped);
  const r = await d.advance(1);
  assert.equal(sideN, r.frames, 'one side tick a frame');
  assert.deepEqual(order.slice(0, 4), ['main', 'side', 'main', 'side']);
  assert.ok(!order.includes('dropped') && !order.includes('side?'));
  const ticks = [];
  const live = createFrameDriver({ settle: async () => {}, raf: (f) => { ticks.push(f); return 7; }, caf: (h) => ticks.push(`caf ${h}`), clock: () => 42 });
  assert.equal(live.side.raf(() => {}), 7); live.side.caf(7);
  assert.equal(ticks.at(-1), 'caf 7'); assert.equal(live.side.now(), 42);
});
