// The boats seen from under the water (play as Tessie): the twin modules of the boat's solid, its models and its sails, built by
// render/boat.js and render/boatModels.js in the deferred 'under' group. Each twin is the original module's text with a few lines swapped
// (underTwin), plus boatUnderFn: the part under the drawn surface (the waterline patch decides, as from above) lit by the light left at
// its depth (umLit), then the straight path to the eye (umFog) in place of the air's perspective; the part over it (the topsides, the
// spars, the sails) drawn where the eye under the water sees it through Snell's window (umPlace: the refracted ray's crossing), lit as in
// the air, through the window's share and the water's path (umThrough). The solid and the models take two passes of one module, the sails
// one (render/underMedium.js UNDER_SIDE_WGSL). Nothing over the surface shows along a ray that crosses it inside her waterplane or the
// band round it (umHull): her hull is in the way, as the moored fleet's (render/mooredCraft.js MOORED_UNDER). The originals stay byte for
// byte: every frame above the water draws the pipelines it always drew.
import { UNDER_WGSL, UNDER_SIDE_WGSL } from './underMedium.js';
import { waterlinePlan } from './boat/hullShape.js';

// plan: m round her waterplane where a crossing still counts as under her hull (her waterline's heel and the patch's few cm inside it);
// n: the plan's stations
export const BOAT_UNDER = Object.freeze({ plan: 0.5, n: 16 });
// her waterplane, for a boat of these dims: BOAT_UNDER.n + 1 stations [z, half-beam] even in z (the HULL frame's, aft +)
export const boatPlan = (dims) => waterlinePlan(dims, BOAT_UNDER.n).map(([z, hb]) => [z, hb]);
// how far (m) a point of her waterplane (x across, z along, the HULL frame's) lies outside her plan (negative: inside)
export function planOut(plan, x, z) {
  const n = plan.length - 1, z0 = plan[0][0], z1 = plan[n][0];
  const fi = Math.min(Math.max((Math.min(Math.max(z, z0), z1) - z0) / (z1 - z0) * n, 0), n - 1e-3), i = Math.floor(fi), t = fi - i;
  const dx = Math.abs(x) - (plan[i][1] + (plan[i + 1][1] - plan[i][1]) * t), dz = Math.max(z0 - z, z - z1);
  return dz > 0 ? Math.hypot(Math.max(dx, 0), dz) : dx;
}
// whether her hull hides what is over the surface along a ray crossing it at world (x, z): W her water patch's record (render/boat/
// waterline.js: W[0], W[1] her centre, W[2], W[3] her keel's axis; a part with no frame, all 0, hides nothing)
export function hullHides(W, plan, x, z) {
  if (W[2] * W[2] + W[3] * W[3] < 0.5) return false;
  const rx = x - W[0], rz = z - W[1];
  return planOut(plan, -rx * W[3] + rz * W[2], rx * W[2] + rz * W[3]) < BOAT_UNDER.plan;
}
const g = (x) => x.toFixed(4);
// the WGSL twin of planOut and hullHides (needs M: Model with w, render/boat/waterline.js)
const planWgsl = (plan) => `
const BP_N = ${plan.length - 1}u;
const BP_TAB = array<vec2f, ${plan.length}>(${plan.map(([z, hb]) => `vec2f(${g(z)}, ${g(hb)})`).join(', ')});
fn bpOut(x: f32, z: f32) -> f32 {
  let z0 = BP_TAB[0].x; let z1 = BP_TAB[BP_N].x;
  let fi = clamp((clamp(z, z0, z1) - z0) / (z1 - z0) * f32(BP_N), 0.0, f32(BP_N) - 1e-3); let i = u32(fi); let t = fi - f32(i);
  let dx = abs(x) - mix(BP_TAB[i].y, BP_TAB[i + 1u].y, t); let dz = max(z0 - z, z - z1);
  return select(dx, length(vec2f(max(dx, 0.0), dz)), dz > 0.0);
}
fn umHull(air: vec3f) -> bool {
  let c = M.w[0];
  if (dot(c.zw, c.zw) < 0.5) { return false; }
  let r = air.xz - c.xy;
  return bpOut(dot(r, vec2f(-c.w, c.z)), dot(r, c.zw)) < ${g(BOAT_UNDER.plan)};
}`;

const boatUnderFn = (plan) => `
${UNDER_WGSL}
${UNDER_SIDE_WGSL}
${planWgsl(plan)}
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
// plan: her waterplane (boatPlan)
export function underTwin(text, swaps, plan) {
  let out = text;
  for (const [a, b] of swaps) { if (!out.includes(a)) throw new Error(`underTwin: no "${a.slice(0, 40)}"`); out = out.replace(a, b); }
  return out + boatUnderFn(plan);
}
export const SOLID_UNDER_SWAPS = Object.freeze([
  ['@location(5) air: vec3f }', '@location(5) air: vec3f, @location(6) up: f32 }'],
  ['let ap = uwPlace(w.xyz, o.yl);', 'let ap = umPlace(w.xyz); o.up = ap.up; if (!umUp()) { o.world = ap.p; }'],
  ['  let col = solidCol(v);\n', '  if (umDrop(v.up) || umAway(v.n, v.world, v.air) || (umUp() && umHull(v.air))) { discard; }\n  let col = solidCol(v);\n'],
  ['col = underwater(col, alb, n, v.world, v.air, v.yl);', 'col = underwaterU(col, alb, n, v.world, v.air, v.yl);'],
  ['  return vec4f(col * Tair + inS, 1.0);', '  return vec4f(col + inS * 0.0 + Tair * 0.0, 1.0);'],
]);
export const GLB_UNDER_SWAPS = Object.freeze([
  ['@location(7) air: vec3f }', '@location(7) air: vec3f, @location(8) up: f32 }'],
  ['let ap = uwPlace(o.world, o.yl);', 'let ap = umPlace(o.world); o.up = ap.up; if (!umUp()) { o.world = ap.p; }'],
  ['\n  let mt = MATS[v.mat];\n  var s = surfaceOf(', '\n  if (umDrop(v.up) || umAway(toWorld(v.nl), v.world, v.air) || (umUp() && umHull(v.air))) { discard; }\n  let mt = MATS[v.mat];\n  var s = surfaceOf('],
  ['col = underwater(col, s.alb, nW, world, air, yl);', 'col = underwaterU(col, s.alb, nW, world, air, yl);'],
  ['  return col * Tair + inS;', '  return col + (inS + Tair) * 0.0;'],
]);

// the sails' twin, one pass (UM_SIDE thin): over the surface drawn through the window (the crossing carried to the fragment), under it
// along the water's path; no air's perspective
export const CLOTH_UNDER_SWAPS = Object.freeze([
  ['@location(6) slope: f32 }', '@location(6) slope: f32, @location(7) air: vec3f, @location(8) up: f32 }'],
  ['var o: V; o.pos = F.viewProj * wp; o.world = wp.xyz;', 'let ap = umPlace(wp.xyz); var o: V; o.pos = F.viewProj * vec4f(ap.p, 1.0); o.air = ap.air; o.up = ap.up; o.world = wp.xyz;'],
  ['  let c = clothCol(v, ff);\n', '  if (umDrop(v.up) || (v.up > 0.5 && umHull(v.air))) { discard; }\n  let c = clothCol(v, ff);\n'],
  ['  var Tair = vec3f(1.0);\n  let inS = aerialParts(v.pos.xy, v.world, &Tair);\n  return vec4f(c.rgb * Tair + inS, 1.0);', '  return vec4f(select(umFog(c.rgb, v.world), umThrough(c.rgb, v.air), v.up > 0.5), 1.0);'],
]);
