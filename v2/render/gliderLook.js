// The gliders' look in one place: the materials the three crafts and their pilots share (render/glider.js), as render/boatLook.js
// is the boats'. One WGSL string (GLIDER_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js) and the pilot's light
// (render/pilotLight.js). Pure: no GPU.
//   gh, gn                  a hash and a value noise
//   gline, gband, rbox      a thin line kept to its energy under a pixel, a flat band, a rounded rectangle's distance
//   cloth                   shadeM's fabric terms plus the sun through the cloth
//   envSkyline, skylineAt   what a large gloss surface mirrors along R: the sky, the skyline round the craft (gHz0, gHz1, RIDGE),
//                           the lake and the land under it (gEnvLand); envAt the same without the skyline, for small parts
//   paint, metalShade       a painted or gelcoat finish under a clear coat; bare or anodised metal
// The gliders' palette and finishes (linear): the lake's deep colour and the land's (forest over granite) as a gloss surface mirrors
// them from above; the sailplane's gelcoat,
// polished white held under 0.70 (never toy white, as the boats' cap: render/boatLook.js), the laminate's long waves and the orange
// peel (m: their heights); the hang glider's dull anodised tubes and its steel fittings (never chrome), the film laminate's grey, the
// harness's back panel (a deep, sun-faded blue)
export const LOOK = Object.freeze({ lake: Object.freeze([0.010, 0.026, 0.060]), land: Object.freeze([0.055, 0.062, 0.045]),
  gelcoat: Object.freeze([0.70, 0.70, 0.68]), waveM: 0.0018, peelM: 0.0003,
  anodised: Object.freeze([0.34, 0.345, 0.36]), steel: Object.freeze([0.46, 0.46, 0.47]), film: Object.freeze([0.44, 0.45, 0.47]), podBack: Object.freeze([0.022, 0.045, 0.095]) });
// the sailplane's polished clear coat (gelcoat): its reflectance head on (f0: over a bare dielectric's 0.04, a waxed show polish) and
// how fast it climbs toward grazing (pow: under the Schlick 5, so the polish mirrors the world over more of a curved skin, the way a
// waxed glass-fibre wing reads in photos), the sun's
// tight glint (rough) and the haze round it from the orange peel (hazeRough, its share haze)
export const COAT = Object.freeze({ f0: 0.14, pow: 1.8, rough: 0.06, hazeRough: 0.22, haze: 0.35 });
// the skyline a gloss surface mirrors over the horizon (radians): the terrain's on HZ_N bearings (render/glider.js horizonRing) plus
// base (the far ridges past the samples) and amp × a noise by the bearing (the line's peaks); soft: the line's half width;
// haze: the far ridges' share of the horizon's sky, none where the skyline stands over nearY[1] (a near slope); shore: how far under
// the horizon the water or the land takes over
export const HZ_N = 8;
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
// what a gloss surface mirrors along R: the sky over the horizon, and in front of it the land round the craft up to its skyline by the
// ray's bearing (gHz0, gHz1: the skyline's height in radians on HZ_N bearings, east first, counter-clockwise toward −z; render/glider.js
// horizonRing samples the terrain), its line broken by a little noise (RIDGE), near slopes in their own dark forest, far ones hazed
// toward the horizon's sky; under the horizon the world below the craft: the lake (its deep blue, with the sky or the skyline it
// mirrors toward grazing: the water's Fresnel) or the land under it, mixed by the land's share there (gEnvLand: 0 all lake … 1 all
// land). So a polished wing carries the shore's ridges, the horizon's line and the lake, never the sky upside down; the skyline is
// fixed to the world, so it slides along the skin as the craft turns
var<private> gEnvLand: f32 = 0.0;
var<private> gHz0: vec4f; var<private> gHz1: vec4f;
// the skyline on bearing i, picked by selects (a private array read by a varying index spills to memory on many GPUs)
fn hzAt(i: u32) -> f32 {
  let k = i % ${HZ_N}u; let c = k % 4u; let v = select(gHz0, gHz1, k >= 4u);
  return dot(v, vec4f(select(0.0, 1.0, c == 0u), select(0.0, 1.0, c == 1u), select(0.0, 1.0, c == 2u), select(0.0, 1.0, c == 3u)));
}
fn skylineAt(R: vec3f) -> f32 {
  let t = fract(atan2(-R.z, R.x) / 6.28318) * ${HZ_N}.0; let i = u32(floor(t)); let w = smoothstep(0.0, 1.0, fract(t));
  let bear = vec2f(R.x, R.z) / max(length(vec2f(R.x, R.z)), 1e-3);
  return mix(hzAt(i), hzAt(i + 1u), w) + ${f4(RIDGE.base)} + ${f4(RIDGE.amp)} * gn(bear * 4.0 + vec2f(7.1, 3.3));
}
// the same world without the skyline (the sky over the horizon, the lake or the land under it), for the small glossy parts (the
// helmet, its visor, the tubes and fittings, the panel, the knobs), where the skyline would not show and its cost would
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI; let d = max(-R.y, 0.0);
  let lake = ${v3(LOOK.lake)} * lit + sky * (0.02 + 0.98 * pow(1.0 - d, 5.0));
  return mix(sky, mix(lake, ${v3(LOOK.land)} * lit, gEnvLand), smoothstep(0.0, ${f4(RIDGE.shore)}, d));
}
fn envSkyline(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let lit = (LIGHT.sky.rgb + LIGHT.sun.rgb) / PI;   // the day's light on the ground (its sky and its sun, as groundBounce reads them)
  let ridge = skylineAt(R);
  let land = ${v3(LOOK.land)} * lit;
  let far = mix(land, sky, ${f4(RIDGE.haze)} * (1.0 - smoothstep(${f4(RIDGE.nearY[0])}, ${f4(RIDGE.nearY[1])}, ridge)));
  let d = max(-R.y, 0.0);
  let hills = 1.0 - smoothstep(ridge - ${f4(RIDGE.soft)}, ridge + ${f4(RIDGE.soft)}, R.y);
  let hillsM = 1.0 - smoothstep(ridge - ${f4(RIDGE.soft)}, ridge + ${f4(RIDGE.soft)}, d);   // what the lake mirrors at its depth: the same skyline
  let lake = ${v3(LOOK.lake)} * lit + mix(sky, far, hillsM) * (0.02 + 0.98 * pow(1.0 - d, 5.0));
  let down = smoothstep(0.0, ${f4(RIDGE.shore)}, -R.y);
  return mix(mix(sky, far, hills), mix(lake, land, gEnvLand), down);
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
// world mirrored by envAt takes the place of the white's diffuse as the skin turns away (energy kept: diffuse × (1 − the mirror's share))
fn gelcoat(world: vec3f, n: vec3f, alb: vec3f, cc: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp(); let eSky0 = ambientAt(n); let eSky = (mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * skyDesat * boatDay()) * skyMul + skyAdd);
  let fc = (${f4(COAT.f0)} + ${f4(1 - COAT.f0)} * pow(1.0 - max(dot(n, V), 0.0), ${f4(COAT.pow)})) * cc;
  let diff = alb / PI * (eSun * nl + eSky) * (1.0 - fc);
  let glint = (ggxSpec(n, V, s, ${f4(COAT.rough)}, vec3f(${f4(COAT.f0)})) + ggxSpec(n, V, s, ${f4(COAT.hazeRough)}, vec3f(${f4(COAT.f0)})) * ${f4(COAT.haze)}) * eSun * cc;
  let satin = ggxSpec(n, V, s, 0.35, vec3f(0.04)) * eSun * (1.0 - cc);
  return diff + envSkyline(reflect(-V, n)) * fc + glint + satin;
}
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = (ambientAt(n) * skyMul + skyAdd) * ao;
  let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(reflect(-V, n)) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
`;
