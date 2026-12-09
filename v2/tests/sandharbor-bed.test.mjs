// Sand Harbor's lake bed (terrain/sandharbor, tools/terrain/build_tahoe.py --region sandharbor): where the 1998 multibeam survey has
// soundings its depth wins, and next to them the shallower fill (the 1:40 shelf, the aerial's sand flats) takes the survey's depth and
// fades back to its own over tens of metres (survey_wins). On the shipped desktop grid, read at its texel centres: between 2 and 22 m
// of water no two neighbouring texels differ by more than MAX_STEP (the survey's own slopes at those depths; the shelf met the survey
// with up to 8.9 m in one texel); the old step's line now follows the survey's depths; the beach, the coves and Sand Point's shallows
// keep their depth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regionDepth } from '../../tools/birthplace-check.mjs';
import { regionLevels } from '../terrain/region.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const MAX_STEP = 3.2;     // m between neighbouring 4 m texels, 2-22 m deep (the survey's own steepest there: 2.55 m)
const level = regionLevels(CURRENT_WATERS).find((l) => l.dir === 'sandharbor');
const L = JSON.parse(readFileSync(new URL(`../../terrain/${level.dir}/${level.full}`, import.meta.url), 'utf8')).levels[0];
const D = await regionDepth(level);
const EASE = 250;         // m inside the box: its edge eases into the lake-wide bed

test(`Sand Harbor's bed: no step over ${MAX_STEP} m between neighbouring texels from 2 to 22 m of water`, () => {
  const i0 = Math.ceil(EASE / L.step), i1 = L.w - i0, j0 = Math.ceil(EASE / L.step), j1 = L.h - j0;
  const d = (i, j) => D.depthAt(L.x0 + i * L.step, L.z0 + j * L.step);
  let worst = { step: 0 }, pairs = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const a = d(i, j);
      for (const [b, x, z] of [[d(i + 1, j), i + 1, j], [d(i, j + 1), i, j + 1]]) {
        if (Math.min(a, b) <= 2 || Math.max(a, b) >= 22) continue;
        pairs++;
        const s = Math.abs(a - b);
        if (s > worst.step) worst = { step: s, x: L.x0 + x * L.step, z: L.z0 + z * L.step, a: +a.toFixed(1), b: +b.toFixed(1) };
      }
    }
  }
  console.log(`# ${pairs} pairs; the largest step ${worst.step.toFixed(2)} m at (${worst.x}, ${worst.z}): ${worst.a} to ${worst.b} m`);
  assert.ok(pairs > 50000, `the sweep covers the coast's water (${pairs} pairs)`);
  assert.ok(worst.step <= MAX_STEP, `the bed steps ${worst.step.toFixed(2)} m in one texel at (${worst.x}, ${worst.z}): ${worst.a} to ${worst.b} m`);
});

test('the survey wins along the old step: the fill beside its edge takes its depth, the shallows keep theirs', () => {
  // the old step off the boulder coves: the survey 18.9 m, the shelf beside it 10-11 m; now within 3 m of the survey's depth
  for (const [x, z, surveyed] of [[14686, -26110, 18.9], [14714, -26070, 17.8], [14626, -26154, 19.0]]) {
    const beside = D.depthAt(x, z - 4), here = D.depthAt(x, z);
    assert.ok(Math.abs(here - surveyed) < 0.3, `(${x}, ${z}) keeps the survey's ${surveyed} m (${here.toFixed(2)})`);
    assert.ok(Math.abs(beside - here) <= MAX_STEP, `(${x}, ${z - 4}) beside it: ${beside.toFixed(2)} m against ${here.toFixed(2)}`);
  }
  // the main beach's sand flats, the coves and Sand Point's shallows (surveyed): shallow as before
  for (const [x, z, lo, hi, what] of [[14500, -26900, 1.0, 3.0, 'the main beach'], [14600, -27500, 2.5, 5.0, 'the coves'],
    [14330, -27150, 8.0, 9.0, "Sand Point's shelf (surveyed)"], [14400, -27200, 5.7, 6.7, "the point's south side (surveyed)"]]) {
    const v = D.depthAt(x, z);
    assert.ok(v >= lo && v <= hi, `${what} (${x}, ${z}): ${v.toFixed(2)} m, expected ${lo}-${hi} m`);
  }
});
