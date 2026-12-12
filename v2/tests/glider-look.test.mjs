// The gliders' shared look (v2/render/gliderLook.js, render/glider.js landShare, SAIL_MARK): what a gloss surface mirrors under the
// horizon (the land's share under the craft, the skyline round it), the white held under the boats' cap, the sailplane's contest letters on its fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, COAT, RIDGE, HZ_N, GLIDER_LOOK_WGSL } from '../render/gliderLook.js';
import { landShare, LAND_RING, SAIL_MARK, horizonRing, HORIZON } from '../render/glider.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { TAIL } from '../render/sailplaneMesh.js';
import { BOAT_LOOK } from '../render/boatLook.js';

test('the land under a craft: none over open water, all over land, a share on the shore by its ring of samples', () => {
  assert.equal(landShare(() => -30, 0, 0), 0);
  assert.equal(landShare(() => 40, 0, 0), 1);
  const shore = landShare((x) => x, 0, 0);   // land east of x = 0: the ring's eastern half (and not the point itself, at 0)
  assert.ok(shore > 0.3 && shore < 0.5, `the shore's share ${shore}`);
  assert.ok(LAND_RING.r >= 100, 'the ring reaches what a gloss mirrors under the craft');
});

test('never toy white: the gelcoat at or under the boats\' new cap; the lake mirrored darker than the land, both far under the white', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(LOOK.gelcoat) <= BOAT_LOOK.gelcoatMax[0] + 1e-9, `gelcoat ${lum(LOOK.gelcoat).toFixed(3)}`);
  assert.ok(lum(LOOK.lake) < lum(LOOK.land) && lum(LOOK.land) < 0.2, 'the lake under the land, both dark');
  assert.ok(lum(LOOK.anodised) < 0.4 && lum(LOOK.steel) < 0.5, 'dull metal, never chrome');
  assert.ok(lum(LOOK.podBack) >= 0.035 && LOOK.podBack[2] > 2 * LOOK.podBack[0], `the pod's back a faded blue, never black: ${lum(LOOK.podBack).toFixed(3)}`);
});

test('the contest letters sit on the fin\'s side with a margin: behind its leading edge, ahead of its trailing edge, over the boom, under the stabiliser', () => {
  const half = (SAIL_MARK.pitch + SAIL_MARK.w) / 2, y0 = SAIL_MARK.y - SAIL_MARK.h / 2, y1 = SAIL_MARK.y + SAIL_MARK.h / 2, m = 0.03;
  const at = (y) => { const t = (y - TAIL.finRoot.y) / (TAIL.finTop.y - TAIL.finRoot.y), le = TAIL.finRoot.z0 + (TAIL.finTop.z0 - TAIL.finRoot.z0) * t;
    return [le, le + TAIL.finRoot.c + (TAIL.finTop.c - TAIL.finRoot.c) * t]; };
  for (const y of [y0, y1]) { const [le, te] = at(y); assert.ok(SAIL_MARK.z - half > le + m && SAIL_MARK.z + half < te - m, `at ${y.toFixed(2)} m: ${le.toFixed(2)} … ${te.toFixed(2)}`); }
  assert.ok(y0 > TAIL.finRoot.y + m && y1 < TAIL.finTop.y - m, 'between the boom and the stabiliser');
  assert.ok(SAIL_MARK.stroke >= SAIL_MARK.h / 8, 'a bold stroke, readable on a pass');
});

test('the skyline round a craft: a hill to the east stands up on the east bearing only; open water dips under the level', () => {
  const y = 70, out = new Float32Array(HZ_N), dip = Math.atan2(-y, HORIZON.distM.at(-1));   // the lake at its farthest sample
  horizonRing(() => -20, 0, y, 0, out);
  for (const e of out) assert.ok(Math.abs(e - dip) < 1e-6 && e < 0, `open water ${e}`);
  const hill = (x, z) => (x > 500 && x < 900 && Math.abs(z) < 400 ? 330 : -20);   // 330 m high, 500 to 900 m east
  horizonRing(hill, 0, y, 0, out);
  const east = Math.atan2(330 - y, 600);   // its nearest sample on the east bearing
  assert.ok(Math.abs(out[0] - east) < 1e-6, `east ${out[0].toFixed(3)} vs ${east.toFixed(3)}`);
  for (let i = 2; i < HZ_N - 1; i++) assert.ok(Math.abs(out[i] - dip) < 1e-6, `bearing ${i}: ${out[i]}`);
});

test('a polished skin mirrors the skyline: under its line the ridge, over it the sky; the line a few pixels sharp', () => {
  const hillsAt = (ry) => { const W = wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline('); return W.lets(['ridge', 'hills'], { R: { x: 1, y: ry, z: 0 }, skylineAt: () => 0.2 }).hills; };
  assert.equal(hillsAt(0.1), 1, 'under the skyline: the ridge');
  assert.equal(hillsAt(0.3), 0, 'over it: the sky');
  assert.ok(hillsAt(0.2) > 0.4 && hillsAt(0.2) < 0.6, 'the line itself half way');
  assert.ok(RIDGE.soft <= 0.01 && RIDGE.base > 0 && RIDGE.base + RIDGE.amp < 0.06, 'a crisp line; the far ridges a degree or three over open water');
});

test('the gelcoat\'s polish: the world takes a third or more of a skin turned 70° away, a seventh head on, never chrome', () => {
  const fc = (nv) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['fc'], { n: 0, V: 0, cc: 1, dot: () => nv }).fc;
  assert.ok(fc(1) >= 0.12 && fc(Math.cos(70 * Math.PI / 180)) >= 0.4, `at 70°: ${fc(Math.cos(70 * Math.PI / 180)).toFixed(3)}`);
  assert.ok(fc(1) <= 0.16, `head on: ${fc(1)}`);   // a polished white, never a chrome's half or more
  assert.ok(COAT.f0 >= 0.04 && COAT.pow < 5, 'over the plain Schlick curve');
});
