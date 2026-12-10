// The boats seen from under the water (play as Tessie): the twin modules of the boat's solid, its models and its sails, built by
// render/boat.js and render/boatModels.js in the deferred 'under' group. Each twin is the original module's text with a few lines swapped
// (underTwin), plus BOAT_UNDER_FN: the part under the drawn surface (the waterline patch decides, as from above) lit by the light left at
// its depth (umLit), then the straight path to the eye (umFog) in place of the air's perspective; the part over it (the topsides, the
// spars, the sails) drawn where the eye under the water sees it through Snell's window (umPlace: the refracted ray's crossing), lit as in
// the air, through the window's share and the water's path (umThrough). The solid and the models take two passes of one module, the sails
// one (render/underMedium.js UNDER_SIDE_WGSL). The originals stay byte for byte: every frame above the water draws the pipelines it always drew.
import { UNDER_WGSL, UNDER_SIDE_WGSL } from './underMedium.js';

export const BOAT_UNDER_FN = `
${UNDER_WGSL}
${UNDER_SIDE_WGSL}
// the drawn surface's height under xz: the boat's water patch, else the surface at the eye
fn umSurf(xz: vec2f) -> f32 { return select(F.under.y, waterAt(xz), wpOn()); }
fn umPlace(wp: vec3f) -> UmP { return umPlaceSide(wp, umSurf(wp.xz)); }
fn underwaterU(lit: vec3f, alb: vec3f, n: vec3f, world: vec3f, air: vec3f, yl: f32) -> vec3f {
  if (umUp()) { return umThrough(lit, air); }
  let k = underWeight(world, yl);
  let d = max(waterAt(world.xz) - world.y, 0.0);
  let s = normalize(F.sun.xyz);
  let litU = umLit(alb, n, d, shadowAt(world, max(dot(n, s), 0.0)));
  return umFog(mix(lit, litU, k), world);
}`;
export function underTwin(text, swaps) {
  let out = text;
  for (const [a, b] of swaps) { if (!out.includes(a)) throw new Error(`underTwin: no "${a.slice(0, 40)}"`); out = out.replace(a, b); }
  return out + BOAT_UNDER_FN;
}
export const SOLID_UNDER_SWAPS = Object.freeze([
  ['@location(5) air: vec3f }', '@location(5) air: vec3f, @location(6) up: f32 }'],
  ['let ap = uwPlace(w.xyz, o.yl);', 'let ap = umPlace(w.xyz); o.up = ap.up; if (!umUp()) { o.world = ap.p; }'],
  ['  let col = solidCol(v);\n', '  if (umDrop(v.up) || umAway(v.n, v.world, v.air)) { discard; }\n  let col = solidCol(v);\n'],
  ['col = underwater(col, alb, n, v.world, v.air, v.yl);', 'col = underwaterU(col, alb, n, v.world, v.air, v.yl);'],
  ['  return vec4f(col * Tair + inS, 1.0);', '  return vec4f(col + inS * 0.0 + Tair * 0.0, 1.0);'],
]);
export const GLB_UNDER_SWAPS = Object.freeze([
  ['@location(7) air: vec3f }', '@location(7) air: vec3f, @location(8) up: f32 }'],
  ['let ap = uwPlace(o.world, o.yl);', 'let ap = umPlace(o.world); o.up = ap.up; if (!umUp()) { o.world = ap.p; }'],
  ['\n  let mt = MATS[v.mat];\n  var s = surfaceOf(', '\n  if (umDrop(v.up) || umAway(toWorld(v.nl), v.world, v.air)) { discard; }\n  let mt = MATS[v.mat];\n  var s = surfaceOf('],
  ['col = underwater(col, s.alb, nW, world, air, yl);', 'col = underwaterU(col, s.alb, nW, world, air, yl);'],
  ['  return col * Tair + inS;', '  return col + (inS + Tair) * 0.0;'],
]);

// the sails' twin, one pass (UM_SIDE thin): over the surface drawn through the window (the crossing carried to the fragment), under it
// along the water's path; no air's perspective
export const CLOTH_UNDER_SWAPS = Object.freeze([
  ['@location(6) slope: f32 }', '@location(6) slope: f32, @location(7) air: vec3f, @location(8) up: f32 }'],
  ['var o: V; o.pos = F.viewProj * wp; o.world = wp.xyz;', 'let ap = umPlace(wp.xyz); var o: V; o.pos = F.viewProj * vec4f(ap.p, 1.0); o.air = ap.air; o.up = ap.up; o.world = wp.xyz;'],
  ['  let c = clothCol(v, ff);\n', '  if (umDrop(v.up)) { discard; }\n  let c = clothCol(v, ff);\n'],
  ['  var Tair = vec3f(1.0);\n  let inS = aerialParts(v.pos.xy, v.world, &Tair);\n  return vec4f(c.rgb * Tair + inS, 1.0);', '  return vec4f(select(umFog(c.rgb, v.world), umThrough(c.rgb, v.air), v.up > 0.5), 1.0);'],
]);
