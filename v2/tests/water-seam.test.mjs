// The swell over the bed (v2/sim/seaField.js swellDepth, gainsOver; render/water.js seaFeel draws the same). The swell feels the
// bed over a disc, so a step in the bed never draws a hard seam in the waves. Sand Harbor's bed has no step at its survey's edge
// (tools/terrain/build_tahoe.py survey_wins; v2/tests/sandharbor-bed.test.mjs), so on the drawn level's own grids (the desktop
// set the page loads for the start), across the whole coast of the region, the swell's gain moves by at most MAX_STEP a metre
// read at one point or over the disc; the chop keeps the point's depth (its waves are a few metres long); the swell still dies
// on the beach and stands over the deep; across a vertical wall the disc still eases the swell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSeaField, swellDepth, SWELL_FEEL } from '../sim/seaField.js';
import { DAMP } from '../sim/surface.js';
import { regionDepth } from '../../tools/birthplace-check.mjs';
import { regionLevels } from '../terrain/region.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const MAX_STEP = 0.08;   // the swell's gain a metre
const level = regionLevels(CURRENT_WATERS).find((l) => l.dir === 'sandharbor');
const box = JSON.parse(readFileSync(new URL(`../../terrain/${level.dir}/${level.full}`, import.meta.url), 'utf8')).box;
const D = await regionDepth(level);
const depthAt = (x, z) => D.depthAt(x, z);
const field = createSeaField({ heightAt: (x, z) => -depthAt(x, z) });   // no map, no reference: the gains are the depth's damping alone
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the coast's rows, 1 m apart along x, 40 m apart in z, 250 m inside the region's box (its edge eases into the lake's grid)
function sweep(fn) {
  let worst = { step: 0 };
  for (let z = box.z0 + 250; z <= box.z1 - 250; z += 40) {
    let prev = null;
    for (let x = box.x0 + 250; x <= box.x1 - 250; x += 1) {
      const d = depthAt(x, z);
      if (d < DAMP.chop[0] || d > SWELL_FEEL.skipM) { prev = null; continue; }
      const g = fn(x, z, d);
      if (prev != null && Math.abs(g - prev) > worst.step) worst = { step: Math.abs(g - prev), x, z, d: +d.toFixed(1) };
      prev = g;
    }
  }
  return worst;
}

test(`Sand Harbor's coast: the swell's gain moves at most ${MAX_STEP} a metre, at one point and over the disc`, () => {
  const g = [0, 0, 0, 0];
  const point = sweep((x, z, d) => smooth(DAMP.swell[0], DAMP.swell[1], d));
  const drawn = sweep((x, z) => field.gainsOver(depthAt, x, z, g)[0]);
  console.log(`# one point's depth: ${point.step.toFixed(3)} a metre at (${point.x}, ${point.z}), ${point.d} m; the bed it feels: ${drawn.step.toFixed(3)} at (${drawn.x}, ${drawn.z}), ${drawn.d} m`);
  assert.ok(point.step <= MAX_STEP, `one point's depth moves the swell's gain ${point.step.toFixed(3)} in 1 m at (${point.x}, ${point.z}), ${point.d} m: a step in the bed`);
  assert.ok(drawn.step <= MAX_STEP, `the swell's gain jumps ${drawn.step.toFixed(3)} in 1 m at (${drawn.x}, ${drawn.z}), ${drawn.d} m of water`);
});

test('the chop keeps the point\'s depth; the swell dies on the beach and stands over the deep', () => {
  const g = [0, 0, 0, 0];
  for (const [x, z] of [[14500, -27450], [14745, -26000], [14200, -27100]]) {
    const d = depthAt(x, z);
    field.gainsOver(depthAt, x, z, g);
    const ch = smooth(DAMP.chop[0], DAMP.chop[1], d);
    assert.ok(Math.abs(g[1] - ch) < 1e-9 && Math.abs(g[2] - ch) < 1e-9 && Math.abs(g[3] - ch) < 1e-9, `(${x}, ${z}) ${d.toFixed(1)} m: the chop ${g[1]} is the point's ${ch}`);
    const sD = swellDepth(depthAt, x, z, d);
    assert.ok(sD >= DAMP.swell[0] && sD <= DAMP.swell[1], `the felt depth stays in the damping's band: ${sD}`);
  }
  const flat = () => 50, beach = () => -1, field2 = createSeaField({ heightAt: () => -50 });
  assert.equal(field2.gainsOver(flat, 0, 0, g)[0], 1, 'over 50 m everywhere: the full swell');
  assert.equal(field2.gainsOver(beach, 0, 0, g)[0], 0, 'on the sand: none');
  // a vertical wall 14 m deep beside a 2 m shelf: the swell eases across it over the disc, never in one step
  const wall = (x) => (x < 0 ? 2 : 14), gs = [];
  for (let x = -SWELL_FEEL.r - 2; x <= SWELL_FEEL.r + 2; x += 1) gs.push(field2.gainsOver(wall, x, 0, g)[0]);
  assert.ok(gs[0] < 0.01 && gs.at(-1) > 0.99, `the shelf's end and the deep's: ${gs[0].toFixed(3)}, ${gs.at(-1).toFixed(3)}`);
  const big = Math.max(...gs.slice(1).map((v, i) => Math.abs(v - gs[i])));
  assert.ok(big <= 0.25, `across a wall the largest metre's move is one tap's share, ${big.toFixed(3)}`);
});
