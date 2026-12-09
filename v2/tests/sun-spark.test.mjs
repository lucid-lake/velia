// The sun's glint gathered into the facets a pixel holds (render/water-surface.js sunSparkAt, facetsPer: the JS twins of the
// shader's sunSpark and suFacetsPer), and the whitecaps' density (capDensity, the shader's capDens).
// A broad low-sun glint is 4 to 25 times the roll-off's knee on average, but a near pixel expects under one facet: rolled off as
// a mean, the whole path sat at the roll-off's ceiling (one flat white sheet). Spread over facets, a sparse path is dark cells
// with a few round sparks, its mean kept; a dense one fills evenly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, sunSparkAt, facetsPer, capDensity } from '../render/water-surface.js';
import { rollOff } from '../render/water-aa.js';

// one cell size only: fw = 2^k puts the footprint on a level's edge (the finer level's weight 1)
const FW = 0.25, SZ = FW * 2 ** SURF.spark.cell;
// k × k samples in each of n cells along a row (cells at x0 + i SZ), at time t
function cells(lamCell, n = 6000, k = 4, t = 2.3) {
  const per = lamCell / (SZ * SZ), out = [];
  for (let i = 0; i < n; i++) {
    const g = [];
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) g.push(sunSparkAt(5000 + (i + (a + 0.5) / k) * SZ, -730 + (b + 0.5) / k * SZ + 37 * SZ * Math.floor(i / 100), FW, per, t));
    out.push(g);
  }
  return out;
}

test('the facets keep the lobe\'s mean at any facet count: no change of brightness with distance', () => {
  for (const lam of [0.1, 0.3, 1, 3, 10, 40]) {
    const c = cells(lam, lam < 1 ? 20000 : 4000, 6);
    const mean = c.flat().reduce((s, v) => s + v, 0) / c.flat().length;
    assert.ok(Math.abs(mean - 1) < (lam < 1 ? 0.08 : 0.04), `${lam} facets a cell: the mean gain ${mean.toFixed(3)}, not 1`);
  }
});

test('a sparse path is sparks on dark water: most cells hold no facet, each lit one a round spot, not a filled tile', () => {
  const lam = 0.3, c = cells(lam, 6000, 8);
  // a cell shows two draws crossfaded in time, so it is dark when neither holds a facet: between e^−2λ and e^−λ of the cells
  const dark = c.filter((g) => g.every((v) => v === 0)).length / c.length;
  assert.ok(dark > Math.exp(-2 * lam) - 0.02 && dark < Math.exp(-lam) + 0.02, `dark cells ${dark.toFixed(3)} (${Math.exp(-2 * lam).toFixed(3)} to ${Math.exp(-lam).toFixed(3)})`);
  const lit = c.filter((g) => g.some((v) => v > 0));
  // the share of a lit cell over half its peak: a spot of radius r is π r² of it (0.1), a tile all of it
  const spotShare = lit.map((g) => { const pk = Math.max(...g); return g.filter((v) => v > pk / 2).length / g.length; });
  const meanShare = spotShare.reduce((s, v) => s + v, 0) / spotShare.length;
  assert.ok(meanShare < 0.25, `a lit cell's light covers ${(100 * meanShare).toFixed(0)} % of it (a tile: 100 %)`);
});

test('rolled off as facets, a bright sparse path keeps dark gaps; rolled off as a mean it is one flat sheet', () => {
  const cap = 1, m = 10 * 2 * cap;   // the lobe's mean: 10 times the roll-off's knee (a low-sun path)
  const g = cells(0.3, 4000, 4).flat();
  const shown = g.map((v) => rollOff(m * v, cap));
  const darkShare = shown.filter((v) => v < 0.2 * cap).length / shown.length;
  const flat = rollOff(m, cap);   // the old way: every pixel of the path at this value
  assert.ok(flat > 1.8 * cap, `as a mean the path sits at the ceiling (${flat.toFixed(2)} of 2)`);
  assert.ok(darkShare > 0.6, `as facets ${(100 * darkShare).toFixed(0)} % of the path stays dark water`);
  assert.ok(Math.max(...shown) > 1.8 * cap, 'and each spark still reaches the ceiling');
});

test('a dense path fills evenly: the far band', () => {
  const g = cells(40, 2000, 4).flat();
  assert.ok(Math.min(...g) > 0.95 && Math.max(...g) < 1.05, `gain ${Math.min(...g).toFixed(3)} to ${Math.max(...g).toFixed(3)}`);
});

test('the facets a square metre follow the lobe and the sun\'s solid angle', () => {
  assert.ok(Math.abs(facetsPer(10, 1, 0.25) - SURF.facets * 10 * 6.8e-5 / 1) < 1e-9);
  assert.equal(facetsPer(0, 1, 0.5), 0);
});

test('the long waves\' folds never cap by themselves: they steepen the 12 m cells\' (no 10 m slabs)', () => {
  const j0 = 0.85;
  assert.equal(capDensity(1.0, 1, 0.80, j0), 0, 'a long fold 0.05 under J0 with no 12 m fold: no foam');
  assert.ok(capDensity(0.84, 1, 0.85, j0) > capDensity(0.84, 1, 1.0, j0), 'a 12 m fold breaks deeper on a long crest');
  assert.ok(capDensity(0.84, 1, 1.1, j0) < capDensity(0.84, 1, 1.0, j0), 'and less in a long trough');
  assert.equal(capDensity(0.70, 0, 0.80, j0), 0, 'a cell whose clock holds the fold back stays clear');
  assert.equal(capDensity(0.70, 1, 1.0, j0), 1, 'a deep 12 m fold is solid foam');
});
