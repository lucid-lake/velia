// The gliders' look in one place: the materials the three crafts and their pilots share (render/glider.js), as render/boatLook.js
// is the boats'. One WGSL string (GLIDER_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js) and the pilot's light
// (render/pilotLight.js). Pure: no GPU.
//   gh, gn                  a hash and a value noise
//   gline, gband, rbox      a thin line kept to its energy under a pixel, a flat band, a rounded rectangle's distance
//   cloth                   shadeM's fabric terms plus the sun through the cloth
//   envAt                   what a gloss surface mirrors along R: the sky, or the lake and the land under the craft (gEnvLand)
//   paint, metalShade       a painted or gelcoat finish under a clear coat; bare or anodised metal
// The gliders' palette and finishes (linear): the lake's deep colour and the land's (forest over granite) as a gloss surface mirrors
// them from above, the haze's depth under the horizon (the reflected ray's −y over which the ground comes in); the sailplane's gelcoat,
// polished white held under 0.70 (never toy white, as the boats' cap: render/boatLook.js), the laminate's long waves and the orange
// peel (m: their heights); the hang glider's dull anodised tubes and its steel fittings (never chrome), the film laminate's grey, the
// harness's back panel (a deep, sun-faded blue)
export const LOOK = Object.freeze({ lake: Object.freeze([0.010, 0.026, 0.060]), land: Object.freeze([0.055, 0.062, 0.045]), hazeY: 0.06,
  gelcoat: Object.freeze([0.70, 0.70, 0.68]), waveM: 0.0018, peelM: 0.0003,
  anodised: Object.freeze([0.34, 0.345, 0.36]), steel: Object.freeze([0.46, 0.46, 0.47]), film: Object.freeze([0.44, 0.45, 0.47]), podBack: Object.freeze([0.012, 0.026, 0.06]) });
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
// what a gloss surface mirrors along R: the sky over the horizon; under it the world below the craft, so a polished wing carries the
// horizon's line and the lake or the land under it, never the sky upside down. The lake: its deep blue (the light it scatters back
// up) with the sky in it toward grazing (the water's Fresnel); the land: sunlit forest and granite; mixed by the land's share under
// the craft (gEnvLand, its pipeline's own: 0 all lake … 1 all land); both fade into the horizon's haze in the first few degrees down
var<private> gEnvLand: f32 = 0.0;
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  let d = max(-R.y, 0.0);
  if (d <= 0.0) { return sky; }
  let up = ambientAt(vec3f(0.0, 1.0, 0.0)); let sunDown = sunPerp() * max(normalize(F.sun.xyz).y, 0.0);
  let lake = ${v3(LOOK.lake)} * (up + sunDown) / PI + sky * (0.02 + 0.98 * pow(1.0 - d, 5.0));
  let land = ${v3(LOOK.land)} * (up + sunDown) / PI;
  return mix(sky, mix(lake, land, gEnvLand), smoothstep(0.0, ${LOOK.hazeY.toFixed(3)}, d));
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
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = (ambientAt(n) * skyMul + skyAdd) * ao;
  let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(reflect(-V, n)) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
`;
