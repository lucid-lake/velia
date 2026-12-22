// South Lake's small power craft drawn (v2/living/powerTraffic.js, v2/render/smallCraftMesh.js): one pipeline, 'craft-solid' (lit, opaque,
// in the boat effects' group; the paddle-wheeler's shade: render/paddleWheeler.js), one instanced draw per kind, kit and level in use (the
// runabouts' kits at L0 to L3, a phone never L0; the jet ski near and far). An instance: her pose on the drawn water (the mean under her
// ends and sides, the sim's bow-up trim over the hump and her bank into turns, a planing hull lifted a little), her hull colour and
// stripe, the rider's duck (Tessie's splash). Nothing under her waterline is drawn (the water covers it).
//   const SC = createSmallCraftRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier[, name, kits, jetski, max] })
//     (name: its shader, pipeline and contact labels; kits, jetski: the meshes it holds, render/smallCraftMesh.js buildCraftMeshes; max: instances)
//   SC.update(boats, { eye, heightAt })   once a frame (boats: the sim's live boats; [] draws nothing; a boat's own `pose` (ridePose's) is kept)
//   SC.draw(pass, c)                      before the water (the boats' order)
//   SC.drawContact(pass, c)               after the water: each craft's contact with it (render/boatContact.js; desktop and tablet)
import { COMMON } from './kayaks.js';
import { buildCraftMeshes, VF, SLOT, DRAW_M, lodFor, JET, kitOf, craftKey, KIT_DIMS } from './smallCraftMesh.js';
import { CRUISER_BENCH, HELM, HULLS as RB_HULLS } from './runaboutMesh.js';
import { TRITOON } from './boatShapes.js';
import { RB_WGSL } from './runaboutShade.js';
import { BOAT_LOOK_WGSL, wearOfRow } from './boatLook.js';
import { createBoatContact } from './boatContact.js';
import { poseRows } from '../sim/kayak-clip.js';
import { ridePosture } from './craftPosture.js';
import { createFigureRig } from './figureRig.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';
import { IREC, SLOTS } from './kayaks.js';

// L0 tri-toon in boatShapes.js. The steering console, high bucket and
// aft lounge are separate from the open runabouts' cockpit layout.
const deck = TRITOON.deckY;
const rentalHelm = { seat:[.85, deck+.55, .85], sole:deck, wheel:[.85, deck+.93, .36], rim:.17, tilt:.51 };
const helmFor = kit => kit === 'pontoon' ? rentalHelm : HELM[kit];
const REC = 7;      // vec4 per instance: three rows of her pose, (hull rgb, duck), (stripe rgb, kind 0 runabout / 1 jet ski), (the rider's lean, its pivot y, z, 1: the kayakers' figure drawn in place of hers), (her wear, her own number, 0, 0)
export const CRAFT_FIG = Object.freeze({ max: 3, px: 40, detailPx: 160 });   // the skippers and riders drawn as the kayakers' figure while their craft is ≥ px long on screen
const WAKE_WATER = Object.freeze({ depthM: 0.28, filterM: 5.6, coarse: true });
const WET_CUT = 0.35;   // a planing hull's share of her length (each half) clear of the water at her bow
const MAX_DEFAULT = 24;     // instances by default (a region's traffic, its docked craft and its boats at anchor)
// her ride on the drawn water (H her length and beam): the mean of the water under her ends and sides (`water`), lifted a little planing
// (`y`), her pitch (bow up +) and roll (rad, three's Euler order: v2/sim/kayak-clip.js poseRows) as a share of its slopes, a light hull
// following the water more than the paddle-wheeler, planing she skims; the sim's trim and heel on top
export function ridePose(b, H, heightAt, out = {}) {
  const fx = Math.sin(b.heading), fz = -Math.cos(b.heading), L2 = H.L * 0.4, B2 = H.B * 0.4;
  const kit = b.kind === 'power' ? kitOf(b.row) : null;
  const loaded = kit === 'wake' || kit === 'bowrider';
  const plane = b.plane ?? 0;
  // A planing launch responds to the swell under its footprint, not the surface ripples.
  const opt = kit === 'wake' && b.v > 0 ? WAKE_WATER : null;
  const yb = heightAt(b.x + fx * L2, b.z + fz * L2, opt), ys = heightAt(b.x - fx * L2, b.z - fz * L2, opt);
  const yS = heightAt(b.x - fz * B2, b.z + fx * B2, opt), yP = heightAt(b.x + fz * B2, b.z - fx * B2, opt);
  const ride = 1 - (loaded ? .21 : .5) * plane;
  out.water = (yb + ys + yS + yP) / 4; out.y = out.water + .1 * plane;
  if (loaded && b.v > 0) {
    const under = (yS + yP) * .5;
    out.water += (under - out.water) * .46 * plane;
    const squat = Math.min(1, b.v / 5);
    // Lift builds as the bow settles off the hump. A nose-high launch still squats aft.
    const lift = .073 - .04 * Math.min(1, Math.max(0, ((b.trim ?? 0) - .05) / .04));
    out.y = out.water + (kit === 'wake' ? lift * plane - .04 * squat : .025 * plane - .076 * squat);
  }
  out.pitch = Math.atan2(yb - ys, 2 * L2) * 0.8 * ride + (b.trim ?? 0) * (loaded ? 1 - .18 * plane : 1); out.roll = Math.atan2(yS - yP, 2 * B2) * 0.7 * ride - (b.heel ?? 0);
  return out;
}
const f = (x) => x.toFixed(3);
const lin = (hex) => { const v = parseInt(String(hex).replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c0) => { const c = c0 / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); };

const CRAFT_WGSL = (fs) => `${COMMON(fs)}
${RB_WGSL}
${BOAT_LOOK_WGSL}
@group(2) @binding(0) var<storage, read> CI: array<vec4f>;
struct CV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) @interpolate(flat) ii: u32 }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> CV {
  let r0 = CI[ii * ${REC}u]; let r1 = CI[ii * ${REC}u + 1u]; let r2 = CI[ii * ${REC}u + 2u]; let p0 = CI[ii * ${REC}u + 3u];
  var q = p; var m = n;
  if (slot > ${SLOT.rider - 0.5} && slot < ${SLOT.glove + 0.5}) {
    let p2 = CI[ii * ${REC}u + 5u];
    if (p2.w > 0.5) { q = vec3f(0.0, -9.0, 0.0); }   // the kayakers' figure sits here instead (render/figureRig.js): this one folds away   // the rider leans into the curve about the seat (the hull's roll is in her pose), and ducks (a splash)
    let c = cos(-p2.x); let s = sin(-p2.x); let d = q.xy - vec2f(0.0, p2.y);
    q = vec3f(d.x * c - d.y * s, p2.y + d.x * s + d.y * c, q.z); m = vec3f(m.x * c - m.y * s, m.x * s + m.y * c, m.z);
    q = q + vec3f(0.0, -0.22, -0.08) * p0.w * smoothstep(0.0, 0.9, q.y - p2.y + 0.6);
  }
  { let th = rbThin(q, m, u32(slot + 0.5), r0, r1, r2); q = th.q; m = th.n; }   // a bimini's frame never under a pixel and a half (render/runaboutShade.js)
  let p4 = vec4f(q, 1.0); let n4 = vec4f(m, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: CV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = q; o.slot = u32(slot + 0.5); o.ii = ii; return o;
}
// The global shadow map contains the player's boat. On moving craft use
// local silhouettes for the occupants and the coaming instead. Project
// toward the sun in hull space, so the shadows follow heel and heading.
fn craftCover(p: vec3f, sun: vec3f, jet: bool, classic: bool) -> vec2f {
  let ray = sun.xz / max(0.10, sun.y);
  let centre = select(vec2f(0.6, 0.22), vec2f(0.0, 0.18), jet);
  let dh = select(1.02, 1.18, jet) - p.y;
  let d = length((p.xz + ray * dh - centre) * vec2f(1.0, 0.76));
  let rider = (1.0 - smoothstep(0.15, 0.32, d)) * smoothstep(0.0, 0.22, dh);
  var direct = 1.0 - 0.84 * rider;
  var ambient = 1.0;
  if (jet) {
    let well = (1.0 - smoothstep(0.34, 0.51, p.y)) * (1.0 - smoothstep(0.48, 0.57, abs(p.x)));
    ambient -= 0.42 * well;
    let onSeat = length((p.xz - vec2f(0.0, 0.32)) * vec2f(1.0, 0.72));
    ambient *= 0.38 + 0.62 * smoothstep(0.1, 0.32, onSeat);
  } else {
    let depth = max(0.0, select(0.78, 0.69, classic) - p.y);
    let well = (1.0 - smoothstep(1.02, 1.15, abs(p.x))) * (1.0 - smoothstep(1.65, 1.9, abs(p.z - 0.6)));
    ambient -= 0.62 * well * smoothstep(0.0, 0.46, depth);
    // Seats and pedestal bases break up the light on the sole.
    let seat = vec2f(abs(p.x) - 0.6, p.z - 0.23);
    let base = 1.0 - smoothstep(0.1, 0.47, length(seat));
    let floorMask = 1.0 - smoothstep(0.23, 0.49, p.y);
    ambient *= 1.0 - 0.6 * base * floorMask;
    let projected = p.xz + (0.68 - p.y) * ray;
    let chair = vec2f(abs(projected.x), projected.y);
    direct *= 1.0 - 0.92 * floorMask * (1.0 - smoothstep(0.23, 0.36, length(chair - vec2f(0.6, 0.23))));
    let q = abs(p.xz + depth * ray - vec2f(0.0, 0.6));
    direct *= 1.0 - well * smoothstep(0.0, 0.12, depth) * smoothstep(0.9, 1.08, max(q.x, q.y * 0.6));
  }
  return vec2f(direct, ambient);
}
fn shadeC(world: vec3f, n: vec3f, alb: vec3f, rough: f32, metal: f32, spK: f32, cover: vec2f) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * cover.x;
  let eSky0 = ambientAt(n);
  let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay());
  let f0 = mix(vec3f(0.04), alb, metal);
  let R = reflect(-V, n);
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z)));
  // A downward reflection sees the lake. Blur the horizon by the
  // footprint of the specular lobe, retaining a crisp band on chrome.
  let blur = specRough(rough, n);
  let width = 0.06 + 0.62 * blur * blur;
  let water = (LIGHT.sky.rgb + LIGHT.sun.rgb * F.storm.y) * vec3f(0.013, 0.039, 0.065) / PI;
  // The water reflects the sky at shallow angles. On curved hardware a
  // single pixel can cover both hemispheres.
  let lake = mix(water, sky, 0.15 + 0.42 * pow(max(0.0, 1.0 - abs(R.y)), 4.0));
  let env = mix(lake, sky, smoothstep(-width, width + 0.045, R.y));
  let fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);
  let diff = alb * (1.0 - metal) * (1.0 - fres) / PI * (eSun * nl + eSky * cover.y);
  return diff + (env * fres * (1.0 - 0.86 * blur) * cover.y + ggxSpec(n, V, s, rough, f0) * eSun) * spK;
}
// Varnished mahogany. Long fibres follow the plank, while individual
// planks vary across it. Filter caulking and grain separately at distance.
fn launchWood(across: f32, along: f32, deck: bool) -> vec3f {
  let board = across / select(0.125, 0.092, deck);
  let fw = max(fwidth(board), 0.001);
  let visible = 1.0 - smoothstep(0.25, 0.95, fw);
  let shade = blH3(vec3f(floor(board + 0.5), 7.0, 1.0)) - 0.5;
  let fibre = blN3(vec3f(board * 8.0, along * 1.8, 0.7)) - 0.5;
  let grain = fibre * (1.0 - smoothstep(0.04, 0.16, fw));
  let offset = abs(fract(board) - 0.5);
  let seam = clamp((0.022 - offset) / fw + 0.5, 0.0, min(1.0, 0.044 / fw)) * visible;
  let wood = select(vec3f(0.222, 0.051, 0.014), vec3f(0.244, 0.07, 0.018), deck);
  return mix(wood * (1.0 + 0.36 * shade * visible + 0.44 * grain),
    select(vec3f(0.043, 0.009, 0.004), vec3f(0.42, 0.26, 0.11), deck), seam);
}
fn litC(v: CV) -> vec3f {
  let p0 = CI[v.ii * ${REC}u + 3u]; let p1 = CI[v.ii * ${REC}u + 4u]; let p6 = CI[v.ii * ${REC}u + 6u];
  let lp = v.lp; let aaY = max(fwidth(lp.y), 1e-4); let wear = p6.x; let own = p6.y;
  if (lp.y < -0.04) { discard; }
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  var alb = vec3f(0.78); var rough = 0.4; var metal = 0.0; var spK = 1.0;
  let jet = p1.w > 0.5; let classic = p6.z > 0.5;
  switch (v.slot) {
    case ${SLOT.hull}u, ${SLOT.stripe}u: {   // gelcoat in the row's colour, one stripe along the topsides, a dark boot line at the water; the jet ski two-tone:
      // the second colour below her sponson ledge (its line follows the hull's sheer), a thin pale pinstripe on the ledge
      var band = select(0.0, 1.0, v.slot == ${SLOT.stripe}u);   // the runabout's cove stripe is its own slot
      if (jet) {
        let u = clamp((lp.z + ${f(JET.L / 2)}) / ${f(JET.L)}, 0.0, 1.0); let w = select(1.0, pow(sin(u / 0.45 * 1.5708), 0.62), u < 0.45);
        let yk = -0.18 + select(0.03 * (u - 0.42), 0.55 * (1.0 - u / 0.42) * (1.0 - u / 0.42), u < 0.42);
        let ysp = yk + (0.19 + ${f(JET.sponsonY)}) * w + 0.05;   // the colour line just above the ledge: the bottom dark, the topsides, deck and hood bright
        band = 1.0 - smoothstep(ysp - aaY, ysp + aaY, lp.y);
        let pin = 1.0 - smoothstep(0.012 - aaY, 0.012 + aaY, abs(lp.y - ysp - 0.03));
        alb = mix(mix(p0.rgb, p1.rgb, band), vec3f(0.85), pin * 0.8);
        // an accent along the topsides: a stripe in the second colour sweeping up toward the nose, a pale pinline under it, fading aft
        let yl = ysp + 0.08 + 0.1 * (1.0 - u) * (1.0 - u); let dl = lp.y - yl;
        let st = (1.0 - smoothstep(0.022 - aaY, 0.022 + aaY, abs(dl))) * smoothstep(0.03, 0.1, u) * (1.0 - smoothstep(0.62, 0.78, u));
        let pl = (1.0 - smoothstep(0.006 - aaY, 0.006 + aaY, abs(dl + 0.036))) * smoothstep(0.03, 0.1, u) * (1.0 - smoothstep(0.62, 0.78, u));
        alb = mix(mix(alb, p1.rgb, st), vec3f(0.9), pl * 0.85);
      } else { alb = mix(p0.rgb, p1.rgb, band); }
      if (classic) {
        let station = (lp.z / ${f(RB_HULLS.classic.L)} + 0.5) / ${f(RB_HULLS.classic.sheerRun)};
        let rise = ${f(RB_HULLS.classic.sheerBow)} * pow(max(0.0, 1.0 - station), 1.8);
        let wood = launchWood(lp.y - rise, lp.z + lp.x * 0.22, false);
        let paint = smoothstep(0.046 - aaY, 0.055 + aaY, lp.y);
        alb = mix(vec3f(0.024, 0.038, 0.051), mix(wood, vec3f(0.83, 0.71, 0.49), band), paint);
      }
      if (classic) {
        rough = 0.175 + 0.065 * wear; spK = 1.0;
      } else {
        var g = blGelcoat(alb * (0.95 + 0.07 * blN3(lp * 1.7 + vec3f(own * 9.0))), wear, own, lp, band, select(${f(RB_HULLS.bowrider.sheer)}, 0.42, jet));
        g = blWaterline(g, lp, wear, own, aaY);
        let pe = blPeel(n, v.world, lp, own, g.rough); n = pe.xyz;
        alb = g.alb; rough = pe.w; spK = g.spK;
        if (!jet) {
          // Chine in the reflected water, a lifted hand-laid accent and
          // the uneven mineral line where the boat rests at the dock.
          let stain = blN3(lp * vec3f(6.,16.,3.) + own);
          let chine = lp.y - .19 - .034*pow(max(0.,-lp.z),2.);
          let paint = smoothstep(-.015-aaY,.01+aaY,chine);
          let pin = 1. - smoothstep(.006,.014+aaY,abs(chine-.042));
          let rake = lp.y - .38 + .18*lp.z;
          let slash = (1.-smoothstep(.025,.035+aaY,abs(rake))) * smoothstep(.22,.48,lp.y);
          alb = mix(p1.rgb*.57,alb,paint);
          // Sun chalks the topsides. Fender rub and small knocks interrupt
          // the pinstripe along the sheer, with runnels below the rail.
          let fender = blN3(vec3f(lp.z*2.7, lp.y*3.4, own*73. + lp.x));
          let chalk = blN3(lp*vec3f(2.4,4.8,1.2) + own*11.);
          let scuff = blN3(lp*vec3f(9.,155.,4.2) + own*36.);
          let runs = blN3(lp*vec3f(8.,9.2,39.) + own*13.);
          let edgeWear = smoothstep(.47,.81,fender) * smoothstep(.53,.83,scuff);
          let rub = smoothstep(.32,.49,lp.y) * edgeWear;
          alb = mix(alb,p1.rgb*.72,(.64*pin+.41*slash)*(.02/(aaY+.02))*(1.-edgeWear));
          let fade = (.02+.28*smoothstep(.22,.77,chalk))*(.55+.48*wear);
          alb = mix(alb, vec3f(.19,.205,.21), fade + .4*rub);
          alb = mix(alb, vec3f(.44,.39,.31), .35*rub);
          alb *= 1. - .18*smoothstep(.55,.83,runs)*smoothstep(.23,.7,lp.y);
          alb *= 1. - .28*smoothstep(.49,.86,fender)*(1.-smoothstep(.05,.36,lp.y));
          alb *= (.64+.36*smoothstep(.02,.31,lp.y))*(.91+.16*stain);
          alb = mix(alb,vec3f(.142,.102,.063),.62*(1.-smoothstep(.025,.095,lp.y+.048*stain)));
          spK *= .73;
          rough = max(rough,.33+.17*chalk+.14*rub);
        }
        if (jet) {
          alb = mix(alb, p0.rgb, 0.22 * (1.0 - band));
          rough = 0.24 + 0.09 * band;
        }
      }
    }
    case ${SLOT.tube}u: { let t = blTube(lp, wear, own, aaY); alb = t.alb; rough = t.rough; metal = t.metal; spK = t.spK; }   // a pontoon's tubes
    case ${SLOT.bimini}u: { let c = blCanvas(blCanvasOf(own), wear, own, lp, normalize(v.n), false, true); alb = c.alb; rough = c.rough; spK = c.spK; }   // a pontoon's bimini, up
    case ${SLOT.deck}u: {   // moulded non-skid (the jet ski's rear deck grey): a fine diamond texture faded under a few pixels into roughness
      let g = abs(fract(vec2f(lp.x + lp.z, lp.x - lp.z) * 28.0) - 0.5); let fw = max(fwidth(lp.x * 28.0), 1e-3);
      let dia = (1.0 - smoothstep(0.0, 0.08 + fw, min(g.x, g.y))) * (1.0 - smoothstep(0.3, 0.6, fw));
      alb = select(vec3f(0.7, 0.69, 0.66), vec3f(0.035, 0.048, 0.059), jet) * (1.0 - 0.1 * dia); rough = 0.78; spK = 0.45;
      alb = mix(alb, vec3f(0.5, 0.45, 0.35), wear * (0.3 + 0.35 * smoothstep(0.4, 0.75, blN3(lp * vec3f(2.2, 1.0, 1.4) + vec3f(own * 13.0)))));   // trodden darker where feet land
      if (classic) {
        let trim = smoothstep(0.05, 0.17, abs(lp.x));
        let boards = launchWood(lp.x, lp.z, true);
        let solid = vec3f(0.127, 0.026, 0.009);
        alb = mix(solid, boards, smoothstep(0.35, 0.8, abs(n.y)) * trim);
        rough = 0.23; spK = 1.0;
      }
    }
    case ${SLOT.liner}u: {   // the cockpit's moulded liner and sole: an off-white gelcoat, a little dulled, darker down in the well
      let well = smoothstep(0.0, 0.5, ${f(RB_HULLS.bowrider.sheer)} - lp.y);
      alb = vec3f(0.76, 0.75, 0.72) * (1.0 - 0.2 * well) * (0.96 + 0.08 * blH3(floor(lp * 9.0))); rough = 0.5; spK = 0.6;
      alb = mix(alb, vec3f(0.3, 0.29, 0.26), wear * (0.45 + 0.3 * well) * smoothstep(0.3, 0.8, blN3(lp * vec3f(3.0, 1.5, 2.0) + vec3f(own * 19.0))));   // scuffed, a tide of dirt on the sole
      if (classic) {
        let dash = smoothstep(0.46, 0.64, lp.y) * (1.0 - smoothstep(-0.36, -0.26, lp.z));
        let teak = launchWood(lp.x, lp.z, true);
        alb = mix(mix(alb * vec3f(0.71, 0.59, 0.45), teak, 1.0 - smoothstep(0.19, 0.3, lp.y)),
          vec3f(0.134, 0.031, 0.011), dash);
        rough = 0.58 - 0.32 * dash;
      }
    }
    case ${SLOT.hood}u: {
      // Raised graphite centre panel with a double reveal along the cowl.
      let edge = abs(lp.x) - clamp((lp.z + 1.51) * 0.32, 0.0, 0.235);
      let w = max(fwidth(edge), 0.002);
      let panel = 1.0 - smoothstep(-w, w, edge);
      let trim = 1.0 - smoothstep(0.009, 0.014 + w, abs(edge - 0.035));
      let cowl = mix(p0.rgb * 0.94, vec3f(0.014, 0.026, 0.038), max(panel, trim * 0.9));
      alb = mix(cowl, mix(p0.rgb, vec3f(0.04, 0.054, 0.064), smoothstep(0.432, 0.452, lp.y)), smoothstep(-0.42, -0.29, lp.z));
      // Swept intake surround. Filter both edges when the hood recedes.
      let arc = lp.y - 0.55 + (lp.z + 0.59) * 0.16;
      let feather = max(fwidth(arc), 0.002);
      let inset = (1.0 - smoothstep(0.04 - feather, 0.045 + feather, abs(arc)))
        * smoothstep(0.33, 0.47, abs(lp.x)) * smoothstep(-1.22, -0.68, lp.z)
        * (1.0 - smoothstep(-0.51, -0.37, lp.z));
      alb = mix(alb, vec3f(0.018, 0.024, 0.032), inset);
      rough = 0.22 + 0.18 * panel; spK = 0.95;
    }
    case ${SLOT.mat}u: { alb = vec3f(0.019, 0.025, 0.03);
      if (lp.z > 3.49 && lp.y > .29 && lp.y < .36 && lp.z < 4.12) {
        alb = vec3f(.19, .119, .063) * (.64 + .56 * blN3(lp * vec3f(1.8, 20., 68.)));
      }
      rough = 0.86; spK = 0.22; }
    case ${SLOT.helmet}u: { alb = vec3f(0.86, 0.86, 0.84); rough = 0.2; spK = 1.0; }
    case ${SLOT.glove}u: { alb = vec3f(0.05, 0.05, 0.06); rough = 0.7; spK = 0.3; }
    case ${SLOT.glass}u: {
      let haze = blN3(lp*vec3f(21.,2.,19.));
      alb = mix(vec3f(.011,.029,.041),vec3f(.048,.096,.102),smoothstep(.65,1.16,lp.y))*(.78+.38*haze);
      rough = .17+.09*haze; metal = .27; spK = .89;
    }   // smoked acrylic
    case ${SLOT.seat}u: {   // cream marine vinyl, yellowed and greyed by its summers, each cushion its own run
      alb = vec3f(0.8, 0.76, 0.67) * (0.94 + 0.08 * blH3(floor(lp * vec3f(1.2, 3.0, 1.6)) + vec3f(own * 7.0)));
      alb = mix(alb, mix(vec3f(0.52, 0.47, 0.37), vec3f(0.4, 0.38, 0.33), step(0.6, own)), min(1.0, wear * 0.9)) * (0.9 + 0.12 * blN3(lp * 5.0)); rough = 0.55; spK = 0.5;
      if (!jet) {
        // Stitched channels. Fade the relief once a seam is subpixel.
        let channel = lp.x / 0.105;
        let span = max(fwidth(channel), 0.001);
        let seam = abs(fract(channel + 0.5) - 0.5);
        let groove = (1.0 - smoothstep(0.012, 0.08 + span * 0.4, seam)) * (1.0 - smoothstep(0.2, 0.65, span));
        alb *= vec3f(0.89, 0.8, 0.66) * (1.0 - 0.35 * groove);
        let worn = blN3(lp * vec3f(13.,7.,5.) + own * 31.);
        alb *= mix(vec3f(.62,.54,.45),vec3f(1.04),smoothstep(.12,.75,worn));
        rough = .51 + groove*.19 + worn*.1;
      }
      // Wrapped bolster inserts with a narrow welt in the boat's trim.
      let width = max(fwidth(lp.y), 0.001);
      let dy = abs(lp.y - 0.96);
      let insert = 1.0 - smoothstep(0.055, 0.064 + width, dy);
      let welt = 1.0 - smoothstep(0.002, 0.006 + width, abs(dy - 0.072));
      alb = mix(alb, p1.rgb, (1.0 - smoothstep(1.55, 2.1, lp.z)) * (insert * 0.82 + welt * 0.8) * (1.0 - smoothstep(0.03, 0.1, width)));
    }
    case ${SLOT.seatDark}u: {
      alb = vec3f(0.03, 0.03, 0.035); rough = 0.5; spK = 0.6;
      if (jet) {
        let welt = 1.0 - smoothstep(0.003, 0.008 + aaY, abs(lp.y - 0.651));
        alb = mix(vec3f(0.026, 0.035, 0.046), p0.rgb, welt * (1.0 - smoothstep(0.009, 0.04, aaY)));
        rough = 0.61; spK = 0.39;
      }
    }
    case ${SLOT.dark}u: {
      alb = vec3f(.035,.036,.04); rough = .35; spK = .9;
      if (!jet && !classic && lp.y > 1.1) {
        // Abraded powder coat at the grips and collars of the tow tower.
        let dull = blN3(lp*vec3f(16.,5.,16.) + own*13.);
        let grip = 1.-smoothstep(.04,.32,abs(lp.y-1.63));
        let nick = smoothstep(.62,.87,blN3(lp*vec3f(31.,135.,31.)));
        alb += (.033*dull+.19*nick*(.4+grip))*vec3f(.94,.97,1.);
        rough += .25*dull; spK *= .63;
      }
    }
    case ${SLOT.metal}u: { let m = blStainless(lp, wear, own); alb = m.alb; rough = m.rough; metal = m.metal; spK = m.spK; }
    case ${SLOT.rider}u: { alb = vec3f(0.08, 0.13, 0.24) * (0.9 + 0.2 * blH3(floor(lp * 30.0))); rough = 0.85; spK = 0.3; }   // a navy shirt
    case ${SLOT.skin}u: { alb = vec3f(0.55, 0.38, 0.28); rough = 0.6; spK = 0.4; }
    case ${SLOT.vest}u: { alb = vec3f(0.9, 0.28, 0.05); rough = 0.7; spK = 0.4; }   // a buoyancy aid's orange
    case ${SLOT.hair}u: { alb = vec3f(0.07, 0.05, 0.04); rough = 0.8; spK = 0.3; }
    case ${SLOT.trunks}u: { alb = vec3f(0.12, 0.12, 0.13); rough = 0.85; spK = 0.3; }
    default: { let r = rbSurf(v.slot, lp, lp.y, wear, own); alb = r.alb; rough = r.rough; metal = r.metal; spK = r.spK; }   // the runabout's own parts (the outboard, its prop, the lenses)
  }
  var cover = vec2f(1.0);
  let cockpit = v.slot == ${SLOT.seat}u || v.slot == ${SLOT.liner}u || v.slot == ${SLOT.deck}u;
  if ((jet && v.slot < ${SLOT.rider}u) || cockpit) {
    let i = v.ii * ${REC}u;
    let sun = F.sun.x * CI[i].xyz + F.sun.y * CI[i + 1u].xyz + F.sun.z * CI[i + 2u].xyz;
    cover = craftCover(lp, normalize(sun), jet, classic);
    if (p6.w > .5 && cockpit) {
      let d = lp.xz + sun.xz * (1.03-lp.y)/max(.1,sun.y) - vec2f(-.6,.09);
      cover.x *= .24+.76*smoothstep(.13,.34,length(d));
    }
  }
  return shadeC(v.world, n, alb, rough, metal, spK, cover);
}
@fragment fn fs(v: CV) -> @location(0) vec4f { return finish(litC(v), v.pos.xy, v.world); }`;

export function createSmallCraftRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full',
  kayakRender = null, name = 'craft', kits = undefined, jetski = true, max: MAX = MAX_DEFAULT }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const mesh = buildCraftMeshes({ kits, jetski, press: tier === 'full' });
  const runKeys = Object.keys(mesh.runs).filter(key => key !== 'camera');
  const vb = device.createBuffer({ label: `${name}-mesh`, size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const inst = new Float32Array(REC * 4 * MAX);
  const ibuf = device.createBuffer({ label: `${name}-instance`, size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: name, entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const mod = reg.shader(name, CRAFT_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  reg.add(`${name}-solid`, { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const drawM = tier === 'full' ? DRAW_M.full : DRAW_M.lite;
  const contact = tier === 'full' ? createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name, max: MAX }) : null;
  const rec = { x: 0, y: 0, z: 0, heading: 0, halfL: 0, halfB: 0, v: 0 };
  const ride = { water: 0, y: 0, pitch: 0, roll: 0 };   // ridePose's record, made once
  const stats = { shown: 0, calls: 0, triangles: 0, groups: {}, tier };
  const lods = new Map(), colours = new Map(), wears = new Map(), rows = new Float32Array(12);
  // the skippers and riders near: the kayakers' own figure (render/kayaks.js share), posed from the craft's helm (render/figureRig.js)
  // Two extra seats at most. Reserve the original driver slots even if
  // the first runabout is nearest the camera.
  const FMAX = CRAFT_FIG.max + 2;
  let rig = null, rigClips = null, figPal = null, figIns = null, figInsU = null, figPalBuf = null, figInsBuf = null, figBG = null, figBGL = null;
  const figs = [], looks = new Map(), frows = new Float32Array(12);
  const ensureFigs = (share, clips) => {
    if (!share || !clips) return false;
    if (rig && rigClips === clips && figBG && figBGL === share.skinBGL) return true;
    rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
    figPal = new Float32Array(FMAX * SLOTS * 12); figIns = new Float32Array(FMAX * IREC * 4); figInsU = new Uint32Array(figIns.buffer);
    figPalBuf = device.createBuffer({ label: 'craft-figure-palette', size: figPal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    figInsBuf = device.createBuffer({ label: 'craft-figure-instances', size: figIns.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    figBGL = share.skinBGL;
    figBG = device.createBindGroup({ layout: share.skinBGL, entries: [{ binding: 0, resource: { buffer: figPalBuf } }, { binding: 1, resource: { buffer: figInsBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }, { binding: 5, resource: { buffer: share.afloat } }] });
    return true;
  };
  // a seeded look per craft: the jet ski's rider in an orange buoyancy aid, the skipper in the look's own
  const lookOf = (b) => { let lk = looks.get(b.id); if (!lk) { const h = String(b.id).split('').reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7); lk = pickLook(1 + (h % 9973), b.kind === 'jetski' ? { pfd: '#E8661C' } : {}); looks.set(b.id, lk); } return lk; };
  const T = { hip: [0, 0, 0], up: [0, 1, 0], across: [1, 0, 0], hands: [[0, 0, 0], [0, 0, 0]], elbowPole: [[-0.6, -0.7, 0.4], [0.6, -0.7, 0.4]], feet: [[0, 0, 0], [0, 0, 0]], kneePole: [[0, 0.6, -1], [0, 0.6, -1]], headLevel: 0.9, armReach: 1.0, footTurn: 0.12 };
  // the targets in the craft's frame: the runabout's skipper at the helm (hips on the bucket seat, hands at ten to two on the rim,
  // feet on the sole); the jet ski's rider astride (hips on the cushion, knees up and out, feet in the footwells, hands on the grips)
  function targets(kind, kit, sc, duck) {
    if (kind === 'power') {
      const Hm = helmFor(kit), [sx, sy, sz] = Hm.seat, w = Hm.wheel, ct = Math.cos(Hm.tilt), st = Math.sin(Hm.tilt), lean = 0.12 + 0.3 * duck;
      T.hip = [sx, sy + 0.04 - 0.1 * duck, sz - 0.04]; T.up = [0, Math.cos(lean), -Math.sin(lean)]; T.across = [1, 0, 0];
      for (let h = 0; h < 2; h++) { const a = h === 0 ? Math.PI * 0.82 : Math.PI * 0.18, r = Hm.rim; T.hands[h] = [w[0] + Math.cos(a) * r, w[1] + Math.sin(a) * r * ct + 0.02, w[2] + Math.sin(a) * r * st + 0.06]; T.elbowPole[h] = [(h ? 1 : -1) * 0.7, -0.7, 0.3]; }
      for (let h = 0; h < 2; h++) { T.feet[h] = [sx + (h ? 0.14 : -0.14), Hm.sole + 0.085 * sc, sz - 0.5]; T.kneePole[h] = [(h ? 1 : -1) * 0.1, 0.8, -1]; }
      T.headLevel = 0.9;
    } else {
      const lean = 0.48 + 0.35 * duck;
      T.hip = [0, JET.seatTop + 0.05 - 0.12 * duck, JET.seatZ]; T.up = [0, Math.cos(lean), -Math.sin(lean)]; T.across = [1, 0, 0];
      for (let h = 0; h < 2; h++) {
        const sg = h ? 1 : -1;
        T.hands[h] = [sg * 0.306, JET.barY + 0.061, JET.barZ + 0.077];
        T.elbowPole[h] = [sg * 0.8, -0.6, 0.3];
        T.feet[h] = [sg * 0.34, JET.footY + 0.085 * sc, JET.seatZ - 0.3];
        T.kneePole[h] = [sg * 0.6, 0.7, -0.6];
      }
      T.headLevel = 0.85;
    }
    return T;
  }
  const passenger = (kit, guest, sc, turn, press) => {
    const rental = kit === 'pontoon';
    const { seat, sole } = helmFor(kit) ?? CRUISER_BENCH;
    // A rental's two guests sit forward on the aft lounge. Both buckets
    // on the open boats share a pedestal height.
    const x = rental ? (guest ? .38 : -.38) : !seat ? -.22 : guest ? .24 : -seat[0];
    const z = rental ? TRITOON.deckL / 2 - 1.26 : !seat ? CRUISER_BENCH.z : guest ? KIT_DIMS[kit].L * .30 : seat[2];
    const y = guest ? sole - .03 : sole;
    if (press) return {
      hip: [x, y+.46, z-.04], up: [.061,.996,-.066], across: [.64,0,.768], pelvisAcross: [.924,0,.38],
      hands: [[.54,1.315,1.814],[.463,1.373,2.017]], elbowPole: [[-.5,-.96,-.25],[.8,-.5,.6]],
      feet: [[.265,y+.085,1.54],[.64,y+.085,1.69]], kneePole: [[.14,.8,-1],[.46,.8,-1]],
      headLevel: .93, headYaw: .035, headPitch: .028, armReach: 1, footTurn: .14,
    };
    const hipY = rental ? sole + .46 : y + .46;
    const ankle = rental ? sole + .085*sc : y + .08*sc;
    return {
      hip: [x, hipY, z - .04], up: [0, .998, -.065], across: [1,0,0],
      hands: [[x-.17,hipY+.12,z-.34],[x+.16,hipY+.12,z-.31]],
      elbowPole: [[-.72,-.65,.2],[.72,-.65,.2]],
      feet: [[x-.145,ankle,z-.46],[x+.14,ankle,z-.54]],
      kneePole: [[-.14,.8,-1],[.14,.8,-1]], headLevel: .9,
      headYaw: turn, headPitch: guest ? .025 : -.05, armReach: 1, footTurn: .14,
    };
  };
  const groups = [];   // [{ run, first, count }] this frame
  let nFig = 0;
  // Two damped stages for heave and attitude. Keep instantaneous water for contact foam.
  const motion = new WeakMap();
  function underway(b, P, t) {
    const state = motion.get(b), dt = t - state?.t;
    if (!state || dt < 0 || dt > 0.25) {
      motion.set(b, { t, mid: { ...P }, pose: { ...P } });
      return P;
    }
    state.t = t;
    const a = -Math.expm1(-dt / 0.095);
    for (const k of ['y', 'pitch', 'roll']) {
      state.mid[k] += a * (P[k] - state.mid[k]);
      state.pose[k] += a * (state.mid[k] - state.pose[k]);
    }
    state.pose.water = P.water;
    return state.pose;
  }
  function update(boats, { eye, heightAt, focal = 1000, time } = {}) {
    groups.length = 0; stats.groups = {}; nFig = 0; figs.length = 0; stats.figures = 0;
    if (!boats?.length) { stats.shown = 0; contact?.commit(0); return; }
    const share = kayakRender?.share, clips = kayakRender?.clips, figOk = tier === 'full' && ensureFigs(share, clips);   // a lite tier (a phone, a tablet, L2-L3) keeps the procedural figure
    const buckets = new Map();
    for (const b of boats) {
      const d = Math.hypot(b.x - eye[0], b.z - eye[2]);
      if (d > drawM[b.kind]) { lods.delete(b.id); continue; }
      const lod = lodFor(b.kind, d, lods.get(b.id) ?? null, { noL0: tier !== 'full' }); lods.set(b.id, lod);
      const key = craftKey(b.kind, kitOf(b.row), lod); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(b);
    }
    let n = 0, guests = 0;
    for (const key of runKeys) {
      const list = buckets.get(key); if (!list) continue;
      const first = n;
      for (const b of list) {
        if (n >= MAX) break;
        const kit = kitOf(b.row), lod = lods.get(b.id), H = b.kind === 'power' ? KIT_DIMS[kit] : JET;
        const near = b.kind === 'power' ? lod <= 1 : lod === 'near';
        const fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
        let P = b.pose ?? ridePose(b, H, heightAt, ride);
        if (!b.pose && kit === 'wake' && b.v > 0 && Number.isFinite(time)) P = underway(b, P, time);
        poseRows({ x: b.x, y: P.y, z: b.z, yaw: -b.heading, pitch: P.pitch, roll: P.roll }, rows);
        const o = n * REC * 4; inst.set(rows, o);
        // her contact on the plane she wets: planing, her bow rides clear and only her aft run is in the lake (wetCut of her length
        // off the bow), so the bow wave starts where her hull meets the water, not a metre ahead of it under her lifted forefoot
        const loaded = b.kind === 'power' && (kit === 'wake' || kit === 'bowrider');
        const cut = (loaded ? .23 : WET_CUT) * (b.plane ?? 0) * H.L / 2;
        rec.x = b.x - fx * cut; rec.y = P.water; rec.z = b.z - fz * cut; rec.heading = b.heading; rec.halfL = H.L / 2 - cut; rec.halfB = H.B / 2; rec.v = b.v ?? 0;
        rec.spray = loaded && near ? Math.min(1, Math.max(0, (rec.v - 3) / 5)) : 0;
        contact?.set(n, rec);
        let c = colours.get(b.id); if (!c) colours.set(b.id, c = { hull: lin(b.row?.hull ?? '#f3f1ea'), stripe: lin(b.row?.stripe ?? '#1d3557') });
        inst[o + 12] = c.hull[0]; inst[o + 13] = c.hull[1]; inst[o + 14] = c.hull[2]; inst[o + 15] = b.duck ?? 0;
        inst[o + 16] = c.stripe[0]; inst[o + 17] = c.stripe[1]; inst[o + 18] = c.stripe[2]; inst[o + 19] = b.kind === 'jetski' ? 1 : 0;
        inst[o + 20] = b.kind === 'jetski' ? (b.lean ?? 0) : 0; inst[o + 21] = b.kind === 'jetski' ? JET.seatTop : 1; inst[o + 22] = JET.seatZ; inst[o + 23] = 0;
        // her wear and her own number, from her row (render/boatLook.js: a hire craft hard-used)
        let w = wears.get(b.id); if (!w) wears.set(b.id, w = [wearOfRow(b.row ?? { id: b.id }, { rental: b.kind === 'jetski' || kit === 'pontoon' }), (String(b.id).split('').reduce((a, ch) => (a * 131 + ch.charCodeAt(0)) >>> 0, 3) % 997) / 997]);
        inst[o + 24] = w[0]; inst[o + 25] = w[1]; inst[o + 26] = kit === 'classic' ? 1 : 0; inst[o + 27] = 0;
        // near and big enough: the kayakers' figure at her helm (hers folds away in the shader)
        const px = H.L * focal / Math.max(1, Math.hypot(b.x - eye[0], b.z - eye[2]));
        const staffed = b.kind === 'jetski' || (kit === 'pontoon' ? lod === 0 : HELM[kit]);
        if (figOk && near && nFig - guests < CRAFT_FIG.max && px >= CRAFT_FIG.px && (b.committee || ((!b.docked || b.spectator) && staffed))) {
          const lk = lookOf(b), sc = rig.scale(lk.sex), base = nFig * SLOTS, duck = b.duck ?? 0;
          const pose = b.committee ? passenger(kit, 0, sc, .68) : targets(b.kind, kit, sc, duck);
          if (b.kind === 'power') ridePosture(pose, P, rec.v, time ?? 0, w[1], b.committee ? 0 : -1);
          else pose.headYaw = pose.headPitch = 0;
          rig.pose(lk.sex, pose, figPal, base * 12);
          if (b.kind === 'jetski' && b.lean) {   // her lean into the turn about the seat (the shader's own turn for her figure)
            const c0 = Math.cos(-b.lean), s0 = Math.sin(-b.lean), py = JET.seatTop;
            for (let k = 0; k < SLOTS - 1; k++) {
              const q = (base + k) * 12;
              for (let col = 0; col < 4; col++) { const x = figPal[q + col], y = figPal[q + 4 + col]; figPal[q + col] = c0 * x - s0 * y + (col === 3 ? s0 * py : 0); figPal[q + 4 + col] = s0 * x + c0 * y + (col === 3 ? py - c0 * py : 0); }
            }
          }
          share.writeInst(nFig, rows, base, -1, share.colours({ colour: 'yellow', look: lk }), null, figIns, figInsU);
          figs.push({ part: lk.sex, detail: px > CRAFT_FIG.detailPx }); nFig++;
          inst[o + 23] = 1;
          if ((kit === 'pontoon' || kit === 'wake' || kit === 'bowrider') && px >= 95 && lod === 0) {
            const before = guests;
            for (let j = 0; j < (kit === 'wake' || kit === 'pontoon' ? 2 : 1) && guests < 2 && nFig < FMAX; j++) {
              const guest = lookOf({ id: b.id + '-guest-' + j });
              const index = nFig * SLOTS;
              const turn = j ? -.43 : .29;
              const press = b.press && kit === 'wake' && j === 1 && !!mesh.runs.camera;
              if (press) {
                groups.push({ run: mesh.runs.camera, first: n, count: 1 });
                stats.groups.camera = (stats.groups.camera ?? 0) + 1;
              }
              const pose = passenger(kit, j, rig.scale(guest.sex), turn, press);
              if (kit === 'pontoon' || (b.press && j === 0)) pose.freeSeat = true;
              if (b.press && j === 0) {
                // Rest the open palm on the thigh between gestures.
                pose.hands[0] = [pose.hip[0]-.186,pose.hip[1]+.064,pose.hip[2]-.233];
                pose.palm = [[0,-1,0], [0,-1,0]];
                pose.hands[1] = [pose.hip[0]+.154,pose.hip[1]+.064,pose.hip[2]-.216];
              }
              rig.pose(guest.sex, ridePosture(pose, P, rec.v, time ?? 0, w[1], j), figPal, index*12);
              share.writeInst(nFig, rows, index, -1, share.colours({ colour: 'blue', look: guest }), null, figIns, figInsU);
              figs.push({ part: guest.sex, detail: px > 300 });
              nFig++; guests++;
            }
            if (guests > before && kit !== 'pontoon') inst[o + 27] = 1;
          }
        }
        n++;
      }
      if (n > first) { groups.push({ run: mesh.runs[key], first, count: n - first }); stats.groups[key] = n - first; }
    }
    if (n) device.queue.writeBuffer(ibuf, 0, inst, 0, n * REC * 4);
    contact?.commit(n);
    if (nFig) { device.queue.writeBuffer(figPalBuf, 0, figPal, 0, nFig * SLOTS * 12); device.queue.writeBuffer(figInsBuf, 0, figIns, 0, nFig * IREC * 4); }
    stats.shown = n; stats.figures = nFig;
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    if (!groups.length) return;
    pass.setPipeline(reg.get(`${name}-solid`)); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (const g of groups) { pass.draw(g.run.count, g.count, g.run.first, g.first); c.calls++; c.triangles += g.run.count / 3 * g.count; stats.calls++; stats.triangles += g.run.count / 3 * g.count; }
    const share = kayakRender?.share;
    if (nFig && share) {   // the skippers and riders: the kayaks' skin pipeline with this craft's palette and records
      pass.setPipeline(reg.get('kayak-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, figBG); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
      for (let i = 0; i < nFig; i++) {
        const p = share.parts[figs[i].part], cnt = figs[i].detail ? (p.dressedCount ?? p.indexCount) : p.coreIndexCount ?? p.indexCount;
        pass.drawIndexed(cnt, 1, p.firstIndex, p.firstVertex, i); c.calls++; c.triangles += cnt / 3; stats.calls++; stats.triangles += cnt / 3;
      }
    }
  }
  function drawContact(pass, c) { contact?.draw(pass, c); }
  return { update, draw, drawContact, stats, mesh };
}
