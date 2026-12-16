// The GPU device lost mid-play (engine/deviceLoss.js): iPhone WebKit's createCommandEncoder throws once its GPU process reset,
// with device.lost still pending. The frame loop ends at the first such throw as a loss (not after FRAME_FAIL_LIMIT frames as a
// broken frame), counts gpu_lost (no load_fail), saves the voyage and reloads once, a level lower; the reload boots at that floor;
// a second loss in the tab gets the failed card. No browser: the page half is v2/tests/pages/bootGpuLoss.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gone, relaunchLower, lostFloor, LOST_KEY } from '../engine/deviceLoss.js';
import { guardFrames } from '../engine/plugins.js';
import { fail } from '../engine/bootFail.js';
import { startLevel, atFloor, TOP } from '../engine/quality.js';

const tab = () => {
  const m = new Map(), reloads = [];
  return { reloads, sessionStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }, location: { reload: () => reloads.push(1) } };
};
const encoderGone = () => gone(new DOMException('GPUDevice.createCommandEncoder: Unable to make command encoder.', 'OperationError'));

test('a gone throw ends the frame loop at once as a loss; a plain throw still needs the limit', () => {
  const run = (err) => {
    const q = [], ends = [], errors = [];
    const g = guardFrames({ frame: () => { throw err(); }, schedule: (f) => q.push(f), errors, onFail: (why, kind) => ends.push([why, kind]) });
    q.push(g.tick); let n = 0; while (q.length && n < 100) { n++; q.shift()(0); }
    return { ends, n };
  };
  const lost = run(encoderGone);
  assert.deepEqual(lost.ends, [['device lost: GPUDevice.createCommandEncoder: Unable to make command encoder.', 'lost']]);
  assert.equal(lost.n, 1, 'one frame, no more');
  assert.equal(run(() => new Error('nan')).ends[0][1], 'frame');
});

test('a loss: gpu_lost counted, the voyage saved, one reload a level lower; the second loss in the tab gets the failed card', () => {
  const env = tab(), sent = [], gates = [];
  let saved = 0;
  const io = { send: (n, p) => sent.push([n, p]), relaunch: (level) => relaunchLower(level, env), gate: (k) => gates.push(k), mark() {}, loading: null };
  const first = fail({ stage: 'frame', kind: 'lost', err: 'device lost: x', save: () => { saved++; }, level: 2 }, io);
  assert.deepEqual(first, { card: null, why: null, reload: true });
  assert.deepEqual([env.reloads.length, saved, gates.length], [1, 1, 0]);
  assert.deepEqual(sent, [['gpu_lost', { reason: 'device lost: x', backend: 'webgpu' }]]);
  assert.equal(lostFloor(env), 3, 'the reload boots at L3 or lower');
  const second = fail({ stage: 'frame', kind: 'lost', err: 'device lost: y', save: () => { saved++; }, level: 3 }, io);
  assert.deepEqual([second.card, env.reloads.length, gates], ['failed', 1, ['failed']], 'never a loop');
  assert.equal(env.sessionStorage.getItem(LOST_KEY), '3');
});

test('no store, or no level: no reload (the failed card)', () => {
  assert.equal(relaunchLower(2, { location: { reload() { throw new Error('reloaded'); } } }), false);
  assert.equal(relaunchLower(null, tab()), false);
  assert.equal(lostFloor({}), null);
});

test('the boot after a loss: at the floor or lower, never above, Setup\'s row too; a pinned level and a capture keep theirs', () => {
  const guess = { level: 2, why: 'guess: a phone', source: 'guess' };
  assert.equal(atFloor(guess, null), guess);
  const after = atFloor(guess, 3);
  assert.deepEqual([after.level, after.source], [3, 'lost']);
  assert.match(after.why, /lost at L2/);
  assert.equal(atFloor({ level: 2, source: 'setup', why: 'Setup: quality at most L2' }, 3).level, 3, 'a phone\'s Battery row');
  assert.equal(atFloor(guess, TOP + 1).level, TOP, 'clamped');
  assert.equal(atFloor({ level: TOP, source: 'guess', why: 'weak' }, 2).level, TOP, 'already lower: kept');
  assert.equal(atFloor(startLevel({ guess, pinned: 0 }), 3).level, 0);
  assert.equal(atFloor(startLevel({ guess, headless: true }), 3).level, 0);
});
