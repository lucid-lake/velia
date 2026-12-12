// The gliders' look in one place: the materials the three crafts and their pilots share (render/glider.js), as render/boatLook.js
// is the boats'. One WGSL string (GLIDER_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js) and the pilot's light
// (render/pilotLight.js). Pure: no GPU.
//   gh, gn                  a hash and a value noise
//   gline, gband, rbox      a thin line kept to its energy under a pixel, a flat band, a rounded rectangle's distance
//   cloth                   shadeM's fabric terms plus the sun through the cloth
//   envSkyline, skylineAt   what a large gloss surface mirrors along R: the sky, the shore round the craft (its skyline gHz
//                           and waterline gSh, RIDGE, SHORE), the lake and the land under it (gEnvLand); envAt the same
//                           without the shore, for small parts
//   paint, metalShade       a painted or gelcoat finish under a clear coat; bare or anodised metal
// The gliders' palette and finishes (linear): the lake's deep colour and the land's (forest over granite) as a gloss surface mirrors
// them from above, the wind waves' slope that keeps the lake's mirror dark (slope: their faces' tilt toward the eye, the sine); the sailplane's gelcoat,
// polished white held under 0.70 (never toy white, as the boats' cap: render/boatLook.js), the laminate's long waves and the orange
// peel (m: their heights); the hang glider's dull anodised tubes and its steel fittings (never chrome), the film laminate's grey, the
// harness's back panel (a sun-faded charcoal
// nylon: the chase camera sees it most, and a saturated blue there read as a pool float)
export const LOOK = Object.freeze({ lake: Object.freeze([0.010, 0.026, 0.060]), slope: 0.18, land: Object.freeze([0.020, 0.030, 0.016]),
  gelcoat: Object.freeze([0.70, 0.70, 0.68]), waveM: 0.0018, peelM: 0.0003,
  anodised: Object.freeze([0.34, 0.345, 0.36]), steel: Object.freeze([0.46, 0.46, 0.47]), film: Object.freeze([0.44, 0.45, 0.47]), podBack: Object.freeze([0.036, 0.038, 0.046]) });
// the shore a gloss surface mirrors (linear albedos under the day's light): the conifer forest's dark green (LOOK.land), the granite
// and bare slopes showing through it, the pale sand and boulders at the water's edge; rock: the share of a slope that is granite
// where its noise says so; beach: the sand's band over the waterline (radians of the mirror's angle); trees: the tree line's
// serration over the ridge (radians) and how many crowns span one bearing step (HZ_N); slopeK: how fast the slope's noises change
// with the mirror's angle over the waterline (per radian)
export const SHORE = Object.freeze({ granite: Object.freeze([0.11, 0.10, 0.085]), sand: Object.freeze([0.30, 0.27, 0.21]), rock: 0.45, beach: 0.0035,
  trees: 0.004, crowns: 35, slopeK: 4 });
// the sailplane's polished clear coat (gelcoat): its reflectance head on (f0: over a bare dielectric's 0.04, a waxed show polish) and
// how fast it climbs toward grazing (pow: under the Schlick 5, so the polish mirrors the world over more of a curved skin, the way a
// waxed glass-fibre wing reads in photos; not so far under it that a tight curve, the nose or a sill, turns to a chrome's mirror), the sun's
// tight glint (rough) and the haze round it from the orange peel (hazeRough, its share haze)
export const COAT = Object.freeze({ f0: 0.22, pow: 2.0, rough: 0.06, hazeRough: 0.22, haze: 0.35 });
// the skyline a gloss surface mirrors over the horizon (radians): the terrain's on HZ_N bearings (render/glider.js horizonRing) plus
// base (the far ridges past the samples) and amp × a noise by the bearing (the line's peaks); soft: the line's half width;
// haze: the far ridges' share of the horizon's sky, none where the slope stands over nearY[1] from its waterline (a near slope); shore: the
// soft edge where the sky meets the ground under the horizon over open water
// the world's light on the gelcoat (worldShare): the least of the sky's light a face turned down to the shore keeps (the lake and
// the forest's own bounce, the haze)
export const WORLD_LIGHT = Object.freeze({ floor: 0.35 });
export const HZ_N = 16;
export const RIDGE = Object.freeze({ base: 0.012, amp: 0.025, soft: 0.006, haze: 0.5, nearY: Object.freeze([0.04, 0.2]), shore: 0.02 });
const f4 = (x) => x.toFixed(4), v3 = (a) => `vec3f(${a.map(f4).join(', ')})`;
export const GLIDER_LOOK_WGSL = `
fn gh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn gn(p: vec2f) -> f32 { let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(gh(i), gh(i + vec2f(1.0, 0.0)), u.x), mix(gh(i + vec2f(0.0, 1.0)), gh(i + vec2f(1.0, 1.0)), u.x), u.y); }
// a thin line at distance d of width w, kept to its energy under a pixel (aa: the pixel's size in the same units)
fn gline(d: f32, w: f32, aa: f32) -> f32 { let ww = max(w, aa); return (1.0 - smoothstep(0.0, ww, abs(d))) * min(1.0, w / max(aa, 1e-5)); }
// a flat band of half width w about d = 0 (webbing), its edges a pixel soft
fn gband(d: f32, w: f32, aa: f32) -> f32 { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
// a rounded rectangle's signed distance (half sizes b, corner radius r)
fn rbox(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + vec2f(r); return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
// cloth: shadeM's fabric terms, plus the sun through it when it is lit from the other side (transmit: its share)
fn cloth(world: vec3f, n: vec3f, alb: vec3f, rough: f32, fabric: f32, transmit: f32, back: vec3f) -> vec3f {
  var col = shadeM(world, n, alb, rough, 0.0, 0.5, fabric, 0.0);
  let s = normalize(F.sun.xyz); let through = max(-dot(n, s), 0.0);
  col += back * transmit * through * sunPerp() / 3.14159;
  return col;
}
// a painted finish and a metal (the R44's terms)
// what a gloss surface mirrors along R: the sky over the skyline, and in front of it the shore round the craft (gHz: the skyline's
// height on HZ_N bearings; gSh: its waterline's, both in radians, east first, counter-clockwise toward −z; render/glider.js
// horizonRing samples the terrain): the forest from the waterline up to the ridge, its tree line serrated, granite showing through, a
// pale sand band at the water, far ridges hazed toward the horizon's sky; under the waterline the lake (its deep blue, with the sky and
// the shore it mirrors toward grazing: the water's Fresnel) or the land under the craft, mixed by the land's share there (gEnvLand: 0 all
// lake … 1 all land). So a polished wing carries the shore's forest, its sand line, the horizon and the lake, never the sky upside
// down; the shore is fixed to the world, so it slides along the skin as the craft turns
var<private> gEnvLand: f32 = 0.0;
var<private> gHz: array<vec4f, ${HZ_N / 4}>; var<private> gSh: array<vec4f, ${HZ_N / 4}>;
// the value on bearing i of a ring of HZ_N held in vec4s, picked by selects from constant reads (a private array read by a varying index
// spills to memory on many GPUs)
fn ringAt(sh: bool, i: u32) -> f32 {
  let k = i % ${HZ_N}u; let c = k % 4u;
  let a = select(gHz[0], gSh[0], sh); let b = select(gHz[1], gSh[1], sh); let d = select(gHz[2], gSh[2], sh); let e = select(gHz[3], gSh[3], sh);
  let v = select(select(a, b, k >= 4u), select(d, e, k >= 12u), k >= 8u);
  return dot(v, vec4f(select(0.0, 1.0, c == 0u), select(0.0, 1.0, c == 1u), select(0.0, 1.0, c == 2u), select(0.0, 1.0, c == 3u)));
}
// the ring's place for R: the bearing step t (0 … HZ_N), its two samples and the blend
struct GRing { i: u32, w: f32, t: f32 }
fn ringOf(R: vec3f) -> GRing { let t = fract(atan2(-R.z, R.x) / 6.28318) * ${HZ_N}.0; return GRing(u32(floor(t)), smoothstep(0.0, 1.0, fract(t)), t); }
fn skylineAt(R: vec3f) -> f32 {
  let r = ringOf(R); let bear = vec2f(R.x, R.z) / max(length(vec2f(R.x, R.z)), 1e-3);
  return mix(ringAt(false, r.i), ringAt(false, r.i + 1u), r.w) + ${f4(RIDGE.base)} + ${f4(RIDGE.amp)} * gn(bear * 4.0 + vec2f(7.1, 3.3));
}
// the same world without the skyline (the sky over the horizon, the lake or the land under it), for the small glossy parts (the
// helmet, its visor, the tubes and fittings, the panel, the knobs), where the shore would not show and its cost would
// the lake's own mirror seen along R (d: how far R looks down, its sine): the water's Fresnel on its wind waves, whose faces tip toward
// the eye by LOOK.slope, so the lake a craft mirrors reads as the deep blue the game's water shows to its horizon, never the sky's
// near-white a flat pane gives at grazing
fn lakeFresnel(d: f32) -> f32 { return 0.02 + 0.98 * pow(1.0 - min(d + ${f4(LOOK.slope)}, 1.0), 5.0); }
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI; let d = max(-R.y, 0.0);
  let lake = ${v3(LOOK.lake)} * lit + sky * lakeFresnel(d);
  return mix(sky, mix(lake, ${v3(LOOK.land)} * lit, gEnvLand), smoothstep(0.0, ${f4(RIDGE.shore)}, d));
}
// the shore's slope at the mirror's angle y on ring place r: forest, granite through it by a noise along the bearing (stands of
// trees and rock faces side by side, as a far slope reads), the slope a little darker toward its waterline; the sand band over its
// waterline sh. Its noises vary along the bearing only, slowly up the slope (SHORE.slopeK): a wing's polish seen at grazing spreads a
// small turn of the mirror's angle over the whole skin, so a noise up the slope grows into blotches there (a camouflage)
fn shoreLand(r: GRing, y: f32, sh: f32, lit: vec3f, fw: f32) -> vec3f {
  let up = clamp((y - sh) * ${f4(SHORE.slopeK)}, 0.0, 1.0);
  // each noise fades to its mean where one of its cycles along the bearing spans under two pixels (fw: R's turn over a pixel, rad)
  let kK = 1.0 - smoothstep(0.25, 0.5, fw * ${f4(9 * HZ_N / (2 * Math.PI))}); let rK = 1.0 - smoothstep(0.25, 0.5, fw * ${f4(4 * HZ_N / (2 * Math.PI))});
  let k = mix(0.5, gn(vec2f(r.t * 9.0, up)), kK) * (0.85 + 0.3 * up); let rock = mix(0.12, smoothstep(0.55, 0.85, gn(vec2f(r.t * 4.0 + 11.0, 0.5 * up))), rK);
  let land = mix(${v3(LOOK.land)} * (0.7 + 0.6 * k), ${v3(SHORE.granite)}, ${f4(SHORE.rock)} * rock);
  let sandK = 1.0 - smoothstep(sh, sh + ${f4(SHORE.beach)} + fw, y);
  return mix(land, ${v3(SHORE.sand)} * (0.8 + 0.4 * k), sandK) * lit;
}
fn envSkyline(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI;   // the day's light on the ground (its sky and its sun, as groundBounce reads them)
  let r = ringOf(R);
  // the mirror prefiltered by its own footprint: R's turn over a pixel (rad), large where a curved skin or a grazing view spreads the
  // world over few pixels. The crowns' serration fades where a crown spans under two pixels, the edges widen to a pixel, so a fuselage's
  // side carries one clean horizon and waterline, never a crinkled band or a row of specks
  let fw = length(fwidth(R));
  let ridge = skylineAt(R) + ${f4(SHORE.trees)} * gn(vec2f(r.t * ${SHORE.crowns}.0, 1.7)) * (1.0 - smoothstep(0.25, 0.5, fw * ${f4(SHORE.crowns * HZ_N / (2 * Math.PI))}));
  let sh = mix(ringAt(true, r.i), ringAt(true, r.i + 1u), r.w);
  let haze = ${f4(RIDGE.haze)} * (1.0 - smoothstep(${f4(RIDGE.nearY[0])}, ${f4(RIDGE.nearY[1])}, ridge - sh));
  let land = mix(shoreLand(r, R.y, sh, lit, fw), sky, haze);
  let soft = max(${f4(RIDGE.soft)}, fw);
  let hills = 1.0 - smoothstep(ridge - soft, ridge + soft, R.y);
  // under the waterline the lake, mirroring the shore at its depth (the slope's angle reflected about the waterline: 2 sh − y)
  let m = 2.0 * sh - R.y;
  let hillsM = 1.0 - smoothstep(ridge - soft, ridge + soft, m);
  let d = max(-R.y, 0.0);
  let lake = ${v3(LOOK.lake)} * lit + mix(sky, mix(shoreLand(r, m, sh, lit, fw), sky, haze), hillsM) * lakeFresnel(d);
  let down = 1.0 - smoothstep(sh - soft * 0.5, sh + soft * 0.5, R.y);
  return mix(mix(sky, land, hills), mix(lake, ${v3(LOOK.land)} * lit, gEnvLand), down);
}
fn paint(world: vec3f, n: vec3f, alb: vec3f, rough: f32, cc: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky0 = ambientAt(n); let eSky = (mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * skyDesat * boatDay()) * skyMul + skyAdd) * ao;
  let diff = alb / PI * (eSun * nl + eSky);
  let nv = max(dot(n, V), 0.0); let fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let base = ggxSpec(n, V, s, rough, vec3f(0.04)) * eSun * (1.0 - cc);
  let coat = (envAt(reflect(-V, n)) * fc * mix(0.35, 1.0, ao) + ggxSpec(n, V, s, 0.07, vec3f(0.04)) * eSun) * cc;
  return diff * (1.0 - fc * cc) + base + coat;
}
// the sailplane's skin: white gelcoat under its polish (COAT, its share cc: 1 the polished skin, less on the tape and the vinyl); the
// world mirrored by envSkyline takes the place of the white's diffuse as the skin turns away (energy kept: diffuse × (1 − the mirror's
// share)); near: what the airframe itself puts in the mirror there (its colour, its share: the fuselage and the canopy in the wing's root)
// how much of the sky light ambientAt gives a face of normal n its world really sends: the sky's generic side light assumes the open
// horizon's glow, but under the shore's skyline (skylineAt, along the way the face looks) the face sees the forest and the lake. The
// share of its hemisphere under that line, smooth with the face's tilt (an irradiance, never a mirror's crisp line), takes the
// sky's light down to WORLD_LIGHT.floor
fn worldShare(n: vec3f) -> f32 {
  let below = smoothstep(-1.0, 1.0, skylineAt(n) - n.y);
  return 1.0 - ${f4(1 - WORLD_LIGHT.floor)} * below;
}
// nm: the mirror's normal, the laminate's long waves only (the orange peel's fine bumps, in n, break up the sun's glint; in the mirror
// they turned the shore's clean line into a crinkled foil band)
fn gelcoat(world: vec3f, n: vec3f, nm: vec3f, alb: vec3f, cc: f32, near: vec4f) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp(); let eSky0 = ambientAt(n) * worldShare(n); let eSky = (mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * skyDesat * boatDay()) * skyMul + skyAdd);
  let fc = (${f4(COAT.f0)} + ${f4(1 - COAT.f0)} * pow(1.0 - max(dot(nm, V), 0.0), ${f4(COAT.pow)})) * cc;
  let diff = alb / PI * (eSun * nl + eSky) * (1.0 - fc);
  let glint = (ggxSpec(n, V, s, ${f4(COAT.rough)}, vec3f(${f4(COAT.f0)})) + ggxSpec(n, V, s, ${f4(COAT.hazeRough)}, vec3f(${f4(COAT.f0)})) * ${f4(COAT.haze)}) * eSun * cc;
  let satin = ggxSpec(n, V, s, 0.35, vec3f(0.04)) * eSun * (1.0 - cc);
  return diff + mix(envSkyline(reflect(-V, nm)), near.rgb, near.a) * fc + glint + satin;
}
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = (ambientAt(n) * skyMul + skyAdd) * ao;
  let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(reflect(-V, n)) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
`;
