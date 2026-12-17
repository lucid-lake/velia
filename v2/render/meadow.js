// The meadows' ground layer (render/terrain.js calls meadowGround where the ground is grass): what a meadow reads as from a boat at
// 150 m and a glider at 30 to 300 m, with no geometry. The weight comes from the cover (NLCD's grass and herbaceous wetland, baked
// into the ground's maps beside the normal: terrain.js GROUND_WGSL gMeadow) and the ski runs; never water, sand, rock, roads, lawns
// or the forest's floor (terrain.js gates the weight). Over the photo's own light and dark:
//   kinds      wet sod (sedges, a deep bluish green, in the hollows and on the low ground at the lake), moist bunchgrass (green, its
//              panicles tan) and dry turf (straw), from a wetness field: low ground, the bake's cavity, 90, 23 and 6 m noises; all three
//              cure to straw with the season (the wet sod last)
//   patches    ez-tree's grass mask (src/app/grass.js: a blade only where a noise passes a cut) on our value noise: the ground under a
//              gap is soil, by the same field, so the gaps and the bare ground agree; the tufts' mottle at 0.5, 1.6 and 3.5 m, each faded
//              to its mean as a pixel grows past it (nothing shimmers from higher up)
//   panicles   the seed heads' tan seen across the meadow from low (the boat): fewer from above, where the green between them shows
//   sheen      the blades lean downwind (more with the wind's speed): looking downwind the eye sees their pale backs, upwind the dark
//              stems; from above the pressed blades read paler
//   waves      the gusts as bands across the wind, travelling downwind at most of its speed (the one wind: Frame.wind's speed and
//              travel angle), each band leaning the blades further: the moving light and dark a meadow shows in a breeze
//   backlight  the blades lit through against a low sun, from low over the field
// Off on a phone (an empty function: no cost; src/core/features.js meadowGround). The JS below is the WGSL's reference for the tests.
//
// The patch mask follows ez-tree's demo grass (https://github.com/dgreenheck/ez-tree @ dcf309bd, src/app/grass.js; MIT License,
// Copyright (c) 2024 Daniel Greenheck: the notice in full in LICENSES/ez-tree-MIT.txt), rewritten in WGSL.

// wet, moist, dry: the kinds' summer and cured albedos (linear); soil, mud: the gaps' ground (dry, wet); tan: the panicles;
// wet: the wetness field (low ground under lowM m over the lake, the hollows' cavity, the noises' sizes m and gains); gap: the mask's cut and
// each kind's share of gaps; mottle: the tufts' (0.5 m), clumps' (1.6 m) and hummocks' (3.5 m) swing; mix: the layer's pull on the photo's colour;
// keep: the photo's luminance kept (its power and clamp); sheen: the lean's swing seen along the wind and from above; wind: the speeds
// (m/s) from no lean to full; band: the gusts' length along and across the wind (m), their speed as a share of the wind's, their
// swing; back: the backlight's gain; far: the layer's fade (m)
export const MEADOW = Object.freeze({
  wetSod: Object.freeze({ summer: Object.freeze([0.038, 0.066, 0.040]), cured: Object.freeze([0.105, 0.090, 0.058]) }),
  moist: Object.freeze({ summer: Object.freeze([0.060, 0.082, 0.034]), cured: Object.freeze([0.132, 0.115, 0.070]) }),
  dry: Object.freeze({ summer: Object.freeze([0.112, 0.104, 0.060]), cured: Object.freeze([0.150, 0.130, 0.084]) }),
  soil: Object.freeze([0.125, 0.105, 0.078]), mud: Object.freeze([0.060, 0.052, 0.040]), tan: Object.freeze([0.165, 0.140, 0.092]),
  wet: Object.freeze({ lowM: Object.freeze([2, 25]), low: 0.5, cav: 0.35, noise: 90, noiseK: 0.6, patch: 23, patchK: 0.35, rag: 6, ragK: 0.14 }),
  gap: Object.freeze({ cut: 0.3, edge: 0.06, share: Object.freeze([0.05, 0.12, 0.3]) }),
  mottle: Object.freeze({ tuft: 0.22, clump: 0.16, hummock: 0.18 }),
  mix: 0.8, keep: Object.freeze({ pow: 0.35, lo: 0.75, hi: 1.35 }),
  sheen: Object.freeze({ along: 0.16, above: 0.07 }), wind: Object.freeze([1.0, 9.0]),
  band: Object.freeze({ along: 22, across: 70, speed: 0.8, swing: 0.9 }),
  back: 0.3, far: Object.freeze([4000, 7000]),
});

const sat = (x) => Math.min(1, Math.max(0, x));
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// the wetness at h m over the lake, the bake's cavity (its m.n.w: negative in a hollow), the 90 m, 23 m and 6 m noises n, q, r (0..1;
// the last rags the patches' edges): 0 dry .. 1 wet
export function meadowWet(h, cav, n, q, r) {
  const W = MEADOW.wet;
  return sat(W.low * (1 - sstep(W.lowM[0], W.lowM[1], h)) + W.cav * sstep(0, -0.4, cav) + W.noiseK * (n - 0.5) + W.patchK * (q - 0.5) + W.ragK * (r - 0.5) + 0.25);
}
// the kinds' weights for a wetness: [wet sod, moist, dry], summing to 1 (narrow edges: a mosaic of patches, not a blur)
export function meadowKinds(wet) {
  const ws = sstep(0.58, 0.68, wet), dr = 1 - sstep(0.32, 0.42, wet);
  return [ws, Math.max(0, 1 - ws - dr), dr];
}
// the kinds' mean colour for a wetness and the season's cure (0 summer .. 1 straw; the wet sod cures at 0.7 of it)
export function meadowColour(wet, season) {
  const [ws, mo, dr] = meadowKinds(wet);
  const c = (k, t) => mix3(MEADOW[k].summer, MEADOW[k].cured, t);
  const a = c('wetSod', season * 0.7), b = c('moist', season), d = c('dry', season);
  return a.map((_, i) => a[i] * ws + b[i] * mo + d[i] * dr);
}
// a gap in the grass (bare ground) at the mask's value m (0..1) for a feature of 3 m and a pixel's footprint fp: ez-tree's cut, its
// edge widened as the pixel grows (the gaps fade to their share's mean, never a speckle)
export function meadowGap(m, fp) {
  const G = MEADOW.gap, w = 0.5 * fp / 3;
  return 1 - sstep(G.cut - G.edge - w, G.cut + G.edge + w, m);
}
// the gusts' band at a point xz (m) at time t (s) for a wind of speed U (m/s) travelling toward angle th (rad): the coordinates the
// band's noise reads ([along the wind, across it], in band lengths); the band moves downwind at band.speed × U
export function meadowBandUV(xz, t, U, th) {
  const B = MEADOW.band, dx = Math.cos(th), dz = Math.sin(th);
  const a = xz[0] * dx + xz[1] * dz, c = -xz[0] * dz + xz[1] * dx;
  return [(a - B.speed * U * t) / B.along, c / B.across];
}
// the sheen's factor on the colour: lean (0..1, the wind's and the band's), look (the view's cosine with the wind, + looking
// downwind), graze (0 from straight above .. 1 along the ground)
export function meadowSheen(lean, look, graze) {
  const S = MEADOW.sheen;
  return 1 + lean * (S.along * look * (0.35 + 0.65 * graze) + S.above * (1 - graze));
}
// the layer's fade with distance (m)
export const meadowFar = (d) => 1 - sstep(MEADOW.far[0], MEADOW.far[1], d);

const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(3)).join(', ')})`;
const f = (x) => (Number.isInteger(x) ? `${x}.0` : `${x}`);
// tier 'on' | 'off'. Needs the terrain's vnoise and the Frame uniform F (wind: speed, travel angle; cam.w: the sim's time).
// p: the ground's point; Vf: toward the eye; fp: the pixel's footprint (m); dist: to the eye (m); w: the meadow's weight (0..1);
// cav: the bake's cavity (m.n.w); season: the cure (0..1); s: toward the sun
export const MEADOW_WGSL = (tier) => (tier !== 'on'
  ? 'fn meadowGround(p: vec3f, Vf: vec3f, fp: f32, dist: f32, w: f32, cav: f32, season: f32, s: vec3f, A: ptr<function, vec3f>) {}'
  : `
fn meadowGround(p: vec3f, Vf: vec3f, fp: f32, dist: f32, w: f32, cav: f32, season: f32, s: vec3f, A: ptr<function, vec3f>) {
  let k = w * (1.0 - smoothstep(${f(MEADOW.far[0])}, ${f(MEADOW.far[1])}, dist));
  if (k < 0.01) { return; }
  let xz = p.xz;
  // the kinds by the wetness: the low ground at the lake, the hollows, a 90 m noise
  let wet = saturate(${f(MEADOW.wet.low)} * (1.0 - smoothstep(${f(MEADOW.wet.lowM[0])}, ${f(MEADOW.wet.lowM[1])}, p.y)) + ${f(MEADOW.wet.cav)} * (1.0 - smoothstep(-0.4, 0.0, cav))
    + ${f(MEADOW.wet.noiseK)} * (vnoise(xz / ${f(MEADOW.wet.noise)} + vec2f(5.3, 1.9)) - 0.5) + ${f(MEADOW.wet.patchK)} * (vnoise(xz / ${f(MEADOW.wet.patch)} + vec2f(8.1, 3.7)) - 0.5)
    + ${f(MEADOW.wet.ragK)} * (vnoise(xz / ${f(MEADOW.wet.rag)} + vec2f(2.6, 5.4)) - 0.5) + 0.25);
  let ws = smoothstep(0.58, 0.68, wet); let dr = 1.0 - smoothstep(0.32, 0.42, wet); let mo = max(0.0, 1.0 - ws - dr);
  var c = mix(${v3(MEADOW.wetSod.summer)}, ${v3(MEADOW.wetSod.cured)}, season * 0.7) * ws
    + mix(${v3(MEADOW.moist.summer)}, ${v3(MEADOW.moist.cured)}, season) * mo + mix(${v3(MEADOW.dry.summer)}, ${v3(MEADOW.dry.cured)}, season) * dr;
  // the photo's own light and dark kept (the real meadow's swales, paths and shade), its hue the kind's
  let lumA = dot(*A, vec3f(0.2126, 0.7152, 0.0722)); let lumC = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c *= clamp(pow(lumA / max(lumC, 1e-4), ${f(MEADOW.keep.pow)}), ${f(MEADOW.keep.lo)}, ${f(MEADOW.keep.hi)});
  // the tufts, clumps and hummocks, each to its mean as a pixel grows past it
  c *= 1.0 + ${f(MEADOW.mottle.hummock)} * (vnoise(xz / 3.5 + vec2f(4.2, 9.6)) * 2.0 - 1.0) * (1.0 - smoothstep(1.5, 5.0, fp))
    + ${f(MEADOW.mottle.tuft)} * (vnoise(xz / 0.5) * 2.0 - 1.0) * (1.0 - smoothstep(0.15, 0.6, fp))
    + ${f(MEADOW.mottle.clump)} * (vnoise(xz / 1.6 + vec2f(7.7, 2.2)) * 2.0 - 1.0) * (1.0 - smoothstep(0.5, 2.0, fp));
  // the gaps (ez-tree's mask): soil, mud in the wet sod; drier ground has more of them
  let gm = vnoise(xz / 3.0 + vec2f(2.9, 8.3)) * 0.7 + vnoise(xz / 11.0 + vec2f(1.1, 4.6)) * 0.3;
  let gw = 0.5 * fp / 3.0;
  let gap = (1.0 - smoothstep(${f(MEADOW.gap.cut - MEADOW.gap.edge)} - gw, ${f(MEADOW.gap.cut + MEADOW.gap.edge)} + gw, gm))
    * (${f(MEADOW.gap.share[0])} * ws + ${f(MEADOW.gap.share[1])} * mo + ${f(MEADOW.gap.share[2])} * dr) / ${f(MEADOW.gap.share[2])};
  c = mix(c, mix(${v3(MEADOW.soil)}, ${v3(MEADOW.mud)}, ws) * (0.85 + 0.3 * vnoise(xz / 0.8)), gap * 0.85);
  // the panicles' tan across the meadow from low
  let graze = 1.0 - abs(Vf.y);
  c = mix(c, ${v3(MEADOW.tan)}, mo * 0.35 * graze * graze * (1.0 - gap));
  // the lean: the wind's, and the gusts' bands travelling downwind; the sheen along the wind and from above
  let U = F.wind.x; let wd = vec2f(cos(F.wind.y), sin(F.wind.y));
  let al = dot(xz, wd) - ${f(MEADOW.band.speed)} * U * F.cam.w; let ac = dot(xz, vec2f(-wd.y, wd.x));
  let band = vnoise(vec2f(al / ${f(MEADOW.band.along)}, ac / ${f(MEADOW.band.across)})) * 0.65
    + vnoise(vec2f(al / ${f(MEADOW.band.along * 0.35)}, ac / ${f(MEADOW.band.across * 0.35)}) + vec2f(3.1, 6.7)) * 0.35;
  let lean = smoothstep(${f(MEADOW.wind[0])}, ${f(MEADOW.wind[1])}, U) * saturate(0.55 + ${f(MEADOW.band.swing)} * (band - 0.5) * 2.0) * (1.0 - gap);
  let look = dot(normalize(xz - F.cam.xz + vec2f(1e-3, 0.0)), wd);
  c *= 1.0 + lean * (${f(MEADOW.sheen.along)} * look * (0.35 + 0.65 * graze) + ${f(MEADOW.sheen.above)} * (1.0 - graze));
  // the blades lit through against a low sun, from low over the field
  c *= 1.0 + ${f(MEADOW.back)} * pow(saturate(dot(-Vf, s)), 4.0) * graze * smoothstep(0.0, 0.15, s.y) * (1.0 - gap);
  *A = mix(*A, c, k * ${f(MEADOW.mix)});
}`);
