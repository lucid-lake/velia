// The clouds' readers (M5a): the params record and the key's reads, appended to the sky-read group's WGSL
// (render/sky.js SKY_READ, bindings 7–9) so the sky draw, the water and the terrain composite the deck with one fetch.
// Its one import is the key's numbers (sim/clouds.js, pure): render/sky.js and render/clouds.js both import this file.
import { KEY } from '../sim/clouds.js';
const KEY_LAYERS = KEY.layers;   // the blended layer's index (render/clouds.js BLEND_LAYER)
export const KEY_ANISO = 4;   // the far water's shimmer fix: the view sampler's anisotropy (render/sky.js sView), for cloudAtUEGrad
// the params record every reader and the bake share (sim/clouds.js fillParams writes it)
export const CLOUD_STRUCT = `
struct CloudU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, f: vec4f, g: vec4f, h: vec4f, i: vec4f }
// a: cur layer, prev layer, fade prev→cur, on   b: coverage, type, base (m), thickness (m)   c: drift x, z (m), time, row0
// d: the storm cell x, z, radius (m), its cover   e: the cell's slab (m), its shade, density (/m), the layer being baked
// f: seed, the night floor, rows this dispatch, 0   g: the light as v1's camera shows it: sun gain, sky gain, sky chroma, 0
// (sim/clouds.js cloudLightMatch)   h: the storm cell's drift x, z, the near march's hand-over (m; air mode, 0 off), #18 the towers' growth (0–1)`;

// the readers, appended to the sky-read group (render/sky.js SKY_READ binds 7, 8, 9 after the LUTs and the light record)
export const CLOUD_READ = (g = 1) => `${CLOUD_STRUCT}
@group(${g}) @binding(7) var<uniform> CL: CloudU;
@group(${g}) @binding(8) var tKey: texture_2d_array<f32>;
@group(${g}) @binding(9) var tKeyD: texture_2d_array<f32>;
// the key's direction mapping: u the azimuth, v = sqrt(elevation / 90°): the texels packed at the horizon. In air mode (CL.i.x 1) the
// key holds the full sphere, so a glider sees clouds level and below: v = 0.5 ± 0.5 sqrt(|elevation| / 90°), the horizon mid-key; the
// readers' guard d.y <= -2 CL.i.x is Sail's "nothing under the horizon" and never true in air mode (one compare, no branch: the
// Metal compiler failed on the glider's shader with the guard as a second condition)
fn cloudV(e: f32) -> f32 { let s = sqrt(max(e, 0.0) / (PI * 0.5)); let n = sqrt(max(-e, 0.0) / (PI * 0.5)); return select(s, 0.5 + 0.5 * (s - n), CL.i.x > 0.5); }
fn cloudUV(d: vec3f) -> vec2f { let e = asin(clamp(d.y, -1.0, 1.0)); return vec2f(atan2(d.z, d.x) / (2.0 * PI) + 0.5, cloudV(e)); }
// the cloud along d from the eye: rgb its light (premultiplied, HDR scale), a its transmittance; the two keys cross-faded
// (the speed pass: the cross-fade is made once a frame into the key's layer ${KEY_LAYERS}, render/clouds.js BLEND_WGSL)
// the objects bar: a Catmull-Rom cubic over the key (nine bilinear taps, the standard fast form: M. Pettineo's) in place of one
// bilinear tap: a near cloud low over the water, its key texels ten screen pixels wide at 4K, read as pixel blocks and diamonds;
// the cubic is smooth across them and keeps the edges' sharpness (a B-spline blurred the clouds soft)
fn cloudAt(d: vec3f) -> vec4f {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let sz = vec2f(textureDimensions(tKey));
  let sp = cloudUV(d) * sz; let tp = floor(sp - 0.5) + 0.5; let f = sp - tp;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let o12 = w2 / w12;
  let t0 = (tp - 1.0) / sz; let t3 = (tp + 2.0) / sz; let t12 = (tp + o12) / sz;
  var r = vec4f(0.0);
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t0.y), ${KEY_LAYERS}, 0.0) * w0.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t0.y), ${KEY_LAYERS}, 0.0) * w12.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t0.y), ${KEY_LAYERS}, 0.0) * w3.x * w0.y;
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t12.y), ${KEY_LAYERS}, 0.0) * w0.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t12.y), ${KEY_LAYERS}, 0.0) * w12.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t12.y), ${KEY_LAYERS}, 0.0) * w3.x * w12.y;
  r += textureSampleLevel(tKey, sView, vec2f(t0.x, t3.y), ${KEY_LAYERS}, 0.0) * w0.x * w3.y;
  r += textureSampleLevel(tKey, sView, vec2f(t12.x, t3.y), ${KEY_LAYERS}, 0.0) * w12.x * w3.y;
  r += textureSampleLevel(tKey, sView, vec2f(t3.x, t3.y), ${KEY_LAYERS}, 0.0) * w3.x * w3.y;
  return vec4f(max(r.rgb, vec3f(0.0)), clamp(r.a, 0.0, 1.0));   // the cubic's small overshoot clamped
}
// the same, blurred: the blended layer's mip chain at level lod (the storm's soft overcast, render/sky.js STORM_OVERCAST)
fn cloudAtLod(d: vec3f, lod: f32) -> vec4f {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleLevel(tKey, sView, cloudUV(d), ${KEY_LAYERS}, lod);
}
// the same at azimuth u (0–1, cloudUV's) and elevation e (rad): no direction's trig (the water mirror's taps share u)
fn cloudAtUE(u: f32, e: f32) -> vec4f {
  if (CL.a.w < 0.5 || e <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleLevel(tKey, sView, vec2f(u, cloudV(e)), ${KEY_LAYERS}, 0.0);
}
// the same filtered over a footprint of the key (fix(v2) the far water's shimmer: the blended layer's mip chain,
// render/clouds.js KEY_MIP_WGSL): g.x the azimuth's span, g.y the elevation's (key uv units); the view sampler's
// anisotropy (KEY_ANISO : 1, render/sky.js) keeps the azimuth sharper than the elevation (water-aa.js cloudTapGrad, in the upper
// half's mapping: air mode's full-sphere key halves the elevation's span)
fn cloudAtUEGrad(u: f32, e: f32, g: vec2f) -> vec4f {
  if (CL.a.w < 0.5 || e <= -2.0 * CL.i.x) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  return textureSampleGrad(tKey, sView, vec2f(u, cloudV(e)), ${KEY_LAYERS}, vec2f(g.x, 0.0), vec2f(0.0, g.y * (1.0 - 0.5 * CL.i.x)));
}
// the cloud's mean distance along d, km (1000 where there is none): a surface farther than it stands behind the cloud
fn cloudDistKm(d: vec3f) -> f32 {
  if (CL.a.w < 0.5 || d.y <= -2.0 * CL.i.x) { return 1000.0; }
  // the objects bar: bilinear over the four nearest texels (one nearest texel stepped the cloud's edge across a far ridge in
  // key-texel stairs); each tap's distance capped at 60 km so an empty texel (1000) does not drag a near edge out to the horizon
  let sz = vec2i(textureDimensions(tKeyD)); let t = cloudUV(d) * vec2f(sz) - 0.5; let i = vec2i(floor(t)); let f = t - floor(t);
  let L = i32(CL.a.x); let mx = sz - 1;
  let a = min(textureLoad(tKeyD, clamp(i, vec2i(0), mx), L, 0).r, 60.0); let b = min(textureLoad(tKeyD, clamp(i + vec2i(1, 0), vec2i(0), mx), L, 0).r, 60.0);
  let c = min(textureLoad(tKeyD, clamp(i + vec2i(0, 1), vec2i(0), mx), L, 0).r, 60.0); let e = min(textureLoad(tKeyD, clamp(i + vec2i(1, 1), vec2i(0), mx), L, 0).r, 60.0);
  let v = mix(mix(a, b, f.x), mix(c, e, f.x), f.y);
  return select(v, 1000.0, v >= 59.9);
}
// the sky along d with its clouds over it (the sky draw, the water's mirror)
fn skyWithClouds(d: vec3f) -> vec3f { let k = cloudAt(d); return skyRadiance(d) * k.a + k.rgb; }`;

