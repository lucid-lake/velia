// The air drape near the eye (render/terrain.js drapeAt). The drape's texels are 1 m and 2.5 m; from a wing at 420 m a pixel spans
// 0.2 to 0.5 m, lower still less, so the photo is magnified and its crowns go soft. Under a footprint of one texel the photo gets its
// own fine structure back, and nothing that the photo does not hold:
//   structure  the texel against its local mean (the same photo, DRAPE_FINE.blur mips up) is widened (sharp): a crown's lit side and
//              its shade pull apart again, where bilinear filtering had eased them into one ramp
//   grain      a value noise over four octaves below the texel (0.8 down to 0.07 of it: at 1 m the needle clumps and the twigs), each
//              octave shown only while a pixel is finer than it; its swing is a share of the photo's local mean luminance, so the grain
//              is as bright as the photo there and dark in its shade, and less on ground with no green in it (bare); its field is
//              moved by the texel's own contrast (couple), so it follows the crowns' edges and is not one sheet over them
//   colour     the result is a luminance ratio on the photo's own texel: hue and chroma stay the photo's
// On a face so steep that the photo's vertical projection draws a texel out down it (1 / the normal's y past steep[0], 27 degrees) the
// photo is read coarser, by its stretch times up to `spread` (whole past steep[1], 48 degrees): a crown and its shadow, drawn out into a
// dark streak down the face, become the face's own mean colour. The grain stays at the photo's own texel, in three dimensions, as fine
// down the face as across it (at the coarse read's scale its octaves, moved by a smooth contrast, drew contour lines over the face). Past one texel across a pixel (mag) the photo is returned untouched, so the far ground is the photo alone.
// `fineK` is the shader's arithmetic in JS (v2/tests/drape-fine.test.mjs runs both).
export const DRAPE_FINE = Object.freeze({
  mag: Object.freeze([0.4, 1.0]),   // the footprint in texels: all of it under mag[0], none past mag[1]
  blur: 1.6,                        // the local mean: this many mips above the read
  sharp: 1.4,                       // the texel's difference from its local mean, widened
  grain: 0.6,                       // the grain's swing, of the local mean luminance (at the octaves' full sum: about 0.2 rms)
  bare: 0.4,                        // the grain's share on ground with no green in it (paving, sand, granite: finer-grained than crowns)
  couple: 0.6,                      // the noise field moved by the texel's contrast (in the first octave's cells)
  range: 0.4,                       // the contrast that counts as 1: this share of the local mean
  octaves: Object.freeze([Object.freeze([0.8, 0.8]), Object.freeze([0.36, 0.6]), Object.freeze([0.16, 0.4]), Object.freeze([0.07, 0.3])]),   // [the wavelength in texels, the weight]
  show: Object.freeze([0.25, 0.6]), // an octave is whole while a pixel is under show[0] of its wavelength, gone past show[1]
  steep: Object.freeze([1.12, 1.5]), // the stretch (1 / n.y) from which a face is read coarser, and by which it is read at its full spread
  spread: 3,                        // a steep face is read across this many times its stretch (its crowns' streaks into its mean)
  k: Object.freeze([0.4, 2.4]),     // the luminance ratio's bounds
});
const f = (x) => x.toFixed(3);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// how much of the fine structure a pixel of `fpT` texels gets
export const fineMag = (fpT) => 1 - sstep(DRAPE_FINE.mag[0], DRAPE_FINE.mag[1], fpT);
// an octave's share at a footprint of fpT texels
export const octaveShow = (i, fpT) => 1 - sstep(DRAPE_FINE.show[0] * DRAPE_FINE.octaves[i][0], DRAPE_FINE.show[1] * DRAPE_FINE.octaves[i][0], fpT);
// the texels a face of stretch 1 / n.y is read across (1: as flown)
export const steepRead = (stretch) => 1 + (stretch * DRAPE_FINE.spread - 1) * sstep(DRAPE_FINE.steep[0], DRAPE_FINE.steep[1], stretch);
// the grain's share by the local mean's green (its green over the mean of red and blue: 1 on grey, 1.3 and more on a crown)
export const grainShare = (green) => DRAPE_FINE.bare + (1 - DRAPE_FINE.bare) * sstep(1.05, 1.3, green);
// the luminance ratio on the photo's texel: lb the texel's luminance, lm its local mean's, g the octaves' sum (each −1..1 times its
// weight and share), mag the pixel's share, green the local mean's green
export function fineK(lb, lm, g, mag, green = 2) {
  const D = DRAPE_FINE;
  const target = lm + D.sharp * (lb - lm) + D.grain * grainShare(green) * lm * g;
  return 1 + (Math.min(D.k[1], Math.max(D.k[0], target / Math.max(lb, 1e-4))) - 1) * mag;
}

// the octaves' turn: about (1, 1, 1) by 37° and a swap, so no octave's lattice lies on another's or on the texels'
const TURN = (() => {
  const a = 37 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), u = 1 / Math.sqrt(3), t = 1 - c;
  return [[c + u * u * t, u * u * t - u * s, u * u * t + u * s], [u * u * t + u * s, c + u * u * t, u * u * t - u * s], [u * u * t - u * s, u * u * t + u * s, c + u * u * t]];
})();

// needs NOISE_WGSL (vnoise3). c: the photo's texel (linear), m: its local mean, p: the world point, fpT: the pixel's mean span in read texels,
// tex: a read texel (m), mag: fineMag
export const DRAPE_FINE_WGSL = (() => {
  const D = DRAPE_FINE;
  const oct = D.octaves.map(([lam, w], i) => `
  { let a = 1.0 - smoothstep(${(D.show[0] * lam).toFixed(5)}, ${(D.show[1] * lam).toFixed(5)}, fpT); if (a > 0.0) { g += a * ${f(w)} * vnoise3(q * ${f(1 / lam)}); } ${i < D.octaves.length - 1 ? 'q = DF_TURN * q + vec3f(17.3, 5.1, 9.7);' : ''} }`).join('');
  return `
const DF_TURN = mat3x3f(${TURN.map((r) => r.map((x) => x.toFixed(5)).join(', ')).join(', ')});
fn drapeFine(c: vec3f, m: vec3f, p: vec3f, fpT: f32, tex: f32, mag: f32) -> vec3f {
  let lb = dot(c, vec3f(0.2126, 0.7152, 0.0722)); let lm = dot(m, vec3f(0.2126, 0.7152, 0.0722));
  let e = clamp((lb - lm) / (${f(D.range)} * lm + 0.002), -2.0, 2.0);
  var q = p / tex + vec3f(0.37, 0.11, 0.53) * (e * ${f(D.couple * D.octaves[0][0])});
  var g = 0.0;${oct}
  let share = ${f(D.bare)} + ${f(1 - D.bare)} * smoothstep(1.05, 1.3, m.g / max(0.5 * (m.r + m.b), 1e-4));
  let aim = lm + ${f(D.sharp)} * (lb - lm) + ${f(D.grain)} * share * lm * g;
  let k = clamp(aim / max(lb, 1e-4), ${f(D.k[0])}, ${f(D.k[1])});
  return c * (1.0 + (k - 1.0) * mag);
}
// the texels a face of this stretch (1 / its normal's y) is read across
fn drapeSteep(stretch: f32) -> f32 { return 1.0 + (stretch * ${f(D.spread)} - 1.0) * smoothstep(${f(D.steep[0])}, ${f(D.steep[1])}, stretch); }
fn drapeMag(fpT: f32) -> f32 { return 1.0 - smoothstep(${f(D.mag[0])}, ${f(D.mag[1])}, fpT); }`;
})();
