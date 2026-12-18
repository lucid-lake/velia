// The near cloud march's numbers and the pure rules that carry its contract (render/cloudsNear.js draws it; render/clouds.js
// shares its density). Air mode only: Sail never reads this file's march.
//   NEAR                       the hand-over, the fine tile, the march's steps and caps, the scattering octaves
//   handWeight(t, handM)       the share of the ray's density the far key keeps at distance t (0 up to the blend, 1 past it)
//   nearSize(w, h)             the march's grid for a w × h frame: [qw, qh, s], one texel per s × s block, qw × qh at most pxCap
//   rayBudget(qw, qh)          { rays, steps }: the march's rays a frame (one texel in four) and the most density samples they can take
//   phaseTexel(n)              the 2 × 2 pattern's texel [x, y] drawn on frame n (all four in four frames)
//   jitter(n)                  the frame's offset along the ray, in [0, 1): the R1 quasirandom sequence (Roberts 2018)
//   noiseShift(n)              the frame's shift of the per-texel noise pattern that spreads those offsets over the texels
//   octaves / phaseFn          the multiple-scattering sum's JS twin: Σ b^n · exp(−od a^n) · phase(cos, e^n)
//   lightTaps(L)               the sun-ward light march's taps: [{ at, len, fine }], each longer than the last; the first ones read the
//                              eroded density (the lobes' own shade), the rest the coarse one (the dome's)
//   insideTaps(L)              the same for a sample in the veils round an eye inside a cloud: { own, taps } (two coarse taps)
//   sunOd(dens, taps)          the optical depth toward the sun those taps gather from a density along the sun's ray (the WGSL's twin)
//   wispEdge(r, he, k)         the fine erosion's edge rule: soft, frayed wisps low in the cloud and at its rim, firm lobes on the crown
//                              (above the base's scud band: the WGSL's erodeNear frays and firms that band first)
//   immersion(d)               how far the eye is inside a cloud (0 clear air .. 1 in it), from the coarse density at the eye
//   nearStep(t) / airStep(t)   the march's step at distance t, in a cloud and in the air before one: short within the inside range of the eye
//   veilCut(n, inK)            the share of its density a sample keeps round an eye inside the cloud: lanes of clear air and thin veils
//   insideGlow(tau, c, eyeIn, t)  the many-times-scattered light at a sample: { sun, sky } × the sun's and the sky's light
//   scudLift(v, k)             the ragged base: how far (m) over itself a sample low in the cloud reads its density (hanging scud: up)
// The rules from handWeight on are the shaders' JS twins (render/cloudsNear.js, render/clouds.js): v2/tests/clouds-near.test.mjs runs each
// WGSL line against its twin.
// Method sources, cited where the code uses them: Schneider and Vos 2015 (Horizon Zero Dawn: the shape and detail tiles, the
// weather map's coverage and height gradient, the sun-ward light march); Henyey and Greenstein 1941 (the phase lobes); Wrenninge
// 2015 and Bouthors et al. 2008 (multiple scattering as octaves with a reduced extinction, contribution and eccentricity);
// Hillaire 2016 (the in-scattered sky for the aerial haze); Gardner 1985 (a cumulus as an ellipsoid dome with a soft edge: the
// thermal clouds' crown in sim/thermalClouds.js); Max 1995 (the front-to-back compositing and its depth-limited ray); Bouthors et al.
// 2008 again (inside a thick cloud the light is diffuse and falls off slowly with depth: the glow seen from inside).

// The perspective matrix writes forward distance to clip w. Its fourth
// row in the view-projection matrix therefore gives the unit look vector.
// Reject jumps larger than one close veil or a sudden turn over 30 degrees.
export function cloudHistoryCut(previous, current, lastEye, eye, dx, dz) {
  const facing = previous[3] * current[3] + previous[7] * current[7] + previous[11] * current[11];
  const travel = Math.hypot(eye[0] - lastEye[0], eye[1] - lastEye[1], eye[2] - lastEye[2]);
  return facing < Math.cos(Math.PI / 6) || travel > NEAR.inside.rangeM[0] || Math.hypot(dx, dz) > NEAR.inside.stepM;
}

export const NEAR = Object.freeze({
  handM: 4000, blendM: 250,        // the key keeps a ray from handM − blendM; the near march ends at handM + blendM; between, the two split the density
  pxCap: 5e5,                      // the march's grid at most this many texels (0.5 Mpx: a 2x laptop backing store draws 4 x 4 blocks, 0.32 Mpx; a 1x one, 2 x 2)
  scaleMin: 2,                     // a texel covers at least 2 × 2 frame pixels: a quarter of the pixels
  emptyStepM: 48,                  // a step through air with no coverage under it (a coverage texel is 78 m)
  cloudStepM: 30, cloudStepGrow: 0.01,   // a step in a cloud: 30 m at the eye, +1 % of the distance
  maxIter: 160, maxCloudSteps: 64, // the loop's cap, and the most steps in coverage
  fine: Object.freeze({ amp: 0.6, edge: 0.7, side: 96, spanM: 1000, fadeM: Object.freeze([1200, 2800]), periods: Object.freeze([6, 12, 24, 48]) }),   // the finer tile, and where it fades out
  octaves: Object.freeze({ a: Object.freeze([1, 0.2, 0.12]), b: Object.freeze([0.62, 0.23, 0.08]), c: Object.freeze([1, 0.5, 0.25]) }),   // extinction, contribution, eccentricity per octave: fitted to the key's old sun term (Sail's) over od 0 to 8, cos −0.9 to 0.95, so the air sky keeps its brightness
  phase: Object.freeze({ fwd: 0.6, silver: 0.9, back: -0.25, wFwd: 0.62, wSilver: 0.1, wBack: 0.28 }),   // the three lobes' g and weights
  history: Object.freeze([0.1, 0.3]),   // the share of a new sample taken into a reprojected texel: a still view, a moving one
  fast: Object.freeze([2, 8, 0.85]),   // a texel's history moved over the first (texels a frame) begins to give way to this frame's samples round it; over the second, by the third's share
  still: Object.freeze([0.25, 1]), // a texel's history moved under the first (in texels) is still (unclamped, the slow share); over the second it moves
  light: Object.freeze({ taps: 6, fineTaps: 2, firstM: 16, grow: 1.9 }),   // the sun-ward march: 6 taps from 16 m out, each 1.9 times the last (about 0.9 km in all)
  ambient: Object.freeze({ base: 0.22, crown: 1.0, curve: 0.6, under: 0.8, underH: 0.25 }),   // the sky's light by height in the cloud: a dark, flat base to a lit crown; under: the ground's light on the lowest underH of it (the key's own share there), so a base is grey and modelled, not a black slab
  wisp: Object.freeze({ warpM: 60, crownFrom: 0.35, crownTo: 0.75 }),   // the fine tile's own swirl (m) and the heights where frayed edges turn to firm lobes
  // an eye inside a cloud. eyeD: the coarse density at the eye over which its immersion goes 0 → 1. rangeM: within the first of the eye
  // the cloud is cut by the fine noise (veil: under the band a lane of clear air, over it a veil) and keeps the share thin of its
  // extinction (a veil's mean free path 80 m, not 25 m), so wisps pass the wing and the sky and the lake show through the gaps; past
  // the second the cloud is whole. clearM: the density fades in over this from the eye. The march's step near the eye, whether it
  // is inside or not: firstM at the eye, stepGrow of the distance, at most stepM (rangeM out: the cloud step); the nearest veils
  // weigh most in the view, and a ray that sampled them by its start's luck drew a weave over a thin veil.
  // glow: the many-times-scattered light, × the sun's light (sun, + toSun in a lobe cos^lobe toward the sun) falling off as
  // 1 / (1 + depth · the optical depth toward the sun), and the sky's (sky); whole round an eye inside, the share far past twice the
  // range; a cloud seen from outside takes the share out of it within the fine tile's fade (its shaded side grey-white, not dark)
  inside: Object.freeze({ eyeD: Object.freeze([0, 0.04]), rangeM: Object.freeze([150, 450]), veil: Object.freeze([0.47, 0.63]), thin: 0.3, clearM: Object.freeze([3, 14]), stepM: 20, firstM: 4, stepGrow: 0.35,
    glow: Object.freeze({ sun: 0.3, toSun: 0.8, lobe: 3, depth: 0.06, sky: 0.3, far: 0.5, out: 0.23 }) }),
  // the ragged base, within the fine tile's fade: a sample within bandM over the base reads its density up to dropM above itself (scud
  // hanging under the base) or up × dropM below (a bay cut into it), by a noise in cells cellM wide about bias; the band's fine erosion
  // × (1 + fray), and its thin rim cut to firm shreds (firm, at the share firmK)
  scud: Object.freeze({ dropM: 60, bandM: 160, cellM: 110, bias: 0.5, up: 0.6, fray: 1.5, firm: Object.freeze([0.1, 0.4]), firmK: 0.8 }),
  upsampleR: 1.15,                 // the composite's tent radius, in grid texels: wider than bilinear, so a block's edge never reads as a stair
});

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the far key's share at distance t, ascending from 0 at handM − blendM to 1 at handM + blendM; the near march keeps 1 − this
export const handWeight = (t, handM = NEAR.handM) => sstep(handM - NEAR.blendM, handM + NEAR.blendM, t);

export function nearSize(w, h) {
  let s = NEAR.scaleMin;
  while (Math.ceil(w / s) * Math.ceil(h / s) > NEAR.pxCap) s++;
  return [Math.ceil(w / s), Math.ceil(h / s), s];
}

// a frame's rays: one texel in four. Its density samples: every ray's empty steps (a slab-long ray at the empty step) and its
// steps in coverage, each in-coverage step with its light samples
export function rayBudget(qw, qh, lightSteps = 3) {
  const rays = Math.ceil(qw / 2) * Math.ceil(qh / 2);
  const empty = NEAR.maxIter - NEAR.maxCloudSteps;
  return { rays, steps: rays * (empty + NEAR.maxCloudSteps * (1 + lightSteps + 2)) };
}

// the sun-ward taps: tap k spans len_k = firstM · grow^k and sits at its centre
export function lightTaps(L = NEAR.light) {
  const out = []; let at = 0;
  for (let k = 0; k < L.taps; k++) { const len = L.firstM * L.grow ** k; out.push({ at: at + len / 2, len, fine: k < L.fineTaps }); at += len; }
  return out;
}
// the same for a sample in the veils round an eye inside a cloud (lit by the glow; a ray crosses many of them, so each is cheap):
// { own, taps }: the eroded taps' span (m) read at the sample's own coarse density, then the coarse span as two taps
export function insideTaps(L = NEAR.light) {
  const all = lightTaps(L), own = all.filter((t) => t.fine).reduce((a, t) => a + t.len, 0), coarse = all.filter((t) => !t.fine), half = Math.ceil(coarse.length / 2);
  const join = (ts) => { const len = ts.reduce((a, t) => a + t.len, 0), from = ts[0].at - ts[0].len / 2; return { at: from + len / 2, len }; };
  return { own, taps: [join(coarse.slice(0, half)), join(coarse.slice(half))] };
}
// dens(x, fine): the density x m toward the sun (fine: the eroded one)
export const sunOd = (dens, taps = lightTaps()) => taps.reduce((od, t) => od + dens(t.at, t.fine) * t.len, 0);

// r: the eroded density 0..1, he: the height in the cloud 0..1, k: the fine tile's weight (1 near the eye). Low in the cloud the density
// keeps its own long ramp (wisps that fray into the air); toward the crown it is remapped to a firm edge (cauliflower lobes: a thin
// rim cut, a thick one filled)
export function wispEdge(r, he, k = 1) {
  const W = NEAR.wisp, crown = sstep(W.crownFrom, W.crownTo, he);
  const firm = Math.min(1, Math.max(0, (r - 0.14) / 0.5));
  return r + (firm - r) * crown * NEAR.fine.edge * k;
}

export const immersion = (d) => sstep(NEAR.inside.eyeD[0], NEAR.inside.eyeD[1], d);
const farOf = (t) => sstep(NEAR.inside.rangeM[0], NEAR.inside.rangeM[1], t);
const eyeStep = (t) => Math.max(NEAR.inside.firstM, Math.min(t * NEAR.inside.stepGrow, NEAR.inside.stepM));
export const nearStep = (t) => eyeStep(t) + (NEAR.cloudStepM - eyeStep(t)) * farOf(t) + t * NEAR.cloudStepGrow;
export const airStep = (t) => 2 * eyeStep(t) + (NEAR.emptyStepM - 2 * eyeStep(t)) * farOf(t);
// n: the veil noise 0..1 at the sample, inK: the eye's immersion × (1 − the sample's distance over the range)
export function veilCut(n, inK) {
  const I = NEAR.inside;
  return 1 + (sstep(I.veil[0], I.veil[1], n) * I.thin - 1) * inK;
}
// tau: the optical depth toward the sun, c: the cosine of the view to the sun, eyeIn: the eye's immersion, t: the sample's distance (m)
export function insideGlow(tau, c, eyeIn, t) {
  const I = NEAR.inside, G = I.glow;
  const w = Math.max(eyeIn * (G.far + (1 - G.far) * (1 - sstep(I.rangeM[0], I.rangeM[1] * 2, t))), G.out * (1 - sstep(NEAR.fine.fadeM[0], NEAR.fine.fadeM[1], t)));
  return { sun: (G.sun + G.toSun * Math.max(c, 0) ** G.lobe) / (1 + G.depth * tau) * w, sky: G.sky * w };
}
// v: the base's noise 0..1 at the sample's place, k: the fine tile's weight × the sample's place in the base's band (1 at the base)
export function scudLift(v, k = 1) {
  const S = NEAR.scud;
  return (sstep(S.bias, S.bias + 0.3, v) - S.up * sstep(S.bias, S.bias - 0.3, v)) * S.dropM * k;
}

const ORDER = [[0, 0], [1, 1], [1, 0], [0, 1]];
export const phaseTexel = (n) => ORDER[((n % 4) + 4) % 4];
export const jitter = (n) => (0.5 + n * 0.6180339887498949) % 1;
// the shift (texels, both axes) of the per-texel noise that spreads the rays' offsets, on frame n: a new pattern each time a texel is
// drawn (every fourth frame), repeating after 64 draws, so the history averages patterns, not one pattern's phases
export const noiseShift = (n) => 5.588238 * (Math.floor(n / 4) % 64);

const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5) / (4 * Math.PI);
// the three-lobe phase at cosine c, its eccentricity scaled by e (an octave's), × 4π: 1 for an isotropic cloud
export function phaseFn(c, e = 1) {
  const P = NEAR.phase;
  return (hg(c, P.fwd * e) * P.wFwd + hg(c, P.silver * e) * P.wSilver + hg(c, P.back * e) * P.wBack) * 4 * Math.PI;
}
// the light a sun-ward optical depth od (× the density) lets through at cosine c, summed over the octaves
export function octaves(od, c) {
  const O = NEAR.octaves; let s = 0;
  for (let n = 0; n < 3; n++) s += O.b[n] * Math.exp(-od * O.a[n]) * (phaseFn(c, O.c[n]) + (n === 0 ? 0.1 : 0));
  return s;
}
