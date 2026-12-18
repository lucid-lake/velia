// The crowns a wing meets (v2/sim/glider/canopyTop.js), from the forest's own records: over a real lidar stand round Emerald Bay the
// top at a stem is that tree's drawn top (its height less the card's sink), a crown's rim is lower than its stem, the gaps between
// crowns and the water are the ground, the shrubs, snags and invalid slots stand no crown; past the indexed trees the cover's forest
// stands its share of 16 m tall (the far canopy's fallback); and the lidar's 8 m canopy grid misses the crowns under it by over 3 m for most trees,
// the reason the crowns come from the records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve as rp, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanopyTop, crownAt, CANOPY_TOP } from '../sim/glider/canopyTop.js';
import { decodeForest, packBits, unpackBits, LAYERS } from '../forest/format.js';
import { gridOf, splatTree, resolve, unpackWord, CANOPY } from '../forest/canopy.js';

const ROOT = rp(dirname(fileURLToPath(import.meta.url)), '..', '..');
const F = decodeForest(gunzipSync(readFileSync(rp(ROOT, 'v2/forest/data/trees.vft'))));
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const flatCover = (forest = 0) => ({ coverOf: (x, z, o) => Object.assign(o, { urban: 0, forest, rock: 0, known: true }) });
const drawnTop = (h) => h - (CANOPY_TOP.sink[0] + CANOPY_TOP.sink[1] * h);

// the lidar's records in a 1,280 m box on the bay's west slope, each grounded at 100 m (the place pass's y)
const BOX = { x0: -1500, z0: -600, x1: -220, z1: 680 };
function standRecords() {
  const f = new Float32Array(F.inst.buffer), keep = [];
  for (let q = 0; q < F.n; q++) if (f[4 * q] >= BOX.x0 && f[4 * q] < BOX.x1 && f[4 * q + 1] >= BOX.z0 && f[4 * q + 1] < BOX.z1) keep.push(q);
  const out = new Uint32Array(keep.length * 4), of = new Float32Array(out.buffer);
  keep.forEach((q, k) => { of[4 * k] = f[4 * q]; of[4 * k + 1] = f[4 * q + 1]; of[4 * k + 2] = 100; out[4 * k + 3] = F.inst[4 * q + 3]; });
  return out;
}

test('over a real lidar stand: the top at each stem is its tallest drawn crown there, never under that tree\'s own top', () => {
  const recs = standRecords(), of = new Float32Array(recs.buffer), top = createCanopyTop({ height: () => 100, cover: flatCover() });
  top.setTrees(recs);
  assert.ok(top.trees > 1000, `${top.trees} trees`);
  let own = 0, n = 0;
  for (let q = 0; q < recs.length / 4; q++) {
    const b = unpackBits(recs[4 * q + 3]);
    if (b.layer === LAYERS.snag || b.h < 10) continue;
    const x = of[4 * q], z = of[4 * q + 1], t = top.at(x, z);
    assert.ok(t >= 100 + drawnTop(b.h) - 1e-6, `at a stem: ${t} under its tree's ${100 + drawnTop(b.h)}`);
    n++; if (t - (100 + drawnTop(b.h)) < 0.5) own++;
  }
  assert.ok(own / n > 0.8, `${own} of ${n} stems: the top is the tree's own within 0.5 m`);
});

test('the wing\'s crowns are the drawn forest\'s: the same crown radius, its cap and the far canopy\'s top', () => {
  assert.equal(CANOPY_TOP.crownK, CANOPY.crownK); assert.equal(CANOPY_TOP.rMax, CANOPY.rMax); assert.equal(CANOPY_TOP.fallbackM, CANOPY.fallbackTop);
});

test('a crown: its top at the stem, CONE of it at the rim, none past it; shrubs, snags and invalid slots stand none', () => {
  near(crownAt(10, 20, 3, 0), 10 + drawnTop(20), 1e-9, 'the stem');
  const R = CANOPY_TOP.crownK * 3;
  near(crownAt(10, 20, 3, R - 1e-6), 10 + drawnTop(20) * CANOPY_TOP.cone, 1e-4, 'the rim');
  assert.equal(crownAt(10, 20, 3, R + 0.01), -Infinity);
  const one = (bits) => { const u = new Uint32Array(4), f = new Float32Array(u.buffer); f[0] = 50; f[1] = 50; f[2] = 0; u[3] = bits; return u; };
  for (const [bits, what] of [[packBits(20, 3, LAYERS.shrub, true), 'a shrub'], [packBits(20, 3, LAYERS.snag, false), 'a snag'], [packBits(20, 3, 0, false) & ~(1 << 23), 'an invalid slot']]) {
    const t = createCanopyTop({ height: () => 0, cover: flatCover() }); t.setTrees(one(bits >>> 0));
    assert.equal(t.trees, 0, what); assert.equal(t.crown(50, 50), -Infinity, what);
  }
  const t = createCanopyTop({ height: () => 0, cover: flatCover() }); t.setTrees(one(packBits(20, 3, 0, false)));
  near(t.at(50, 50), drawnTop(20), 1e-4, 'a pine'); assert.equal(t.at(50 + R + 1, 50), 0, 'past its rim: the ground');
});

test('the gaps and the water are the ground (the lake\'s surface); past the indexed trees the forest\'s cover stands 16 m', () => {
  const u = new Uint32Array(8), f = new Float32Array(u.buffer);
  f.set([0, 0, 5], 0); u[3] = packBits(25, 3, 0, false); f.set([100, 0, 5], 4); u[7] = packBits(25, 3, 0, false);
  const height = (x) => (x > 40 && x < 60 ? -3 : 5);   // a pond between two pines
  const t = createCanopyTop({ height, cover: flatCover(0.8) }); t.setTrees(u);
  assert.equal(t.at(30, 0), 5, 'between the crowns: the ground'); assert.equal(t.at(50, 0), 0, 'the pond: its surface');
  near(t.at(5000, 0), 5 + CANOPY_TOP.fallbackM * 0.8, 1e-9, 'far past them: the forest\'s fallback');
  const bare = createCanopyTop({ height: () => 5, cover: flatCover(0.4) });
  assert.equal(bare.at(0, 0), 5, 'under half forest: no fallback crown');
  near(createCanopyTop({ height: () => 5, cover: flatCover(0.6) }).at(0, 0), 5 + 16 * 0.6, 1e-9, 'nothing indexed yet: the fallback');
});

test('the lidar\'s 8 m canopy grid misses most trees\' tops by over 3 m (why the crowns come from the records)', () => {
  const G0 = gridOf('desktop'), n = 160, i0 = Math.floor((BOX.x0 - G0.x0) / 8), j0 = Math.floor((BOX.z0 - G0.z0) / 8);
  const G = { ...G0, x0: G0.x0 + i0 * 8, z0: G0.z0 + j0 * 8, nx: n, nz: n }, c = new Uint32Array(n * n), t = new Uint32Array(n * n);
  const recs = standRecords(), of = new Float32Array(recs.buffer), trees = [];
  for (let q = 0; q < recs.length / 4; q++) { const b = unpackBits(recs[4 * q + 3]); if (b.layer !== LAYERS.snag) trees.push({ x: of[4 * q], z: of[4 * q + 1], h: b.h, r: b.r }); }
  for (const tr of trees) splatTree(G, c, t, tr.x, tr.z, tr.h, tr.r);
  const words = resolve(G, c, t);
  let within = 0, m = 0;
  for (const tr of trees) {
    const i = Math.floor((tr.x - G.x0) / 8), j = Math.floor((tr.z - G.z0) / 8);
    if (i < 2 || j < 2 || i >= n - 2 || j >= n - 2) continue;
    const w = unpackWord(words[j * n + i]);
    if (w.cover < 0.35) continue;
    m++; if (Math.abs(w.top - tr.h) <= 3) within++;
  }
  assert.ok(m > 2000 && within / m < 0.5, `${within} of ${m} trees within 3 m of the grid's top`);
});

test('a crown spills across its cell\'s edge: the point beside it in the next cell meets it (each of the 3 × 3 cells round the point is read)', () => {
  const C = CANOPY_TOP.cellM;
  for (const axis of [0, 1]) {   // along x, then along z
    const recs = new Uint32Array(12), f = new Float32Array(recs.buffer);
    const put = (k, d, h, r) => { f[4 * k + axis] = d; f[4 * k + 1 - axis] = 0; f[4 * k + 2] = 0; recs[4 * k + 3] = packBits(h, r, 0, false); };
    put(0, 0, 10, 2); put(1, C - 0.5, 30, 6); put(2, 3 * C, 10, 2);   // the tall tree half a metre short of the first cell's edge
    const top = createCanopyTop({ height: () => 0, cover: flatCover() });
    top.setTrees(recs);
    for (const d of [C + 1, C + 4]) near(axis ? top.at(0, d) : top.at(d, 0), crownAt(0, 30, 6, d - (C - 0.5)), 1e-3, `axis ${axis}: ${(d - C).toFixed(0)} m into the next cell`);
  }
});

test('indexed crown bounds preserve the exact rim across cells, including minimum and capped radii', () => {
  const top = createCanopyTop({ height: () => 0, cover: flatCover() });
  for (const r of [0.1, 3, 14]) {
    const u = new Uint32Array(4);
    u[3] = packBits(20, r, 0, false);
    top.setTrees(u);
    const R = Math.min(CANOPY_TOP.rMax, Math.max(0.5, CANOPY_TOP.crownK * r));
    for (const d of [R - 1e-8, R, R + 1e-8]) {
      for (const [x, z] of [[-d, 0], [0, d], [0.6 * d, -0.8 * d], [d, d]]) {
        assert.equal(top.crown(x, z), crownAt(0, 20, r, Math.hypot(x, z)));
      }
    }
  }
});

test('fallback samples the terrain once, retaining the land and water distinction at lake level', () => {
  let reads = 0;
  const top = createCanopyTop({ height: (x) => { reads++; return x; }, cover: flatCover(1) });
  assert.equal(top.at(-1, 0), 0);
  assert.equal(top.at(0, 0), CANOPY_TOP.fallbackM);
  assert.equal(reads, 2);
});
