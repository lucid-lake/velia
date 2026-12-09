// The sun's glint gathered into the facets a pixel holds (render/water-surface.js sunSparkAt, facetsPer: the JS twins of the
// shader's sunSpark and suFacetsPer), and the whitecaps' density (capDensity, the shader's capDens).
// A broad low-sun glint is 4 to 25 times the roll-off's knee on average, but a near pixel expects under one facet: rolled off as
// a mean, the whole path sat at the roll-off's ceiling (one flat white sheet). Spread over facets, a sparse path is dark cells
// with a few round sparks, its mean kept; a dense one fills evenly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, sunSparkAt, facetsPer, capDensity, sparkWave, litMean } from '../render/water-surface.js';
import { rollOff } from '../render/water-aa.js';

// one cell size only: fw = 2^k puts the footprint on a level's edge (the finer level's weight 1); a grazing look up +z
const FW = 0.25, SZ = FW * 2 ** SURF.spark.cell, VD = [0, 1], GZ = 0.6;
const at = (x, z, per, t = 2.3) => sunSparkAt(x, z, FW, per, t, VD, GZ);
// the mean gain over an n × n raster of step 0.37 cell at a few times
function meanGain(lam, n) {
  const per = lam / (SZ * SZ); let s = 0, c = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { s += at(5000 + i * 0.37 * SZ, -730 + j * 0.41 * SZ, per, 2.3 + 1.7 * (i % 5)); c++; }
  return s / c;
}
// the sparks of a sampled field (lam facets a cell): pieces over half the mean gain, each its centroid (m) and its light
function sparks(lam, n = 400, t = 3.1) {
  const per = lam / (SZ * SZ), step = FW / 2, f = new Float32Array(n * n), seen = new Uint8Array(n * n), out = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f[j * n + i] = at(4200 + i * step, -900 + j * step, per, t);
  for (let k = 0; k < n * n; k++) {
    if (f[k] <= 0.5 || seen[k]) continue;
    const st = [k]; seen[k] = 1; let sx = 0, sz = 0, sw = 0;
    while (st.length) {
      const c = st.pop(), x = c % n, z = (c / n) | 0; sx += x * f[c]; sz += z * f[c]; sw += f[c];
      for (const d of [c - n, c + n, x > 0 ? c - 1 : -1, x < n - 1 ? c + 1 : -1]) if (d >= 0 && d < n * n && !seen[d] && f[d] > 0.5) { seen[d] = 1; st.push(d); }
    }
    out.push({ x: sx / sw * step, z: sz / sw * step, e: sw });
  }
  return { pts: out, area: (n * step) ** 2 };
}

test('the facets keep the lobe\'s mean at any facet count: no change of brightness with distance', () => {
  for (const lam of [0.3, 1, 3, 10, 40]) {
    const m = meanGain(lam, lam < 1 ? 700 : 400);
    assert.ok(Math.abs(m - 1) < (lam < 1 ? 0.1 : 0.06), `${lam} facets a cell: the mean gain ${m.toFixed(3)}, not 1`);
  }
});

test('the sparks are no lattice: no peak in their spacing\'s spectrum, an irregular nearest-neighbour spacing', () => {
  // one round spot a cell held off its edges (the dot grid seen 2026-12-09) puts a peak of 800 to 1,500 at the cell's period
  // and spaces the sparks evenly (nearest-neighbour spread 0.16 to 0.23 of the mean); a Poisson scatter: no peak over about 10
  // (the most of 27,000 wavevectors of noise), a spread of 0.52
  for (const lam of [0.3, 0.8]) {
    const { pts } = sparks(lam), N = pts.length;
    assert.ok(N > 500, `${N} sparks`);
    let sMax = 0;
    for (let a = 0; a < 180; a += 2) for (let km = 0.5; km <= 2.0; km += 0.02) {
      const k = 2 * Math.PI * km / SZ, kx = k * Math.cos(a * Math.PI / 180), kz = k * Math.sin(a * Math.PI / 180);
      let re = 0, im = 0; for (const p of pts) { re += Math.cos(kx * p.x + kz * p.z); im += Math.sin(kx * p.x + kz * p.z); }
      sMax = Math.max(sMax, (re * re + im * im) / N);
    }
    assert.ok(sMax < 30, `${lam} facets a cell: the spacing's spectrum peaks at ${sMax.toFixed(0)} (a lattice: hundreds)`);
    const cell = new Map(), key = (x, z) => `${Math.floor(x / SZ)},${Math.floor(z / SZ)}`;
    for (const p of pts) { const k = key(p.x, p.z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
    const nn = pts.map((p) => {
      let b = Infinity; const cx = Math.floor(p.x / SZ), cz = Math.floor(p.z / SZ);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (const q of cell.get(`${cx + dx},${cz + dz}`) ?? []) if (q !== p) b = Math.min(b, Math.hypot(p.x - q.x, p.z - q.z));
      return b;
    }).filter(Number.isFinite);
    const m = nn.reduce((s, v) => s + v, 0) / nn.length, cv = Math.sqrt(nn.reduce((s, v) => s + (v - m) ** 2, 0) / nn.length) / m;
    assert.ok(cv > 0.27, `${lam} facets a cell: the nearest-neighbour spacing spreads ${cv.toFixed(2)} of its mean (a lattice: under 0.23)`);
  }
});

test('the sparks vary: a few bright, many faint (a long tail, not even dots)', () => {
  const e = sparks(0.5).pts.map((p) => p.e).sort((a, b) => a - b);
  const q = (f) => e[Math.floor(f * (e.length - 1))];
  assert.ok(q(0.9) > 4 * q(0.5), `the 90th percentile spark carries ${(q(0.9) / q(0.5)).toFixed(1)} × the median's light (even dots: 1.1 to 1.5)`);
});

test('a lit cell is a spot, not a filled tile; rolled off as facets a bright sparse path keeps dark gaps', () => {
  const per = 0.3 / (SZ * SZ), g = [];
  for (let i = 0; i < 300; i++) for (let j = 0; j < 300; j++) g.push(at(5000 + i * 0.13 * SZ, -730 + j * 0.17 * SZ, per));
  const cap = 1, m = 10 * 2 * cap;   // the lobe's mean: 10 times the roll-off's knee (a low-sun path)
  const shown = g.map((v) => rollOff(m * v, cap));
  const darkShare = shown.filter((v) => v < 0.2 * cap).length / shown.length;
  assert.ok(rollOff(m, cap) > 1.8 * cap, 'as a mean the path sits at the ceiling');
  assert.ok(darkShare > 0.6, `as facets ${(100 * darkShare).toFixed(0)} % of the path stays dark water`);
  assert.ok(Math.max(...shown) > 1.8 * cap, 'and the bright sparks still reach the ceiling');
});

test('a dense path fills evenly: the far band', () => {
  const per = 40 / (SZ * SZ), g = [];
  for (let i = 0; i < 2000; i++) g.push(at(5000 + i * 0.29 * SZ, -730 + i * 0.07 * SZ, per));
  assert.ok(Math.min(...g) > 0.95 && Math.max(...g) < 1.05, `gain ${Math.min(...g).toFixed(3)} to ${Math.max(...g).toFixed(3)}`);
});

test('a spark grows and fades on its own clock, never pops: no frame-to-frame jump of a whole spot', () => {
  const per = 0.5 / (SZ * SZ), dt = 1 / 30;
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const x = 6100 + i * 0.31 * SZ, z = -420 + (i % 20) * 0.23 * SZ;
    for (let f = 0; f < 60; f++) worst = Math.max(worst, Math.abs(at(x, z, per, 1 + (f + 1) * dt) - at(x, z, per, 1 + f * dt)));
  }
  const peak = 1.5 / (Math.PI * SURF.spark.r ** 2 * 0.16);   // a typical spark's peak gain
  assert.ok(worst < 0.5 * peak, `the largest step in a 30 fps frame ${worst.toFixed(1)} (a spark's peak about ${peak.toFixed(0)})`);
});

test('the sparks follow the waves: the light gathers on facets turned to the sun, the lobe\'s mean kept', () => {
  const a2 = 0.017, s2 = 0.003, U = 6, sr = 0.5 * (0.00512 * U + 0.003) - s2;
  // a seeded normal pair (no Math.random in tests)
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  for (const hs of [0, 0.08, 0.15]) {
    let sb = 0, sw = 0;
    for (let i = 0; i < 60000; i++) {
      const sx = gauss() * Math.sqrt(sr), sz = gauss() * Math.sqrt(sr), t2 = (hs - sx) ** 2 + sz ** 2;
      const db = Math.exp(-t2 / a2) / a2, g = sparkWave(1 / Math.sqrt(1 + t2), 1 / Math.sqrt(1 + hs * hs), a2, s2, U);
      sb += db; sw += db * g;
    }
    assert.ok(Math.abs(sw / sb - 1) < 0.03, `half-vector slope ${hs}: the lobe's mean × ${(sw / sb).toFixed(3)}`);
    // a facet turned to the sun (its slope the half-vector's) against one tilted a resolved slope's spread away
    const hy = 1 / Math.sqrt(1 + hs * hs), on = sparkWave(1, hy, a2, s2, U), off = sparkWave(1 / Math.sqrt(1 + 2 * sr), hy, a2, s2, U);
    assert.ok(on > 1.5 * off, `half-vector slope ${hs}: a facet turned to the sun ${on.toFixed(2)} × the lobe, one tilted away ${off.toFixed(2)} ×`);
  }
  assert.ok(Math.abs(sparkWave(0.99, 0.99, a2, 1, U) - 1) < 1e-9, 'no resolved slope (all under the pixel): no change');
});

test('the soft lit test keeps its mean', () => {
  for (const c of [0.01, 0.1, 0.5, 0.9, 0.99]) {
    let s = 0; const n = 20000, w = SURF.spark.litW;
    for (let i = 0; i < n; i++) s += Math.min(Math.max((c - (i + 0.5) / n) / (2 * w) + 0.5, 0), 1);
    assert.ok(Math.abs(s / n - litMean(c, w)) < 1e-4, `${c}: ${s / n} vs ${litMean(c, w)}`);
  }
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
