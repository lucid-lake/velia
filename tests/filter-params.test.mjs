import test from 'node:test';
import assert from 'node:assert/strict';
import { clampHz, clampQ, setFilterHz, setFilterQ, MIN_TAU } from '../src/filterParams.js';
import { chatterEnvelope, RADIO } from '../src/vhf/radio.js';

const fakeFilter = (sr = 48000) => {
  const calls = [];
  const p = (v) => ({ value: v, setTargetAtTime: (...a) => calls.push(a) });
  return { calls, context: { sampleRate: sr }, frequency: p(1000), Q: p(0.7) };
};

test('clampHz holds a frequency to [10, 0.45 sampleRate] and replaces a non-finite one', () => {
  assert.equal(clampHz(5, 48000), 10);
  assert.equal(clampHz(-3, 48000), 10);
  assert.equal(clampHz(30000, 48000), 21600);
  assert.equal(clampHz(440, 48000), 440);
  assert.equal(clampHz(NaN, 48000, 700), 700);
  assert.equal(clampHz(Infinity, 48000, 700), 700);
});
test('clampQ holds Q to a safe range', () => {
  assert.equal(clampQ(1e6), 40);
  assert.equal(clampQ(-2) > 0, true);
  assert.equal(clampQ(NaN, 0.7), 0.7);
});
test('setFilterHz clamps, floors the time constant and skips an unchanged target', () => {
  const f = fakeFilter();
  assert.equal(setFilterHz(f, 90000, 1, 0.001), true);
  assert.deepEqual(f.calls[0], [21600, 1, MIN_TAU]);
  assert.equal(setFilterHz(f, 90000, 1.016, 0.001), false);   // same target next frame: nothing scheduled
  assert.equal(setFilterHz(f, NaN, 1.03, 0.3), true);          // NaN falls back to the param's value, still finite
  assert.ok(f.calls.every((c) => Number.isFinite(c[0])));
  assert.equal(setFilterQ(f, 500, 1, 0.3), true);
  assert.equal(f.calls.at(-1)[0], 40);
  assert.equal(setFilterHz(null, 100, 0), false);
});
test('the radio murmur envelope is finite everywhere (a negative sine to the 1.5 was NaN)', () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (const dur of [RADIO.chatter.minS, 2.5, RADIO.chatter.maxS]) {
      const e = chatterEnvelope(seed, dur);
      for (let i = 0; i < e.length; i++) assert.ok(Number.isFinite(e[i]) && e[i] >= 0 && e[i] <= 1, `seed ${seed} sample ${i} = ${e[i]}`);
    }
  }
});
