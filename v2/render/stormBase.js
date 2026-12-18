// Broken underside of the rain deck. Sample on a world plane so the
// turbulence stays put through a camera roll. No new textures or passes.
export const STORM_BASE_WGSL = `
fn scudHash(q: vec2f) -> f32 {
  var p = fract(q.xyx * vec3f(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
fn scudNoise(q: vec2f) -> f32 {
  let p = floor(q); let f = fract(q); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(scudHash(p), scudHash(p + vec2f(1,0)), u.x),
             mix(scudHash(p + vec2f(0,1)), scudHash(p + vec2f(1,1)), u.x), u.y);
}
fn rainBase(c: vec3f, ray: vec3f, fog: vec3f) -> vec3f {
  let base = select(900.0, F.track.w, F.track.w > 0.0);
  let wet = smoothstep(0.03, 0.43, F.rain.x) * (1.0 - smoothstep(base - 250.0, base, F.cam.y));
  if (wet <= 0.0 || ray.y <= 0.03) { return c; }
  let pos = F.cam.xz + ray.xz * ((base - F.cam.y) / sqrt(ray.y * ray.y + 0.012));
  let q = (pos - F.track.xy * F.bow.w * 7.0) * 0.0014;
  let n = scudNoise(q);
  let f = 0.5*n + 0.29*scudNoise(q*2.31 + n) + 0.15*scudNoise(q*5.7 + n) + 0.06*scudNoise(q*13.7);
  let w = wet * smoothstep(0.055, 0.215, ray.y + (f - 0.5) * 0.21);
  var under = fog * (0.08 + 0.52 * f * f);
  if (F.rain.y > 0.0 && any(F.skyNoon.zw != vec2f(0.0))) {
    let strikeDir = vec3f(F.skyNoon.z, base * 0.88, F.skyNoon.w) - F.cam.xyz;
    let delta = (ray - normalize(strikeDir)) * 4.6;
    under += vec3f(0.68, 0.78, 1.0) * min(F.rain.y, 0.55) * 1.8 / max(F.params.x, 1e-6) * exp(-dot(delta,delta)) * (0.25 + f);
  }
  return mix(c, under, 0.985 * w);
}`;
