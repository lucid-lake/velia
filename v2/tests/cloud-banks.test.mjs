import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK_LIMIT, cloudBanks } from '../sim/cloudBanks.js';
import { CLEAR_COVER, DEFAULT_COVER } from '../sim/clouds.js';

const sample = (eye, drift = [0, 0], cover = DEFAULT_COVER, seed = 1) => {
  const out = new Float32Array(4 * BANK_LIMIT);
  const n = cloudBanks(out, { eye, drift, cover, seed });
  assert.ok(n <= BANK_LIMIT);
  return Array.from({ length: n }, (_, i) => Array.from(out.slice(i * 4, i * 4 + 4)));
};

test('detached cloud tracks the wind, independent of the viewing position', () => {
  const eye = [600, 680, -500];
  const [bank] = sample(eye);
  assert.equal(bank[3], 1);
  assert.deepEqual(sample([625, 700, -480])[0], bank);
  assert.deepEqual(sample(eye, [160, -40])[0], [bank[0] + 40, bank[1], bank[2] - 10, 1]);
  assert.deepEqual(sample(eye, [0, 0], CLEAR_COVER), []);
  assert.equal(sample(eye, [0, 0], (CLEAR_COVER + DEFAULT_COVER) / 2)[0][3], 0.5);
  assert.notDeepEqual(sample(eye, [0, 0], DEFAULT_COVER, 2), [bank]);
});

test('world cells are continuous across grid seams and culled nearest first', () => {
  for (let seed = 0; seed < 100; seed++) {
    const x = 2200 * (seed % 7 - 3), z = 2200 * (seed % 5 - 2);
    const a = sample([x - 0.001, 700, z], [0, 0], DEFAULT_COVER, seed);
    const b = sample([x + 0.001, 700, z], [0, 0], DEFAULT_COVER, seed);
    assert.deepEqual(a.map(p => p.slice(0, 3)), b.map(p => p.slice(0, 3)));
    const banks = sample([x + 1100, 700, z + 1100], [0, 0], DEFAULT_COVER, seed);
    const dist = p => Math.hypot(p[0] - x - 1100, p[1] - 700, p[2] - z - 1100);
    for (let i = 1; i < banks.length; i++) assert.ok(dist(banks[i-1]) <= dist(banks[i]));
  }
});

test('fair banks clear the thermal ceiling while storm scud stays low', () => {
  const eye = [600, 680, -500];
  const out = new Float32Array(4 * BANK_LIMIT);
  const height = storm => {
    assert.ok(cloudBanks(out, { eye, seed: 1, cover: DEFAULT_COVER, storm, drift: [0, 0] }));
    return out[1];
  };
  assert.ok(height(0) - 86 >= 1100);
  assert.ok(height(1) <= 800);
  assert.ok(Math.abs(height(0.5) - (height(0) + height(1)) / 2) < 0.001);
});
