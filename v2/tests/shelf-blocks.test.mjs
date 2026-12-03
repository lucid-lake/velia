// The granite blocks of Fannette's shelf (v2/render/shelfBlocks.js): the zone holds the island and its shelf and nothing of the
// mainland; a block is a convex body inside the unit ball (so a 3D stone's top keeps its clearance), cut all round into flat
// faces; the paint, the scatter and the draws carry the same text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHELF, BLOCK_PLANES, blockPlanes, blockCut, blockRand, shelfZone, SHELF_ZONE_WGSL, SHELF_KEEP_WGSL, BLOCK_WGSL, SHELF_ROCK_WGSL, SHELF_PAINT_WGSL } from '../render/shelfBlocks.js';
import { bedWgsl, BED_CELL_WGSL } from '../render/bed.js';
import { scatterWgsl, ROCK_BED_WGSL, ROCK_DRAW_WGSL, SCATTER_WGSL } from '../render/rocks.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { ground } from './helpers/ground.mjs';

test('the zone: Fannette Island and its shelf inside, the mainland and its shoals outside, the edge over water', async () => {
  const S = await ground('full'), [cx, cz, R] = SHELF.zone;
  let land = 0, shelf = 0;
  for (let z = cz - R; z <= cz + R; z += 4) for (let x = cx - R; x <= cx + R; x += 4) {
    if (!shelfZone(x, z)) continue;
    const h = S.height(x, z); if (h > 0) land++; else if (h > -6) shelf++;
  }
  assert.ok(land * 16 > 6000 && land * 16 < 16000, `the island's ground is inside (${land * 16} m2)`);
  assert.ok(shelf * 16 > 12000, `and its shallow shelf (${shelf * 16} m2 under 6 m of water)`);
  // the island's whole shore band lies well inside: no land within 25 m of the edge
  let edgeLand = 0, edgeShallow = 0, n = 0;
  for (let a = 0; a < 360; a += 0.5) for (const r of [R - 25, R - 12, R, R + 12]) {
    const h = S.height(cx + r * Math.cos(a * Math.PI / 180), cz + r * Math.sin(a * Math.PI / 180)); n++;
    if (h > 0) edgeLand++; if (h > -4) edgeShallow++;
  }
  assert.equal(edgeLand, 0, 'no land at the edge');
  assert.ok(edgeShallow / n < 0.02, `the edge runs through deeper water, where few stones lie (${(100 * edgeShallow / n).toFixed(1)} % under 4 m)`);
  assert.equal(shelfZone(1200, -1050), 0, 'the Sail start is outside'); assert.equal(shelfZone(-450, 255), 0, 'Vikingsholm beach is outside');
});

test('a block: eleven planes with unit normals that look up, inside the ball; the same seed, the same block', () => {
  for (const seed of [0, 1, 77, 255, 65535, 16777215]) {
    const pl = blockPlanes(seed);
    assert.equal(pl.length, BLOCK_PLANES);
    for (const [nx, ny, nz, d] of pl) {
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-9, 'unit normal');
      assert.ok(ny > 0, 'no plane cuts from below (the bed holds the block)');
      assert.ok(d > 0.3 && d < 1, `the plane cuts the ball (${d})`);
    }
    assert.deepEqual(blockPlanes(seed), pl, 'deterministic');
  }
  for (let i = 0; i < 200; i++) { const r = blockRand(i * 7919, i); assert.ok(r >= 0 && r < 1); }
});

test('the cut: never past the ball (the clearance), flat faces all round, a top that is a face', () => {
  let uncut = 0, n = 0, minFaces = 99;
  for (let seed = 0; seed < 256; seed++) {
    const pl = blockPlanes(seed), faces = new Set();
    for (let i = 0; i < 600; i++) {
      const y = (i + 0.5) / 600, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [Math.cos(a) * r, y, Math.sin(a) * r];
      const c = blockCut(d, pl); n++;
      assert.ok(c.rho > 0.2 && c.rho <= 1, `the block's radius stays in the ball (${c.rho})`);
      if (c.rho >= 1) uncut++; else faces.add(c.n.join());
    }
    minFaces = Math.min(minFaces, faces.size);
    const top = blockCut([0, 1, 0], pl);
    assert.ok(top.rho < 0.95 && top.n[1] > 0.5, 'straight up meets a face, not the ball');
  }
  assert.ok(uncut / n < 0.02, `under 2 % of a block is left round (${(100 * uncut / n).toFixed(2)} %)`);
  assert.ok(minFaces >= 5, `every block shows at least five faces (${minFaces})`);
});

test('the WGSL: the paint, the scatter and the 3D draw carry the same zone and block text; a phone\'s scatter has none; the lint passes', () => {
  const paint = bedWgsl({ big: true }), scat = scatterWgsl({ bed: true }), draw = ROCK_BED_WGSL('struct Frame { x: f32 }');
  for (const t of [paint, scat]) assert.ok(t.includes(BED_CELL_WGSL) && t.includes(SHELF_ZONE_WGSL) && t.includes(SHELF_KEEP_WGSL), 'the cell\'s stone, its zone and its share');
  assert.ok(paint.includes(BLOCK_WGSL) && paint.includes(SHELF_PAINT_WGSL) && draw.includes(BLOCK_WGSL) && draw.includes(SHELF_ROCK_WGSL), 'the block\'s planes in the paint and the draw');
  assert.ok(ROCK_DRAW_WGSL('struct Frame { x: f32 }').includes(SHELF_ZONE_WGSL), 'the shore rocks know the zone');
  assert.ok(!SCATTER_WGSL.includes('shelfKeep'), 'no bed stones, no shelf text');
  for (const [name, t] of [['zone', SHELF_ZONE_WGSL], ['keep', SHELF_KEEP_WGSL], ['block', BLOCK_WGSL], ['rock', SHELF_ROCK_WGSL], ['paint', SHELF_PAINT_WGSL]]) assert.deepEqual(lintWgsl(t, name), [], `${name} passes the Safari lint`);
});
