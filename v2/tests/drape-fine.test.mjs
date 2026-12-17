// The air drape near the eye (render/drapeFine.js): under a footprint of one texel the photo gets its fine structure back as a
// luminance ratio on its own texel (so its colour stays the photo's), none of it past one texel a pixel; the grain's swing is a share
// of the photo's local mean; an octave shows only while a pixel is finer than it; a steep face is read across its stretch. The
// shader's arithmetic is run against its JS twin, and the terrain's draw reads the drape through it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAPE_FINE, DRAPE_FINE_WGSL, fineK, fineMag, grainShare, octaveShow, steepRead } from '../render/drapeFine.js';
import { TERRAIN_DRAW_WGSL } from '../render/terrain.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('past one texel a pixel the photo is untouched; under mag[0] the fine structure is whole', () => {
  assert.equal(fineMag(1.0), 0); assert.equal(fineMag(2.5), 0);
  assert.equal(fineMag(DRAPE_FINE.mag[0]), 1); assert.equal(fineMag(0.05), 1);
  for (const [lb, lm, g] of [[0.05, 0.08, 1], [0.2, 0.1, -1], [0.02, 0.02, 0.7]]) assert.equal(fineK(lb, lm, g, 0), 1, 'no change at mag 0');
  let last = 1; for (let f = 0.3; f <= 1.05; f += 0.05) { assert.ok(fineMag(f) <= last + 1e-12, 'monotonic'); last = fineMag(f); }
});

test('the grain is a share of the photo\'s local mean, zero-mean, and the texel\'s own contrast is widened', () => {
  const D = DRAPE_FINE;
  // a flat patch (the texel at its mean): the ratio swings by grain · g about 1, the same share bright or dark
  for (const lm of [0.01, 0.06, 0.3]) for (const g of [-0.7, -0.3, 0.3, 0.7]) close(fineK(lm, lm, g, 1), 1 + D.grain * g, 1e-9, `flat patch ${lm}, g ${g}`);
  close((fineK(0.1, 0.1, 0.8, 1) + fineK(0.1, 0.1, -0.8, 1)) / 2, 1, 1e-12, 'zero-mean');
  // no grain: a texel brighter than its mean gets brighter by sharp, a darker one darker
  close(0.12 * fineK(0.12, 0.1, 0, 1), 0.1 + D.sharp * 0.02, 1e-9, 'a lit crown');
  close(0.08 * fineK(0.08, 0.1, 0, 1), 0.1 - D.sharp * 0.02, 1e-9, 'its shade');
  assert.ok(D.sharp > 1 && D.grain >= 0.4 && D.grain <= 0.8, 'a grain one can see from 120 m, never louder than the photo\'s own crowns');
  // paving, sand and granite (no green in the local mean) take less of it than the crowns
  assert.equal(grainShare(1.0), D.bare); assert.equal(grainShare(1.4), 1); assert.ok(D.bare >= 0.3 && D.bare <= 0.6);
  close(fineK(0.2, 0.2, 1, 1, 1.0), 1 + D.grain * D.bare, 1e-9, 'a road');
  // bounded: a black texel in a bright patch does not blow up
  assert.ok(fineK(1e-5, 0.3, 1, 1) <= D.k[1] && fineK(0.5, 0.01, -1, 1) >= D.k[0]);
});

test('an octave shows only while a pixel is finer than it; the finest are needle-scale on the 1 m levels', () => {
  const O = DRAPE_FINE.octaves;
  for (let i = 1; i < O.length; i++) assert.ok(O[i][0] < O[i - 1][0], 'finer each octave');
  assert.ok(O[0][0] < 1, 'every octave is under the texel: the photo holds what is coarser');
  assert.ok(O.at(-1)[0] <= 0.1, 'the finest at 0.1 m or less on a 1 m level');
  for (let i = 0; i < O.length; i++) {
    assert.equal(octaveShow(i, O[i][0] * DRAPE_FINE.show[1]), 0, 'gone before a pixel spans it (no aliasing, no crawl)');
    assert.equal(octaveShow(i, O[i][0] * DRAPE_FINE.show[0]), 1);
  }
  assert.ok(DRAPE_FINE.show[1] <= 0.6);
  // from 420 m (0.3 texels a pixel on a 1 m level) the first octave shows, the finest does not; from 60 m (0.04) all do
  assert.ok(octaveShow(0, 0.3) > 0.4 && octaveShow(3, 0.3) === 0);
  for (let i = 0; i < O.length; i++) assert.ok(octaveShow(i, 0.03) > 0.3, `octave ${i} at 0.03 texels`);
});

test('a steep face is read across its stretch, spread over its crowns\' streaks; a slope under 27 degrees as flown', () => {
  const st = (deg) => 1 / Math.cos(deg * Math.PI / 180);
  assert.equal(steepRead(1), 1); assert.equal(steepRead(st(26)), 1, 'a slope under 27 degrees');
  close(steepRead(DRAPE_FINE.steep[1]), DRAPE_FINE.steep[1] * DRAPE_FINE.spread, 1e-9, 'the full spread');
  // Mount Tallac's faces (40 to 50 degrees): a crown's streak down the face is read into its mean over 2 texels and more
  assert.ok(DRAPE_FINE.spread >= 2);
  assert.ok(steepRead(st(40)) >= 2, `40 degrees: ${steepRead(st(40)).toFixed(2)} texels`);
  assert.ok(steepRead(st(49)) >= DRAPE_FINE.spread * st(49) - 1e-6, `49 degrees: ${steepRead(st(49)).toFixed(2)} texels`);
  close(steepRead(8), 8 * DRAPE_FINE.spread, 1e-9, 'a cliff');
  let last = 1; for (let s = 1; s < 10; s += 0.1) { assert.ok(steepRead(s) >= last - 1e-12, 'monotonic'); last = steepRead(s); }
});

test('the shader computes what the JS twin does', () => {
  const D = DRAPE_FINE;
  for (const [lb, lm, g, mag] of [[0.05, 0.08, 0.6, 1], [0.2, 0.1, -0.9, 0.5], [0.03, 0.03, 0.2, 0.25], [1e-5, 0.3, 1, 1]]) {
    for (const green of [1.0, 1.15, 1.6]) {
      const w = wgslScope(DRAPE_FINE_WGSL, 'fn drapeFine('), env = { lb, lm, g, mag, c: 1, m: { r: 1, g: green, b: 1 } };
      w.lets(['share', 'aim', 'k'], env);
      close(w.expr('return c * ', env), fineK(lb, lm, g, mag, green), 1e-3, `fineK(${lb}, ${lm}, ${g}, ${mag}, ${green})`);
    }
  }
  for (const s of [1, 1.5, 2, 4, 9]) close(wgslScope(DRAPE_FINE_WGSL, 'fn drapeSteep(').expr('return ', { stretch: s }), steepRead(s), 1e-3, `steep ${s}`);
  for (const f of [0.1, 0.5, 0.7, 1.2]) close(wgslScope(DRAPE_FINE_WGSL, 'fn drapeMag(').expr('return ', { fpT: f }), fineMag(f), 1e-3, `mag ${f}`);
  // each octave's gate in the shader is octaveShow's
  for (let i = 0; i < D.octaves.length; i++) for (const f of [0.02, 0.2]) { const w = wgslScope(DRAPE_FINE_WGSL, 'fn drapeFine('); let a; for (let k = 0; k <= i; k++) a = w.lets(['a'], { fpT: f }).a; close(a, octaveShow(i, f), 1e-3, `octave ${i} at ${f}`); }
});

test('the terrain\'s draw reads the drape anisotropically and through the fine structure', () => {
  const src = TERRAIN_DRAW_WGSL('', {});
  const len = (v) => Math.hypot(...v);
  const env = (dx, dz, stretch, texel = 1) => ({ dx: { x: dx[0], y: dx[1] }, dz: { x: dz[0], y: dz[1] }, stretch, L: { a: { z: 1 / texel } }, log2: Math.log2, length: (v) => len([v.x, v.y]) });
  const read = (...a) => wgslScope(src, 'fn drapeTier(').lets(['major', 'minor'], env(...a));
  // a wing's low look at the ground: a pixel 0.3 m across the view and 2 m along it. The short span is the mip and the share of the
  // fine structure; the old single mip was the long span's (log2 2 = 1: a blur of two texels both ways)
  const low = read([0.3, 0], [0, 2], 1);
  close(low.major, 2, 1e-9, 'the long span'); close(low.minor, 0.3, 1e-9, 'the short span');
  assert.equal(fineMag(low.minor), 1, 'the whole fine structure across the pixel');
  // turned 45 degrees on the ground: the same spans
  const c = Math.SQRT1_2, turned = read([0.3 * c, 0.3 * c], [-2 * c, 2 * c], 1);
  close(turned.major, 2, 1e-9, 'turned: long'); close(turned.minor, 0.3, 1e-9, 'turned: short');
  // a 2.5 m level 3 km off (25 m by 6 m a pixel): 10 by 2.4 texels, no fine structure
  const far = read([6, 0], [0, 25], 1, 2.5);
  close(far.major, 10, 1e-9, 'far: long'); close(far.minor, 2.4, 1e-9, 'far: short'); assert.equal(fineMag(far.minor), 0);
});
