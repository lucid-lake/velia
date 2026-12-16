// #56 M1, the water's surface (2026-11-14): v1's drawing recipe on v2's FFT sea, and Ultra-Water's textured whitecap foam,
// crest light and sun glint ported from its GLSL (src/water/OceanSurface.js FRAG and src/water/bakeTextures.js FOAM) to WGSL:
//   Ultra-Water, https://github.com/Humpalumps/Ultra-Water @ ce9248f, copyright (c) 2026 Humpalumps, MIT License
//   (src/waters/ultra/LICENSE; ATTRIBUTION.md). The permission notice applies to the ported foam bake, foam erosion and
//   shading, crest subsurface and glint below.
// Pure: constants, the JS twins the tests call (v2/tests/water-surface.test.mjs) and the WGSL render/water.js includes.
// What each part is (render/water.js WATER_DRAW_WGSL uses them; water.m1 = false is the water before, an in-page A/B):
//   1. v1's short-wave fades (sim/spectrum.js FADES): the h0 table, no per-frame cost.
//   2. v1's slope gain (src/water.js BAY_SLOPE = 2: the bay sim's slopes × 2 against its heights, shading only). v2 runs one FFT
//      whose 85 m and 12 m tiles hold the lake's and the bay's waves summed, so the gain is the same energy:
//      √(1 + (2² − 1) · bayShare), the bay's share of the tile's energy at the point (sim/seaField.js seaGainsShare). 2 in the bay,
//      1 on the open lake, as v1 draws them. Heights, the CPU surface and the boat are untouched.
//   3. Dark troughs and bright faces (v1's modulation transfer, src/water.js MTF: the long waves pile the short ones on their
//      crests: the 12 m and 2.1 m tiles' slopes × clamp(1 + 2.2 η / Hs, 0.35, 2.2), η the long waves' height here); the mirror's
//      ray off the pixel's own normal where the footprint resolves the ripples (under NEAR_RAY), the footprint's mean past it.
//   5. Ultra's whitecap foam: a baked 512² texture (lace R, billow height G, its gradient BA), coverage by erosion of the pattern
//      (dense young foam solid, ageing foam thinning to lace as v2's turbulence recovers), billow bump and crease shade, thin
//      foam tinted by the water under it, the sun through thin foam. v2's coverage density and its wind ramp stay.
//   6. Ultra's crest subsurface: sun through thin crests seen against the sun (its k1 term, the crest's height in Hs units).
//   7. Ultra's glint: its height-correlated Smith term over the slope variance from the mips (on v1's Beckmann lobe: GGX's tails
//      greyed the navy), gathered into the sun's facets the pixel holds (sunSpark: each rolled off as a facet, not as their mean),
//      rolled off as before. The moon keeps Ultra's facet glitter with the twinkle smoothed (a slow crossfade, a capped count, cells of 4 px and more).
//   8. web-ocean-3d's backlit crest glow (bit crest; off: Ultra's k1 of step 6 in its place) and its wave body,
//      the "jelly" (bit jelly): SURF.crest and SURF.jelly below. Port of web-ocean-3d (MIT, LICENSES/web-ocean-3d-MIT.txt).
// Not here: step 4 (gust patches and v1's two fine gust ripples) is the spume and wind helper's (W1).

export const SURF = Object.freeze({
  baySlope: 2.0,                              // v1's BAY_SLOPE
  // the gain drawn on the 85 m and 12 m tiles' bay share: v1 draws both at BAY_SLOPE; the 12 m tile's short, fast waves at 2
  // added a quarter to the follow camera's jumps (60 frames: fades alone 3.45 %, 2 / 2 4.33 %, 2 / 1.5 3.73 %), so 1.5 there
  tileSlope: Object.freeze([2.0, 1.5]),
  // the gain's reach: full where the footprint's minor axis (the one the anisotropic sample resolves) is under half of it, none
  // past it (m; the 85 m and 12 m tiles), so it steepens the waves the pixel resolves; on the unresolved ones a doubled slope is
  // per-frame flicker (the A/B in v2/notes/water.md), and seen from the air (2 m and more across) its tail tipped single pixels'
  // normals to grazing: a pale speckle over the bay's patches. A boat's eye keeps all of it about 750 m out, some to 1.5 km
  boostReach: Object.freeze([2, 2]),
  mtf: 2.2, mtfLo: 0.35, mtfHi: 2.2,          // v1's MTF and its clamp
  nearRay: Object.freeze([0.02, 0.12]),       // m of footprint: the mirror follows the pixel's normal under the first, the mean past the second
  maskFloor: 0.45,                            // v1's Smith masking on the mirror, floored (src/water.js)
  // the foam (Ultra's uFoam, uFoamTint; its pattern scales 0.11 and 0.031 per m)
  foamScale: Object.freeze([0.11, 0.031]), foamOff: 0.37, foamMix: Object.freeze([0.65, 0.35]),
  foamBias: Object.freeze([1.05, 1.3]),       // cover = smoothstep(b0 − d, b1 − d, pattern) · √d
  // the whitecaps' coverage, v1's (src/sim/water-spectrum.js WHITECAP, src/waters/ultra/gpuBridge.js jacQuantile): the fold
  // threshold J0 is the turbulence's quantile at Monahan & O'Muircheartaigh's W = 3.84e-6 U^3.41 of the water, from the 12 m
  // tile the CPU reads back; none under 4 m/s, all from 8. v2's fixed onset (J < 0.45) was never reached on the lake (its
  // 12 m tile's turbulence stays over 0.6 at wind 4: no whitecaps at all), so M1 takes v1's rule.
  // coverK: the share of Monahan's W the 12 m tile's quantile takes: the drawn foam also has the 85 m tile's folds (the shader's
  // Jacobian is the tiles' minimum) and the foam's memory; 0.4 draws ≈ 1 % of the open water's pixels white at wind 4 (the
  // follow camera; v1 0.1 %, its flecks thin streaks; 1.0 drew 3.2 %)
  monahan: Object.freeze([3.84e-6, 3.41]), coverK: 0.4, onset: Object.freeze([4, 8]),
  // the light breeze's caps: under a mean wind of lightCap[0] m/s their density × lightCap[2], full past lightCap[1] (Beaufort 3's
  // scattered caps are small glassy spills; a mean of 4-6 m/s with 9 m/s gusts drew solid white specks that read as litter)
  lightCap: Object.freeze([5, 9, 0.6]),
  // the foam's density: (J0 − turbulence) / span; the turbulence recovers at rec / s (Ultra's 0.7 on an ocean whose folds run
  // 0.8 deep; a lake's run 0.1 deep, so the memory is slower, for Ultra's half-second of erosion from solid to lace)
  foamSpan: 0.05, foamRec: 0.1,
  // longK: the long (600 and 85 m) tiles' folds steepen the 12 m waves riding them, so a 12 m cell breaks sooner on a long crest
  // and later in its trough: its turbulence read as jS + longK (jL − 1). The long folds never cap by themselves: their folds are
  // metres wide and last as long as the crest passes, so they drew 10 m solid white slabs with holes, steady in every frame.
  // 0.25: at 8 m/s the 85 m tile's deepest 1 % sits 0.15 under 1, so a long crest lowers a cell's turbulence by 0.04 (the 12 m
  // tile's 1 % to about its 2 % quantile); at 0.5 one cap on a long crest still grew to 4 m of solid white
  longK: 0.25,
  foamTint: Object.freeze([0.62, 0.78, 0.82]), foamBright: 0.85,
  // the crest's light (Ultra's uSSS.x = 1.6; the crest's height: η / Hs × crestM, a demo-ocean crest's metres; v1's thin-crest gain)
  sssPeak: 1.6, crestM: 3.0, thin: 2.2,
  // the glint (Ultra's GGX floor 0.015; FACETS 2e4 per m²); the moon's glitter: the twinkle smoothed, 0.4 draws a second (Ultra 3),
  // crossfaded, the count's ratio capped at 3 (Ultra 300), cells 4 footprints and up (Ultra 2); glitterNear its fade-in (m)
  // glitterFull: the facets a cell must expect (its Poisson mean) for its count to show in full. A cell is 8 to 16 footprints
  // along the view and many more across it at a grazing look, so a cell drawn at its count is a flat block on screen. One that
  // expects under a facet is mostly empty with a rare one or two: the empty cells dimmed the glint to 0.65 and the lit ones
  // raised it to 1.7 (the cap), a patchwork of pale and dim tiles in the broad low-sun glint over the shallows and along the
  // dusk path's edges (and its mean fell to about 0.75: the cap cut the rare count). Under glitterFull the cell's count shows in
  // proportion to its mean, so no cell shows more contrast than a cell of glitterFull facets does (the drawn glint's spread
  // from cell to cell at most about 0.075, its mean 1 at any count)
  // the backlit crest glow (web-ocean-3d, https://github.com/2600th/web-ocean-3d @ 9a165f2, src/ocean/OceanMaterial.ts
  // 1020-1090 and its SSS block, MIT, copyright (c) 2026 Pranshul Chandhok and the Web Ocean 3D contributors;
  // LICENSES/web-ocean-3d-MIT.txt): sun through the thin top of a wave toward an eye looking into the light. A Henyey-Greenstein
  // lobe (g 0.72, normalised to peak 1) times a wrapped away-from-sun term on the footprint's mean normal (no crawl along the crest
  // line), times Beer-Lambert through the water the light crossed (thin at the crest, thick down the face, by the wave's height
  // over the sea's Hs here) with Tahoe's own K. The hue is Tahoe's: a clear blue-cyan, never the ocean's teal.
  // wind: none under w0 m/s (glassy water has no crests), full from w1. k: its brightness against the sun's light on white
  crest: Object.freeze({ g: 0.72, wrap: 0.45, thin: 0.22, thick: 4.2, hsMin: 0.05, hue: Object.freeze([0.16, 0.64, 0.95]), k: 1.6, wind: Object.freeze([1.5, 7.0]) }),
  // the wave's body ("jelly"; web-ocean-3d's body terms, same source and notice): the column's light follows the long waves'
  // facing to the sun (relief, centred on the sun's height so a flat sea keeps its value, clamped) and the wave's height (troughs
  // darker, faces lighter, by the height over Hs); the thin upper water carries skylight sideways whatever the sun does (glow,
  // by height squared); and the crest blend (after Sea of Thieves, SIGGRAPH 2018): a crest seen toward the light goes toward
  // the scatter hue at the sky's own brightness, over the mirror as well as the body (peak: where on the wave it starts and is
  // full, height over Hs; cross: the lobe's share cross-lit; blend, max: how far). The deep navy is the trough's colour
  jelly: Object.freeze({ relief: 3.0, reliefClamp: Object.freeze([0.4, 1.6]), trough: 0.3, glow: 0.9, peak: Object.freeze([0.12, 0.75]), cross: 0.32, blend: 0.32, lift: 1.0, max: 0.5 }),
  glintFloor: 0.015, facets: 2e4, rate: 0.4, mMax: 3, cellLog: 2, glitterNear: Object.freeze([4, 30]), glitterFull: 6,
  // the sun's facets (sunSpark): its glint is the sun's mirror image in the facets the pixel holds, each as bright as the sun, so
  // the roll-off acts on a facet, never on their mean (rolled off as a mean, a broad low-sun path sat at the ceiling: one flat
  // white sheet). The facets are a Poisson-like scatter, not a lattice: one round spot of a world cell (2^cell footprints, the
  // cells turned rot rad off the world's axes) may sit anywhere in it, so a pixel reads its own cell and the 3 nearest (a spot
  // never reaches past half a cell); with one spot a cell held off its edges by its radius, the near path read as a dot grid in
  // rows. A cell is lit with the chance a facet falls in it, 1 − e^−λ, softly (litW: a facet turning in or out of
  // the sun grows or fades, never pops, as the pixel's λ moves with the wave); its spot carries the cell's light × a long-tailed
  // weight, (−ln u)^1.5 / Γ(2.5) (mean 1: a few bright sparks, many faint), its radius rMin r to r of the cell (edge soft over soft × the
  // footprint, at most softMax of the cell), stretched along the view by up to stretch at a grazing look (a facet's glint drawn
  // out toward the horizon); it lives on its own clock (rate per s, ± rateJit), rising and fading as 2 sin²(π u), and draws a
  // new place at each fade's end. A cell expecting dense facets (λ over dense[0] to dense[1]) fills evenly. gainMax bounds a
  // lone spark in the lobe's far tail. The mean over cells stays the lobe's. The moon keeps the glitter above
  // the waves (sparkWave): the glint's lobe is floored broad (glintSigma2: half the clean sea's slopes), so on the resolved waves
  // its light barely followed the facets' tilt and the sparks sat evenly on crest and trough. The sparks follow a lobe sharp × as
  // narrow over the pixel's own normal, rescaled by the two lobes' means over the resolved slopes (res × the clean sea's per-axis
  // slope variance less the pixel's unresolved), so the path keeps its breadth and brightness and its light sits on the faces
  // turned to the sun; at most waveMax × the mean
  spark: Object.freeze({ cell: 2, rot: 0.55, r: 0.26, rMin: 0.4, soft: 0.7, softMax: 0.1, stretch: 1.5, dense: Object.freeze([3, 20]), gainMax: 400,
    rate: 0.8, rateJit: 0.4, litW: 0.15, sharp: 0.55, res: 1.0, waveMax: 10 }),
  // the whitecaps' folds of the 12 m tile read through world cells (foldCells): every copy of the tile folded in step, so its
  // foam drew white dots on a 12 m lattice that flashed together (seen at dusk, 2026-11-15). Cells of 6.1 m (no common
  // period with any tile), turned 0.55 rad off the tile's axes, each reading the tile at its own random place; the fold fades
  // out over the outer 0.08 of a cell, so no foam is cut by a cell's edge. Each cell also breaks on its own clock: a cycle of
  // 3–7 s at a random phase, the fold let through from 0.2 to 0.6 of it (faded in and out over 0.2: the foam erodes away,
  // never pops), so the cells reading one fold of the tile never whiten together. Past a footprint of 0.3 m the caps fade to
  // half by 1.5 m: the far, grazing water's specks are where a lattice read first
  foldCell: 6.1, foldRot: 0.55, foldEdge: 0.08, foldCycle: Object.freeze([3, 7]), foldOpen: Object.freeze([0.2, 0.6, 0.2]),
  foldFar: Object.freeze([0.3, 1.5, 0.5]),
  // the whitecaps' J0: the 12 m tile's own quantile every j0Every-th read (every 4th texel), glided to at j0Ease a read, at
  // (at 7.7 m/s) coverK / foldShare of Monahan's W: foldShare gives back what the cells' edges, clocks and far fade hold back and what the
  // old J0 drew over its aim (its stale reads sat high: ≈ 0.6 % of the tile under it, not 0.17 %), and since the long tiles' folds
  // no longer cap by themselves (longK) the share they drew: 0.065 keeps the whitecaps' pixels at 1.67 % of the water (1.60 % with
  // the long folds' slabs, 0.28 % without them at 0.17) over 3 s at 13:00, 15.4 kn, the Boat view on the open lake. capLaw: the share follows the wind as the old J0
  // did in practice, not Monahan's U^3.41 (its few texels and stale reads flattened the law): as tuned at 7.7 m/s, × (U / 7.7);
  // the whitecaps' pixels at 10 m/s are then 1.2× before (2.3× at U^3.41)
  foldShare: 0.065, capLaw: Object.freeze([7.7, 1.0]), j0Every: 4, j0Ease: 0.3,
  // a storm's whitecaps break along the crests (stormCapDensity, crestStretch; the foam map's injection): the 12 m folds read
  // through cells drawn out stretch × along the crests, J0 raised by shift, weighted by smoothstep(z0, z1, η / Hs) of the 85 and
  // 12 m waves (η Gaussian with σ = Hs / 4: the top fifth of the sea), so a cap is a short white line on a crest, never in a
  // trough; [z0, z1, shift, stretch], tuned to about 0.6 × Monahan's share at the default storm (v2/notes/water.md)
  stormCrest: Object.freeze([0.28, 0.58, 0.085, 3]),
});
// the foam texture: Ultra bakes 512² RGBA8; the water's fragment stage is at WebGPU's 16 sampled textures, so v2 bakes it at
// 256² into one more layer of the slope array (render/water.js: layer FOAM_LAYER = the cascades' count, never written by the
// sim's passes, whose dispatches cover the cascades' layers only), mipped with the same box filter. 3.5 cm texels on the 9 m tile
export const FOAM_TEX = 256;

const sat = (x) => Math.min(Math.max(x, 0), 1);
import { smooth } from '../../src/sim/core/math.js'; export { smooth };
import { AA } from './water-aa.js';
// 2: the slope gain of a tile whose bay share is s
export const slopeBoost = (share, k = SURF.baySlope) => Math.sqrt(1 + (k * k - 1) * sat(share));
// 3: the short tiles' modulation at height eta (m) on a sea of significant height hs (m)
export const modulate = (eta, hs) => Math.min(Math.max(1 + SURF.mtf * eta / Math.max(hs, 0.03), SURF.mtfLo), SURF.mtfHi);
// 3: v1's Smith masking on the mirror (the WGSL smithMask's twin): nv the view's cosine on the normal, m2 the total mean-square slope
export function smithMask(nv, m2) {
  const am = Math.max(nv, 0.001) / (Math.sqrt(Math.max(1 - nv * nv, 1e-6)) * Math.sqrt(Math.max(m2, 1e-6)));
  const t = 1 / (1 + 0.3275911 * am), ex = Math.exp(-am * am);
  const erf = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * ex;
  return Math.max(1 / ((erf - 1) * 0.5 + ex / (am * 2 * Math.sqrt(Math.PI)) + 1), SURF.maskFloor);
}
// 3: how much the mirror's ray follows the pixel's own normal at a footprint fp (m)
export const nearRay = (fp) => 1 - smooth(SURF.nearRay[0], SURF.nearRay[1], fp);
// 2: the share of the slope gain a pixel whose footprint's minor axis is fp (m) draws on tile t (0: the 85 m tile, 1: the 12 m;
// the shader's bst)
export const boostReach = (fp, t) => 1 - smooth(0.5 * SURF.boostReach[t], SURF.boostReach[t], fp);
// 5: Ultra's erosion: the foam's cover over a pattern value p (0–1) at density d (0–1)
export const foamCover = (d, p) => (d > 0 ? smooth(SURF.foamBias[0] - d, SURF.foamBias[1] - d, p) * Math.sqrt(d) : 0);
// 5: v1's whitecap coverage: Monahan's share of the water at wind U (m/s), the threshold J0 that share of the turbulence
// falls under (values: a Float32Array, sorted in place), the wind's onset ramp
export const monahan = (U) => SURF.monahan[0] * Math.pow(Math.max(U, 0), SURF.monahan[1]);
export function whitecapJ0(values, U, k = SURF.coverK) { values.sort(); return values[Math.min(values.length - 1, Math.max(0, Math.floor(k * monahan(U) * values.length)))]; }
export const foamWind = (U) => smooth(SURF.onset[0], SURF.onset[1], U);
// the light breeze's share of a cap's density (render/water.js lightK): lightCap[2] under a mean of lightCap[0] m/s, 1 past lightCap[1]
export const capLight = (U) => SURF.lightCap[2] + (1 - SURF.lightCap[2]) * smooth(SURF.lightCap[0], SURF.lightCap[1], U);
// 5: J0 after n reads gliding from j toward aim at SURF.j0Ease a read
export const j0Glide = (j, aim, n = 1) => aim + (j - aim) * (1 - SURF.j0Ease) ** Math.max(0, n);
// 5: the share of the 12 m tile under J0 at wind U (m/s): SURF.capLaw's, the whitecaps' coverage the old J0 drew in practice
export const capShare = (U) => (SURF.coverK / SURF.foldShare) * monahan(SURF.capLaw[0]) * Math.pow(Math.max(U, 0) / SURF.capLaw[0], SURF.capLaw[1]);
// 5: J0 from the whole 12 m tile as it is now: the turbulence (channel 3 of n RGBA texels from offset o, every stride-th
// texel) under which that share of the tile falls, by a histogram over [0.3, 1) (one pass, no sort; hist: a
// Uint32Array, reused). The tile holds only a few deep folds at a time, so the share under a fixed J0 swings 3× within
// seconds and every cap on the lake whitened and cleared together; at the tile's own quantile its share stays put
export const J0_HIST = Object.freeze({ lo: 0.3, hi: 1, bins: 700 });
export function whitecapJ0Field(f, o, n, stride, share, hist) {
  const { lo, hi, bins } = J0_HIST, sc = bins / (hi - lo);
  hist.fill(0); let m = 0;
  for (let i = 0; i < n; i += stride) { m++; const v = f[o + i * 4 + 3]; if (v < hi) hist[Math.max(0, Math.floor((v - lo) * sc))]++; }
  const want = share * m; let c = 0;
  for (let b = 0; b < bins; b++) { const h = hist[b]; if (h > 0 && c + h >= want) return lo + (b + (want - c) / h) / sc; c += h; }
  return hi;
}
// Ultra's foam density from the fold's depth under J0 (the turbulence: the Jacobian, recovering from a fold at rec / s: its age)
export const foamDensity = (jac, j0) => sat((j0 - jac) / SURF.foamSpan);
// a whitecap's density (the shader's capDens): the 12 m cell's turbulence jS (foldCells x) and its weight open (y), steepened by
// the long tiles' turbulence jL here (SURF.longK); J0 the 12 m tile's own quantile
export const capDensity = (jS, open, jL, j0) => sat((j0 - (jS + SURF.longK * (jL - 1))) / SURF.foamSpan) * open;
// a storm's cap (the shader's stormCapDens): the fold's density under J0 raised by SURF.stormCrest's shift, on the crests only
// (eta the 85 and 12 m waves' height here over their Hs)
export const stormCapDensity = (jS, open, jL, j0, eta, hs) => capDensity(jS, open, jL, j0 + SURF.stormCrest[2]) * smooth(SURF.stormCrest[0], SURF.stormCrest[1], eta / Math.max(hs, 0.05));
// the point (x, z) m with its across-wind part (wind travelling along unit wx, wz) shrunk by SURF.stormCrest's stretch (the shader's
// crestStretch): fold cells read there are drawn out that much along the crests
export function crestStretch(x, z, wx, wz) {
  const a = x * wx + z * wz, c = (z * wx - x * wz) / SURF.stormCrest[3];
  return [a * wx - c * wz, a * wz + c * wx];
}
// 5: the JS twin of foldCells' cell and weight: the tile coordinate (m, in [0, L)) the point at world x, z reads for the
// whitecaps' fold, and the fold's weight there (0 at a cell's edge, 1 inside); the hash is the shader's suHash12 (f32 there)
const hash12 = (x, y) => { let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fract((a + b) * c); };
export function foldCell(x, z, L = 12) {
  const cr = Math.cos(SURF.foldRot), sr = Math.sin(SURF.foldRot);
  const qx = (cr * x - sr * z) / SURF.foldCell, qz = (sr * x + cr * z) / SURF.foldCell;
  const ix = Math.floor(qx), iz = Math.floor(qz), fx = qx - ix, fz = qz - iz;
  const ox = hash12(ix + 0.37, iz + 0.37) * L, oz = hash12(ix * 1.73 + 11.1, iz * 1.73 + 11.1) * L;
  const e = Math.min(fx, 1 - fx, fz, 1 - fz);
  return { u: (((x + ox) % L) + L) % L, v: (((z + oz) % L) + L) % L, weight: smooth(0, SURF.foldEdge, e), cell: `${ix},${iz}`, ix, iz };
}
// 5: the JS twin of foldGate: the cell's clock (0: the fold held back, 1: let through) at time t (s)
export function foldGate(ix, iz, t) {
  const [c0, c1] = SURF.foldCycle, [o0, o1, of] = SURF.foldOpen;
  const T = c0 + (c1 - c0) * hash12(ix * 0.79 + 19.3, iz * 0.79 + 19.3), u = fract(t / T + hash12(ix * 2.31 + 5.7, iz * 2.31 + 5.7));
  return smooth(o0 - of, o0, u) * (1 - smooth(o1, o1 + of, u));
}
// the JS twins of the glint's glitter (SURF_FNS_WGSL suGlitterGain, suPoisson, glitter; the hash is suHash12, f32 there):
// one cell's gain from its facet count and mean lam, and the glitter's gain at world (x, z) for a footprint fw (m) with `per`
// facets a square metre in the sun's direction (the shader's per: from the lobe's D, n·h and v·h) at time t (s)
export const glitterGain = (count, lam) => 1 + Math.min(lam / SURF.glitterFull, 1) * (Math.min(count / Math.max(lam, 1e-4), SURF.mMax) - 1);
export function poissonCount(lam, u) {
  if (lam > 6) return Math.max(0, lam + Math.sqrt(lam) * Math.log(u / (1 - u)) / 1.702);
  let p = Math.exp(-lam), F = p, n = 0;
  for (let k = 0; k < 14; k++) { if (u <= F) break; n += 1; p *= lam / n; F += p; }
  return n;
}
export function glitterAt(x, z, fw, per, t) {
  const lf = Math.log2(Math.max(fw, 1e-3)) + 1 + SURF.cellLog, l0 = Math.floor(lf);
  const cl = (u) => Math.min(Math.max(u, 1e-4), 0.9999);
  let m = 0;
  for (let j = 0; j < 2; j++) {
    const l = l0 + j, sz = 2 ** l, cx = Math.floor(x / sz), cz = Math.floor(z / sz), lam = per * sz * sz;
    const tt = t * SURF.rate + hash12(cx + l * 17.17, cz + l * 17.17) * 64, it = Math.floor(tt), f = tt - it;
    const n0 = poissonCount(lam, cl(hash12(cx * 1.31 + it * 3.7, cz * 1.31 + it * 3.7)));
    const n1 = poissonCount(lam, cl(hash12(cx * 1.31 + (it + 1) * 3.7, cz * 1.31 + (it + 1) * 3.7)));
    m += (j === 0 ? 1 - (lf - l0) : lf - l0) * glitterGain(n0 + (n1 - n0) * f * f * (3 - 2 * f), lam);
  }
  return m;
}
// the JS twins of suFacetsPer and sunSpark (SURF.spark; the hash is suHash12, f32 there): the facets a square metre, and the
// sun's facet gain at world (x, z) for a footprint fw (m), per facets a square metre, at time t (s)
export const facetsPer = (D, nh, vh) => SURF.facets * D * nh * 6.8e-5 / (4 * Math.max(vh, 0.05));
// the mean of a soft lit test, clamp((cov − u) / 2w + 1/2), over u uniform in [0, 1] (sunSpark divides by it: its mean stays 1)
export const litMean = (c, w) => (c < w ? (c + w) ** 2 / (4 * w) : c > 1 - w ? 1 - (1 + w - c) ** 2 / (4 * w) : c);
// vd: the view's horizontal direction (unit, world x z), gz: the grazing share (0 overhead, 1 at the horizon)
export function sunSparkAt(x, z, fw, per, t, vd = [0, 1], gz = 0) {
  const S = SURF.spark, lf = Math.log2(Math.max(fw, 1e-3)) + S.cell, l0 = Math.floor(lf);
  const sm = (a, b, v) => { const u = Math.min(Math.max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
  const cr = Math.cos(S.rot), sr = Math.sin(S.rot), rx = x * cr + z * sr, rz = -x * sr + z * cr;
  const vx = vd[0] * cr + vd[1] * sr, vz = -vd[0] * sr + vd[1] * cr, st = 1 + (S.stretch - 1) * gz;
  let m = 0;
  for (let j = 0; j < 2; j++) {
    const l = l0 + j, sz = 2 ** l, px = rx / sz, pz = rz / sz, lam = per * sz * sz;
    const cov = Math.max(1 - Math.exp(-lam), 1e-6), dense = sm(S.dense[0], S.dense[1], lam), lm = litMean(cov, S.litW);
    const e = Math.min(Math.max(S.soft * fw / sz, 0.02), S.softMax);
    const bx = Math.floor(px - 0.5), bz = Math.floor(pz - 0.5);
    let g = 0;
    for (let k = 0; k < 4; k++) {
      const cx = bx + (k & 1), cz = bz + (k >> 1), kx = cx + l * 17.17, kz = cz + l * 17.17;
      const tt = t * S.rate * (1 + S.rateJit * (2 * hash12(kx * 0.91 + 2.3, kz * 0.91 + 2.3) - 1)) + hash12(kx, kz) * 64;
      const it = Math.floor(tt), env = 2 * Math.sin(Math.PI * (tt - it)) ** 2;
      const hx = kx + it * 3.7, hz = kz + it * 5.3;
      const lit = Math.min(Math.max((cov - hash12(hx * 1.31, hz * 1.31)) / (2 * S.litW) + 0.5, 0), 1);
      if (lit <= 0) continue;
      const ux = hash12(hx + 0.7, hz + 0.7), uz = hash12(hx * 0.77 + 3.1, hz * 0.77 + 3.1);
      const r = S.r * (S.rMin + (1 - S.rMin) * hash12(hx * 1.91 + 5.3, hz * 1.91 + 5.3));
      const wt = (-Math.log(Math.max(hash12(hx * 2.31 + 1.9, hz * 2.31 + 1.9), 1e-3))) ** 1.5 / 1.32934;
      const dx = px - cx - ux, dz = pz - cz - uz, da = dx * vx + dz * vz, db = -dx * vz + dz * vx;
      const spot = (1 - sm(r - e, r + e, Math.hypot(da / st, db))) / (Math.PI * (r * r + 0.2 * e * e) * st);
      g += lit * Math.min(spot * wt * env / lm, S.gainMax);
    }
    m += (j === 0 ? 1 - (lf - l0) : lf - l0) * ((1 - dense) * g + dense);
  }
  return m;
}
// sparkWave's JS twin: the gain on the broad lobe that turns it to the sharp one over the pixel's normal, the means matched over
// the resolved slopes. nh: n · h, hy: h's height (n · h of the flat sea), a2: the broad lobe's mean-square slope, s2: the pixel's
// unresolved per-axis slope variance, windMs: the wind
export function sparkWave(nh, hy, a2, s2, windMs) {
  const S = SURF.spark, as = S.sharp * a2;
  const sr = Math.max(S.res * (0.5 * (AA.cox[0] * Math.max(windMs, AA.minWind) + AA.cox[1]) - s2), 0);
  const t2n = (1 - nh * nh) / Math.max(nh * nh, 1e-4), t20 = (1 - hy * hy) / Math.max(hy * hy, 1e-4);
  const lg = -t2n * (1 / as - 1 / a2) + Math.log(a2 / as) + Math.log((as + 2 * sr) / (a2 + 2 * sr)) + t20 * (1 / (as + 2 * sr) - 1 / (a2 + 2 * sr));
  return Math.exp(Math.min(lg, Math.log(S.waveMax)));
}
// the whitecaps' cover at a pattern value p: Ultra's erosion of the density, its solid-foam opacity, the wind's share
export function capCover(jac, j0, U, p, fh = 0.5) {
  const d = foamDensity(jac, j0), solid = smooth(0.2, 0.9, d * (0.55 + 0.7 * fh));
  return foamCover(d, p) * (0.8 + 0.2 * solid) * foamWind(U);
}
// 5: v2's turbulence (render/water.js ASSEMBLE_WGSL): it follows the Jacobian down at once and recovers at rec / s (the foam's age)
export const turbStep = (prev, jac, dt, rec) => Math.min(jac, prev + dt * rec / Math.max(jac, 0.5));

// 5: the JS twin of the bake's lace channel (FOAM_BAKE_WGSL, Ultra's FOAM): tileable Voronoi at 9, 23 and 61 cells
const fract = (x) => x - Math.floor(x);
const modp = (x, p) => x - p * Math.floor(x / p);
function hash22(px, py) {
  let a = fract(px * 0.1031), b = fract(py * 0.1030), c = fract(px * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return [fract((a + b) * c), fract((a + c) * b)];
}
export function voronoi(x, y, period) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  let f1 = 8, f2 = 8;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const [ox, oy] = hash22(modp(ix + i, period), modp(iy + j, period));
    const d = Math.hypot(i + ox - fx, j + oy - fy);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
export function foamLace(u, v) {
  const a = voronoi(u * 9, v * 9, 9), b = voronoi(u * 23 + 0.5, v * 23 + 0.5, 23), c = voronoi(u * 61, v * 61, 61);
  const lace = 1 - smooth(0, 0.22, a[1] - a[0]), fine = 1 - smooth(0, 0.16, b[1] - b[0]), bubbles = smooth(0.55, 0.15, c[0]);
  return sat((lace * 0.55 + fine * 0.3 + bubbles * 0.25 + (1 - a[0]) * 0.25) * 0.85);
}

// the shader's side: SURF_WGSL needs PI (render/water.js) and the frame's F
// the crest glow's JS twins (render/water.js WGSL: crestPhase and its crest block): the Henyey-Greenstein lobe normalised to
// peak 1, and the backlit term's scalar (no colour, no sun): hRel the long waves' height over Hs, U the local wind (m/s),
// cosT the view ray against the sun (1: looking into it), nDotS the footprint's mean normal against the sun, thick-path transmittance
// on Tahoe's green K (0.089 /m: the brightest channel of the hue)
export function crestPhase(cosT, g = SURF.crest.g) { const gg = g * g, d = Math.max(1 + gg - 2 * g * cosT, 1e-4); return (1 - gg) / (4 * Math.PI * d * Math.sqrt(d)) * (4 * Math.PI * (1 - g) ** 3 / (1 - gg)); }
export function crestBacklit({ hRel, U, cosT, nDotS, K = 0.089 }) {
  const C = SURF.crest, hA = sat(hRel), windK = smooth(C.wind[0], C.wind[1], U), away = sat((C.wrap - nDotS) / (1 + C.wrap));
  return C.k * windK * crestPhase(cosT) * away * hA * Math.exp(-K * (C.thick + (C.thin - C.thick) * hA));
}
export const SURF_WGSL = `
const SU_MTF = ${SURF.mtf.toFixed(3)}; const SU_MTF_LO = ${SURF.mtfLo.toFixed(3)}; const SU_MTF_HI = ${SURF.mtfHi.toFixed(3)};
const SU_NEAR0 = ${SURF.nearRay[0].toFixed(3)}; const SU_NEAR1 = ${SURF.nearRay[1].toFixed(3)};
const SU_FS0 = ${SURF.foamScale[0].toFixed(4)}; const SU_FS1 = ${SURF.foamScale[1].toFixed(4)}; const SU_FOFF = ${SURF.foamOff.toFixed(3)};
const SU_FM0 = ${SURF.foamMix[0].toFixed(3)}; const SU_FM1 = ${SURF.foamMix[1].toFixed(3)};
const SU_LONGK = ${SURF.longK.toFixed(3)}; const SU_SCREST = vec4f(${SURF.stormCrest.map((v) => v.toFixed(3)).join(', ')});
const SU_FB0 = ${SURF.foamBias[0].toFixed(3)}; const SU_FB1 = ${SURF.foamBias[1].toFixed(3)}; const SU_FSPAN = ${SURF.foamSpan.toFixed(4)};
const SU_ON0 = ${SURF.onset[0].toFixed(2)}; const SU_ON1 = ${SURF.onset[1].toFixed(2)};
const SU_LIGHT = vec3f(${SURF.lightCap.map((v) => v.toFixed(2)).join(', ')});
const SU_FTINT = vec3f(${SURF.foamTint.map((v) => v.toFixed(3)).join(', ')}); const SU_FBRIGHT = ${SURF.foamBright.toFixed(3)};
const SU_SSS = ${SURF.sssPeak.toFixed(3)}; const SU_CREST = ${SURF.crestM.toFixed(3)}; const SU_THIN = ${SURF.thin.toFixed(3)};
const CR_G = ${SURF.crest.g.toFixed(4)}; const CR_NORM = ${(4 * Math.PI * (1 - SURF.crest.g) ** 3 / (1 - SURF.crest.g ** 2)).toFixed(6)}; const CR_WRAP = ${SURF.crest.wrap.toFixed(3)};
const CR_THIN = ${SURF.crest.thin.toFixed(3)}; const CR_THICK = ${SURF.crest.thick.toFixed(3)}; const CR_HSMIN = ${SURF.crest.hsMin.toFixed(3)}; const CR_K = ${SURF.crest.k.toFixed(4)};
const CR_HUE = vec3f(${SURF.crest.hue.map((v) => v.toFixed(3)).join(', ')}); const CR_W0 = ${SURF.crest.wind[0].toFixed(2)}; const CR_W1 = ${SURF.crest.wind[1].toFixed(2)};
const JE_RELIEF = ${SURF.jelly.relief.toFixed(3)}; const JE_RLO = ${SURF.jelly.reliefClamp[0].toFixed(3)}; const JE_RHI = ${SURF.jelly.reliefClamp[1].toFixed(3)}; const JE_TROUGH = ${SURF.jelly.trough.toFixed(3)};
const JE_GLOW = ${SURF.jelly.glow.toFixed(4)}; const JE_P0 = ${SURF.jelly.peak[0].toFixed(3)}; const JE_P1 = ${SURF.jelly.peak[1].toFixed(3)}; const JE_CROSS = ${SURF.jelly.cross.toFixed(3)};
const JE_BLEND = ${SURF.jelly.blend.toFixed(4)}; const JE_LIFT = ${SURF.jelly.lift.toFixed(3)}; const JE_MAX = ${SURF.jelly.max.toFixed(3)};
const SU_GFLOOR = ${SURF.glintFloor.toFixed(4)}; const SU_FACETS = ${SURF.facets.toFixed(1)}; const SU_RATE = ${SURF.rate.toFixed(3)};
const SU_MMAX = ${SURF.mMax.toFixed(2)}; const SU_CELL = ${SURF.cellLog.toFixed(1)};
const SP_CELL = ${SURF.spark.cell.toFixed(1)}; const SP_R = ${SURF.spark.r.toFixed(3)}; const SP_RMIN = ${SURF.spark.rMin.toFixed(3)};
const SP_SOFT = ${SURF.spark.soft.toFixed(3)}; const SP_EMAX = ${SURF.spark.softMax.toFixed(3)}; const SP_GMAX = ${SURF.spark.gainMax.toFixed(1)};
const SP_D0 = ${SURF.spark.dense[0].toFixed(2)}; const SP_D1 = ${SURF.spark.dense[1].toFixed(2)};
const SP_ROT_C = ${Math.cos(SURF.spark.rot).toFixed(6)}; const SP_ROT_S = ${Math.sin(SURF.spark.rot).toFixed(6)}; const SP_STRETCH = ${SURF.spark.stretch.toFixed(3)};
const SP_RATE = ${SURF.spark.rate.toFixed(3)}; const SP_RJIT = ${SURF.spark.rateJit.toFixed(3)}; const SP_LITW = ${SURF.spark.litW.toFixed(3)};
const SP_COX_A = ${AA.cox[0]}; const SP_COX_B = ${AA.cox[1]}; const SP_MINW = ${AA.minWind.toFixed(2)};
const SP_SHARP = ${SURF.spark.sharp.toFixed(3)}; const SP_RES = ${SURF.spark.res.toFixed(3)}; const SP_LWMAX = ${Math.log(SURF.spark.waveMax).toFixed(5)};
const SU_GFULL = ${SURF.glitterFull.toFixed(2)}; const SU_GN0 = ${SURF.glitterNear[0].toFixed(1)}; const SU_GN1 = ${SURF.glitterNear[1].toFixed(1)}; const SU_MASK = ${SURF.maskFloor.toFixed(3)};
const SU_FCELL = ${SURF.foldCell.toFixed(3)}; const SU_FR_C = ${Math.cos(SURF.foldRot).toFixed(6)}; const SU_FR_S = ${Math.sin(SURF.foldRot).toFixed(6)}; const SU_FEDGE = ${SURF.foldEdge.toFixed(3)};
const SU_FCY0 = ${SURF.foldCycle[0].toFixed(2)}; const SU_FCY1 = ${SURF.foldCycle[1].toFixed(2)}; const SU_FO0 = ${SURF.foldOpen[0].toFixed(3)}; const SU_FO1 = ${SURF.foldOpen[1].toFixed(3)}; const SU_FOF = ${SURF.foldOpen[2].toFixed(3)};
const SU_FFAR0 = ${SURF.foldFar[0].toFixed(3)}; const SU_FFAR1 = ${SURF.foldFar[1].toFixed(3)}; const SU_FFARK = ${SURF.foldFar[2].toFixed(3)};
struct Surf { hs: vec4f, share: vec4f, reach: vec4f }   // hs.xyz each displacement tile's Hs at the boat (m), hs.w the parts on (SURF_BITS; 0: the water before); share.xyz the boat's bay shares, share.w the whitecaps' J0; reach.xy the slope gain's reach on the 85 and 12 m tiles (m of footprint)
fn suOn(bit: u32) -> bool { return (u32(SU.hs.w) & bit) != 0u; }`;
// the parts, one bit each (render/water.js water.m1bits: the ablations and the per-part A/B; water.m1 = true sets them all)
export const SURF_BITS = Object.freeze({ boost: 1, mtf: 2, near: 4, mask: 8, glint: 16, glitter: 32, foam: 64, sss: 128, boostMirror: 256, crest: 512, jelly: 1024, air: 2048 });
export const SURF_ALL = Object.values(SURF_BITS).reduce((a, b) => a | b, 0);
// the default: every part but boostMirror (the slope gain on the mirror's mean ray too, v1's: the reflection's lookups then
// swing with the doubled slope and the flicker metric's jumps at the 12 m start pose rose 0.53 % → 1.86 %; on the Fresnel, the
// glint and the roughness alone, 0.54 %: the broad, steady mirror the owner asked for keeps its ray)
export const SURF_DEFAULT = SURF_ALL & ~SURF_BITS.boostMirror;
export const SURF_FNS_WGSL = `
// web-ocean-3d's scattering lobe (MIT, notice above): Henyey-Greenstein at CR_G, normalised so its peak (looking straight into
// the sun) is 1; its tail keeps a little glow off-axis, so the term never snaps off as the sun leaves the frame's back half
fn crestPhase(cosT: f32) -> f32 { let gg = CR_G * CR_G; let d = max(1.0 + gg - 2.0 * CR_G * cosT, 1e-4); return (1.0 - gg) / (4.0 * 3.14159265 * d * sqrt(d)) * CR_NORM; }
fn slopeBoost(s: f32, k2m1: f32) -> f32 { return sqrt(1.0 + k2m1 * clamp(s, 0.0, 1.0)); }   // k2m1: the gain² − 1 (SU.reach.zw)
fn mtfMod(eta: f32, hs: f32) -> f32 { return clamp(1.0 + SU_MTF * eta / max(hs, 0.03), SU_MTF_LO, SU_MTF_HI); }
// v1's Smith masking for Beckmann slopes on the mirror (src/water.js: Λ by Abramowitz–Stegun 7.1.26's erf), floored at 0.45 (the
// light a facet masks still leaves the surface off the next wave); m2 the total mean-square slope
fn smithMask(nv: f32, m2: f32) -> f32 {
  let am = max(nv, 0.001) / (sqrt(max(1.0 - nv * nv, 1e-6)) * sqrt(max(m2, 1e-6)));
  let t = 1.0 / (1.0 + 0.3275911 * am);
  let ex = exp(-am * am);
  let erf = 1.0 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * ex;
  let lam = (erf - 1.0) * 0.5 + ex / (am * 3.5449077);
  return max(1.0 / (lam + 1.0), SU_MASK);
}
fn capDens(jS: f32, open: f32, jL: f32, j0: f32) -> f32 { return clamp((j0 - (jS + SU_LONGK * (jL - 1.0))) / SU_FSPAN, 0.0, 1.0) * open; }   // capDensity's twin
// stormCapDensity's twin
fn stormCapDens(jS: f32, open: f32, jL: f32, j0: f32, eta: f32, hs: f32) -> f32 {
  return capDens(jS, open, jL, j0 + SU_SCREST.z) * smoothstep(SU_SCREST.x, SU_SCREST.y, eta / max(hs, 0.05));
}
fn crestStretch(p: vec2f, wd: vec2f) -> vec2f { let a = dot(p, wd); let c = (wd.x * p.y - wd.y * p.x) / SU_SCREST.w; return vec2f(a * wd.x - c * wd.y, a * wd.y + c * wd.x); }   // crestStretch's twin
fn foamCover(d: f32, p: f32) -> f32 { return select(0.0, smoothstep(SU_FB0 - d, SU_FB1 - d, p) * sqrt(d), d > 0.0); }
// Ultra's sun lobe: its height-correlated Smith visibility, Schlick and floor (α ≥ 0.015: the sun a small area light) over
// the total mean-square slope a2; the distribution v1's Beckmann, not Ultra's GGX: GGX's long tails greyed the whole noon sea
// round the path (the follow camera's near deep water left the navy: hue −79° → −84°, chroma 31.5 → 28.1; frameLook.page.mjs)
fn glintGGX(n: vec3f, v: vec3f, l: vec3f, a2in: f32) -> vec4f {
  let a2 = max(a2in, SU_GFLOOR * SU_GFLOOR);
  // nv floored at 0.1 (v1's glint: a grazing facet's 1 / nv lit single pixels at dusk, the path's jumps)
  let h = normalize(l + v); let nh = max(dot(n, h), 1e-3); let nl = max(dot(n, l), 0.0); let nv = max(dot(n, v), 0.1); let vh = max(dot(v, h), 0.0);
  let nh2 = nh * nh; let D = exp(-(1.0 - nh2) / (nh2 * a2)) / (PI * a2 * nh2 * nh2);
  let vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  let fs = 0.02 + 0.98 * pow(1.0 - vh, 5.0);
  return vec4f(min(D * vis * fs * nl, 40.0), D, nh, vh);
}
fn suHash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Ultra's Poisson count with mean lam from one uniform number (inverse CDF; a logistic normal for large means)
fn suPoisson(lam: f32, u: f32) -> f32 {
  if (lam > 6.0) { return max(0.0, lam + sqrt(lam) * log(u / (1.0 - u)) / 1.702); }
  var p = exp(-lam); var F = p; var n = 0.0;
  for (var k = 0; k < 14; k++) { if (u <= F) { break; } n += 1.0; p *= lam / n; F += p; }
  return n;
}
// one cell's glitter gain: its facet count over the mean lam (capped), shown in proportion to lam under SU_GFULL facets a cell
// (SURF.glitterFull: a cell that expects under a facet drew as a flat tile); glitterGain is its JS twin
fn suGlitterGain(count: f32, lam: f32) -> f32 { return mix(1.0, min(count / max(lam, 1e-4), SU_MMAX), min(lam / SU_GFULL, 1.0)); }
// Ultra's glitter: the lobe as a finite number of facets per cell (mean 1, the energy kept); the twinkle smoothed (SURF)
fn glitter(xz: vec2f, fw: f32, D: f32, nh: f32, vh: f32, t: f32) -> f32 {
  let lf = log2(max(fw, 1e-3)) + 1.0 + SU_CELL; let l0 = floor(lf);
  let per = SU_FACETS * D * nh * 6.8e-5 / (4.0 * max(vh, 0.05));
  var m = 0.0;
  for (var j = 0; j < 2; j++) {
    let l = l0 + f32(j); let sz = exp2(l); let cell = floor(xz / sz); let lam = per * sz * sz;
    let tt = t * SU_RATE + suHash12(cell + l * 17.17) * 64.0; let it = floor(tt);
    let n0 = suPoisson(lam, clamp(suHash12(cell * 1.31 + it * 3.7), 1e-4, 0.9999));
    let n1 = suPoisson(lam, clamp(suHash12(cell * 1.31 + (it + 1.0) * 3.7), 1e-4, 0.9999));
    m += select(lf - l0, 1.0 - (lf - l0), j == 0) * suGlitterGain(mix(n0, n1, smoothstep(0.0, 1.0, tt - it)), lam);
  }
  return m;
}
// the facets a square metre that mirror the sun toward the eye: the lobe's D over the sun's solid angle (6.8e-5 sr)
fn suFacetsPer(D: f32, nh: f32, vh: f32) -> f32 { return SU_FACETS * D * nh * 6.8e-5 / (4.0 * max(vh, 0.05)); }
// the sun's facets (SURF.spark; sunSparkAt is its JS twin): the gain on the lobe's mean at world xz (m) for a footprint fw (m),
// per facets a square metre, time t (s), vd the view's horizontal direction, gz the grazing share; mean 1 over cells. Two cell
// sizes blended by the footprint; a pixel reads its cell and the 3 nearest (a spot sits anywhere in its cell: no lattice)
fn suLitMean(c: f32) -> f32 {
  let w = SP_LITW;
  if (c < w) { return (c + w) * (c + w) / (4.0 * w); }
  if (c > 1.0 - w) { return 1.0 - (1.0 + w - c) * (1.0 + w - c) / (4.0 * w); }
  return c;
}
fn sunSpark(xz: vec2f, fw: f32, per: f32, t: f32, vd: vec2f, gz: f32) -> f32 {
  let lf = log2(max(fw, 1e-3)) + SP_CELL; let l0 = floor(lf);
  let rp = vec2f(xz.x * SP_ROT_C + xz.y * SP_ROT_S, -xz.x * SP_ROT_S + xz.y * SP_ROT_C);
  let vq = vec2f(vd.x * SP_ROT_C + vd.y * SP_ROT_S, -vd.x * SP_ROT_S + vd.y * SP_ROT_C); let st = 1.0 + (SP_STRETCH - 1.0) * gz;
  var m = 0.0;
  for (var j = 0; j < 2; j++) {
    let l = l0 + f32(j); let sz = exp2(l); let p = rp / sz; let lam = per * sz * sz;
    let cov = max(1.0 - exp(-lam), 1e-6); let dense = smoothstep(SP_D0, SP_D1, lam); let lm = suLitMean(cov);
    let e = clamp(SP_SOFT * fw / sz, 0.02, SP_EMAX); let b = floor(p - 0.5);
    var g = 0.0;
    for (var k = 0; k < 4; k++) {
      let cell = b + vec2f(f32(k & 1), f32(k >> 1)); let key = cell + l * 17.17;
      let tt = t * SP_RATE * (1.0 + SP_RJIT * (2.0 * suHash12(key * 0.91 + 2.3) - 1.0)) + suHash12(key) * 64.0;
      let it = floor(tt); let sn = sin(3.14159265 * (tt - it)); let env = 2.0 * sn * sn;
      let hk = key + it * vec2f(3.7, 5.3);
      let lit = clamp((cov - suHash12(hk * 1.31)) / (2.0 * SP_LITW) + 0.5, 0.0, 1.0);
      if (lit <= 0.0) { continue; }
      let c = vec2f(suHash12(hk + 0.7), suHash12(hk * 0.77 + 3.1));
      let r = SP_R * mix(SP_RMIN, 1.0, suHash12(hk * 1.91 + 5.3));
      let wt = pow(-log(max(suHash12(hk * 2.31 + 1.9), 1e-3)), 1.5) / 1.32934;
      let d = p - cell - c; let da = dot(d, vq); let db = d.y * vq.x - d.x * vq.y;
      let spot = (1.0 - smoothstep(r - e, r + e, length(vec2f(da / st, db)))) / (3.14159265 * (r * r + 0.2 * e * e) * st);
      g += lit * min(spot * wt * env / lm, SP_GMAX);
    }
    m += select(lf - l0, 1.0 - (lf - l0), j == 0) * mix(g, 1.0, dense);
  }
  return m;
}
// the sparks on the waves (SURF.spark, sparkWave's twin): the gain that turns the broad lobe (mean-square slope a2) into one
// SP_SHARP × as narrow over the pixel's normal (nh = n · h; hy = h's height), the two lobes' means matched over the resolved
// slopes (the clean sea's per-axis variance less the unresolved s2), so the light sits on the facets turned to the sun
fn sparkWave(nh: f32, hy: f32, a2: f32, s2: f32, windMs: f32) -> f32 {
  let as2 = SP_SHARP * a2;
  let sr = max(SP_RES * (0.5 * (SP_COX_A * max(windMs, SP_MINW) + SP_COX_B) - s2), 0.0);
  let t2n = (1.0 - nh * nh) / max(nh * nh, 1e-4); let t20 = (1.0 - hy * hy) / max(hy * hy, 1e-4);
  let lg = -t2n * (1.0 / as2 - 1.0 / a2) + log(a2 / as2) + log((as2 + 2.0 * sr) / (a2 + 2.0 * sr)) + t20 * (1.0 / (as2 + 2.0 * sr) - 1.0 / (a2 + 2.0 * sr));
  return exp(min(lg, SP_LWMAX));
}
// the whitecaps' fold on the 12 m tile (SURF.foldCell): x the turbulence at the cell's own place in the tile (1: no fold),
// y the weight on its foam's density (0 at the cell's edges and while its clock holds the fold back, 1 open); xz the warped
// point, L the tile (m), gx gy its derivatives, damp the depth's calm, t the time (s)
fn foldGate(id: vec2f, t: f32) -> f32 {
  let u = fract(t / mix(SU_FCY0, SU_FCY1, suHash12(id * 0.79 + 19.3)) + suHash12(id * 2.31 + 5.7));
  return smoothstep(SU_FO0 - SU_FOF, SU_FO0, u) * (1.0 - smoothstep(SU_FO1, SU_FO1 + SU_FOF, u));
}
fn foldCells(xz: vec2f, L: f32, layer: i32, gx: vec2f, gy: vec2f, damp: f32, t: f32) -> vec2f {
  let q = vec2f(SU_FR_C * xz.x - SU_FR_S * xz.y, SU_FR_S * xz.x + SU_FR_C * xz.y) / SU_FCELL;
  let id = floor(q); let f = q - id;
  let off = vec2f(suHash12(id + 0.37), suHash12(id * 1.73 + 11.1)) * L;
  let e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  let tb = textureSampleGrad(tDisp, sRep, (xz + off) / L, layer, gx / L, gy / L).w;
  return vec2f(mix(1.0, tb, damp), smoothstep(0.0, SU_FEDGE, e) * foldGate(id, t));
}`;

// 5: Ultra's foam bake (bakeTextures.js FOAM) as a compute pass at load: R the lace pattern (coverage by erosion), G the
// whitewater billow height, BA its gradient per tile (0.5 + d/duv / 64); tileable, then box-filtered mips (render/water.js MIP_WGSL);
// into layer `layer` of the array
export const FOAM_BAKE_WGSL = (layer) => `
@group(0) @binding(0) var dst: texture_storage_2d_array<rgba16float, write>;
fn hash22(p: vec2f) -> vec2f { var p3 = fract(vec3f(p.x, p.y, p.x) * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
fn modp(x: vec2f, p: f32) -> vec2f { return x - p * floor(x / p); }
fn voronoi(p: vec2f, period: f32) -> vec2f {
  let i = floor(p); let f = fract(p); var f1 = 8.0; var f2 = 8.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let o = hash22(modp(i + g, period)); let d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  } }
  return vec2f(f1, f2);
}
// cauliflower whitewater: every Voronoi cell bulges (a dome over the distance to its edge, creased where cells meet), three scales
fn billow(uv: vec2f) -> f32 {
  let a = voronoi(uv * 7.0 + 0.3, 7.0); let b = voronoi(uv * 17.0 + 0.7, 17.0); let c = voronoi(uv * 41.0 + 0.1, 41.0);
  return 0.5 * sqrt(clamp((a.y - a.x) * 2.2, 0.0, 1.0)) + 0.32 * sqrt(clamp((b.y - b.x) * 2.2, 0.0, 1.0)) + 0.18 * sqrt(clamp((c.y - c.x) * 2.2, 0.0, 1.0));
}
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= ${FOAM_TEX}u || g.y >= ${FOAM_TEX}u) { return; }
  let uv = (vec2f(g.xy) + 0.5) / ${FOAM_TEX}.0;
  let a = voronoi(uv * 9.0, 9.0); let b = voronoi(uv * 23.0 + 0.5, 23.0); let c = voronoi(uv * 61.0, 61.0);
  let lace = 1.0 - smoothstep(0.0, 0.22, a.y - a.x);
  let fine = 1.0 - smoothstep(0.0, 0.16, b.y - b.x);
  let bubbles = 1.0 - smoothstep(0.15, 0.55, c.x);   // GLSL smoothstep(0.55, 0.15, x): the edges in order (WGSL)
  let v = lace * 0.55 + fine * 0.3 + bubbles * 0.25 + (1.0 - a.x) * 0.25;
  let e = 1.0 / 1024.0;
  let gr = vec2f(billow(uv + vec2f(e, 0.0)) - billow(uv - vec2f(e, 0.0)), billow(uv + vec2f(0.0, e)) - billow(uv - vec2f(0.0, e))) / (2.0 * e);
  textureStore(dst, vec2i(g.xy), ${layer}, vec4f(clamp(v * 0.85, 0.0, 1.0), billow(uv), clamp(0.5 + gr / 64.0, vec2f(0.0), vec2f(1.0))));
}`;

// 5b (2026-12-01): the whitecaps' pattern drawn in the shader, not read from the bake: a sheet with ragged holes and round
// bubbles in world space (metres), after web-ocean-3d's foamPattern (https://github.com/2600th/web-ocean-3d @ 9a165f2,
// src/ocean/FoamPattern.ts lines 126-235 and 553-597, copyright (c) 2026 Pranshul Chandhok and the Web Ocean 3D contributors,
// MIT License, LICENSES/web-ocean-3d-MIT.txt; itself after Noniv/web-ocean's FOAM_TEX, MIT): domain-warped gradient fBm
// through a narrow smoothstep (0.4 m sheets, broken again at 15 cm), discs on a jittered grid (15, 5 and 2 cm bubbles), a
// 1 m density under all of it. Ours: an integer hash (no sin; exact far from the origin), each scale faded to its own mean
// by the pixel's footprint fp (m), not the view distance, so a far whitecap is the pattern's average and never aliases;
// the result remapped (FOAM_PROC.lo, span) onto the baked lace's histogram, so v1's coverage (Monahan's share) and the
// erosion thresholds mean the same area of white. The JS twin is what the tests call.
export const FOAM_PROC = Object.freeze({
  sheet: Object.freeze([0.06, 0.18]), mid: Object.freeze([0.025, 0.07]), fine: Object.freeze([0.008, 0.022]),   // fp (m) over which each scale fades
  mean: Object.freeze({ m1: 0.62, m2: 0.67, b3: 0.75, fine: 0.84, fineD: 0.5 }),   // each scale's mean (measured, v2/tests/foam-proc.test.mjs)
  hole: Object.freeze([0.45, 0.1, 0.38, 0.88]),   // the foam's opacity in a hole (0.45) rising to 1 over pat 0.1–0.38, its mean over the pattern 0.88
  lo: 0.085, span: 1.3,                                                                // raw → the baked lace's coverage curve (affine, fitted)
});
const imul = Math.imul;
function pHash(cx, cy, s) {
  let h = (imul(cx | 0, 0x8da6b343) ^ imul(cy | 0, 0xd8163841) ^ imul(s | 0, 0xcb1ab31f)) >>> 0;
  h = imul(h ^ (h >>> 16), 0x7feb352d) >>> 0; h = imul(h ^ (h >>> 15), 0x846ca68b) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
function gNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const q = (t) => t * t * t * (t * (t * 6 - 15) + 10), ux = q(fx), uy = q(fy);
  const g = (i, j) => { const a = pHash(ix + i, iy + j, 7) * 2 * Math.PI; return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j); };
  const a = g(0, 0) + (g(1, 0) - g(0, 0)) * ux, b = g(0, 1) + (g(1, 1) - g(0, 1)) * ux;
  return a + (b - a) * uy;
}
function gFbm(x, y, oct) { let s = 0, a = 0.5; for (let o = 0; o < oct; o++) { s += gNoise(x, y) * a; x *= 2; y *= 2; a *= 0.5; } return s; }
function bubbles(x, y, salt, rMin, rMax) {
  const qx = x + 0.9 * gNoise(x * 0.5 + salt, y * 0.5), qy = y + 0.9 * gNoise(x * 0.5 + 17 + salt, y * 0.5 + 17);
  const cx = Math.floor(qx), cy = Math.floor(qy), lx = qx - cx, ly = qy - cy;
  let v = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const hx = cx + i + salt, hy = cy + j;
    const r = rMin + (rMax - rMin) * pHash(hx, hy, 3);
    const dx = i + pHash(hx, hy, 1) * 0.9 + 0.05 - lx, dy = j + pHash(hx, hy, 2) * 0.9 + 0.05 - ly;
    v = Math.min(v, Math.hypot(dx, dy) / r);
  }
  return smooth(0.8, 1.25, v);
}
const fadeOut = (a, b, fp) => 1 - smooth(a, b, fp);
// the raw pattern at world (x, z) m for a footprint fp (m a pixel); [0, 1], high where thin foam survives longest
export function foamProcRaw(x, z, fp = 0) {
  const P = FOAM_PROC, M = P.mean, ux = x * 0.23, uz = z * 0.23;
  const dens = gFbm(ux * 4, uz * 4, 3) * 0.5 + 0.5;
  let m1 = M.m1, m2 = M.m2, b3 = M.b3, fine = M.fine, fineD = M.fineD;
  const kS = fadeOut(P.sheet[0], P.sheet[1], fp), kM = fadeOut(P.mid[0], P.mid[1], fp), kF = fadeOut(P.fine[0], P.fine[1], fp);
  if (kS > 0.001) {
    const wx = gFbm(ux * 5, uz * 5, 2), wz = gFbm(ux * 5 + 3.7, uz * 5 + 9.1, 2);
    m1 += (smooth(-0.14, 0.06, gFbm(ux * 10 + wx * 1.4, uz * 10 + wz * 1.4, 3)) - M.m1) * kS;
  }
  if (kM > 0.001) {
    const wx = gNoise(ux * 12 + 1.3, uz * 12 + 1.3), wz = gNoise(ux * 12 + 7.9, uz * 12 + 7.9);
    m2 += (smooth(-0.16, 0.04, gFbm(ux * 27 + wx * 0.45, uz * 27 + wz * 0.45, 3)) - M.m2) * kM;
    b3 += (bubbles(ux * 29, uz * 29, 0, 0.06, 0.45) - M.b3) * kM;
  }
  if (kF > 0.001) {
    const vx = x * 0.71, vz = z * 0.71;
    const g3 = bubbles(vx * 29 + 5.3, vz * 29 + 1.7, 0, 0.06, 0.45), g4 = bubbles(vx * 61, vz * 61, 31, 0.05, 0.42);
    fine += (g3 * (g4 * 0.3 + 0.7) * 0.55 + 0.45 - M.fine) * kF;
    fineD += (gFbm(vx * 16, vz * 16, 2) * 0.5 + 0.5 - M.fineD) * kF;
  }
  const big = m1 * (m2 * 0.45 + 0.55) * (b3 * 0.25 + 0.75);
  return sat(big * 0.6 + dens * 0.4) * 0.78 + sat(fine * 0.8 + fineD * 0.2) * 0.22;
}
// the holes through dense foam: the cover × the hole's opacity over its mean (so the cover's mean holds), faded to 1 with the sheets
export function foamHoles(cover, pat, fp) {
  const [h0, a, b, m] = FOAM_PROC.hole, kS = fadeOut(FOAM_PROC.sheet[0], FOAM_PROC.sheet[1], fp);
  return Math.min(cover * (m + (h0 + (1 - h0) * smooth(a, b, pat) - m) * kS) / m, 1);
}
export const foamProc = (x, z, fp = 0) => sat((foamProcRaw(x, z, fp) - FOAM_PROC.lo) / FOAM_PROC.span);
// 2026-12-02 (the clear-water round): the whitecaps' break-up. Under a few tens of metres the pattern above fades to its mean, so a
// whitecap's cover became a function of its density alone, and the density rises from nothing to full over a narrow band of the
// fold: hard-edged white slabs ("ice floes") on the water. A whitecap on a lake is a short crest of foam torn into streaks
// downwind. CAP_BREAK: streaks in the water's rest frame, along the wind (along m, across m; two octaves of gradient noise,
// anisotropic), on fixed directions binDeg apart cross-faded by the wind (as the remembered foam's streaks: no streak swings
// about the origin when the wind turns), faded to their mean (0.5) once a pixel spans their width; the density multiplied by
// (lo + span x streak), mean 1, so the caps' area holds; and far off, where the pattern no longer decides the edge, the cover
// takes the pattern's expected share at that density (a soft ramp, edge0..edge1) in place of the mean's hard threshold
export const CAP_BREAK = Object.freeze({ along: 3.2, across: 0.55, binDeg: 10, fade: Object.freeze([0.35, 0.65]),
  fp: Object.freeze([0.18, 0.55]), lo: 0.1, span: 1.8, edge: Object.freeze([0.08, 0.9]) });
// the streak field at rest-frame (x, z) m for a wind travelling along rad, footprint fp (m a pixel): 0-1, mean 0.5
export function capStreak(x, z, rad, fp = 0) {
  const C = CAP_BREAK, k = 1 - smooth(C.fp[0], C.fp[1], fp);
  if (k <= 0) return 0.5;
  const bin = C.binDeg * Math.PI / 180, fb = rad / bin, fk = Math.floor(fb), w1 = smooth(C.fade[0], C.fade[1], fb - fk), w0 = 1 - w1;
  let st = 0;
  for (let j = 0; j < 2; j++) {
    const wj = j ? w1 : w0; if (wj <= 0) continue;
    const a = (fk + j) * bin, dx = Math.cos(a), dz = Math.sin(a);
    const u = (x * dx + z * dz) / C.along, v = (-x * dz + z * dx) / C.across;
    st += (gFbm(u, v, 2) * 1.6) * wj;
  }
  st = st / Math.sqrt(w0 * w0 + w1 * w1);
  return 0.5 + (smooth(-0.5, 0.5, st) - 0.5) * k;
}
// the cover of a whitecap at density d over pattern value p, its edge soft where the pattern fades (kS: the sheets' visibility)
export function capCoverSoft(d, p, fp) {
  if (!(d > 0)) return 0;
  const kS = 1 - smooth(FOAM_PROC.sheet[0], FOAM_PROC.sheet[1], fp);
  return (smooth(SURF.foamBias[0] - d, SURF.foamBias[1] - d, p) * kS + smooth(CAP_BREAK.edge[0], CAP_BREAK.edge[1], d) * (1 - kS)) * Math.sqrt(d);
}
// the WGSL twin of foamProc (render/water.js: the whitecaps' pattern); needs smoothstep only
export const FOAM_PROC_WGSL = `
fn fpHash(c: vec2f, s: u32) -> f32 {
  var h = (bitcast<u32>(i32(c.x)) * 0x8da6b343u) ^ (bitcast<u32>(i32(c.y)) * 0xd8163841u) ^ (s * 0xcb1ab31fu);
  h = (h ^ (h >> 16u)) * 0x7feb352du; h = (h ^ (h >> 15u)) * 0x846ca68bu; h = h ^ (h >> 16u);
  return f32(h) * 2.3283064e-10;
}
fn fpNoise(p: vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a0 = fpHash(i, 7u) * 6.2831853; let a1 = fpHash(i + vec2f(1.0, 0.0), 7u) * 6.2831853;
  let a2 = fpHash(i + vec2f(0.0, 1.0), 7u) * 6.2831853; let a3 = fpHash(i + vec2f(1.0, 1.0), 7u) * 6.2831853;
  let g0 = dot(vec2f(cos(a0), sin(a0)), f); let g1 = dot(vec2f(cos(a1), sin(a1)), f - vec2f(1.0, 0.0));
  let g2 = dot(vec2f(cos(a2), sin(a2)), f - vec2f(0.0, 1.0)); let g3 = dot(vec2f(cos(a3), sin(a3)), f - vec2f(1.0, 1.0));
  return mix(mix(g0, g1, u.x), mix(g2, g3, u.x), u.y);
}
fn fpFbm(p0: vec2f, oct: i32) -> f32 { var s = 0.0; var a = 0.5; var p = p0; for (var o = 0; o < oct; o++) { s += fpNoise(p) * a; p *= 2.0; a *= 0.5; } return s; }
fn fpBubbles(p: vec2f, salt: f32, rMin: f32, rMax: f32) -> f32 {
  let q = p + 0.9 * vec2f(fpNoise(p * 0.5 + vec2f(salt, 0.0)), fpNoise(p * 0.5 + vec2f(17.0 + salt, 17.0)));
  let c = floor(q); let l = q - c; var v = 9.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let o = vec2f(f32(i), f32(j)); let h = c + o + vec2f(salt, 0.0);
    let r = mix(rMin, rMax, fpHash(h, 3u));
    v = min(v, length(o + vec2f(fpHash(h, 1u), fpHash(h, 2u)) * 0.9 + 0.05 - l) / r);
  } }
  return smoothstep(0.8, 1.25, v);
}
// the whitecaps' pattern at world xz (m) for a footprint fp (m a pixel), on the baked lace's scale
fn foamProc(p: vec2f, fp: f32) -> f32 {
  let u = p * 0.23;
  let dens = fpFbm(u * 4.0, 3) * 0.5 + 0.5;
  var m1 = ${FOAM_PROC.mean.m1.toFixed(3)}; var m2 = ${FOAM_PROC.mean.m2.toFixed(3)}; var b3 = ${FOAM_PROC.mean.b3.toFixed(3)};
  var fine = ${FOAM_PROC.mean.fine.toFixed(3)}; var fineD = ${FOAM_PROC.mean.fineD.toFixed(3)};
  let kS = 1.0 - smoothstep(${FOAM_PROC.sheet[0].toFixed(3)}, ${FOAM_PROC.sheet[1].toFixed(3)}, fp);
  let kM = 1.0 - smoothstep(${FOAM_PROC.mid[0].toFixed(3)}, ${FOAM_PROC.mid[1].toFixed(3)}, fp);
  let kF = 1.0 - smoothstep(${FOAM_PROC.fine[0].toFixed(3)}, ${FOAM_PROC.fine[1].toFixed(3)}, fp);
  if (kS > 0.001) {
    let w = vec2f(fpFbm(u * 5.0, 2), fpFbm(u * 5.0 + vec2f(3.7, 9.1), 2));
    m1 += (smoothstep(-0.14, 0.06, fpFbm(u * 10.0 + w * 1.4, 3)) - m1) * kS;
  }
  if (kM > 0.001) {
    let w = vec2f(fpNoise(u * 12.0 + 1.3), fpNoise(u * 12.0 + 7.9));
    m2 += (smoothstep(-0.16, 0.04, fpFbm(u * 27.0 + w * 0.45, 3)) - m2) * kM;
    b3 += (fpBubbles(u * 29.0, 0.0, 0.06, 0.45) - b3) * kM;
  }
  if (kF > 0.001) {
    let v = p * 0.71;
    let g3 = fpBubbles(v * 29.0 + vec2f(5.3, 1.7), 0.0, 0.06, 0.45); let g4 = fpBubbles(v * 61.0, 31.0, 0.05, 0.42);
    fine += (g3 * (g4 * 0.3 + 0.7) * 0.55 + 0.45 - fine) * kF;
    fineD += (fpFbm(v * 16.0, 2) * 0.5 + 0.5 - fineD) * kF;
  }
  let big = m1 * (m2 * 0.45 + 0.55) * (b3 * 0.25 + 0.75);
  let raw = clamp(big * 0.6 + dens * 0.4, 0.0, 1.0) * 0.78 + clamp(fine * 0.8 + fineD * 0.2, 0.0, 1.0) * 0.22;
  return clamp((raw - ${FOAM_PROC.lo.toFixed(3)}) / ${FOAM_PROC.span.toFixed(3)}, 0.0, 1.0);
}
// the whitecaps' streaks (CAP_BREAK, capStreak's twin): 0-1, mean 0.5
fn capStreak(p: vec2f, rad: f32, fp: f32) -> f32 {
  let k = 1.0 - smoothstep(${CAP_BREAK.fp[0].toFixed(3)}, ${CAP_BREAK.fp[1].toFixed(3)}, fp);
  if (k <= 0.0) { return 0.5; }
  let bin = ${(CAP_BREAK.binDeg * Math.PI / 180).toFixed(8)}; let fb = rad / bin; let fk = floor(fb);
  let w1 = smoothstep(${CAP_BREAK.fade[0].toFixed(3)}, ${CAP_BREAK.fade[1].toFixed(3)}, fb - fk); let w0 = 1.0 - w1;
  var st = 0.0;
  for (var j = 0; j < 2; j++) {
    let wj = select(w0, w1, j == 1);
    if (wj > 0.0) {
      let a = (fk + f32(j)) * bin; let dr = vec2f(cos(a), sin(a));
      st += fpFbm(vec2f(dot(p, dr) / ${CAP_BREAK.along.toFixed(3)}, (p.y * dr.x - p.x * dr.y) / ${CAP_BREAK.across.toFixed(3)}), 2) * 1.6 * wj;
    }
  }
  st = st / sqrt(w0 * w0 + w1 * w1);
  return 0.5 + (smoothstep(-0.5, 0.5, st) - 0.5) * k;
}
// a whitecap's cover (capCoverSoft's twin): the pattern's erosion near, the pattern's expected share (a soft edge) where it has faded
fn capCoverSoft(d: f32, p: f32, fp: f32) -> f32 {
  if (d <= 0.0) { return 0.0; }
  let kS = 1.0 - smoothstep(${FOAM_PROC.sheet[0].toFixed(3)}, ${FOAM_PROC.sheet[1].toFixed(3)}, fp);
  return mix(smoothstep(${CAP_BREAK.edge[0].toFixed(3)}, ${CAP_BREAK.edge[1].toFixed(3)}, d), smoothstep(SU_FB0 - d, SU_FB1 - d, p), kS) * sqrt(d);
}
fn foamHoles(cover: f32, pat: f32, fp: f32) -> f32 {
  let kS = 1.0 - smoothstep(${FOAM_PROC.sheet[0].toFixed(3)}, ${FOAM_PROC.sheet[1].toFixed(3)}, fp);
  let h = ${FOAM_PROC.hole[0].toFixed(3)} + ${(1 - FOAM_PROC.hole[0]).toFixed(3)} * smoothstep(${FOAM_PROC.hole[1].toFixed(3)}, ${FOAM_PROC.hole[2].toFixed(3)}, pat);
  return min(cover * mix(${FOAM_PROC.hole[3].toFixed(3)}, h, kS) / ${FOAM_PROC.hole[3].toFixed(3)}, 1.0);
}`;
