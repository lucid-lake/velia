// The loading caption's honest lines and the bar's measured weights (v2/ui/loadLines.js): each stage owns its measured share in
// boot order, the milestones' floors follow it, the lines are plain noun first with live counts and fit 44 characters, the
// cadence drops a stage that ends before its turn and updates counters in place; the bar's first-view glide never passes the next unit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEIGHTS, floors, milestones, viewFloor, lineFor, viewLine, stageLine, createCaption, MAX_CHARS, MIN_LINE_MS, STAGE_OF_MARK } from '../ui/loadLines.js';
import { installLoadBar, VIEW_CAP, VIEW_MIN_RATE } from '../ui/loadBar.js';

test('the weights: each table sums to 1, the floors rise in boot order, the first view is the biggest share', () => {
  for (const table of ['desk', 'phone']) {
    const w = WEIGHTS[table];
    assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9, `${table} sums to 1`);
    const f = Object.values(floors(table));
    for (let i = 1; i < f.length; i++) assert.ok(f[i][0] >= f[i - 1][0] && Math.abs(f[i][0] - f[i - 1][1]) < 1e-9, `${table}: contiguous`);
    assert.equal(f[0][0], 0); assert.ok(Math.abs(f.at(-1)[1] - 1) < 1e-9);
    assert.equal(Math.max(...Object.values(w)), w.view, `${table}: the first view is the long wait`);
  }
  // the phone's link: the engine's chunk weighs far more than on a desk; the world's build far less
  assert.ok(WEIGHTS.phone.engine > 3 * WEIGHTS.desk.engine && WEIGHTS.phone.world < WEIGHTS.desk.world);
});

test('the milestones: a floor where the stage begins, a cap at the next stage\'s floor, never down in boot order', () => {
  for (const table of ['desk', 'phone']) {
    const m = milestones(table), f = floors(table);
    for (const [name, [floor, cap]] of Object.entries(m)) {
      const st = STAGE_OF_MARK[name];
      assert.ok(Math.abs(floor - f[st][0]) < 1e-4 && Math.abs(cap - f[st][1]) < 1e-4, `${table} ${name}`);
    }
    const order = ['js', 'gate', 'gpu', 'terrain', 'water', 'sky', 'boat'].map((n) => m[n][0]);
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(m.boat[1] <= viewFloor(table) + 1e-4, 'the boat ends where the view begins');
  }
});

test('the lines: plain noun first, the tech after the dot, live counts, 44 characters at most, no slogans', () => {
  const facts = { gpu: { vendor: 'apple', architecture: 'metal-3' }, quality: { name: 'L1 balanced' }, pipes: { built: 21, n: 29 }, terrain: { files: 6, bytes: 1527808 } };
  const lines = ['gate', 'gpu', 'terrain', 'water', 'sky', 'boat'].map((s) => lineFor(s, facts));
  assert.deepEqual(lines, ['The game engine · downloading', 'Your GPU · Apple metal 3 · quality L1', 'The shaders · 21/29 compiled',
    'The sky · baking its scattering tables', 'The lake bed · 6 height grids, 1.5 MB', 'The boat · hull, sails and crew']);
  assert.equal(lineFor('terrain', {}), 'The shaders · compiling', 'no count yet: no number invented');
  assert.equal(lineFor('frame', facts), null, 'the first view speaks through viewLine');
  assert.equal(viewLine({ landed: 7, total: 12, next: 'forest' }), 'The shore · 7/12 · forest');
  assert.equal(viewLine({ landed: 3, total: 12, next: 'terrain+boat' }), 'The shore · 3/12 · lake bed');
  assert.equal(stageLine({ stage: 'forest', built: 31, total: 88 }), 'The forest · shaders 31/88');
  assert.equal(stageLine({ stage: 'sails', built: 88, total: 88 }), 'The modes · streaming the view');
  assert.equal(stageLine({ ready: true, stage: 'ready' }), 'Ready');
  const all = [...lines, viewLine({ landed: 11, total: 12, next: 'buildings' }), lineFor('gpu', { gpu: { vendor: 'a-very-long-vendor-name', architecture: 'and-an-even-longer-architecture' }, quality: { name: 'L3' } })];
  for (const l of all) { assert.ok(l.length <= MAX_CHARS, `${l} (${l.length})`); assert.match(l, / · /); }
  assert.doesNotMatch(all.join(' '), /wind|Hoisting|Unrolling|Checking/);
});

test('the cadence: a stage line stands MIN_LINE_MS, a short stage is dropped, a counter updates in place', () => {
  let t = 0; const timers = []; const out = [];
  const cap = createCaption({ put: (text, { fade }) => out.push([t, text, fade]), now: () => t, set: (f, ms) => { timers.push([t + ms, f]); return timers.length; }, clear: () => {} });
  const run = (to) => { t = to; for (const x of timers.splice(0)) { if (x[0] <= t) x[1](); else timers.push(x); } };
  cap.show('The game engine · downloading', 'gate');
  assert.deepEqual(out.at(-1), [0, 'The game engine · downloading', true]);
  run(100); cap.show('Your GPU · Apple', 'gpu');
  run(200); cap.show('The shaders · compiling', 'terrain');   // the GPU line's stage ended before its turn: dropped
  run(250); cap.show('The shaders · 3/29 compiled', 'terrain');
  run(MIN_LINE_MS);
  assert.deepEqual(out.map((x) => x[1]), ['The game engine · downloading', 'The shaders · 3/29 compiled']);
  assert.equal(out.at(-1)[0], MIN_LINE_MS, 'the second line waited its turn');
  run(800); cap.show('The shaders · 4/29 compiled', 'terrain');
  assert.deepEqual(out.at(-1), [800, 'The shaders · 4/29 compiled', false], 'in place, no fade');
});

test('the first view on the bar: each loader landed moves the line by its share; the glide runs toward the next loader, never past it', () => {
  globalThis.getComputedStyle = () => ({ transform: 'none' });
  let t = 0; const mk = () => ({ style: {}, anims: [], animate(frames) { const a = { frames, cancel() {} }; this.anims.push(a); return a; } });
  const els = { '.lk-sailed': mk(), '.lk-psloop': mk() };
  const bar = installLoadBar({ root: { querySelector: (s) => els[s] }, table: 'phone', now: () => t, every: () => 1, clear: () => {} });
  const scales = () => els['.lk-sailed'].anims.at(-1).frames.map((f) => parseFloat(/scaleX\(([\d.]+)\)/.exec(f.transform)[1]));
  for (const n of ['gate', 'gpu', 'terrain', 'water', 'sky', 'boat']) { t += 300; bar.mark(n); }
  assert.ok(Math.max(...scales()) <= viewFloor('phone') + 1e-4, 'before the first frame: under the view\'s floor');
  t += 300; bar.view(0, 20000, 1 / 12);
  const v0 = scales()[0];
  assert.ok(Math.abs(scales().at(-1) - Math.max(v0 + (VIEW_CAP - v0) / 12, v0 + VIEW_MIN_RATE * 20)) < 2e-3, `the glide stops at the first loader's share, or the least pace (${scales().at(-1)})`);
  t += 5000; bar.view(6 / 12, 15000, 7 / 12);
  const s = scales();
  assert.ok(Math.abs(s[0] - (v0 + (VIEW_CAP - v0) * 0.5)) < 2e-3, `half landed: half the view's share (${s[0]})`);
  assert.ok(s.at(-1) <= Math.max(v0 + (VIEW_CAP - v0) * 7 / 12, s[0] + VIEW_MIN_RATE * 15) + 2e-3, 'never past the next loader, but for the least pace');
  assert.ok((s.at(-1) - s[0]) / 15 >= VIEW_MIN_RATE - 1e-6, 'never slower than the least pace');
  delete globalThis.getComputedStyle;
});
