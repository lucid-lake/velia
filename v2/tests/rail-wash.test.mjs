import test from 'node:test';
import assert from 'node:assert/strict';
import { createRailWash, createWashMix, starboardPan } from '../audio/railWash.js';
const rad = Math.PI / 180;
const frame = (t, heel, sog = 3.9, camDist = 5) => ({ t, state: { sog, heel: heel * rad }, camDist, starboardPan: 1 });

test('heel puts the wash to leeward in listener coordinates', () => {
  const mix = createWashMix();
  for (const heading of [0, 1.6, -2.4]) {
    const fwd = [Math.sin(heading), 0, -Math.cos(heading)];
    for (const view of [1, -1]) {
      const pan = starboardPan(heading, fwd.map((k) => k * view));
      for (const roll of [18, -18]) {
        const out = mix({ ...frame(0, roll), starboardPan: pan });
        assert.equal(Math.sign(out.pan), Math.sign(roll) * view);
        assert.ok(Math.abs(out.pan) < 0.64);
      }
    }
  }
  assert.equal(starboardPan(0, [0, -1, 0]), 0);
});

test('nearby moving water only, silent at anchor, away from the boat and capsized', () => {
  const mix = createWashMix();
  const near = mix(frame(0, 20)).gain;
  assert.ok(near > 0 && mix(frame(0, 20, 3.9, 42)).gain < near);
  for (const f of [frame(0, 20, 0), frame(0, 20, 5, 83), frame(0, -55)]) assert.equal(mix(f).gain, 0);
  assert.ok(mix({ ...frame(0, 20), bowRelVel: -2 }).gain > near);
});

test('a dipping rail swells and drains consistently at different frame rates, with no cut impulse', () => {
  const at = (fps) => {
    const m = createWashMix();
    for (let i = 0; i < fps; i++) m(frame(i / fps, i * 12 / fps));
    const peak = m(frame(1, 12)).gain;
    const reset = m(frame(2, 12)).gain;
    const seek = m(frame(-1, 12)).gain;
    assert.ok(peak > reset + 0.15);
    assert.equal(seek, reset);
    for (let i = 0; i <= fps; i++) m(frame(i / fps, i * 12 / fps));
    let tail;
    for (let i = 1; i <= fps; i++) tail = m(frame(1 + i / fps, 12)).gain;
    assert.ok(tail > reset && tail < reset + 0.02);
    return [peak, tail];
  };
  at(30).forEach((v, i) => assert.ok(Math.abs(v - at(120)[i]) < 1e-6));
});

test('one decoded loop reused with no panner dependency or per-frame nodes', () => {
  let nodes = 0, starts = 0;
  function make() {
    nodes++;
    const p = { setTargetAtTime(v) { assert.ok(Number.isFinite(v)); } };
    return { connect() {}, start() { starts++; }, gain: p, Q: p, frequency: p, playbackRate: p };
  }
  const ctx = { createBufferSource: make, createGain: make, createBiquadFilter: make };
  const play = createRailWash(ctx, { duration: 6 }, {});
  for (let i = 0; i < 200; i++) play(frame(i / 60, Math.sin(i / 60)), i / 60);
  assert.equal(nodes, 3);
  assert.equal(starts, 1);
});

test('a live listener and the same precomputed stereo axis agree', () => {
  const s = frame(0, 15);
  const live = { ...s, listener: [0, 0, -1], starboardPan: undefined };
  assert.deepEqual(createWashMix()(s), createWashMix()(live));
  assert.ok(createWashMix()({ ...live, listener: [0, 0, 1] }).pan * createWashMix()(s).pan < 0);
});
