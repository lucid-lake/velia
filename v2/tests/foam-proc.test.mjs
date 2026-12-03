// The whitecaps' drawn pattern (render/water-surface.js foamProc): the same area of white as the baked lace it replaced at
// each foam density (v1's coverage holds), a mean that stays put as the pixel's footprint grows (no brightening far off),
// fine detail gone where a pixel can't hold it, and the same value far from the origin. Behaviour only: the module's outputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foamProc, foamProcRaw, foamLace, foamCover, SURF } from '../render/water-surface.js';

const fr = (x) => x - Math.floor(x);
const grid = (n, h, f) => { const a = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a.push(f(812.3 + i * h, -431.7 + j * h)); return a; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };

test('the drawn pattern whitens the same area as the baked lace at each density', () => {
  const proc = grid(150, 0.041, (x, z) => foamProc(x, z, 0));
  const baked = grid(150, 0.041, (x, z) => foamLace(fr(x * SURF.foamScale[0]), fr(z * SURF.foamScale[0])) * SURF.foamMix[0]
    + foamLace(fr(x * SURF.foamScale[1] + SURF.foamOff), fr(z * SURF.foamScale[1] + SURF.foamOff)) * SURF.foamMix[1]);
  for (const d of [0.65, 0.8, 1.0]) {
    const a = mean(proc.map((p) => foamCover(d, p))), b = mean(baked.map((p) => foamCover(d, p)));
    assert.ok(Math.abs(a - b) < 0.08, `d ${d}: drawn ${a.toFixed(3)} vs baked ${b.toFixed(3)}`);
  }
  assert.ok(mean(proc.map((p) => foamCover(0.35, p))) < 0.01);   // thin foam stays thin
});

test('a growing footprint fades the detail to the mean, never a change of brightness', () => {
  const near = grid(100, 0.093, (x, z) => foamProcRaw(x, z, 0));
  for (const fp of [0.05, 0.12, 0.3]) {
    const far = grid(100, 0.093, (x, z) => foamProcRaw(x, z, fp));
    assert.ok(Math.abs(mean(far) - mean(near)) < 0.01, `fp ${fp}: mean ${mean(far).toFixed(3)} vs ${mean(near).toFixed(3)}`);
  }
  assert.ok(sd(grid(100, 0.093, (x, z) => foamProcRaw(x, z, 0.3))) < 0.4 * sd(near));   // far: the 1 m density only
});

test('the pattern is the same at 20 km from the origin (an integer hash, no sin)', () => {
  const a = grid(40, 0.05, (x, z) => foamProc(x + 20000, z - 20000, 0));
  assert.ok(sd(a) > 0.1 && mean(a) > 0.2 && mean(a) < 0.6);
});

test('holes show through dense foam near, and the cover keeps its mean near and far', async () => {
  const { foamHoles, FOAM_PROC } = await import('../render/water-surface.js');
  const pats = grid(150, 0.041, (x, z) => foamProc(x, z, 0));
  const near = pats.map((p) => foamHoles(0.7, p, 0));
  assert.ok(Math.min(...near) < 0.45, 'a hole is see-through');
  assert.ok(Math.abs(mean(near) - 0.7) < 0.03, `near mean ${mean(near).toFixed(3)}`);
  assert.equal(foamHoles(0.7, 0.05, 1.0), 0.7);   // far: the cover as it was
  assert.ok(FOAM_PROC.hole[3] > 0.8);
});

test('the whitecaps tear into streaks along the wind: mean 1 on the density, longer downwind than across, gone to the mean far off', async () => {
  const { capStreak, capCoverSoft, CAP_BREAK } = await import('../render/water-surface.js');
  const rad = 0.7, dx = Math.cos(rad), dz = Math.sin(rad);
  const s = grid(80, 0.21, (x, z) => capStreak(x, z, rad, 0));
  assert.ok(Math.abs(mean(s) - 0.5) < 0.03, `mean ${mean(s).toFixed(3)}`);
  assert.ok(sd(s) > 0.15, 'the streaks break the cap up');
  assert.ok(Math.abs(mean(s.map((v) => CAP_BREAK.lo + CAP_BREAK.span * v)) - 1) < 0.05, 'the caps\' density holds on the mean');
  // correlation over 1 m along the wind against 1 m across it
  const corr = (ox, oz) => { const a = [], b = []; for (let i = 0; i < 2000; i++) { const x = 300 + (i % 50) * 0.83, z = -200 + Math.floor(i / 50) * 0.71; a.push(capStreak(x, z, rad)); b.push(capStreak(x + ox, z + oz, rad)); }
    const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db); };
  assert.ok(corr(dx, dz) > corr(-dz, dx) + 0.3, `along ${corr(dx, dz).toFixed(2)} vs across ${corr(-dz, dx).toFixed(2)}`);
  assert.equal(capStreak(10, 10, rad, 1.0), 0.5);
  // far off (the pattern faded) the cover rises smoothly with the density: no hard edge
  let prev = 0; for (let d = 0.05; d <= 1.0; d += 0.05) { const c = capCoverSoft(d, 0.4, 1.0); assert.ok(c >= prev && c - prev < 0.12, `step at ${d.toFixed(2)}`); prev = c; }
});
