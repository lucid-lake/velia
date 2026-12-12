// The gliders' look in one place: the materials the three crafts and their pilots share (render/glider.js), as render/boatLook.js
// is the boats'. One WGSL string (GLIDER_LOOK_WGSL), concatenated after a pipeline's COMMON (render/kayaks.js) and the pilot's light
// (render/pilotLight.js). Pure: no GPU.
//   gh, gn                  a hash and a value noise
//   gline, gband, rbox      a thin line kept to its energy under a pixel, a flat band, a rounded rectangle's distance
//   cloth                   shadeM's fabric terms plus the sun through the cloth
//   envAt                   what a gloss surface mirrors along R
//   paint, metalShade       a painted or gelcoat finish under a clear coat; bare or anodised metal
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
fn envAt(R: vec3f) -> vec3f { return skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z))); }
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
