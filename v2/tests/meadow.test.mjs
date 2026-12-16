// The meadows' ground layer (render/meadow.js): the kinds by the wetness, the season's cure, the gaps' fade with the footprint, the
// gusts' bands travelling downwind, the sheen along the wind, the shader's two tiers and its wetness against the JS twin
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEADOW, MEADOW_WGSL, meadowWet, meadowKinds, meadowColour, meadowGap, meadowBandUV, meadowSheen, meadowFar } from '../render/meadow.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const warmth = (c) => (0.5 * (c[0] + c[1]) - c[2]) / lum(c);

test('the kinds: wet sod on the low ground at the lake and in the hollows, dry turf high and on the rises; the weights sum to 1', () => {
  for (let w = 0; w <= 1; w += 0.01) { const k = meadowKinds(w); assert.ok(Math.abs(k[0] + k[1] + k[2] - 1) < 1e-9, `sum at ${w}`); for (const x of k) assert.ok(x >= -1e-9); }
  const low = meadowKinds(meadowWet(1, -0.5, 0.6, 0.6, 0.5)), high = meadowKinds(meadowWet(200, 0.3, 0.4, 0.4, 0.5));
  assert.ok(low[0] > 0.9, `the marsh at the lake is wet sod (${low})`);
  assert.ok(high[2] > 0.9, `a rise 200 m up is dry turf (${high})`);
});

test('the colours: summer green, the wet sod bluest; cured to straw with the season, paler and warmer, the wet sod last', () => {
  const sod = meadowColour(1, 0), dry = meadowColour(0, 0), dryC = meadowColour(0, 1), sodC = meadowColour(1, 1);
  assert.ok(sod[1] > sod[0] && sod[2] / sod[1] > dry[2] / dry[1], 'the wet sod a bluish green');
  assert.ok(lum(dryC) > lum(dry) && warmth(dryC) > 0.3, 'the dry turf cures to straw');
  assert.ok(lum(sodC) < lum(dryC), 'the wet sod still darker in the fall (it cures at 0.7 of the season)');
});

test('the gaps: a sharp cut near the eye, a soft ramp to their share\'s mean as the pixel grows (never a speckle from high up)', () => {
  const cut = MEADOW.gap.cut;
  assert.equal(meadowGap(cut - 0.1, 0.05), 1); assert.equal(meadowGap(cut + 0.1, 0.05), 0);
  const far = [cut - 0.1, cut, cut + 0.1].map((m) => meadowGap(m, 3));
  assert.ok(far.every((g) => g > 0.05 && g < 0.95), `soft at a 3 m pixel (${far})`);
});

test('the gusts\' bands travel downwind at their share of the wind: the pattern at a point is the pattern upwind of it a moment before', () => {
  for (const th of [0, 1.1, -2.4]) {
    const U = 7, dt = 3, d = MEADOW.band.speed * U * dt, x = [120, -340];
    const a = meadowBandUV(x, 10, U, th), b = meadowBandUV([x[0] + Math.cos(th) * d, x[1] + Math.sin(th) * d], 10 + dt, U, th);
    assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, `angle ${th}`);
  }
  const still = meadowBandUV([50, 60], 0, 0, 0), later = meadowBandUV([50, 60], 100, 0, 0);
  assert.deepEqual(still, later, 'calm air: the bands stand still');
});

test('the sheen: no lean, no change; leaning, the pale backs seen downwind and the dark stems upwind, the pressed blades paler from above', () => {
  assert.equal(meadowSheen(0, 1, 1), 1);
  assert.ok(meadowSheen(1, 1, 1) > 1 && meadowSheen(1, -1, 1) < 1, 'along the wind, from low');
  assert.ok(meadowSheen(1, 0, 0) > 1, 'from straight above: paler');
  assert.ok(meadowSheen(1, 1, 1) - meadowSheen(1, -1, 1) > meadowSheen(1, 1, 0) - meadowSheen(1, -1, 0), 'the swing grows toward the horizon');
});

test('the fade: whole near the eye, none past its far end, never rising with distance', () => {
  assert.equal(meadowFar(100), 1); assert.equal(meadowFar(MEADOW.far[1]), 0);
  let prev = 1; for (let d = 0; d <= 8000; d += 50) { const f = meadowFar(d); assert.ok(f <= prev + 1e-12); prev = f; }
});

test('the shader: an empty function off (no noise read); on, its wetness is the JS twin\'s', () => {
  const off = MEADOW_WGSL('off');
  assert.match(off, /fn meadowGround\([^)]*\) \{\}/);
  assert.doesNotMatch(off, /vnoise/);
  const on = MEADOW_WGSL('on');
  for (const [h, cav, n, q, r] of [[1, -0.5, 0.6, 0.6, 0.5], [40, 0.2, 0.3, 0.7, 0.2], [8, 0, 0.5, 0.5, 0.9]]) {
    const noise = [n, q, r]; let i = 0;
    const W = wgslScope(on, 'fn meadowGround(');
    const got = W.lets(['k', 'xz', 'wet'], { w: 1, dist: 10, p: { y: h }, cav, vnoise: () => noise[i++], saturate: (x) => Math.min(1, Math.max(0, x)) }).wet;
    assert.ok(Math.abs(got - meadowWet(h, cav, n, q, r)) < 1e-9, `wet at ${h}, ${cav}: ${got}`);
  }
});
