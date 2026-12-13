// The gusts drawn on the lake and the meadows while a glider flies: the waves of the very gust field the wing feels (sim/glider/
// gustField.js visible, through lift.js drawn), so a cat's paw seen crossing the water is the gust the wing then flies into. One
// small uniform the water and the terrain read; while nothing flies it is zero and both skip it (Sail's water is untouched).
//   const g = createGustDraw(device)   (render/terrain.js makes it: terrain.gust)   g.buffer (GUST_BYTES)   g.rows (Float32Array, GUST_ROWS × 4: what the glider fills)
//   g.write() uploads the rows; g.off() zeroes the head (once)
//   GUST_DRAW_WGSL(group, binding)     the uniform and gdBand(P, minw), gdWater(world, fp), gdVertex(world), gdGround(world, u, k)
// The rows (sim/glider/lift.js drawn): 0 (the surface wind's unit x, z, its speed m/s, the gusts' RMS along it over the lake m/s);
// 1 (their RMS over land, the eye x, y, z: the waves' phases are at the eye); then VIS_ROWS of the field's waves and weights.
// The band and the grass's pressed stalks follow FableFlight's common.wgsl gust_band and terrain.wgsl gust_ground
// (https://github.com/FableFlightTeam/FableFlight @ ed11e43; MIT License, Copyright (c) 2026 Rolandjg: the notice in full in
// sim/glider/gustField.js and LICENSES/fableflight-MIT.txt): the wave sum shell by shell from the longest, each shell faded out as
// its waves shrink under two pixels' worth of the footprint, a short triangle-wave cosine; the grass paler where the stalks lean
// away from the eye. The cat's paws on the water are ours: where the field's along-wind gust is over about its RMS, through the
// water's own gust look (render/water.js gustW, as the wind texture's patches are drawn): a gust a pilot can read from the air, its
// motion the field's own.
import { VIS_ROWS, VIS_WAVES, VIS_SHELLS, PER } from '../sim/gustRows.js';   // the band's layout, not the glider's field: the glider stays a lazy chunk

export const GUST_ROWS = 2 + VIS_ROWS, GUST_BYTES = GUST_ROWS * 16;
// the drawn band: nothing past farM (m), faded from fadeM; on the water the patch's contour (the along-wind gust in its RMS), the
// wind that shows cat's paws at all (m/s), the gusts' RMS over the lake (as a share of the wind) at which they show in full, and the
// share of the wind texture's own gust patches kept under them (render/water.js); on the grass the wind that shows the waves and their
// shade's swing from above and from low over the field, per unit of the gust (FableFlight's 0.045 and 0.065, doubled to read from a wing)
export const GUST_DRAW = Object.freeze({ farM: 6000, fadeM: 3500, water: Object.freeze([0.4, 1.4]), wind: Object.freeze([1.5, 4.0]), fullRms: 0.03, texKeep: 0.35,
  grassWind: Object.freeze([1.5, 7.0]), grass: Object.freeze([0.09, 0.13]) });
const f = (x) => (Number.isInteger(x) ? `${x}.0` : `${x}`);

export const GUST_DRAW_WGSL = (group, binding) => `
struct GustDraw { r: array<vec4f, ${GUST_ROWS}> }
@group(${group}) @binding(${binding}) var<uniform> GD: GustDraw;
fn gdOn() -> bool { return GD.r[0].z > 0.0; }
fn gdCos(x: f32) -> f32 { let y = abs(fract(x * 0.15915494) - 0.5) * 4.0 - 1.0; return y * (1.5 - 0.5 * y * y); }
// the along-wind gust at the eye-relative point P in units of its RMS; waves shorter than 2 minw fade, shorter than minw are left out
fn gdBand(P: vec3f, minw: f32) -> f32 {
  let kmax = 6.2831853 / minw;
  var u = 0.0;
  for (var s = 0; s < ${VIS_SHELLS}; s++) {
    let i0 = 2 + s * ${PER};
    let fade = 1.0 - smoothstep(0.5 * kmax, kmax, length(GD.r[i0].xyz));
    if (fade <= 0.0) { break; }
    let ca = GD.r[2 + ${VIS_WAVES} + 2 * s]; let cb = GD.r[3 + ${VIS_WAVES} + 2 * s];
    var su = ca.x * gdCos(dot(GD.r[i0].xyz, P) + GD.r[i0].w);
    su += ca.y * gdCos(dot(GD.r[i0 + 1].xyz, P) + GD.r[i0 + 1].w);
    su += ca.z * gdCos(dot(GD.r[i0 + 2].xyz, P) + GD.r[i0 + 2].w);
    su += ca.w * gdCos(dot(GD.r[i0 + 3].xyz, P) + GD.r[i0 + 3].w);
    su += cb.x * gdCos(dot(GD.r[i0 + 4].xyz, P) + GD.r[i0 + 4].w);
    su += cb.y * gdCos(dot(GD.r[i0 + 5].xyz, P) + GD.r[i0 + 5].w);
    u += su * fade;
  }
  return u;
}
fn gdFar(dist: f32) -> f32 { return 1.0 - smoothstep(${f(GUST_DRAW.fadeM)}, ${f(GUST_DRAW.farM)}, dist); }
// the cat's paws: the water's gust weight where the field's along-wind gust is strong (0 while off)
fn gdWater(world: vec3f, fp: f32) -> f32 {
  if (!gdOn()) { return 0.0; }
  let P = world - GD.r[1].yzw; let dist = length(P);
  let far = gdFar(dist);
  if (far <= 0.0) { return 0.0; }
  let U = GD.r[0].z;
  let s = smoothstep(${f(GUST_DRAW.wind[0])}, ${f(GUST_DRAW.wind[1])}, U) * clamp(GD.r[0].w / max(${f(GUST_DRAW.fullRms)} * U, 0.05), 0.0, 1.0) * far;
  if (s <= 0.0) { return 0.0; }
  return smoothstep(${f(GUST_DRAW.water[0])}, ${f(GUST_DRAW.water[1])}, gdBand(P, max(12.0 * fp, 0.012 * dist))) * s;
}
// the band on the ground, a vertex at a time (the terrain's grid is a metre or two near the eye, finer than the 31 m waves; a pixel
// at a time it cost Sail's frame though nothing flew, the big ground shader's registers); 0 while off
fn gdVertex(world: vec3f) -> f32 {
  if (!gdOn()) { return 0.0; }
  let P = world - GD.r[1].yzw;
  return clamp(gdBand(P, max(1.0, 0.012 * length(P))), -2.5, 2.5);
}
// the meadows' stalks pressed over as a gust passes (u: gdVertex's band there, k: the grass's share): what the ground's colour is
// multiplied by
fn gdGround(world: vec3f, u: f32, k: f32) -> f32 {
  if (!gdOn() || k < 0.01) { return 1.0; }
  let P = world - GD.r[1].yzw; let dist = length(P);
  let U = GD.r[0].z;
  let s = k * smoothstep(${f(GUST_DRAW.grassWind[0])}, ${f(GUST_DRAW.grassWind[1])}, U) * (0.75 + 0.5 * clamp(GD.r[1].x / max(0.15 * U, 0.1), 0.0, 1.0)) * gdFar(dist);
  if (s < 0.01) { return 1.0; }
  let wd = GD.r[0].xy;
  let look = dot(normalize(P.xz + vec2f(1e-3, 0.0)), wd);
  // seen from above the pressed stalks all look a little paler; low over the field it depends on which way they lean
  let graze = 1.0 - abs(P.y) / max(dist, 1e-3);
  let face = mix(0.6, 0.45 + 0.55 * look, graze);
  return 1.0 + s * (${f(GUST_DRAW.grass[0])} + ${f(GUST_DRAW.grass[1])} * graze) * u * face;
}`;

export function createGustDraw(device) {
  const buffer = device.createBuffer({ label: 'gust-draw', size: GUST_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rows = new Float32Array(GUST_ROWS * 4), zero = new Float32Array(4);
  let on = false;
  return {
    buffer, rows,
    write() { device.queue.writeBuffer(buffer, 0, rows); on = true; },
    off() { if (!on) return; device.queue.writeBuffer(buffer, 0, zero); on = false; },
    get on() { return on; },
  };
}
