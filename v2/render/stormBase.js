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
  if (ray.y <= 0.03 || F.cam.y >= base) { return c; }
  // At a dry eye only shade the part of the ceiling reached by this ray.
  let hit = F.cam.xz + ray.xz * ((base - F.cam.y) / ray.y);
  let bank = F.track.z * (1.0 - smoothstep(0.48, 1.15, distance(hit, F.cell.xy) / max(F.cell.z, 1.0)));
  let wet = max(smoothstep(0.03, 0.43, F.rain.x), bank) * (1.0 - smoothstep(base - 250.0, base, F.cam.y));
  if (wet <= 0.0) { return c; }
  // Resolve the distant lip on the same world plane as the shaft. Cap
  // the projected distance near the horizon so high octaves cannot crawl.
  let pos = F.cam.xz + ray.xz * min((base - F.cam.y) / ray.y, 12000.0);
  let q = (pos - F.track.xy * F.bow.w * 7.0) * 0.0014;
  let n = scudNoise(q);
  let billow = scudNoise(q * 2.31 + n);
  let folds = scudNoise(q * 5.7 + billow);
  let detail = scudNoise(q * 13.7 + folds);
  let f = 0.42*n + 0.27*billow + 0.2*folds + 0.11*detail;
  let lip = ray.y + (f - 0.5) * 0.17;
  let w = wet * smoothstep(0.032, 0.148, lip);
  var under = fog * (0.065 + 0.68 * f * f);
  if (F.rain.y > 0.0 && any(F.skyNoon.zw != vec2f(0.0))) {
    let strikeDir = vec3f(F.skyNoon.z, base * 0.88, F.skyNoon.w) - F.cam.xyz;
    let delta = (ray - normalize(strikeDir)) * 4.6;
    let halo = exp(-dot(delta, delta));
    let scatter = halo * (1.2 + 2.8 * halo * halo) * (0.25 + f);
    under += vec3f(0.65, 0.74, 1.0) * min(F.rain.y, 0.55) * scatter / max(F.params.x, 1e-6);
  }
  return mix(c, under, 0.985 * w);
}`;
