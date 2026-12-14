// The near cloud march's numbers and the pure rules that carry its contract (render/cloudsNear.js draws it; render/clouds.js
// shares its density). Air mode only: Sail never reads this file's march.
//   NEAR                       the hand-over, the fine tile, the march's steps and caps, the scattering octaves
//   handWeight(t, handM)       the share of the ray's density the far key keeps at distance t (0 up to the blend, 1 past it)
//   nearSize(w, h)             the march's grid for a w × h frame: [qw, qh, s], one texel per s × s block, qw × qh at most pxCap
//   rayBudget(qw, qh)          { rays, steps }: the march's rays a frame (one texel in four) and the most density samples they can take
//   phaseTexel(n)              the 2 × 2 pattern's texel [x, y] drawn on frame n (all four in four frames)
//   jitter(n)                  the frame's offset along the ray, in [0, 1): the R1 quasirandom sequence (Roberts 2018)
//   octaves / phaseFn          the multiple-scattering sum's JS twin: Σ b^n · exp(−od a^n) · phase(cos, e^n)
// Method sources, cited where the code uses them: Schneider and Vos 2015 (Horizon Zero Dawn: the shape and detail tiles, the
// weather map's coverage and height gradient, the sun-ward light march); Henyey and Greenstein 1941 (the phase lobes); Wrenninge
// 2015 and Bouthors et al. 2008 (multiple scattering as octaves with a reduced extinction, contribution and eccentricity);
// Hillaire 2016 (the in-scattered sky for the aerial haze); Gardner 1985 (a cumulus as an ellipsoid dome with a soft edge: the
// thermal clouds' crown in sim/thermalClouds.js); Max 1995 (the front-to-back compositing and its depth-limited ray).

export const NEAR = Object.freeze({
  handM: 4000, blendM: 250,        // the key keeps a ray from handM − blendM; the near march ends at handM + blendM; between, the two split the density
  pxCap: 5e5,                      // the march's grid at most this many texels (0.5 Mpx: a 2x laptop backing store draws 4 x 4 blocks, 0.32 Mpx; a 1x one, 2 x 2)
  scaleMin: 2,                     // a texel covers at least 2 × 2 frame pixels: a quarter of the pixels
  emptyStepM: 48,                  // a step through air with no coverage under it (a coverage texel is 78 m)
  cloudStepM: 30, cloudStepGrow: 0.01,   // a step in a cloud: 30 m at the eye, +1 % of the distance
  maxIter: 160, maxCloudSteps: 64, // the loop's cap, and the most steps in coverage
  fine: Object.freeze({ amp: 0.5, edge: 0.7, side: 96, spanM: 1000, fadeM: Object.freeze([1200, 2800]), periods: Object.freeze([6, 12, 24, 48]) }),   // the finer tile, and where it fades out
  octaves: Object.freeze({ a: Object.freeze([1, 0.2, 0.12]), b: Object.freeze([0.62, 0.23, 0.08]), c: Object.freeze([1, 0.5, 0.25]) }),   // extinction, contribution, eccentricity per octave: fitted to the key's old sun term (Sail's) over od 0 to 8, cos −0.9 to 0.95, so the air sky keeps its brightness
  phase: Object.freeze({ fwd: 0.6, silver: 0.9, back: -0.25, wFwd: 0.62, wSilver: 0.1, wBack: 0.28 }),   // the three lobes' g and weights
  history: 0.4,                    // the share of a new sample taken into a reprojected texel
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

const ORDER = [[0, 0], [1, 1], [1, 0], [0, 1]];
export const phaseTexel = (n) => ORDER[((n % 4) + 4) % 4];
export const jitter = (n) => (0.5 + n * 0.6180339887498949) % 1;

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
