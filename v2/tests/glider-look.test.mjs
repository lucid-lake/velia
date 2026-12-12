// The gliders' shared look (v2/render/gliderLook.js, render/glider.js landShare, SAIL_MARK): what a gloss surface mirrors under the
// horizon (the land's share under the craft), the white held under the boats' cap, the sailplane's contest letters on its fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK } from '../render/gliderLook.js';
import { landShare, LAND_RING, SAIL_MARK } from '../render/glider.js';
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
});

test('the contest letters sit on the fin\'s side with a margin: behind its leading edge, ahead of its trailing edge, over the boom, under the stabiliser', () => {
  const half = (SAIL_MARK.pitch + SAIL_MARK.w) / 2, y0 = SAIL_MARK.y - SAIL_MARK.h / 2, y1 = SAIL_MARK.y + SAIL_MARK.h / 2, m = 0.03;
  const at = (y) => { const t = (y - TAIL.finRoot.y) / (TAIL.finTop.y - TAIL.finRoot.y), le = TAIL.finRoot.z0 + (TAIL.finTop.z0 - TAIL.finRoot.z0) * t;
    return [le, le + TAIL.finRoot.c + (TAIL.finTop.c - TAIL.finRoot.c) * t]; };
  for (const y of [y0, y1]) { const [le, te] = at(y); assert.ok(SAIL_MARK.z - half > le + m && SAIL_MARK.z + half < te - m, `at ${y.toFixed(2)} m: ${le.toFixed(2)} … ${te.toFixed(2)}`); }
  assert.ok(y0 > TAIL.finRoot.y + m && y1 < TAIL.finTop.y - m, 'between the boom and the stabiliser');
  assert.ok(SAIL_MARK.stroke >= SAIL_MARK.h / 8, 'a bold stroke, readable on a pass');
});
