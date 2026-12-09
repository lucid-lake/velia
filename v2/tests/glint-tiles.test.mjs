// The moon's glitter in a sparse lobe (render/water-surface.js glitterGain, glitterAt: the JS twins of the shader's
// suGlitterGain and glitter). In a broad, sparse lobe a glitter cell (8 to 16 footprints) expects under one facet; drawn whole,
// its count made a flat patchwork of pale and dim tiles. Here, over a row of cells crossing many cell edges: the gain spreads at
// most MAX_SD from cell to cell at any facet count and keeps its mean at 1; a dense lobe keeps each cell's full count.
// The sun's glint gathers its light into facets instead (sunSpark: v2/tests/sun-spark.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, glitterAt, glitterGain } from '../render/water-surface.js';

const MAX_SD = 0.243;   // the gain's spread from cell to cell (whole sparse cells: 0.5 to 0.8, each a flat 0 or 3)
const drawn = glitterAt;

// a row along x at a footprint fw: one sample per cell of the finer level, so every sample pair crosses a cell edge
function row(fw, per, t = 3.2) {
  const sz = 2 ** Math.floor(Math.log2(fw) + 1 + SURF.cellLog);
  const g = [];
  for (let k = 0; k < 4000; k++) g.push(drawn(12000.5 + (k + 0.5) * sz, -560.25, fw, per, t));
  const mean = g.reduce((a, b) => a + b, 0) / g.length;
  return { mean, sd: Math.sqrt(g.reduce((a, b) => a + (b - mean) ** 2, 0) / g.length), sz };
}

test(`no lobe draws tiles: the glitter's spread from cell to cell stays under ${MAX_SD} and its mean at 1`, () => {
  for (const fw of [0.3, 0.77, 1.5]) {
    const sz = 2 ** Math.floor(Math.log2(fw) + 1 + SURF.cellLog);
    for (const lamCell of [0.02, 0.1, 0.3, 0.6, 1, 2, 4, 8, 20]) {   // the facets a cell of the finer level expects
      const r = row(fw, lamCell / (sz * sz));
      assert.ok(r.sd <= MAX_SD, `fw ${fw} m (cells ${r.sz} m), ${lamCell} facets a cell: the glint spreads ${r.sd.toFixed(3)} from cell to cell`);
      assert.ok(Math.abs(r.mean - 1) < 0.01, `fw ${fw} m, ${lamCell} facets a cell: the glint's mean ${r.mean.toFixed(3)}, not 1`);
    }
  }
});

test('a dense lobe keeps each cell\'s full count', () => {
  for (const lam of [SURF.glitterFull, 9, 30]) for (const n of [0, 1, 3, 7, 20]) {
    assert.ok(Math.abs(glitterGain(n, lam) - Math.min(n / lam, SURF.mMax)) < 1e-12, `${n} facets of ${lam}`);
  }
  const fw = 0.77, sz = 2 ** Math.floor(Math.log2(fw) + 1 + SURF.cellLog);
  const r = row(fw, 8 / (sz * sz));
  assert.ok(r.sd > 0.03, `the dense path still twinkles cell by cell (${r.sd.toFixed(3)})`);
});

test('a cell\'s gain moves smoothly with its mean: no switch at glitterFull', () => {
  for (const n of [0, 1, 2]) {
    const e = 1e-6, a = glitterGain(n, SURF.glitterFull - e), b = glitterGain(n, SURF.glitterFull + e);
    assert.ok(Math.abs(a - b) < 1e-4, `${n} facets: ${a} vs ${b}`);
  }
  assert.equal(glitterGain(0, 0), 1, 'no lobe, no glitter: the glint as it is');
});
