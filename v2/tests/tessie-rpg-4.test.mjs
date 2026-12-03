// The Tail Surge engine (v2/sim/tessieSurge.js): skills v2's Pounce slap reuses its swell and its knock rule (the pressed Tail Surge
// retired; Pounce's own tests: v2/tests/tessie-pounce.test.mjs). The ring wave heels the boats away from her by distance and rank; one
// boat within the knock radius already heeled past 12° goes over, never in Light wind; the kayakers within 20 m are splashed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURGE, SURGE_RANKS, surgeHeel, surgeResolve, lightWind } from '../sim/tessieSurge.js';

const KN = 0.514444;

test('the engine\'s table (Pounce\'s slap reuses its swell; v2/tests/tessie-pounce.test.mjs): ring 40/48/56/64 m, knock radius 12/14/16/18 m, heel 35/38/41/45°', () => {
  assert.deepEqual(SURGE_RANKS.slice(1).map((r) => [r.ringM, r.knockM, r.heelDeg, r.everyS]), [[40, 12, 35, 30], [48, 14, 38, 30], [56, 16, 41, 30], [64, 18, 45, 30]]);
});

test('the pure rules: heel by distance, the one-boat knock rule, Light wind, the kayaks within 20 m, the side away from her', () => {
  const r1 = SURGE_RANKS[1], r4 = SURGE_RANKS[4];
  assert.equal(surgeHeel(5, r1), 35); assert.equal(surgeHeel(12, r1), 35, 'the full angle inside the knock radius');
  assert.ok(Math.abs(surgeHeel(40, r1) - 35 * SURGE.edgeK) < 1e-9, 'the ring\'s edge: edgeK of it');
  assert.ok(surgeHeel(26, r1) < 35 && surgeHeel(26, r1) > surgeHeel(40, r1), 'falling with distance');
  assert.equal(surgeHeel(41, r1), 0, 'none outside the ring');
  assert.equal(surgeHeel(60, r4), 45 * (1 - (1 - SURGE.edgeK) * (60 - 18) / (64 - 18)), 'rank 4 reaches 64 m');
  const her = { x: 0, z: 0 }, strong = 11, light = 2.8;
  // two boats heeled past 12° inside the knock radius: the nearer goes over, the other heels; one at 10° 9 m off (outside the 7.2 m
  // point-blank radius) heels; one at 25° outside it heels
  const list = [
    { id: 'a', kind: 'sail', x: 10, z: 0, heading: 0, heelDeg: -24, twsMs: strong },
    { id: 'b', kind: 'sail', x: 0, z: 8, heading: 0, heelDeg: 22, twsMs: strong },
    { id: 'c', kind: 'sail', x: -9, z: 0, heading: 0, heelDeg: 10, twsMs: strong },
    { id: 'd', kind: 'sail', x: 0, z: -20, heading: 0, heelDeg: 25, twsMs: strong },
    { id: 'g', kind: 'glass', x: 0, z: 30, heading: 0 },
    { id: 'p', kind: 'power', x: 15, z: 15, heading: 0 },
    { id: 'k1', kind: 'kayak', x: 15, z: 5 }, { id: 'k2', kind: 'kayak', x: 21, z: 0 }, { id: 's', kind: 'sup', x: 3, z: 3 },
  ];
  const p = surgeResolve(her, list, r1);
  assert.equal(p.knock?.id, 'b', 'one boat goes over: the nearest heeled past 12° within 12 m');
  assert.equal(p.knock.side, 1, 'over the way she already leans (starboard down)');
  assert.deepEqual(p.heels.map((h) => h.id), ['c', 'a', 'd', 'g'], 'the rest inside the ring heel, nearest first (the powerboat is no ring-wave hull)');
  assert.deepEqual(p.kayaks, ['k1'], 'the kayak 15.8 m off is splashed; 21 m is out; a paddleboard is no kayak');
  assert.equal(p.heels.find((h) => h.id === 'a').side, 1, 'she lies on its port side (west of a north-facing boat): it heels to starboard, away from her');
  assert.equal(p.heels.find((h) => h.id === 'c').side, -1, 'she lies on its starboard side: it heels to port');
  assert.ok(p.heels.every((h, i, a) => i === 0 || h.atS >= a[i - 1].atS) && Math.abs(p.heels.find((h) => h.id === 'g').atS - 30 / (40 / SURGE.waveS)) < 1e-9, 'the wave reaches each by its distance');
  assert.deepEqual(p.seen.sort(), ['a', 'b', 'c', 'd', 'g', 'p'], 'the slap reveals her to every boat inside the ring');
  // Light wind: the same boats, nothing goes over
  const pl = surgeResolve(her, list.map((b) => ({ ...b, twsMs: b.twsMs != null ? light : undefined })), r1);
  assert.equal(pl.knock, null, 'Light wind: nothing goes over'); assert.equal(pl.light, true);
  assert.equal(pl.heels.length, 5, 'all of them only heel (the four sailboats and the glass boat)');
  assert.ok(lightWind(7 * KN) && !lightWind(8 * KN));
});

test('point-blank: an upright boat within 0.6 of the knock radius of her body goes over (never in Light wind); farther it only heels and says why', () => {
  const r1 = SURGE_RANKS[1], r4 = SURGE_RANKS[4], her = { x: 0, z: 0 }, strong = 7.7, light = 2.8;
  const up = (x, tws = strong) => [{ id: 'u', kind: 'sail', x, z: 0, heading: 0, heelDeg: 2, twsMs: tws }];
  assert.equal(SURGE.closeK, 0.6);
  assert.equal(surgeResolve(her, up(7), r1).knock?.id, 'u', 'upright at 7 m (inside 7.2 m): over');
  const far = surgeResolve(her, up(9), r1);
  assert.equal(far.knock, null, 'upright at 9 m: it only heels'); assert.equal(far.upright, true, 'the reason: too upright, not close enough');
  assert.equal(surgeResolve(her, up(10), r4).knock?.id, 'u', 'rank 4 reaches 10.8 m point-blank');
  const lt = surgeResolve(her, up(5, light), r1);
  assert.equal(lt.knock, null, 'Light wind: never over'); assert.equal(lt.light, true); assert.equal(lt.upright, false);
  // the knock radius counts from her body: a boat 14.5 m from the ring's centre but 5 m past her nose goes over
  const nose = { x: 0, z: -9.5 }, b = [{ id: 'n', kind: 'sail', x: 0, z: -14.5, heading: 0, heelDeg: 1, twsMs: strong }];
  assert.equal(surgeResolve(her, b, r1).knock, null, 'from the centre alone: 14.5 m, out of reach');
  assert.equal(surgeResolve(her, b, r1, { bodyD: (o) => Math.hypot(o.x - nose.x, o.z - nose.z) }).knock?.id, 'n', 'from her body: 5 m past her nose: over');
  // a knocked boat clears the reason
  assert.equal(surgeResolve(her, [...up(9), { id: 'k', kind: 'sail', x: 0, z: 6, heading: 0, heelDeg: 1, twsMs: strong }], r1).upright, false);
});
