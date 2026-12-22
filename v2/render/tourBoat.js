import { guestMotion, guestShader } from './guestMotion.js';
import { createFigureRig } from './figureRig.js';
import { cabinPose, cabinPoses } from './tourCabin.js';
import { fabrics } from './tourVisitors.js';
// The glass boat's drawing (v2/sim/tourBoat.js, v2/render/tourBoatMesh.js): "Velia Travel" and her clear kayaks.
// Two pipelines from one shader, declared at load in the boat effects' group (render/kayaks.js's lighting: its COMMON):
//   'tour-solid'  lit, opaque, instanced (before the water: the pontoon, the kayaks' rims and seats). The roof shades the deck under it
//                 (an analytic shadow: the sun's ray from the point against the roof's rectangle, and less sky under it); nothing
//                 under her own waterline is drawn (the water's blend covers it, as the boat's and the kayaks'); her roof's LED strip
//                 and her lenses glow at night
//   'tour-clear'  premultiplied blend, depth-tested, no depth written (after the sky: the water, the bed and the paddlers seen through
//                 it): the kayaks' polycarbonate (a thin clear shell: Fresnel reflection of the sky, a sun glint, edges denser; no
//                 screen-space refraction), the side windows, the deck's glass panel; and spots on the water (one quad mesh): the
//                 night LEDs' pools under each clear hull and her underwater lights (additive: alpha 0; dimmer and wider over deeper
//                 water, the light going down to the bed and back), her wake's foam (the stern wash and the two arms of a slow
//                 displacement wake), and the soft shade under her and the kayaks by day
// The paddlers ride the kayaks' own skin pipeline ('kayak-skin', render/kayaks.js: v1's paddler and its baked strokes) with this
// module's own palette and records (up to MAX_FIGURES, the fleet's MAX_FULL), drawn only once the kayak asset is in.
//   const TB = createTourBoatRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, kayakRender })
//   TB.update(T, { eye, heightAt, sunElevDeg, depthAt, focalPx, clips, lite })   once a frame (T: the sim)
//   TB.drawSolid(pass, c)   before the water;   TB.drawClear(pass, c)   after the sky
// Seen from under the water (play as Tessie; under: src/core/features.js tessieUnder) the pontoon takes its twin 'tour-solid-under' (the
// deferred 'under' group): only what is under her waterline (the logs, the viewing well, the outboards' legs), lit by the light left at
// its depth in the deck's shade, and the viewing well's glass bottom showing the cabin's light through it. Over the water the viewing
// well takes 'tour-well': its walls and its bottom glass seen through the deck's opening, drawn at the opening's depth, so the water
// never shows inside the dry well; the glass is blended over the lake bed and its rocks the scene drew before her (the same bed the water
// shows round her), her shade taken off it
import { COMMON, IREC, SLOTS } from './kayaks.js';
import { buildTourMeshes, VF, SLOT, PONTOON, CLEAR_KAYAK, LOD_M, GLYPH_SEGS, STROKE, VALANCE } from './tourBoatMesh.js';
import { poseRows } from '../sim/kayak-clip.js';
import { TOUR } from '../sim/tourBoat.js';
import { navLevel } from '../sim/night.js';
import { UNDER_WGSL } from './underMedium.js';
import { CAUSTIC_WGSL } from './caustics.js';
import { WARP_WGSL, IMAGE_SCATTER } from './bed.js';
import { underPipe } from './underState.js';
import { createBoatContact, CONTACT_LOOKS } from './boatContact.js';

const MAX_FIGURES = 4 + 3;   // four paddlers, skipper and two visitors at the well
const MAX_INST = 1 + 5 + 160;          // the pontoon, the kayaks, the spots
const FIGURE_PX = 14;                  // a kayak this long on screen or more carries its paddlers (px)
const KAYAK_DRAW_M = 900, SPOT_DRAW_M = 1200, MIRROR_M = 450;   // m: her mirror in the water drawn within MIRROR_M of the eye
export const LED = Object.freeze({ pool: 0.058, hull: 0.029, deck: 0.35, under: 0.01, poolR: 2.2, cabin: 0.012, courtesy: 0.6, spill: 0.009 });   // the night LEDs' radiances and the pool's radius (m, over 1 m of water); cabin: the roof strip's warm fill under the roof; spill: the cabin's light on the water beside her
// her logs' waterline in her frame: from the nose cone's foot to the tail's cap (z, m) and its half width at the waterline (a 0.32 m
// tube whose centre rides 4 cm up)
const LOGS = Object.freeze({ z: Object.freeze([PONTOON.deckZ[0] + 0.1, PONTOON.deckZ[1] + 0.35]), halfB: PONTOON.tubeR });
// the ripples that break her mirror: their slope's spread on a glassy lake and at windM[1] m/s (rad), the wind's speeds between, and
// the trains (their angle off the wind's travel, rad; their wavenumber, rad/m: 1.2, 0.76 and 0.5 m waves)
const RIPPLE = Object.freeze({ slope: Object.freeze([0.012, 0.09]), windM: Object.freeze([0.5, 7]),
  trains: Object.freeze([Object.freeze([0, 5.2]), Object.freeze([0.9, 8.3]), Object.freeze([-1.1, 12.6])]) });
// a post's image gone where its own sideways shift parts from its joints' by these (post radii: from, to)
const POST_BREAK = Object.freeze([1.5, 4]);
const REC = 5;                                // vec4 per instance record
const DECK_UNDER = PONTOON.deckY - 0.08;   // the deck slab's underside (her frame): the viewing well's opening
// the shares of the open day's light (sun and sky on a level face) the roof's lining and the viewing well's walls take inside her cabin
// (open-sided under the roof: the lining lit by the sunlit deck, water and sky round it); how much more of the cabin's light a well wall
// takes facing the sun's side than facing away from it (the bright side of the cabin is the sunlit one), its corners' and its foot's
// darkening (the share lost at a corner, the m it fades over) and at night the share of the roof strip's light the end walls take
// against the long walls (the strip runs along the roof's long edges); the share of the light the bottom glass lets through (a low-iron
// pane) and the spread of what its wet, worn top face mirrors (rad); her shade on the lake seen down through it, gathered at `steps`
// points along the bent view out to `farM` m (her shade and the sun's caustic light on each), the share of the sun's light her shade
// takes in the water and on the bed (the rest scattered in round it through the clear water), her shade's soft edge (m each side: a + b per m
// of depth)
export const WELL_LIGHT = Object.freeze({ lining: 0.3, wall: 0.08, sunSide: 0.45, corner: Object.freeze([0.35, 0.06]), foot: Object.freeze([0.3, 0.12]),
  nightEnds: 0.55, pane: 0.95, spread: 0.05, steps: 8, farM: 30, shade: 0.32, penumbra: Object.freeze([0.1, 0.08]) });
const DEG = Math.PI / 180;
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const NAVY = lin(0x1c2340), CREAM = lin(0xefe6d2);
const v3 = (a, k = 1) => `vec3f(${a.map((x) => (x * k).toFixed(4)).join(', ')})`;
// the name's strokes (render/tourBoatMesh.js GLYPH_SEGS), "VELIA TRAVEL", for a distance field: every segment in order, each letter's
// first segment and count
const WORD = 'VELIA TRAVEL';
const SEGS = [], CH = [];
for (const c of WORD) { CH.push([SEGS.length, GLYPH_SEGS[c].length]); SEGS.push(...GLYPH_SEGS[c]); }

// detail round 2 (owner, 2026-11-18: "they look like toys"; the bar: "aged and real, never shiny, plastic or new", "never a toy"):
// every material matte with broken specular and colour that varies (orange peel and chalk on the gelcoat, brushed grain on the aluminium,
// the deck's diamond non-skid and its worn path, the vinyl's seams and piping, teak grain silvering, the cowlings' clear coat), a
// waterline stain and a wet film just over the water, faint dirt streaks under the windows; thin members' normals turned toward the eye
// (no black silhouettes); the name as a distance field (cream strokes, antialiased); at night nothing on her glows but the real lamps:
// her lenses, the thin LED strip under the roof's edge, the kayaks' LED strips (her gelcoat takes only the world's night light)
const TOUR_WGSL = (fs) => `${COMMON(fs)}
${UNDER_WGSL}
@group(2) @binding(0) var<storage, read> TI: array<vec4f>;
var<private> SEG: array<vec4f, ${SEGS.length}> = array<vec4f, ${SEGS.length}>(${SEGS.map((s) => `vec4f(${s.map((x) => x.toFixed(2)).join(', ')})`).join(', ')});
var<private> CHS: array<vec2u, ${CH.length}> = array<vec2u, ${CH.length}>(${CH.map(([a, b]) => `vec2u(${a}u, ${b}u)`).join(', ')});
struct TV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32,
  @location(4) @interpolate(flat) inst: u32, @location(5) lat: f32 }   // lat: the mirror's sideways shift (ripLat), m
fn place(p: vec3f, n: vec3f, slot: f32, ii: u32, flip: bool) -> TV {
  let r0 = TI[ii * ${REC}u]; let r1 = TI[ii * ${REC}u + 1u]; let r2 = TI[ii * ${REC}u + 2u];
  var q = p; var m = n;
  ${guestShader('TI', MAX_INST*REC)}
  let p4 = vec4f(q, 1.0); let n4 = vec4f(m, 0.0);
  var wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); var wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  if (flip) { wp.y = -wp.y; wn.y = -wn.y; }
  var o: TV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = q; o.slot = u32(slot + 0.5); o.inst = ii; return o;
}
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> TV { return place(p, n, slot, ii, false); }
// her mirror's points sent across the view by the ripples (ripLat m along ripAcross): the facet at the surface point under the reflected
// ray tips it sideways by twice its slope across the view times the ray's elevation there (sin), over the gap from that point to her,
// so her posts' image wavers and kinks at each joint as a pole's does on a rippled lake (render/tourBoatMesh.js POST_STEP_M)
fn ripAcross(wp: vec3f) -> vec2f { let d = wp - F.cam.xyz; return normalize(vec2f(-d.z, d.x) + vec2f(1e-5, 0.0)); }
fn ripLat(wp: vec3f) -> f32 {
  let eye = F.cam.xyz; let dir = wp - eye;
  let S = eye.xz + dir.xz * ((eye.y - 0.12) / max(eye.y - wp.y, 1e-3));
  let sinE = (eye.y - 0.12) / max(length(vec3f(S.x - eye.x, 0.12 - eye.y, S.y - eye.z)), 1e-3);
  return 2.0 * dot(ripSlope(S, F.cam.w), ripAcross(wp)) * sinE * length(wp.xz - S);
}
@vertex fn vsMirror(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> TV {
  var o = place(p, n, slot, ii, true); let wp = o.world; let lat = ripLat(wp); let ac = ripAcross(wp);
  o.world = vec3f(wp.x + ac.x * lat, wp.y, wp.z + ac.y * lat); o.lat = lat; o.pos = F.viewProj * vec4f(o.world, 1.0); return o;
}
// a post's image breaks into dashes: where a point's own sideways shift parts from the one its joints carry by more than a few post
// radii (POST_BREAK: from and to, radii), its image has moved off this pixel (onPost: a point of her posts, in her frame)
fn onPost(lp: vec3f) -> bool {
  let dz = min(${PONTOON.posts.map((z) => `abs(lp.z - ${z.toFixed(4)})`).reduce((a, b) => `min(${a}, ${b})`)}, 1e9);
  return abs(abs(lp.x) - ${PONTOON.postX.toFixed(4)}) < ${(2 * PONTOON.postR).toFixed(4)} && dz < ${(2 * PONTOON.postR).toFixed(4)}
    && lp.y > ${PONTOON.postY[0].toFixed(4)} && lp.y < ${PONTOON.postY[1].toFixed(4)};
}
fn postBreak(d: f32) -> f32 { return 1.0 - smoothstep(${(POST_BREAK[0] * PONTOON.postR).toFixed(4)}, ${(POST_BREAK[1] * PONTOON.postR).toFixed(4)}, abs(d)); }
fn toLocal(I: u32, d: vec3f) -> vec3f { let r0 = TI[I]; let r1 = TI[I + 1u]; let r2 = TI[I + 2u]; return normalize(vec3f(r0.x * d.x + r1.x * d.y + r2.x * d.z, r0.y * d.x + r1.y * d.y + r2.y * d.z, r0.z * d.x + r1.z * d.y + r2.z * d.z)); }
fn th3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(th3(i), th3(i + vec3f(1, 0, 0)), u.x), mix(th3(i + vec3f(0, 1, 0)), th3(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(th3(i + vec3f(0, 0, 1)), th3(i + vec3f(1, 0, 1)), u.x), mix(th3(i + vec3f(0, 1, 1)), th3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
// render/kayaks.js's shade with the sun and the sky scaled (the roof's shadow and its cover) and a broken specular (spK)
fn shadeK(world: vec3f, nIn: vec3f, alb: vec3f, rough: f32, metal: f32, sunK: f32, skyK: f32, spK: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let n = normalize(nIn); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  // (2026-11-19, too dim in full sun) no terrain shadow read (the boat beside her and her kayaks take none: the light box's
  // patches left her sunlit faces in its shade), the sky light drawn toward its grey as the kayaks' (KAYAK_SKY_DESAT: the blue cast)
  let eSun = sunPerp() * sunK; let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay()) * skyK;
  let f0 = mix(vec3f(0.04), alb, metal);
  let diff = alb * (1.0 - metal) / PI * (eSun * nl + eSky);
  var R = reflect(-V, n); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let fres = f0 + (1.0 - f0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return diff + (skyMirror(R) * fres * (1.0 - 0.8 * specRough(rough, n)) * mix(0.35, 1.0, skyK) + ggxSpec(n, V, s, rough, f0) * eSun) * spK;
}
fn segD(p: vec2f, s: vec4f) -> f32 { let a = s.xy; let b = s.zw; let ab = b - a; let t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); return length(p - a - ab * t); }
// the name's ink (0..1) at (u, v) in letter units from the name's centre (a cap 7 tall; the advance ${PONTOON.text.adv}); aa: a pixel in units
fn nameInk(u: f32, v: f32, aa: f32) -> f32 {
  let adv = ${PONTOON.text.adv.toFixed(2)}; let W = f32(${WORD.length - 1}) * adv + 4.0; let x = u + W * 0.5; let y = v + 3.5;
  if (x < -1.0 || x > W + 1.0 || y < -1.0 || y > 8.0) { return 0.0; }
  let k = clamp(i32(floor(x / adv)), 0, ${WORD.length - 1});
  let p = vec2f(x - f32(k) * adv, y); let c = CHS[k]; var d = 9.0;
  for (var i = 0u; i < c.y; i++) { d = min(d, segD(p, SEG[c.x + i])); }
  return 1.0 - smoothstep(${(STROKE / 2).toFixed(3)} - aa, ${(STROKE / 2).toFixed(3)} + aa, d);
}
fn solidLit(v: TV, ff: bool) -> vec3f {
  let I = v.inst * ${REC}u; let p0 = TI[I + 3u]; let p1 = TI[I + 4u];
  let kind = u32(p0.x + 0.5); let lp = v.lp;
  let unit = ${(PONTOON.text.h / 7).toFixed(4)};
  let aaN = max(fwidth(lp.z), fwidth(lp.y)) / unit;   // a pixel in the name's units (taken in uniform flow)
  let footprint = fwidth(lp.xz);
  let aaS = max(footprint.y, 1e-4);
  // nothing under the waterline (the pontoon's y 0; a kayak's draft over its keel)
  let wl = select(0.0, p0.z, kind == 1u);
  if (lp.y < wl - 0.03) { discard; }
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(select(-v.n, v.n, ff));
  if (dot(n, V) < 0.0) { n = normalize(n - V * (1.2 * dot(n, V))); }   // a smooth normal past the silhouette, turned back to the eye
  var alb = vec3f(0.7); var rough = 0.5; var metal = 0.0; var emit = vec3f(0.0); var spK = 1.0;
  let night = p0.y;
  let lo = vn3(lp * 1.7); let hi = vn3(lp * 23.0);
  switch (v.slot) {
    ${fabrics.map((color,i) => `case ${40+i}u: { alb = ${v3(color,1)} * (0.89 + 0.18*hi); rough = 0.82; spK = 0.22; }`).join('\n')}
    case ${SLOT.solar}u: {
      // Filter the cell seams down to their average coverage at distance.
      let cell = vec2f(0.195, 0.202);
      let dist = abs(fract(lp.xz / cell + 0.5) - 0.5) * cell;
      let width = footprint + 0.004;
      let grid = (1.0 - smoothstep(vec2f(0.0), width, dist)) * 0.004 / width;
      alb = vec3f(0.012,0.034,0.076) + vec3f(0.31,0.36,0.39) * max(grid.x, grid.y);
      rough = 0.24; metal = 0.24;
    }
    case ${SLOT.white}u: {   // gelcoat: orange peel, chalky patches, faint dirt streaks running down from the window line
      let streak = smoothstep(0.62, 0.9, vn3(vec3f(lp.z * 7.0, lp.y * 0.7, lp.x * 7.0))) * (1.0 - smoothstep(${(PONTOON.winTop - 0.9).toFixed(2)}, ${PONTOON.winTop.toFixed(2)}, lp.y)) * 0.5;
      alb = vec3f(0.78, 0.775, 0.75) * (0.95 + 0.05 * hi) * (1.0 - 0.07 * streak) + vec3f(0.03, 0.025, 0.02) * smoothstep(0.55, 0.8, lo);
      rough = 0.3 + 0.12 * lo; spK = 0.75 + 0.25 * hi;
      // the roof's top: a soft sheen (a waxed gelcoat face up to the sky: the sky's mirror and a broad sun sheen)
      if (kind == 0u && lp.y > ${(PONTOON.roofY - 0.02).toFixed(2)} && n.y > 0.8) {
        // The crosswise seams sit over the supports. Filter at grazing angles.
        let seam = abs(fract(lp.z / 1.62 + 0.5) - 0.5) * 1.62;
        alb *= vec3f(0.47,0.49,0.48) * (.76+.36*lo+.12*hi) * (1.0 - 0.38 * (1.0 - smoothstep(0.0,0.014+aaS,seam)) * 0.014/(0.014+aaS));
        rough = 0.43 + 0.06 * lo; spK = 0.58;
      }
    }
    case ${SLOT.band}u: {   // the navy panels: a clear-coated paint, faded on top, scuffed where fenders and kayaks rub; the name in cream
      // Rolled aluminium panels. Chalk gathers below the top rail, with runoff along the uprights.
      let joint = abs(fract(lp.z / 1.62 + .5) - .5) * 1.62;
      let runoff = vn3(lp * vec3f(7.,1.8,38.));
      let fade = smoothstep(.57,1.11,lp.y + .135 * (lo-.5));
      alb = mix(${v3(NAVY)}, vec3f(.029,.128,.176), fade) * (.67 + .41*lo + .24*runoff);
      alb *= .58 + .42*smoothstep(.0,.16, joint+.065*runoff);
      let ridge = abs(lp.y - .79);
      alb *= 1. - .45 * smoothstep(.195,.257,ridge);
      alb += vec3f(.06,.067,.071) * (1.-smoothstep(.002,.012,abs(ridge-.181)));
      let scuff = smoothstep(0.78, 0.95, vn3(vec3f(lp.z * 2.0, lp.y * 30.0, lp.x * 2.0))) * (1.0 - smoothstep(0.3, 0.75, lp.y));
      alb = mix(alb, vec3f(0.11, 0.115, 0.13), scuff * 0.5);
      rough = 0.42 + 0.17 * lo + 0.22 * scuff; spK = 0.55;
      let strip = (1.-smoothstep(.009,.019 + aaS, joint)) * .027/(.027+aaS);
      alb = mix(alb,vec3f(.21,.22,.22),strip);
      metal = .55*strip;
      if (abs(lp.x) > ${(PONTOON.beam / 2 - 0.02).toFixed(3)}) {
        let sgn = select(-1.0, 1.0, lp.x < 0.0);   // read bow to stern on each side
        let ink = nameInk(sgn * (lp.z - ${PONTOON.text.zc.toFixed(3)}) / unit, (lp.y - ${PONTOON.text.yc.toFixed(3)}) / unit, aaN * 0.8 + 0.06);
        alb = mix(alb, ${v3(CREAM, 0.65)} * (.74 + .2*hi + .18*lo), ink);
        rough = mix(rough, .51, ink);
        metal *= 1.-ink;
      }
      // the waterline's scum line along the band's foot (where the wakes slap)
      alb = mix(alb, vec3f(0.16, 0.16, 0.13), (1.0 - smoothstep(${PONTOON.band[0].toFixed(3)}, ${(PONTOON.band[0] + 0.06).toFixed(3)}, lp.y)) * 0.5);
    }
    case ${SLOT.cream}u: { alb = ${v3(CREAM, 0.82)}; rough = 0.35; }
    case ${SLOT.deck}u: {   // the grey non-skid: a fine raised diamond pattern, darker worn paths between the benches
      let q = lp.xz * 34.0; let dmd = abs(fract(q.x + q.y) - 0.5) + abs(fract(q.x - q.y) - 0.5);
      let path = (1.0 - smoothstep(0.2, 0.9, abs(lp.x))) * 0.5;
      alb = vec3f(0.2, 0.2, 0.195) * (0.9 + 0.12 * smoothstep(0.55, 0.75, dmd)) * (1.0 - 0.18 * path) * (0.93 + 0.07 * lo);
      rough = 0.85; spK = 0.4;
    }
    case ${SLOT.tube}u: {   // brushed aluminium: fine grain along the run, a dull oxidised film, the waterline's olive stain and wet film
      let grain = vn3(vec3f(lp.x * 90.0, lp.y * 90.0, lp.z * 1.2));
      alb = vec3f(0.66, 0.665, 0.67) * (0.9 + 0.1 * grain) * (0.94 + 0.06 * lo); metal = 0.9; rough = 0.36 + 0.14 * grain;
      if (kind == 0u && lp.y > ${PONTOON.band[1].toFixed(2)}) { rough = 0.2 + 0.08 * grain; }   // the posts and rails above the band: a crisp highlight along each (wiped, not oxidised)
      if (kind == 0u) {
        if (lp.y < .37) {
          // Mineral tide mark on each float, dark under the skirt. Weld rings interrupt the brushed finish.
          let scale = vn3(lp * vec3f(14.,5.,11.));
          let height = lp.y + .074*(scale-.5) + .042*(lo-.5) + .026*(hi-.5);
          let wet = 1. - smoothstep(.018,.10,height);
          let oxide = 1. - smoothstep(.092,.165,height);
          let ring = abs(fract(lp.z / 2.44 + .5) - .5) * 2.44;
          let weld = (1.-smoothstep(.008,.026+aaS,ring)) * .032/(.032+aaS);
          alb = mix(vec3f(.46,.45,.41), vec3f(.18,.123,.062), oxide) * (.63+.41*grain+.36*scale);
          alb *= (.52+.48*smoothstep(.0,.06,ring)) * (1.-.54*smoothstep(.23,.36,lp.y));
          alb += vec3f(.29) * weld;
          alb *= .19 + .81*smoothstep(-.01,.14,lp.y);
          metal = mix(.56,.23,oxide);
          rough = mix(.45+.2*scale,.23,wet);
          spK = .57 + .29*weld;
        } else {
          spK = .72;
          rough = max(rough,.32);
          alb *= .69+.25*lo;
        }
      }
    }
    case ${SLOT.dark}u: { alb = vec3f(0.035, 0.036, 0.04) * (0.9 + 0.2 * lo); rough = 0.55; }
    case ${SLOT.vinyl}u: {   // marine vinyl: the cushions' seams every 0.6 m, the piping at the edges, a soft sheen
      let sm = abs(fract(lp.z / 0.6) - 0.5) * 0.6; let seam = 1.0 - smoothstep(0.0, aaS * 1.5 + 0.004, abs(sm - 0.3));
      // Navy seat pans and cap piping with a sand-coloured insert on each back.
      let insert = smoothstep(1.18, 1.20, lp.y) * (1.0 - smoothstep(1.49, 1.51, lp.y));
      alb = mix(${v3(NAVY, 1.7)}, vec3f(0.43, 0.36, 0.26), insert) * (0.9 + 0.1 * lo) * (1.0 - 0.57 * seam); rough = 0.5 - 0.1 * hi; spK = 0.7;
    }
    case ${SLOT.steel}u: { alb = vec3f(0.76, 0.765, 0.77) * (0.95 + 0.05 * hi); rough = 0.16 + 0.1 * lo; metal = 1.0; }
    case ${SLOT.roofUnder}u: {   // the roof's lining; the LED strip a narrow line just inside her roof's edge (the only light under the roof)
      alb = vec3f(0.7, 0.69, 0.66) * (0.95 + 0.05 * lo); rough = 0.7;
      let strip = 1.0 - smoothstep(0.012, 0.025, abs(abs(lp.x) - ${(PONTOON.roofHalfW - 0.08).toFixed(3)}));
      emit = vec3f(1.0, 0.82, 0.6) * ${LED.deck.toFixed(2)} * night * strip;
    }
    case ${SLOT.rim}u: { alb = vec3f(0.8, 0.8, 0.78) * (0.93 + 0.07 * hi); rough = 0.38; spK = 0.8; }   // white polymer on the kayak rim and radar dome
    case ${SLOT.seat}u: { alb = vec3f(0.045, 0.047, 0.05) * (0.9 + 0.2 * lo); rough = 0.65; }
    case ${SLOT.cowl}u: { // Graphite cowl. The intake slots and the service seam wrap around the housing.
      let gasket = 1. - smoothstep(.008,.021,abs(lp.y-1.016));
      let intake = smoothstep(1.29,1.306,lp.y) * (1.-smoothstep(1.385,1.4,lp.y));
      let vents = intake * smoothstep(-.15,.4,sin(175.*lp.y)) * smoothstep(5.64,5.70,lp.z);
      let pin = 1. - smoothstep(.006,.017,abs(lp.y-1.07));
      alb = mix(vec3f(.028,.035,.045),vec3f(.32,.34,.37),pin) * (.83 + .19*lo);
      alb *= (1.-.86*vents)*(1.-.83*gasket);
      rough = .19 + .1*hi + .46*vents;
      metal = .21;
      spK = (1.-.74*vents)*(1.-.58*gasket);
    }
    case ${SLOT.lensW}u: { alb = vec3f(0.55); rough = 0.1; emit = vec3f(1.0, 0.95, 0.85) * 6.0 * night; }
    case ${SLOT.lensR}u: { alb = vec3f(0.3, 0.035, 0.03); rough = 0.1; emit = vec3f(1.0, 0.22, 0.16) * 6.0 * night; }
    case ${SLOT.lensG}u: { alb = vec3f(0.035, 0.26, 0.09); rough = 0.1; emit = vec3f(0.2, 1.0, 0.45) * 6.0 * night; }
    case ${SLOT.teak}u: {   // teak slats: grain along the slat, weathered silver on top, darker toward the seams
      let g = vn3(vec3f(lp.x * 140.0, lp.y * 40.0, lp.z * 3.0));
      alb = mix(vec3f(0.30, 0.19, 0.10), vec3f(0.42, 0.40, 0.36), 0.35 + 0.25 * lo) * (0.82 + 0.25 * g); rough = 0.75; spK = 0.5;
    }
    case ${SLOT.buoy}u: { alb = vec3f(0.95,0.105,0.012); rough = 0.58; }
    case ${SLOT.fender}u: {
      // Reinforced end caps, sun-bleached vinyl and grime on the contact side.
      let center = .435 + select(.065, -.035, lp.z > 0.);
      let d = abs(lp.y-center);
      let rub = vn3(lp * vec3f(23.,47.,13.));
      alb = mix(vec3f(.51,.47,.38),${v3(NAVY)},smoothstep(.139,.15,d));
      alb *= (.48 + .45*lo + .33*rub) * (.65+.35*smoothstep(1.92,2.07,abs(lp.x)));
      rough = .62; spK = .41;
    }
    case ${SLOT.led}u: { alb = vec3f(0.08, 0.09, 0.1); rough = 0.3; emit = p1.rgb * night * ${(LED.hull * 7).toFixed(2)}; }   // the kayak's LED strip
    case ${SLOT.cord}u: { alb = vec3f(0.03, 0.03, 0.032); rough = 0.8; spK = 0.4; }
    case ${SLOT.blade}u: { alb = vec3f(0.03, 0.04, 0.07); rough = 0.35; }
    case ${SLOT.canvas}u: {   // navy acrylic canvas: a soft weave, faded on the sun side, the cream piping along the valance's foot
      let weave = vn3(vec3f(lp.x * 160.0, lp.y * 160.0, lp.z * 160.0));
      let exposed = vn3(lp*vec3f(1.,2.,6.));
      alb = mix(${v3(NAVY, 1.15)},vec3f(.036,.069,.091),.42*exposed) * (.65 + .56*lo) * (0.96 + 0.08 * weave); rough = 0.9; spK = 0.25;
      let foot = ${(PONTOON.roofY + 0.005 - VALANCE.drop).toFixed(3)};
      let pipe = 1.0 - smoothstep(${VALANCE.pipe.toFixed(3)}, ${(VALANCE.pipe + 0.008).toFixed(3)}, lp.y - foot);
      alb = mix(alb, ${v3(CREAM, 0.8)}, pipe * step(foot - 0.001, lp.y)); rough = mix(rough, 0.5, pipe);
    }
    case ${SLOT.courtesy}u: { alb = vec3f(0.5, 0.52, 0.55); rough = 0.3; emit = vec3f(0.75, 0.88, 1.0) * ${LED.courtesy.toFixed(2)} * night; }   // the cool courtesy strips under the cap rail
    default: {}
  }
  // The helm console has a recessed service hatch, a stainless pull
  // and a louvred return. Use its scaled aft face only.
  if (kind == 0u && v.slot == ${SLOT.white}u && abs(lp.z + 4.105) < 0.012 && abs(lp.x - 1.18) < 0.34 && lp.y < 1.62) {
    let d = abs(vec2f(lp.x - 1.18,lp.y - 1.14));
    let boxD = max(d.x-0.27,d.y-0.33);
    alb *= 0.96 - 0.71*(1.0-smoothstep(0.002,0.009,abs(boxD)));
    if (d.x < 0.19 && lp.y > 0.88 && lp.y < 1.04) {
      alb *= 0.27 + 0.73*smoothstep(0.2,0.55,fract(lp.y*32.0));
    }
    if (d.x < 0.057 && abs(lp.y-1.39)<0.014) { alb=vec3f(0.27); metal=0.8; rough=0.25; }
  }
  // the roof's shadow on her (the pontoon only): the sun's ray from the point meets the roof's plane inside its rectangle
  var sunK = 1.0; var skyK = 1.0;
  if (kind == 0u && lp.y < ${PONTOON.roofY.toFixed(2)} - 0.01) {
    let sl = toLocal(I, normalize(F.sun.xyz));
    let inside = abs(lp.x) < ${PONTOON.roofHalfW.toFixed(2)} && lp.z > ${PONTOON.roofZ[0].toFixed(2)} && lp.z < ${PONTOON.roofZ[1].toFixed(2)};
    if (sl.y > 0.02) {
      let t = (${PONTOON.roofY.toFixed(2)} - lp.y) / sl.y; let h = lp + sl * t;
      if (abs(h.x) < ${PONTOON.roofHalfW.toFixed(2)} && h.z > ${PONTOON.roofZ[0].toFixed(2)} && h.z < ${PONTOON.roofZ[1].toFixed(2)}) { sunK = 0.0; }
    }
    // The deck overhang shades the inward-set logs even when the sun is
    // below the canopy edge. Filter the projected lip over the gunwale.
    if (lp.y < ${PONTOON.band[0].toFixed(2)} && v.slot == ${SLOT.tube}u) {
      let under = smoothstep(${PONTOON.deckZ[0]}, ${PONTOON.deckZ[0]} + 0.35, lp.z)
        * (1.0 - smoothstep(${PONTOON.deckZ[1]} - 0.35, ${PONTOON.deckZ[1]}, lp.z));
      skyK *= mix(1.0, 0.72, under);
      spK *= mix(1.0, 0.86, under);
      if (sl.y > 0.02) {
        let deckHit = lp + sl * ((${DECK_UNDER.toFixed(3)} - lp.y) / sl.y);
        sunK *= 1.0 - under * (1.0 - smoothstep(${PONTOON.beam / 2} - 0.08, ${PONTOON.beam / 2} + 0.02, abs(deckHit.x)));
      }
    }
    // the sky under the roof: the deck, the benches and the inner faces only. Her outer faces (the band, the posts, the header, the
    // stern and the bow) look out at the open sky beside her: no cover (2026-11-19: every face within
    // the roof's outline, the outer sides too, took 0.4-0.75 of the sky)
    let nLoc = toLocal(I, n);
    let outward = nLoc.x * sign(lp.x) > 0.35 || abs(nLoc.z) > 0.6;
    // Passengers receive the roof shadow on both sides. Shade the sides of
    // each figure by the angle to the closest strip of cabin lights.
    let guest = v.slot >= 40u;
    if (inside && (!outward || guest)) {
      skyK *= mix(0.31, 0.68, smoothstep(1.2, 1.9, abs(lp.x)));
      // at night the roof's warm strip and the courtesy strips light the cabin: the deck, the benches and the inner faces take a warm
      // fill that falls off toward the deck's middle (a lit tour boat on dark water), the deck's edge a touch cooler from the courtesy strips
      let edge = smoothstep(0.6, 1.5, abs(lp.x));
      let lamps = .5 + .5*cos((lp.z + .81)*3.8785);
      let toLamp = normalize(vec3f(1.69 * sign(lp.x) - lp.x, 2.79 - lp.y, 0.25));
      let incident = select(1.,.22 + .95*max(0.,dot(nLoc,toLamp)),guest);
      let fill = incident * (.17 + .83*lamps*lamps) * mix(0.45, 1.0, edge) * (0.6 + 0.4 * smoothstep(0.0, 1.6, lp.y - ${PONTOON.deckY.toFixed(2)}));
      emit += alb * mix(vec3f(1.0, 0.8, 0.58), vec3f(0.8, 0.9, 1.0), 0.35 * edge * (1.0 - smoothstep(0.2, 0.6, lp.y - ${PONTOON.deckY.toFixed(2)}))) * ${LED.cabin.toFixed(3)} * night * fill;
    }
  }
  return shadeK(v.world, n, alb, rough, metal, sunK, skyK, spK) + emit;
}
@fragment fn fsSolid(v: TV, @builtin(front_facing) ff: bool) -> @location(0) vec4f { return finish(solidLit(v, ff), v.pos.xy, v.world); }
// the wind's ripples' slope (dh/dx, dh/dz) at p, t s: three short wave trains about the wind's travel (render/tourBoat.js RIPPLE), steeper
// with the wind (a glassy lake mirrors her almost whole)
fn ripSlope(p: vec2f, t: f32) -> vec2f {
  let a = F.wind.y; let g = ${RIPPLE.slope[0].toFixed(3)} + ${(RIPPLE.slope[1] - RIPPLE.slope[0]).toFixed(3)} * smoothstep(${RIPPLE.windM[0].toFixed(1)}, ${RIPPLE.windM[1].toFixed(1)}, F.wind.x);
  var sl = vec2f(0.0);
  ${RIPPLE.trains.map(([da, kk]) => `{ let d = vec2f(cos(a + ${da.toFixed(2)}), sin(a + ${da.toFixed(2)}));
    sl += d * cos(${kk.toFixed(2)} * dot(d, p) - ${Math.sqrt(9.81 * kk).toFixed(3)} * t); }`).join('\n  ')}
  return sl * g / ${Math.sqrt(RIPPLE.trains.length).toFixed(3)};
}
// her mirror in the water (Tessie's way, render/tessie.js fsMirror): what stands above the water drawn flipped through it after the water, shaded where it really is (y flipped back) at the height the rippled surface sends the ray to, its
// Fresnel share, dimmed and fading with height; its depth the surface point along the view, so the hulls and
// the waves' crests in front still hide it
struct TMOut { @location(0) c: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fsMirror(v: TV, @builtin(front_facing) ff: bool) -> TMOut {
  if (v.lp.y < 0.02) { discard; }
  if (dot(v.n, F.cam.xyz - v.world) < 0.0) { discard; }   // only the faces the mirrored view sees (no depth among the mirror's own faces: the roof's top hid behind its lining)
  var src = v; src.world = vec3f(v.world.x, -v.world.y, v.world.z); src.n = vec3f(v.n.x, -v.n.y, v.n.z);
  let eye = F.cam.xyz; let dir = v.world - eye;
  let k = (eye.y - 0.12) / max(eye.y - v.world.y, 1e-3);
  let S = eye + dir * k; let cp = F.viewProj * vec4f(S, 1.0);
  // the ripples break it: each facet at the surface point S tips the reflected ray by twice its slope along the view, so the ray meets
  // her that much higher or lower (the tilt times the gap from S to her side): the image wavers into bands, her name with it
  let dy = 2.0 * dot(ripSlope(S.xz, F.cam.w), normalize(dir.xz + vec2f(1e-5, 0.0))) * length(v.world.xz - S.xz);
  src.world.y += dy; src.lp.y += dy;
  if (src.lp.y < 0.02) { discard; }
  let col = finish(solidLit(src, !ff), v.pos.xy, v.world).rgb;
  let cosV = abs(normalize(dir).y);
  let fres = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);
  // the ripples break it: a moving shimmer across it (bands along the view, two scales), deeper parts fainter
  let rip = 0.55 + 0.45 * vn3(vec3f(v.world.x * 0.9, F.cam.w * 0.8, v.world.z * 0.9 + v.world.y * 3.0)) * vn3(vec3f(v.world.x * 3.1 + F.cam.w * 1.3, 0.0, v.world.z * 3.1));
  // Break the roof strip into short glints on the actual reflecting
  // footprint. Taller objects span a wider range of reflected directions.
  let facet = vn3(vec3f(S.xz * 4.2, F.cam.w * 1.2));
  let sway = smoothstep(0.35, 0.71, facet);
  let spread = smoothstep(0.35, 2.8, F.wind.x) * smoothstep(0.1, 1.6, -v.world.y);
  let blur = mix(1., 0.28 * sway * sway, spread);
  let fine = vn3(vec3f(S.xz * vec2f(11.,23.),F.cam.w * 2.1));
  let water = smoothstep(.36,.82,.47*facet+.53*fine) * smoothstep(.0,.14,-v.world.y);
  var a = fres * 0.6 * exp(-src.world.y / 3.0) * rip * blur * mix(1., water, smoothstep(.6, 2.8, F.wind.x));
  if (onPost(v.lp)) { let ac = ripAcross(v.world); a *= postBreak(ripLat(vec3f(v.world.x - ac.x * v.lat, v.world.y, v.world.z - ac.y * v.lat)) - v.lat); }
  var o: TMOut; o.c = vec4f(col * a, a); o.depth = cp.z / cp.w; return o;
}
// the open day's light on a level face (the sun and the sky; up: her local up in the world): her cabin under the roof takes shares of it
fn openLight(up: vec3f) -> vec3f { return sunPerp() * max(normalize(F.sun.xyz).y, 0.0) + ambientAt(up); }
// the viewing well's white wall at p (her frame) facing n (her frame, level, into the well), in her cabin's shade: the cabin's light comes
// down through the deck's opening, more of it from the cabin's sunlit side (the wall facing the sun's side takes more) and the sky's
// share on the face, a soft even darkening into each corner and down to the glass; at night the roof strip's warm fill, the long walls
// facing its long runs taking more than the end walls
fn wellWall(I: u32, p: vec3f, n: vec3f, night: f32) -> vec3f {
  let wall = vec3f(0.78, 0.775, 0.75);
  let sl = toLocal(I, normalize(F.sun.xyz)); let sh = vec2f(sl.x, sl.z) / max(length(vec2f(sl.x, sl.z)), 1e-4);
  let nW = vec3f(dot(TI[I].xyz, n), dot(TI[I + 1u].xyz, n), dot(TI[I + 2u].xyz, n));
  let side = 1.0 + ${WELL_LIGHT.sunSide.toFixed(2)} * dot(vec2f(n.x, n.z), sh);
  let day = (sunPerp() * max(normalize(F.sun.xyz).y, 0.0) * side + ambientAt(nW)) * ${WELL_LIGHT.wall.toFixed(3)};
  let ends = mix(1.0, ${WELL_LIGHT.nightEnds.toFixed(2)}, abs(n.z));
  // the nearest corner: across the wall to the walls it meets
  let dc = select(${PONTOON.glass.halfW.toFixed(4)} - abs(p.x), min(p.z - ${PONTOON.glass.z[0].toFixed(4)}, ${PONTOON.glass.z[1].toFixed(4)} - p.z), abs(n.x) > 0.5);
  let ao = (1.0 - ${WELL_LIGHT.corner[0].toFixed(2)} * exp(-max(dc, 0.0) / ${WELL_LIGHT.corner[1].toFixed(2)}))
    * (1.0 - ${WELL_LIGHT.foot[0].toFixed(2)} * exp(-max(p.y - ${PONTOON.wellY.toFixed(3)}, 0.0) / ${WELL_LIGHT.foot[1].toFixed(2)}));
  return (wall / PI * day + wall * vec3f(1.0, 0.8, 0.58) * ${(LED.cabin * 0.5).toFixed(4)} * ends * night) * ao;
}
// the share of the sun a point under her waterline takes: the refracted sun's ray up from it, none where it meets her deck; w: the
// shade's soft edge, m each side of the deck's outline (0: sharp)
fn deckSun(I: u32, lp: vec3f, w: f32) -> f32 {
  let sl = toLocal(I, umSunU());
  if (sl.y < 0.02) { return 0.0; }
  let h = lp + sl * ((${DECK_UNDER.toFixed(3)} - lp.y) / sl.y);
  let out = max(abs(h.x) - ${(PONTOON.beam / 2).toFixed(3)}, max(${PONTOON.deckZ[0].toFixed(3)} - h.z, h.z - ${PONTOON.deckZ[1].toFixed(3)}));
  return clamp(0.5 + out / max(2.0 * w, 1e-4), 0.0, 1.0);
}
// what the eye sees looking up from p (her frame) along T inside the viewing well: the wall the view meets, or up through the deck's
// glass panel the cabin's roof lining (the open day's light under the roof, thrown up from the sunlit water and deck round its shade;
// its warm strip at night) or the sky beside the roof; spread: the angle (rad) a mirror's rough face spreads the view over, which
// softens the opening's edge over that angle times the way up to it (0: a sharp edge)
fn wellUp(I: u32, p: vec3f, T: vec3f, up: vec3f, night: f32, spread: f32) -> vec3f {
  let lift = (${DECK_UNDER.toFixed(3)} - p.y) / T.y;
  let h = p + T * lift;
  let out = max(abs(h.x) - ${PONTOON.glass.halfW.toFixed(4)}, max(${PONTOON.glass.z[0].toFixed(4)} - h.z, h.z - ${PONTOON.glass.z[1].toFixed(4)}));
  let w = spread * lift * length(T);
  let k = select(step(0.0, out), smoothstep(-w, w, out), w > 0.0);
  var c = vec3f(0.0);
  if (k > 0.0) {
    let tx = (sign(T.x) * ${PONTOON.glass.halfW.toFixed(4)} - p.x) / select(T.x, 1e-6, abs(T.x) < 1e-6);
    let tz = (select(${PONTOON.glass.z[0].toFixed(4)}, ${PONTOON.glass.z[1].toFixed(4)}, T.z > 0.0) - p.z) / select(T.z, 1e-6, abs(T.z) < 1e-6);
    let onX = abs(T.x) > 1e-6 && (abs(T.z) < 1e-6 || tx < tz);
    let n = select(vec3f(0.0, 0.0, -sign(T.z)), vec3f(-sign(T.x), 0.0, 0.0), onX);
    c = wellWall(I, p + T * select(tz, tx, onX), n, night) * k;
  }
  if (k < 1.0) {
    let r = p + T * ((${PONTOON.roofY.toFixed(3)} - p.y) / T.y);
    var above: vec3f;
    if (abs(r.x) < ${PONTOON.roofHalfW.toFixed(3)} && r.z > ${PONTOON.roofZ[0].toFixed(3)} && r.z < ${PONTOON.roofZ[1].toFixed(3)}) {
      let lining = vec3f(0.7, 0.69, 0.66);
      above = lining / PI * openLight(up) * ${WELL_LIGHT.lining.toFixed(3)} + lining * vec3f(1.0, 0.8, 0.58) * ${LED.cabin.toFixed(3)} * night;
    } else {
      above = skyRadianceShown(normalize(vec3f(dot(TI[I].xyz, T), dot(TI[I + 1u].xyz, T), dot(TI[I + 2u].xyz, T))));
    }
    c += above * 0.92 * (1.0 - k);   // (0.92: the deck panel's glass)
  }
  return c;
}
// the lake's own caustic light at a point under the water (pw: the world; dz m down; blur: the m the eye's view spreads over there): where
// its sun ray entered (render/caustics.js, the light the lake bed round her takes), as strong as the bed draws it at that depth and the
// sun's height; fade: the share of its pattern left (the bed's image fading with the path up, as render/bed.js draws it)
fn causticAt(pw: vec3f, dz: f32, blur: f32, fade: f32) -> f32 {
  let ck = causticStrength(dz, normalize(F.sun.xyz).y) * M.bed2.w * fade;
  if (ck <= 0.0) { return 1.0; }
  return mix(1.0, waveCaustic(solarEntry(pw.xz, dz, umSunU()), dz, blur), ck);
}
// the sun's share at a point under the water (p: her frame, pw: the world): none in her deck's shade (deckSun, its edge softer deeper
// down), the lake's caustic light elsewhere
fn sunUnder(I: u32, p: vec3f, pw: vec3f, dz: f32, blur: f32, fade: f32) -> f32 {
  let vis = deckSun(I, p, ${WELL_LIGHT.penumbra[0].toFixed(2)} + ${WELL_LIGHT.penumbra[1].toFixed(2)} * dz);
  if (vis <= 0.0) { return 0.0; }
  return vis * causticAt(pw, dz, blur, fade);
}
// the sun's share of the light (luminance) z m down in the open water, none with the sun under the horizon and eased in as it rises
// (render/bed.js's direct share)
fn sunShare(z: f32) -> f32 {
  let L3 = vec3f(0.2126, 0.7152, 0.0722);
  let eSun = dot(LIGHT.sun.rgb * exp(-WK * z / umSunDY()), L3); let eSky = dot(umSkyE() * exp(-WK * z * 1.2), L3);
  return eSun / max(eSun + eSky, 1e-6) * smoothstep(0.0, 0.35, normalize(F.sun.xyz).y);
}
// the lake under her seen down through the well's bottom glass from inside her (d: the view in her frame, going down; lp, wp: the
// glass's point in her frame and in the world; fp: the pixel's footprint there, m). The lake itself is what the scene drew behind the
// glass before her: the terrain's bed through its water column (its heights, its stones and boulders, its caustics) and the rocks on it,
// the same bed the water shows round her. Her deck takes the sun off what lies in her shade, so this returns the share of that light
// that still comes up to the glass (a), and in rgb the light the glass adds at night (her underwater lights' glow in the water by it).
// The view bent into the water at the glass (Snell, n 1.333): its sun share gathered at WELL_LIGHT.steps points out to farM m
// (sunUnder, each over the stretch of the view it stands for: her shade and the sun's shafts in the water under her), and where it
// meets the bed (the depth under her: her record's p0.w) the sun her shade takes off the bed (its WELL_LIGHT.shade share; the rest
// comes in round her, scattered, with no caustic web), the caustic light the bed was drawn with there taken out with it; the two
// weighed by the share of the light that comes from the bed (the path's transmittance)
fn lakeBelow(I: u32, lp: vec3f, d: vec3f, wp: vec3f, night: f32, fp: f32) -> vec4f {
  let r0 = TI[I]; let r1 = TI[I + 1u]; let r2 = TI[I + 2u];
  let T = vec3f(d.x / NW, -sqrt(max(1.0 - (1.0 - d.y * d.y) / (NW * NW), 0.0)), d.z / NW);
  let Tw = normalize(vec3f(dot(r0.xyz, T), dot(r1.xyz, T), dot(r2.xyz, T)));
  let dg = max(-wp.y, 0.05); let bed = TI[I + 3u].w;
  let tb = select(1e4, (bed - dg) / max(-Tw.y, 0.05), bed > dg);
  let s = umSigma(0.5 * (dg + min(bed, dg + 30.0))).g; let far = min(${WELL_LIGHT.farM.toFixed(1)}, tb); let de = max(distance(F.cam.xyz, wp), 0.1);
  var lit = 0.0; var wsum = 0.0; var glow = 0.0;
  for (var i = 1; i <= ${WELL_LIGHT.steps}; i++) {
    let u = f32(i) / ${WELL_LIGHT.steps}.0; let t = far * u * u;
    let w = exp(-s * t) * u;   // (the steps widen as u²: each stands for 2u du of the path)
    let pw = wp + Tw * t;
    lit += w * sunUnder(I, lp + T * t, pw, max(-pw.y, 0.0), max(fp * (de + t) / de, 2.0 * far * u / ${WELL_LIGHT.steps}.0), 1.0); wsum += w; glow += w * exp(-t / 0.8);
  }
  let share = vec2f(sunShare(dg), sunShare(max(bed, dg)));
  var k = mix(1.0, lit / wsum, share.x * ${WELL_LIGHT.shade.toFixed(2)});
  if (tb < 1e3) {
    let bw = wp + Tw * tb; let blur = fp * (de + tb) / de; let fade = exp(-bed * ${IMAGE_SCATTER} / max(-Tw.y, 0.05));
    let c = causticAt(bw, bed, blur, fade);
    let vis = deckSun(I, lp + T * tb, ${WELL_LIGHT.penumbra[0].toFixed(2)} + ${WELL_LIGHT.penumbra[1].toFixed(2)} * bed);
    // Only the bed's direct budget can be removed by the hull. Diffuse light
    // from the open water fills the shade as the path to the bed grows.
    let sh = min(share.y, UM_DSHARE);
    let S = ${WELL_LIGHT.shade.toFixed(2)} * exp(-s * tb);
    k = mix(k, (1.0 - sh * S + sh * S * vis * c) / (1.0 - sh + sh * c), exp(-s * tb));
  }
  return vec4f(vec3f(0.15, 0.5, 0.8) * ${(LED.under * 2).toFixed(4)} * night * glow / wsum, k);
}
// the viewing well from above, over the water: only what the eye sees through the deck's opening (its white walls, the glass's frame,
// the bottom glass with the lake under her through it), its depth just in from where the view crosses the opening, so the water drawn
// after it never shows inside the dry well and whatever stands in front of the opening still hides it
struct TWOut { @location(0) c: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fsWell(v: TV) -> TWOut {
  let fp = length(fwidth(v.world));   // the pixel's footprint where it meets the well (m)
  let I = v.inst * ${REC}u; let r0 = TI[I]; let r1 = TI[I + 1u]; let r2 = TI[I + 2u];
  let dW = normalize(v.world - F.cam.xyz); let d = toLocal(I, dW);
  if (d.y > -1e-3) { discard; }
  let t = (${DECK_UNDER.toFixed(3)} - v.lp.y) / -d.y;   // back along the view to the opening's plane
  let c = v.lp - d * t;
  if (abs(c.x) > ${PONTOON.glass.halfW.toFixed(4)} || c.z < ${PONTOON.glass.z[0].toFixed(4)} || c.z > ${PONTOON.glass.z[1].toFixed(4)}) { discard; }
  let up = normalize(vec3f(r0.y, r1.y, r2.y)); let night = TI[I + 3u].y;
  let cw = v.world - dW * (t * 0.98);   // (2 % of the way in from the opening: the nearer of two faces on one ray stays in front)
  let cp = F.viewProj * vec4f(cw, 1.0);
  var o: TWOut; o.depth = cp.z / cp.w;
  if (v.slot == ${SLOT.well}u) {   // the lake under her through the glass (blended over the bed drawn behind it), the well and the deck's opening mirrored on it
    let fr = 0.04 + 0.96 * pow(1.0 - min(-d.y, 1.0), 5.0);
    let lake = lakeBelow(I, v.lp, d, v.world, night, fp); let through = (1.0 - fr) * ${WELL_LIGHT.pane.toFixed(2)};
    o.c = finishClear(lake.rgb * through + wellUp(I, v.lp, vec3f(d.x, -d.y, d.z), up, night, ${WELL_LIGHT.spread.toFixed(3)}) * fr, 1.0 - through * lake.a, v.pos.xy, cw);
    return o;
  }
  var col = vec3f(0.3, 0.3, 0.31) / PI * openLight(up) * ${WELL_LIGHT.wall.toFixed(3)};   // the glass's aluminium frame
  if (v.slot == ${SLOT.white}u) {   // a wall, by its own face (turned to the eye: the faces are two-sided)
    let n0 = toLocal(I, v.n); let n = vec3f(n0.x, 0.0, n0.z) * select(1.0, -1.0, dot(n0, d) > 0.0);
    col = wellWall(I, v.lp, normalize(n), night);
  }
  o.c = finish(col, v.pos.xy, cw); return o;
}
// the caustics' array (render/caustics.js; a flat 1 where the page has none), its repeating sampler and the look (bed2.x: its ripples'
// layer read, w: the caustics on), the names render/caustics.js CAUSTIC_WGSL reads; bound only for 'tour-well'
@group(3) @binding(0) var tCaustic: texture_2d_array<f32>;
@group(3) @binding(1) var sSlope: sampler;
struct WellU { bed2: vec4f }
@group(3) @binding(2) var<uniform> M: WellU;
${WARP_WGSL}
${CAUSTIC_WGSL}
fn hashS(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noiseS(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashS(i), hashS(i + vec2f(1.0, 0.0)), u.x), mix(hashS(i + vec2f(0.0, 1.0)), hashS(i + vec2f(1.0, 1.0)), u.x), u.y); }
// premultiplied: the colour after the air, the coverage
fn finishClear(rgb: vec3f, a: f32, px: vec2f, world: vec3f) -> vec4f {
  var Tair = vec3f(1.0); let inS = aerialParts(px, world, &Tair);
  return vec4f(rgb * Tair + inS * a, a);
}
@fragment fn fsClear(v: TV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let I = v.inst * ${REC}u; let p0 = TI[I + 3u]; let p1 = TI[I + 4u];
  let kind = u32(p0.x + 0.5); let lp = v.lp;
  if (v.slot == ${SLOT.spot}u) {
    let r2 = dot(lp.xz, lp.xz);
    if (kind == 5u) {   // a hull's shadow on the bed, seen through the clear water: its outline (a superellipse: p1.z its power), soft by depth
      let e = p1.z; let r = pow(pow(abs(lp.x), e) + pow(abs(lp.z), e), 1.0 / e);
      if (r > 1.0) { discard; }
      return finishClear(vec3f(0.0), p1.x * (1.0 - smoothstep(1.0 - p1.y, 1.0, r)), v.pos.xy, v.world);
    }
    if (r2 > 1.0) { discard; }
    if (kind == 6u) {   // light from the hull caught by the paddle eddy
      let age = p1.w;
      let dist = sqrt(r2) + 0.039 * (noiseS(v.world.xz * 9. + 0.5 * age) - 0.5);
      let d = dist - (0.054 + 0.46 * pow(age, 0.78));
      let wave = 0.5 + 0.5 * cos(73. * d);
      let front = exp(-d*d * (69. + 125. * exp(-age)));
      let glint = smoothstep(0.12,0.86, noiseS(v.world.xz * 17. + age));
      let foam = (1. - smoothstep(0., 0.27, dist)) * exp(-7. * age);
      let strength = (wave * wave * front + foam) * (0.18 + 0.82 * glint) * (1. - smoothstep(.12,1.85,age));
      return finishClear(p1.rgb * strength, 0.10 * strength, v.pos.xy, v.world);
    }
    if (kind == 2u) {   // a light's pool on the water and the bed under it (additive): a bright core right under the hull, a wide soft halo
      // Wavelets focus the transmitted light as the hull passes over them.
      let t = F.cam.w;
      let ripples = noiseS(v.world.xz * vec2f(1.7, 3.7) + vec2f(0.32, -0.73) * t);
      let core = exp(-r2 * 22.0);
      let f = exp(-r2 * 4.0) * (1.0 - r2) * (1.0 - r2) + 0.9 * core * (1.0 - r2);
      return finishClear(mix(p1.rgb, vec3f(dot(p1.rgb, vec3f(0.3333))) * 1.15, 0.18 * core) * p1.w * f * (0.47 + 0.54 * ripples + .44 * noiseS(v.world.xz * vec2f(4.,16.) - vec2f(.6,1.5)*t)), 0.0, v.pos.xy, v.world);
    }
    if (kind == 3u) {   // the wake's foam: a soft patch, broken by noise, lit as the water's white is
      let s = normalize(F.sun.xyz);
      let lit = (LIGHT.sun.rgb * max(s.y, 0.0) + LIGHT.sky.rgb) * 0.85 / PI;
      let nz = noiseS(v.world.xz * 1.9 + vec2f(p1.y * 0.3, 0.0)) * 0.7 + noiseS(v.world.xz * 5.3) * 0.3;
      let a = clamp(p1.x * (1.0 - r2) * smoothstep(0.35, 0.75, nz), 0.0, 0.85);
      return finishClear(lit * a, a, v.pos.xy, v.world);
    }
    let a = p1.x * exp(-r2 * 2.6) * (1.0 - r2);   // the contact shade on the surface under a hull by day
    return finishClear(vec3f(0.0), a, v.pos.xy, v.world);
  }
  // a kayak's shell under its waterline is the water's (the bed and the paddler's legs seen through the water)
  if (kind == 1u && lp.y < p0.z - 0.02) { discard; }
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(select(-v.n, v.n, ff)); if (dot(n, V) < 0.0) { n = -n; }
  let nv = max(dot(n, V), 0.0); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let fres = 0.05 + 0.95 * pow(1.0 - nv, 5.0);
  var R = reflect(-V, n); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let eSun = sunPerp();   // (no terrain shadow read: as the solids)
  var a = 0.0; var rgb = vec3f(0.0);
  if (v.slot == ${SLOT.clear}u) {
    // polycarbonate (n 1.585, F0 0.051): the sky's reflection by Fresnel, a sharp sun glint, the thin shell denser edge-on, a faint
    // cool body; fine scratches along the hull and a few across it (where the paddles and the beach rub) catching the light
    let scr = smoothstep(0.86, 0.97, vn3(vec3f(lp.x * 220.0, lp.y * 220.0, lp.z * 6.0))) * 0.6 + smoothstep(0.9, 0.98, vn3(vec3f(lp.z * 160.0, lp.y * 30.0, lp.x * 9.0))) * 0.4;
    // two skins (render/tourBoatMesh.js SKIN_T): each a Fresnel surface, so the shell darkens and brightens as a sheet where it turns
    // edge-on; the rim's roll a lit line; the edge carries the sheet's own cool green (polycarbonate's absorption seen along the sheet)
    let edge = pow(1.0 - nv, 1.6);
    // A thin irregular meniscus where the transparent shell meets the lake.
    let waterEdge = 1.0 - smoothstep(0.001,0.013,abs(lp.y - p0.z + (scr-0.3)*0.012));
    a = clamp(0.072 + 0.78 * fres + 0.22 * edge + 0.08 * scr + waterEdge*0.17, 0.0, 0.9);
    rgb = skyRadiance(R) * (fres + 0.04 * scr) + ggxSpec(n, V, s, 0.05 + 0.2 * scr, vec3f(0.051)) * eSun + ggxSpec(n, V, s, 0.3, vec3f(0.051)) * eSun * 0.35;
    rgb += a * (ambientAt(n) + eSun * nl * 0.3) / PI * mix(vec3f(0.14, 0.18, 0.19), vec3f(0.22, 0.34, 0.3), edge) + (eSun * nl / PI) * vec3f(0.05, 0.06, 0.06) * scr;   // the shell's milky body, lit (the photos: a pale ghost of the hull over the bed), greener along the edge
    rgb += skyRadiance(R) * (waterEdge * 0.16);
    // its LED strip's light in the shell: brightest low and edge-on (the polycarbonate carries it like a light pipe)
    rgb += p1.rgb * p0.y * ${LED.hull.toFixed(3)} * (0.033 + 0.43 * edge + 0.39 * waterEdge) * (1.0 - smoothstep(p0.z, p0.z + 0.3, lp.y));
  } else if (v.slot == ${SLOT.window}u) {   // smoked glass: a dark bronze tint (the benches read through it), the sky's reflection at a slant, the warm cabin glowing through it at night
    a = clamp(0.23 + 0.66 * fres, 0.0, 0.92);
    rgb = skyMirror(R) * (0.025 + 0.9 * fres) + ggxSpec(n, V, s, 0.06, vec3f(0.04)) * eSun * 1.3 + a * ambientAt(n) * vec3f(0.012, 0.011, 0.009);
    let paneTop = smoothstep(${(PONTOON.band[1] + 0.1).toFixed(2)}, ${PONTOON.winTop.toFixed(2)}, lp.y);   // lit from the roof's strip: brighter up the pane
    rgb += vec3f(1.0, 0.78, 0.5) * p0.y * ${(LED.cabin * 0.2).toFixed(4)} * ((.065 + .88 * paneTop * paneTop) * (.7 - .32*cos(lp.z*3.8785))) * (0.6 + 0.4 * (1.0 - fres));
  } else {   // the deck's glass panel (her underwater lights under it at night)
    a = clamp(0.12 + 0.6 * fres, 0.0, 0.8);
    rgb = skyRadiance(R) * fres + ggxSpec(n, V, s, 0.07, vec3f(0.05)) * eSun + vec3f(0.35, 0.75, 1.0) * p0.y * ${(LED.under * 0.3).toFixed(2)};
  }
  return finishClear(rgb, a, v.pos.xy, v.world);
}`;

// the twin's module: the solid's own text with two lines swapped (what is under her waterline, lit by the light left at its depth: umLit)
// and its entry, the straight path to the eye (umFog) in place of the air's perspective
export const TOUR_UNDER_SWAPS = Object.freeze([
  ['  if (lp.y < wl - 0.03) { discard; }', '  if (lp.y > wl + 0.03) { discard; }'],
  ['  return shadeK(v.world, n, alb, rough, metal, sunK, skyK, spK) + emit;', '  return umLit(alb, n, max(-v.world.y, 0.0), deckSun(I, lp, 0.0)) + emit;'],
]);
const TOUR_UNDER_WGSL = `
// the viewing well's glass bottom from under the water, as the water's own window (render/water.js fsUnder): water to the well's air
// (Snell, n 1.333). Past the critical angle a mirror of the water's own light below; inside it the glass's Fresnel share of that, the
// rest the well seen through it (gaining n² entering the water: wellUp); at night the well's underwater lights glow in it
fn paneUnder(v: TV) -> vec3f {
  let I = v.inst * ${REC}u; let night = TI[I + 3u].y;
  let r0 = TI[I]; let r1 = TI[I + 1u]; let r2 = TI[I + 2u];
  let up = normalize(vec3f(r0.y, r1.y, r2.y));   // her local up in the world
  let dW = normalize(v.world - F.cam.xyz);
  let Rd = reflect(dW, -up);
  let back = umLinf(normalize(vec3f(Rd.x, min(Rd.y, -0.05), Rd.z)), max(-v.world.y, 0.0)) * 0.9;
  let d = toLocal(I, dW);
  let s2 = (1.0 - d.y * d.y) * NW * NW;
  if (d.y <= 0.0 || s2 >= 1.0) { return back; }
  let cosT = sqrt(1.0 - s2);
  let fr = 0.0204 + 0.9796 * pow(1.0 - cosT, 5.0);
  let T = vec3f(d.x * NW, cosT, d.z * NW);
  var through = wellUp(I, v.lp, T, up, night, 0.0);
  through += vec3f(0.35, 0.75, 1.0) * ${LED.under.toFixed(3)} * night;   // her underwater lights round the well
  return (1.0 - fr) * NW * NW * through + fr * back;
}
@fragment fn fsSolidUnder(v: TV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (v.slot == ${SLOT.well}u) { return vec4f(umFog(paneUnder(v), v.world), 1.0); }
  return vec4f(umFog(solidLit(v, ff), v.world), 1.0);
}`;
export const tourUnderWgsl = (fs) => {
  let t = TOUR_WGSL(fs);
  for (const [a, b] of TOUR_UNDER_SWAPS) { if (!t.includes(a)) throw new Error(`tour under twin: no "${a.slice(0, 40)}"`); t = t.replace(a, b); }
  return t + TOUR_UNDER_WGSL;
};

export function createTourBoatRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', kayakRender = null, mirrors = false, mirrorKayaks = false, under = false, contact = false, caustics = null }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const motion = guestMotion(), base = MAX_INST * REC * 4;
  const mesh = buildTourMeshes(motion);
  const vb = device.createBuffer({ label: 'tour-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const ibuf = device.createBuffer({ label: 'tour-instances', size: (base + motion.length)*4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const inst = new Float32Array(base + motion.length);
  const shEntries = [{ binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }];
  const shRes = [{ binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }];
  const bgl = device.createBindGroupLayout({ label: 'tour', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } }, ...shEntries] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, ...shRes] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const mod = reg.shader('tour', TOUR_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  reg.add('tour-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  // the viewing well over the water: what shows through the deck's opening, at the opening's depth (fsWell), its bottom glass blended
  // over the lake bed the terrain drew behind it (premultiplied: the walls opaque), with the lake's caustics (caustics: render/caustics.js;
  // null: a flat 1, the bed's flat light) in its own group for her shade
  const wellBGL = device.createBindGroupLayout({ label: 'tour-well', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'float', viewDimension: '2d-array' } },
    { binding: 1, visibility: FR, sampler: { type: 'filtering' } }, { binding: 2, visibility: FR, buffer: { type: 'uniform' } }] });
  const well = { bg: null, view: null, flat: null, u: null, s: null };
  const wellGroup = () => {   // made at its first draw; again only when the caustics' array changes (the phone path's set)
    if (!well.u) {
      well.u = device.createBuffer({ label: 'tour-well-look', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(well.u, 0, new Float32Array([1, 0, 0, caustics ? 1 : 0]));
      well.s = device.createSampler({ label: 'tour-well-caustic', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
      if (!caustics) {
        const tex = device.createTexture({ label: 'tour-well-caustic-flat', size: [1, 1, 2], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
        device.queue.writeTexture({ texture: tex }, new Uint8Array(8).fill(255), { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, 2]);
        well.flat = tex.createView({ dimension: '2d-array' });
      }
    }
    const view = caustics ? caustics.view : well.flat;
    if (!well.bg || well.view !== view) {
      well.view = view;
      well.bg = device.createBindGroup({ layout: wellBGL, entries: [{ binding: 0, resource: view }, { binding: 1, resource: well.s }, { binding: 2, resource: { buffer: well.u } }] });
    }
    return well.bg;
  };
  reg.add('tour-well', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl, wellBGL] }),
    vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsWell', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  if (mirrors) reg.add('tour-mirror', { layout, vertex: { module: mod, entryPoint: 'vsMirror', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsMirror', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater-equal' }, multisample: { count: msaa } });
  if (under) {   // the pontoon's under-water twin (its own module; the deferred 'under' group)
    const prevU = reg.group?.('under');
    const mU = reg.shader('tour-solid-under', tourUnderWgsl(frameStruct));
    reg.add('tour-solid-under', { layout, vertex: { module: mU, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mU, entryPoint: 'fsSolidUnder', targets: [hdrTarget] },
      primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
    if (prevU != null) reg.group(prevU);
  }
  reg.add('tour-clear', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsClear', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });

  // her logs' contact with the water (render/boatContact.js, the logs' look; src/core/features.js craftContact): one record a log
  const CT = contact ? createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name: 'tour-logs', max: 2, look: CONTACT_LOOKS.logs }) : null, ctRec = {};
  // the paddlers' own palette and records on the kayaks' skin pipeline (render/kayaks.js share)
  let figPal = null, figIns = null, figInsU = null, figPalBuf = null, figInsBuf = null, figBG = null, figBGL = null;
  const figs = [];   // this frame's: { part, inst, detail }
  const tmpRows = new Float32Array(12);
  const cabin = cabinPoses();
  let cabinRig = null, cabinClips = null, aboard = 0;
  const ensureFigs = (share) => {
    if (figBG && figBGL === share.skinBGL) return true;
    figPal = new Float32Array(MAX_FIGURES * SLOTS * 12); figIns = new Float32Array(MAX_FIGURES * IREC * 4); figInsU = new Uint32Array(figIns.buffer);
    figPalBuf = device.createBuffer({ label: 'tour-figure-palette', size: figPal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    figInsBuf = device.createBuffer({ label: 'tour-figure-instances', size: figIns.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    figBGL = share.skinBGL;
    figBG = device.createBindGroup({ layout: share.skinBGL, entries: [{ binding: 0, resource: { buffer: figPalBuf } }, { binding: 1, resource: { buffer: figInsBuf } }, ...shRes, { binding: 5, resource: { buffer: share.afloat } }] });
    return true;
  };
  const stats = { pontoon: null, kayaks: 0, figures: 0, aboard: 0, spots: 0, calls: 0, triangles: 0, solidTris: 0, clearTris: 0, pipe: null, well: null };   // pipe, well: the pontoon's and its viewing well's pipelines last drawn (the twin while the eye is under; well null at the low model)
  let occupied = false;
  let nSolid = 0, nKayak = 0, nEmpty = 0, nSolo = 0, nSpot = 0, hiLod = true, shown = false;
  const put = (i, rows, p0, p1) => { const o = i * REC * 4; inst.set(rows, o); inst[o + 12] = p0[0]; inst[o + 13] = p0[1]; inst[o + 14] = p0[2]; inst[o + 15] = p0[3]; inst[o + 16] = p1[0]; inst[o + 17] = p1[1]; inst[o + 18] = p1[2]; inst[o + 19] = p1[3]; };
  // a flat spot on the water at (x, z): rx across, rz along its heading h (rad), lifted lift m over the drawn water
  const spotRows = (x, y, z, h, rx, rz) => { const fx = Math.sin(h), fz = -Math.cos(h); return [-fz * rx, 0, fx * rz, x, 0, 1, 0, y, fx * rx, 0, fz * rz, z]; };
  const P0 = [0, 0, 0, 0], P1 = [0, 0, 0, 0];
  // Tour figures draw separately from their hulls. Slot 4 carries incident
  // light in place of hull paint. Its negative w distinguishes a local lamp.
  function lamp(i, rgb, level) {
    if (level <= 0) return;
    const o = i * IREC * 4 + 16;
    for (let j = 0; j < 3; j++) figIns[o + j] = rgb[j] * level;
    figIns[o + 3] = -1;
  }
  const warm = [1, 0.63, 0.33];

  function update(T, { simT = 0, eye, heightAt, sunElevDeg = 90, sun = [0, 1, 0], depthAt = () => 10, focalPx = 1000, clips = null, lite = false, on = true, mapWake = false }) {
    nSolid = nKayak = nEmpty = nSolo = nSpot = 0; figs.length = 0; shown = false;
    aboard = stats.aboard = 0;
    CT?.commit(0);
    if (!T || !on || !T.active) { stats.pontoon = null; stats.kayaks = stats.figures = stats.spots = 0; return; }
    const b = T.boat, bx = b.x + b.ox, bz = b.z + b.oz, d = Math.hypot(bx - eye[0], bz - eye[2]);
    if (d > TOUR.drawM) { stats.pontoon = null; stats.kayaks = stats.figures = stats.spots = 0; return; }
    shown = true;
    const night = b.home ? 0 : navLevel(sunElevDeg), sunUp = Math.max(0, Math.min(1, (sunElevDeg + 2) / 8));
    // the pontoon: heave, pitch and roll from the drawn water under her ends and sides (a 12 t pontoon rides them softly)
    const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), L2 = 4.5, B2 = 1.6;
    const yb = heightAt(bx + fx * L2, bz + fz * L2), ys = heightAt(bx - fx * L2, bz - fz * L2), yS = heightAt(bx - fz * B2, bz + fx * B2), yP = heightAt(bx + fz * B2, bz - fx * B2);
    occupied = !b.home && d < 175;
    hiLod = !lite && d < LOD_M;
    poseRows({ x: bx, y: (yb + ys + yS + yP) / 4, z: bz, yaw: -b.heading, pitch: Math.atan2(yb - ys, 2 * L2) * 0.5, roll: Math.atan2(yS - yP, 2 * B2) * 0.5 - (b.heel ?? 0) }, tmpRows);   // heel: Tessie's knock (+ starboard down)
    P0[0] = 0; P0[1] = night; P0[2] = 0; P0[3] = Math.max(0, depthAt(bx, bz)); P1[0] = P1[1] = P1[2] = P1[3] = 0;   // p0.w: the lake's depth under her (m: the bed seen through her well's glass)
    put(0, tmpRows, P0, P1); nSolid = 1;
    const skin = kayakRender?.share;
    if (hiLod && occupied && d < 35 && clips && skin && kayakRender.json && ensureFigs(skin)) {
      if (cabinClips !== clips) {
        cabinRig = createFigureRig(kayakRender.json, clips);
        cabinClips = clips;
      }
      for (const person of cabin) {
        const { look } = person, base = aboard * SLOTS;
        const targets = cabinPose(person, aboard, simT, cabinRig.scale(look.sex));
        cabinRig.pose(look.sex, targets, figPal, base * 12);
        person.colours ??= skin.colours({ colour: 'yellow', look });
        skin.writeInst(aboard, tmpRows, base, -1, person.colours, null, figIns, figInsU);
        // Negative clip mode marks a passenger under a roof. The paddle
        // is folded away, leaving its blade colour available for the bounds.
        lamp(aboard, warm, LED.cabin * night * 3.1);
        const offset = aboard * IREC * 4;
        figIns[offset + 14] = -1;
        figIns[offset + 15] = PONTOON.roofY;
        figIns[offset + 48] = PONTOON.roofHalfW;
        figIns[offset + 49] = PONTOON.roofZ[0];
        figIns[offset + 50] = PONTOON.roofZ[1];
        figs.push({ part: look.sex, detail: d < 14 });
        aboard++;
      }
    }
    if (CT) {   // her two logs on the water she rides (their waterline from the nose cone's foot to the tail's cap)
      const zc = (LOGS.z[0] + LOGS.z[1]) / 2, y = (yb + ys + yS + yP) / 4;
      Object.assign(ctRec, { y, heading: b.heading, halfL: (LOGS.z[1] - LOGS.z[0]) / 2, halfB: LOGS.halfB, v: b.v ?? 0 });
      for (const k of [0, 1]) { const ox = (2 * k - 1) * PONTOON.tubeX; ctRec.x = bx - fz * ox - fx * zc; ctRec.z = bz + fx * ox - fz * zc; CT.set(k, ctRec); }
      CT.commit(2);
    }
    // the kayaks
    const K = CLEAR_KAYAK, KL = K.length / 2 - 0.1;
    let slot = 1;
    for (const k of T.kayaks) {
      const dk = Math.hypot(k.x - eye[0], k.z - eye[2]);
      if (dk > KAYAK_DRAW_M || (lite && dk > KAYAK_DRAW_M / 2)) continue;
      const kx = Math.sin(k.heading), kz = -Math.cos(k.heading), draft = k.crew === 2 ? 0.13 : k.crew ? 0.11 : 0.05;
      const wb = heightAt(k.x + kx * KL, k.z + kz * KL), ws = heightAt(k.x - kx * KL, k.z - kz * KL), wS = heightAt(k.x - kz * 0.4, k.z + kx * 0.4), wP = heightAt(k.x + kz * 0.4, k.z - kx * 0.4), wm = (wb + ws + wS + wP) / 4;
      const roll = Math.atan2(wS - wP, 0.8) * 0.6 + (k.st?.roll ?? 0), pitch = Math.atan2(wb - ws, 2 * KL) * 0.85 - (k.st?.dip ?? 0) * 0.01;
      poseRows({ x: k.x, y: wm - draft - (k.st?.dip ?? 0) * 0.03, z: k.z, yaw: -k.heading, pitch, roll }, tmpRows);
      P0[0] = 1; P0[1] = night; P0[2] = draft; P1[0] = k.led[0]; P1[1] = k.led[1]; P1[2] = k.led[2];
      put(slot, tmpRows, P0, P1); slot++; nKayak++; if (!k.crew) nEmpty++; else if (k.crew === 1) nSolo++;
      // its paddlers: the kayaks' skin pipeline, posed from its stroke (the rest gait while towed or tied)
      const share = kayakRender?.share;
      if (k.crew && !b.home && clips && share && figs.length < MAX_FIGURES && K.length * focalPx / Math.max(1, dk) >= FIGURE_PX && ensureFigs(share)) {
        const base = figs.length * SLOTS, look = k.look;
        if (k.st) k.st.body.roll = -0.9 * roll;
        clips.pose(look.sex, k.a.w, k.a.phase, figPal.subarray(base * 12, (base + SLOTS) * 12), k.st?.body ?? null);
        const px = K.length * focalPx / Math.max(1, dk), detail = px > 120;
        share.writeInst(figs.length, tmpRows, base, 0.11, share.colours({ colour: 'yellow', look }), null, figIns, figInsU);
        lamp(figs.length, k.led, LED.hull * night * 4.0);
        figs.push({ part: look.sex, detail });
        if (k.crew === 2 && figs.length < MAX_FIGURES) {   // the tandem's bow paddler: the same stroke, in the forward seat
          const r = tmpRows.slice(), dzs = K.seats[1] - K.seats[0];
          r[3] += r[2] * dzs; r[7] += r[6] * dzs; r[11] += r[10] * dzs;
          share.writeInst(figs.length, r, base, 0.11, share.colours({ colour: 'yellow', look: k.look2 }), null, figIns, figInsU);
          lamp(figs.length, k.led, LED.hull * night * 4.0);
          figs.push({ part: look.sex, detail });
        }
      }
    }
    // the spots: by day the shade under her and each kayak; at night the LEDs' pools; her wake's foam while she makes way
    const wy = (x, z) => heightAt(x, z) + 0.06;
    let si = slot;
    const spot = (x, z, h, rx, rz, kind, a, b2, c, i) => { if (si >= MAX_INST) return; P0[0] = kind; P0[1] = 0; P0[2] = 0; P0[3] = 0; P1[0] = a; P1[1] = b2; P1[2] = c; P1[3] = i; put(si, spotRows(x, wy(x, z), z, h, rx, rz), P0, P1); si++; };
    if (d < SPOT_DRAW_M) {
      if (sunUp > 0) {
        // the shadows on the bed (the owner's photos: each clear kayak's dark outline on the boulders, her roof's on the sand): the sun's
        // ray refracted into the water (Snell, n 1.333) carries the shadow d · tan θw off the hull, away from the sun; softer and fainter
        // with depth; her roof's shadow starts 2.2 m up, in the air
        const sl = Math.hypot(sun[0], sun[2]) || 1e-6, sy = Math.max(0.08, sun[1]), sinA = Math.min(0.999, sl / Math.hypot(sl, sy)), tanA = sinA / Math.sqrt(1 - sinA * sinA);
        const sinW = sinA / 1.333, tanW = sinW / Math.sqrt(1 - sinW * sinW), ax = -sun[0] / sl, az = -sun[2] / sl;
        const bed = (x, z, h, rx, rz, e, aMax, up = 0) => {
          const d = Math.max(0.3, depthAt(x, z)), off = d * tanW + up * tanA, soft = Math.min(0.45, 0.08 + 0.02 * d), a = aMax * sunUp * Math.exp(-0.02 * d);
          if (a > 0.02) spot(x + ax * off, z + az * off, h, rx + 0.012 * d, rz + 0.012 * d, 5, a, soft, e, 0);
        };
        bed(bx, bz, b.heading, PONTOON.roofHalfW, (PONTOON.roofZ[1] - PONTOON.roofZ[0]) / 2, 6, 0.5, PONTOON.roofY);
        spot(bx, bz, b.heading, 2.2, 5.6, 4, 0.18 * sunUp, 0, 0, 0);   // the contact shade under her logs
        for (const k of T.kayaks) if (Math.hypot(k.x - eye[0], k.z - eye[2]) < KAYAK_DRAW_M * 0.6) bed(k.x, k.z, k.heading, CLEAR_KAYAK.beam / 2, CLEAR_KAYAK.length / 2, 2, k.crew ? 0.8 : 0.6);
      }
      if (night > 0) {
        for (const k of T.kayaks) {
          const dep = Math.max(0.5, depthAt(k.x, k.z)), R = LED.poolR * (0.7 + 0.35 * Math.min(8, dep)), I = LED.pool * night * Math.exp(-0.09 * Math.min(20, dep)) * (1.4 / (0.7 + 0.35 * Math.min(8, dep))) ** 2;
          spot(k.x, k.z, k.heading, R * 0.75, R * 1.15, 2, k.led[0] * I, k.led[1] * I, k.led[2] * I, 1);
        }
        if (!lite) for (const k of T.kayaks) {
          if (!k.free || Math.hypot(k.x - eye[0], k.z - eye[2]) > 40) continue;
          const intensity = LED.pool * night * 0.145;
          for (const r of k.ripples) {
            spot(r.x, r.z, k.heading, 1, 1, 6, (0.16+k.led[0])*intensity, (0.16+k.led[1])*intensity, (0.16+k.led[2])*intensity, r.age);
          }
        }
        const dep = Math.max(0.5, depthAt(bx, bz)), R = 5.5 * (0.8 + 0.2 * Math.min(8, dep)), I = LED.under * night * Math.exp(-0.09 * Math.min(20, dep));
        spot(bx, bz, b.heading, R * 0.7, R * 1.3, 2, 0.30 * I, 0.72 * I, 1.0 * I, 1);
        // the lit cabin's warm spill on the water along each side (the roof strip and the courtesy strips through her open sides)
        const sI = LED.spill * night;
        for (const s of [-1, 1]) spot(bx - fz * s * 3.4, bz + fx * s * 3.4, b.heading, 3.2, PONTOON.length * 0.48, 2, 1.0 * sI, 0.78 * sI, 0.5 * sI, 1);
      }
      if (!lite && !mapWake) {   // the foam discs (the lite tier; the full tier's wake is the vessels' map: render/vesselWake.js)
        for (const w of T.wake) {
          const age = w.age, k = Math.min(1, w.v / (TOUR.speedKn * 0.514444)), fade = Math.exp(-age / 9) * k;
          if (fade < 0.03) continue;
          const h = Math.atan2(w.dx, -w.dz), sx = -w.dz, sz = w.dx, spread = 0.9 + age * w.v * 0.354;   // the arms spread at the Kelvin angle's tan (19.5°)
          spot(w.x, w.z, h, 1.1 + 0.12 * age, 2.0 + 0.2 * age, 3, 0.55 * fade, age, 0, 0);   // the wash between her outboards
          spot(w.x + sx * spread, w.z + sz * spread, h, 0.55 + 0.05 * age, 1.6, 3, 0.32 * fade, age + 3, 0, 0);
          spot(w.x - sx * spread, w.z - sz * spread, h, 0.55 + 0.05 * age, 1.6, 3, 0.32 * fade, age + 7, 0, 0);
        }
      }
    }
    nSpot = si - slot;
    const moving = occupied && hiLod;
    if (moving) motion.update(inst, base, simT);
    device.queue.writeBuffer(ibuf, 0, inst, 0, moving ? inst.length : si * REC * 4);
    if (figs.length) { device.queue.writeBuffer(figPalBuf, 0, figPal, 0, figs.length * SLOTS * 12); device.queue.writeBuffer(figInsBuf, 0, figIns, 0, figs.length * IREC * 4); }
    stats.pontoon = hiLod ? 'high' : 'low'; stats.kayaks = nKayak; stats.figures = figs.length - aboard; stats.aboard = aboard; stats.spots = nSpot; stats.distM = Math.round(d);
  }
  const R = mesh.runs;
  function drawSolid(pass, c, { figures = true } = {}) {
    if (!shown) return;
    let calls = 0, tris = 0;
    const pontoonPipe = underPipe(reg, 'tour-solid');   // under the water: the pontoon's twin; her kayaks' frames keep the solid
    pass.setPipeline(reg.get(pontoonPipe)); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    const run = hiLod ? R.hi : R.lo;
    const riders = figures && occupied && hiLod && pontoonPipe === 'tour-solid';
    const skip = aboard ? mesh.rigCount : 0;
    const count = run.count + (riders ? R.visitors.count - skip : 0);
    pass.draw(count, 1, riders ? R.visitors.first + skip : run.first, 0);
    calls++; tris += count / 3;
    // the high model's viewing well: on the twin under the water; over it, what shows through the deck's opening (no water inside it)
    stats.well = hiLod ? (pontoonPipe === 'tour-solid' ? 'tour-well' : pontoonPipe) : null;
    if (stats.well) { if (stats.well !== pontoonPipe) { pass.setPipeline(reg.get(stats.well)); pass.setBindGroup(3, wellGroup()); } pass.draw(R.well.count, 1, R.well.first, 0); calls++; tris += R.well.count / 3; }
    if (nKayak && (pontoonPipe !== 'tour-solid' || hiLod)) pass.setPipeline(reg.get('tour-solid'));
    stats.pipe = pontoonPipe;
    if (nEmpty) { pass.draw(R.framePaddle.count, nEmpty, R.framePaddle.first, 1); calls++; tris += R.framePaddle.count / 3 * nEmpty; }
    // KAYAKS is in draw order (empty, tandem, solo), including after distance culling.
    const tandem = nKayak - nEmpty - nSolo;
    if (tandem) { pass.draw(R.frame.count, tandem, R.frame.first, 1 + nEmpty); calls++; tris += R.frame.count / 3 * tandem; }
    if (nSolo) { pass.draw(mesh.soloCount, nSolo, R.frame.first, 1 + nKayak - nSolo); calls++; tris += mesh.soloCount / 3 * nSolo; }
    const share = kayakRender?.share;
    if (figures && figs.length && share) {
      pass.setPipeline(reg.get('kayak-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, figBG); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
      // Adjacent people with the same mesh share a draw. Each instance
      // still reads its own palette, clothing and hull transform.
      for (let i = pontoonPipe === 'tour-solid' ? 0 : aboard; i < figs.length;) {
        const { part, detail } = figs[i], p = share.parts[part];
        const cnt = detail ? p.indexCount : p.coreIndexCount ?? p.indexCount;
        let end = i + 1;
        while (end < figs.length && figs[end].part === part && figs[end].detail === detail) end++;
        pass.drawIndexed(cnt, end - i, p.firstIndex, p.firstVertex, i);
        calls++; tris += (end - i) * cnt / 3;
        i = end;
      }
    }
    c.calls += calls; c.triangles += tris; stats.solidTris = tris; stats.calls = calls;
  }
  // her logs' contact with the water, after the water (before her mirror)
  function drawContact(pass, c) { if (shown) CT?.draw(pass, c); }
  // her mirror in the water, after the water: the low pontoon and the kayaks' frames, while she is within MIRROR_M of the eye
  function drawMirror(pass, c) {
    if (!mirrors || !shown || !(stats.distM < MIRROR_M)) return;   // (src/core/features.js boatMirrors: no pipeline where off)
    pass.setPipeline(reg.get('tour-mirror')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    pass.draw(R.lo.count, 1, R.lo.first, 0); c.calls++; c.triangles += R.lo.count / 3;
    // her clear kayaks and their paddlers: parked with the other boats' mirrors (?mirrors=all; owner, 2026-11-19)
    if (mirrorKayaks && nKayak) {
      const full = nKayak - nSolo;
      if (full) { pass.draw(R.frame.count, full, R.frame.first, 1); c.calls++; c.triangles += R.frame.count / 3 * full; }
      if (nSolo) { pass.draw(mesh.soloCount, nSolo, R.frame.first, 1 + full); c.calls++; c.triangles += mesh.soloCount / 3 * nSolo; }
    }
    // her paddlers in the mirror (the kayaks' skin mirror where it is built: the core LOD)
    const share = kayakRender?.share;
    if (mirrorKayaks && figs.length && share && reg.has?.('kayak-skin-mirror')) {
      pass.setPipeline(reg.get('kayak-skin-mirror')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, figBG); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
      for (let i = aboard; i < figs.length; i++) { const p = share.parts[figs[i].part], cnt = p.coreIndexCount ?? p.indexCount; pass.drawIndexed(cnt, 1, p.firstIndex, p.firstVertex, i); c.calls++; c.triangles += cnt / 3; }
    }
    stats.mirror = (stats.mirror ?? 0) + 1;
  }
  function drawClear(pass, c) {
    if (!shown) return;
    let calls = 0, tris = 0;
    pass.setPipeline(reg.get('tour-clear')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    if (nSpot) { pass.draw(R.spot.count, nSpot, R.spot.first, 1 + nKayak); calls++; tris += 2 * nSpot; }
    if (hiLod) { pass.draw(R.glass.count, 1, R.glass.first, 0); calls++; tris += R.glass.count / 3; }
    if (nKayak) { pass.draw(R.shell.count, nKayak, R.shell.first, 1); calls++; tris += R.shell.count / 3 * nKayak; }
    c.calls += calls; c.triangles += tris; stats.clearTris = tris; stats.calls += calls; stats.triangles = stats.solidTris + tris;
  }
  return { update, drawSolid, drawClear, drawContact, drawMirror, stats, mesh };
}
