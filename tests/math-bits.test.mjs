// The cross-machine compares behind the bit-for-bit goldens (tests/helpers/math-bits.mjs, tools/near.mjs): last-bit
// noise passes them, a real change fails them, and the runtime's Math bits are reported by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mathBits, RECORDED, DIFFERING, SAME_BITS, NEAR_REL, RUNTIME } from './helpers/math-bits.mjs';
import { marksDiff, FIELDS } from './helpers/sim-record.mjs';
import { fixture } from './helpers/cases-sim.mjs';
import { weightedSums, sumsDiff } from '../tools/near.mjs';

const ulp = (x) => (x === 0 ? Number.MIN_VALUE : Math.abs(x) * Number.EPSILON);

test('the Math bits: one hash per function, the same on every call; the recording set names every function', (t) => {
  const a = mathBits(), b = mathBits();
  assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(RECORDED).sort(), Object.keys(a).sort());
  assert.ok(Object.values(a).every((h) => /^[0-9a-f]{8}$/.test(h)));
  assert.equal(SAME_BITS, DIFFERING.length === 0 && process.env.MATH_BITS_NEAR !== '1');
  t.diagnostic(`${RUNTIME}: ${DIFFERING.length ? `differs from the recording Mac in ${DIFFERING.join(' ')}` : 'the recording Mac\'s bits'}`);
});

test('marksDiff: a run within last-bit noise of the fixture passes; one field 1e-6 off, or another tick count, fails', () => {
  const want = fixture('sail')[1];
  const noisy = { ...want, marks: want.marks.map((m) => m.map((v, j) => (j >= 2 && typeof v === 'number' ? v + 3 * ulp(v) : v))) };
  assert.equal(marksDiff(noisy, want), null);
  const k = FIELDS.indexOf('heading');
  const moved = { ...want, marks: want.marks.map((m, i) => (i === 7 ? m.map((v, j) => (j === k + 2 ? v + 1e-6 : v)) : m)) };
  assert.match(marksDiff(moved, want), /^at 70 s, heading: /);
  assert.match(marksDiff({ ...want, ticks: want.ticks - 1 }, want), /^ticks /);
  assert.equal(NEAR_REL, 1e-8);
});

test('weightedSums + sumsDiff: last-bit noise in hundreds of numbers passes; one number moved by 1e-9 of the chunk fails', () => {
  let s = 1;
  const rnd = () => ((s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647);
  const xs = Array.from({ length: 4000 }, () => (rnd() - 0.5) * 20);
  const want = [weightedSums(xs)];
  const noisy = xs.map((x, i) => (i % 7 === 0 ? x + ulp(x) : x));
  assert.equal(sumsDiff([weightedSums(noisy)], want), null);
  const moved = xs.slice(); moved[1234] += 1e-9 * want[0][0];
  assert.match(sumsDiff([weightedSums(moved)], want), /^chunk 0 sum 0: /);
  // a swap of two numbers keeps Σ|x| but not the weighted sums
  const swapped = xs.slice(); [swapped[10], swapped[20]] = [swapped[20], swapped[10]];
  assert.match(sumsDiff([weightedSums(swapped)], want), /^chunk 0 sum 1: /);
});
