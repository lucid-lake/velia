// The south shore's moored fleet drawn (v2/sim/mooredFleet.js places and poses it, render/mooredCraftMesh.js builds the meshes): one
// pipeline, 'moored-solid' (lit as the power craft, render/smallCraft.js: the boat's light, term for term; opaque), one instanced draw
// per kind and LOD in use (at most 14 a frame). An instance: her pose on the drawn water (scaled to her length), her hull, stripe
// and cover colours. Gelcoat is matte with a gentle sheen (no plastic glow), off-white; the stripe band per kind; a faint scum line
// at the waterline; nothing under it is drawn (the water covers it).
//   const MC = createMooredCraft({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier, rows, ready })   ready(): its group built
//   MC.update({ eye, viewProj, t, dt, windFromDeg, waterAt, bodies })   once a frame (bodies: v2/sim/mooredBodies.js, a bump's give)
//   MC.draw(pass, c)                                          before the water (the boats' order)
import { COMMON } from './kayaks.js';
import { buildMooredMeshes, VF, SLOT, MOORED_KINDS, LOD_M, DIMS, RIG, PONTOON, HULLS } from './mooredCraftMesh.js';
import { HULLS as CRAFT_HULLS } from './smallCraftMesh.js';
import { createMooredFleet, PALETTE, KIND_DIMS } from '../sim/mooredFleet.js';
import { poseRows } from '../sim/kayak-clip.js';
import { frustumPlanes } from '../terrain/quadtree.js';

const REC = 7;   // vec4 per instance: three rows of her pose (× her scale), (hull rgb, kind), (stripe rgb, stripe y0), (cover rgb, stripe y1), (her wear, the transom's z, the outboard's foot, her well's top)
// A working marina's fleet, not a showroom's: inside these boxes (world x0, z0, x1, z1: Tahoe City's marina and buoy field, Zephyr
// Cove's buoys) a boat carries wear (her own, between the two shares): chalked and yellowed gelcoat, runs of grime under the rub
// rail and the scuppers, a wider scum band, a faded stripe and cover, greyed vinyl; her outboard is drawn at `outboard` of the
// mesh's size about its clamp (a 90 to 115 hp on a 20 ft runabout) with a cowl in charcoal, grey or off-white. Elsewhere the wear
// is 0 and every term is the showroom's.
export const MOORED_WEAR = Object.freeze({ boxes: Object.freeze([Object.freeze([-6000, -27000, 1000, -21000]), Object.freeze([11800, -7600, 14400, -4300])]), share: Object.freeze([0.45, 1]), outboard: 0.68 });
export const wearAt = (r) => (r.kind !== 'ball' && MOORED_WEAR.boxes.some((b) => r.x > b[0] && r.x < b[2] && r.z > b[1] && r.z < b[3]) ? +(MOORED_WEAR.share[0] + (MOORED_WEAR.share[1] - MOORED_WEAR.share[0]) * r.phase).toFixed(3) : 0);
// the transom's z and the outboard's foot (mesh m) of the kinds that carry one on the transom
const OUTBOARD = { bowrider: [CRAFT_HULLS.power.L / 2, CRAFT_HULLS.power.sheer], covered: [CRAFT_HULLS.power.L / 2, CRAFT_HULLS.power.sheer], pontoon: [PONTOON.L / 2, PONTOON.deckY - 0.1] };
// the top of each kind's well (mesh m over her waterline): what lies under it is in the hollow's shade on a worn boat
const WELL_TOP = { bowrider: CRAFT_HULLS.power.sheer, wake: HULLS.wake.sheer, cruiser: HULLS.cruiser.sheer, sloop: HULLS.sloop.sheer, pontoon: PONTOON.deckY + PONTOON.fenceH };
export const MOORED_DRAW = Object.freeze({ full: 3500, lite: 1800, rideM: 700, hyst: 0.08 });   // m: drawn within; her ride on the water's slope within rideM
const f = (x) => x.toFixed(3);
const lin = (hex) => { const v = parseInt(String(hex).replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c0) => { const c = c0 / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); };

const MOORED_WGSL = (fs) => `${COMMON(fs)}
@group(2) @binding(0) var<storage, read> CI: array<vec4f>;
struct CV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) @interpolate(flat) ii: u32 }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> CV {
  let r0 = CI[ii * ${REC}u]; let r1 = CI[ii * ${REC}u + 1u]; let r2 = CI[ii * ${REC}u + 2u];
  let w3 = CI[ii * ${REC}u + 6u]; var q = p; let sl = u32(slot + 0.5);
  var nq = n;
  if (w3.x > 0.0 && q.z > w3.y + 0.004 && (sl == ${SLOT.dark}u || sl == ${SLOT.metal}u)) {
    // a worn boat's outboard at its real size, about its clamp; its cowl a moulded hood, not a block: drawn in toward its crown
    // (more at the back than the sides), the crown tipped forward, the cheeks eased in under the split line
    let c = vec3f(0.0, w3.z, w3.y); var d = q - c; let up = d.y - 0.36;
    let k = smoothstep(0.3, 0.82, d.y); let ax = 0.38;
    d.x *= 0.92 - 0.4 * k * k - 0.12 * (1.0 - smoothstep(0.0, 0.14, abs(up))) * step(0.3, d.y);
    d.z = ax + (d.z - ax) * (1.0 - 0.3 * k * k) - 0.09 * k;
    d.y -= 0.05 * k * smoothstep(0.1, 0.45, d.z - ax) + 0.03 * k * (d.x * d.x) * 12.0;
    nq = normalize(n + vec3f(sign(d.x) * 0.5, 0.6, 0.25) * k * (1.0 - abs(n.y)));
    q = c + d * ${f(MOORED_WEAR.outboard)};
  }
  if (w3.x > 0.0 && sl == ${SLOT.canvas}u && u32(CI[ii * ${REC}u + 3u].w) == ${MOORED_KINDS.indexOf('covered')}u) {
    // a worn boat's cover hangs: taut over the screen and the pole, bellied between and abaft them and each side of its ridge
    // (rain has stretched it), the hem drawn up between its snaps
    let own = fract(CI[ii * ${REC}u + 3u].w * 7.31); let hb = ${f(CRAFT_HULLS.power.B / 2)};
    let cx = clamp(abs(q.x) / hb, 0.0, 1.0); let mid = cx * cx * (1.0 - cx) * 6.75 * 0.55 + (1.0 - cx * cx) * 0.45;   // deepest between the ridge and the rail
    let wz = 0.55 + 0.45 * sin(q.z * (2.3 + own) + own * 6.283); let aft = smoothstep(0.9, 2.2, q.z) * (1.0 - smoothstep(2.6, 3.0, q.z));
    let amp = w3.x * (0.07 + 0.05 * own) * (wz * wz + 0.8 * aft) * step(0.02, 1.0 - cx);
    let dz = w3.x * (0.07 + 0.05 * own) * 2.0 * wz * 0.45 * cos(q.z * (2.3 + own) + own * 6.283) * (2.3 + own) * mid;
    let dx = amp * (0.55 * 6.75 * (2.0 * cx - 3.0 * cx * cx) - 0.9 * cx) / hb * sign(q.x);
    q.y -= amp * mid;
    nq = normalize(n + vec3f(dx, 0.0, dz) * max(n.y, 0.0));
  }
  let p4 = vec4f(q, 1.0); let n4 = vec4f(nq, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: CV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = p; o.slot = u32(slot + 0.5); o.ii = ii; return o;
}
fn ch3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn3(p: vec3f) -> f32 { let i = floor(p); let u = fract(p); let s = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(ch3(i), ch3(i + vec3f(1.0, 0.0, 0.0)), s.x), mix(ch3(i + vec3f(0.0, 1.0, 0.0)), ch3(i + vec3f(1.0, 1.0, 0.0)), s.x), s.y),
             mix(mix(ch3(i + vec3f(0.0, 0.0, 1.0)), ch3(i + vec3f(1.0, 0.0, 1.0)), s.x), mix(ch3(i + vec3f(0.0, 1.0, 1.0)), ch3(i + vec3f(1.0, 1.0, 1.0)), s.x), s.y), s.z); }
fn shadeC(world: vec3f, n: vec3f, alb: vec3f, rough: f32, metal: f32, spK: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp(); let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay());
  let f0 = mix(vec3f(0.04), alb, metal);
  let diff = alb * (1.0 - metal) / PI * (eSun * nl + eSky);
  var R = reflect(-V, n); R = normalize(vec3f(R.x, max(R.y, 0.02), R.z));
  let fres = f0 + (1.0 - f0) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return diff + (skyMirror(R) * fres * (1.0 - 0.8 * rough) + ggxSpec(n, V, s, rough, f0) * eSun) * spK;
}
fn litM(v: CV) -> vec3f {
  let p0 = CI[v.ii * ${REC}u + 3u]; let p1 = CI[v.ii * ${REC}u + 4u]; let p2 = CI[v.ii * ${REC}u + 5u];
  let lp = v.lp; let aaY = max(fwidth(lp.y), 1e-4);
  if (lp.y < -0.04) { discard; }
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  var alb = vec3f(0.78); var rough = 0.4; var metal = 0.0; var spK = 1.0;
  let seed = fract(p0.w * 0.618 + v.world.x * 0.013 + v.world.z * 0.007);
  let p3 = CI[v.ii * ${REC}u + 6u]; let wear = p3.x; let own = fract(p0.w * 7.31);   // her wear (0: the showroom's terms) and her own number
  // a worn boat's well is a hollow: what lies under her sheer line takes less of the sky (deepest at the sole and in the corners
  // under the coamings), so the seats and the console stand in their own shade instead of floating in an even white
  let depth = clamp((p3.w - lp.y) / 0.6, 0.0, 1.0); var pit = 1.0;
  if (wear > 0.0 && p3.w > 0.0) { pit = 1.0 - (0.5 * depth + 0.12 * smoothstep(0.0, 0.25, depth)) * (0.75 + 0.25 * abs(n.y)); }
  switch (v.slot) {
    case ${SLOT.hull}u, ${SLOT.tube}u: {
      // matte gelcoat (a gentle sheen, a little chalked by the sun), the instance's stripe band; the pontoon's tubes brushed aluminium
      if (v.slot == ${SLOT.tube}u) { alb = vec3f(0.62, 0.63, 0.64) * (0.92 + 0.1 * vn3(lp * vec3f(2.0, 8.0, 0.4))); rough = 0.38; metal = 0.85; spK = 0.8; }
      else {
        let band = smoothstep(p1.w - aaY, p1.w + aaY, lp.y) * (1.0 - smoothstep(p2.w - aaY, p2.w + aaY, lp.y));
        alb = mix(p0.rgb, p1.rgb, band) * (0.95 + 0.07 * vn3(lp * 1.7 + vec3f(seed * 9.0)));
        rough = 0.38; spK = 0.75;
        if (wear > 0.0) {
          // seasons in the sun and on the water: the gelcoat chalked (duller, flatter) and a little yellowed, the stripe faded
          // toward it; runs of grime down the topsides from the rub rail (narrow, each its own length), scuffs where she lies
          // against the dock; a brown-green film climbing a hand over the waterline
          let lum = dot(alb, vec3f(0.2126, 0.7152, 0.0722));
          alb = mix(alb, mix(vec3f(lum), vec3f(0.62, 0.6, 0.52), 0.45), wear * (0.22 + 0.3 * band));
          alb *= mix(vec3f(1.0), vec3f(0.93, 0.9, 0.82) * (0.54 + 0.2 * own), wear * smoothstep(0.3, 0.6, lum));
          // each boat's own white: a warm cream, a cool grey or a sandy off-white, none brighter than a sun-chalked 0.55 of the paint
          let hv = fract(wear * 131.7); let hue = mix(mix(vec3f(1.0, 0.95, 0.82), vec3f(0.84, 0.9, 0.97), step(0.33, hv)), vec3f(0.95, 0.87, 0.72), step(0.66, hv));
          alb *= mix(vec3f(1.0), hue * (0.7 + 0.2 * fract(hv * 7.0)), wear * smoothstep(0.3, 0.6, lum));
          let col = floor(lp.z * 5.0 + own * 40.0); let run = ch3(vec3f(col, own * 17.0, 3.0)); let off = (ch3(vec3f(col, own * 5.0, 9.0)) - 0.5) * 0.5;
          let top = ${f(CRAFT_HULLS.power.sheer)} * (0.8 + 0.4 * run); let streak = step(0.7, run) * smoothstep(top - 0.9 * run, top, lp.y) * (1.0 - smoothstep(0.04, 0.16 + 0.2 * run, abs(fract(lp.z * 5.0 + own * 40.0) - 0.5 - off)));
          let blot = smoothstep(0.5, 0.85, vn3(lp * vec3f(1.3, 2.6, 1.3) + vec3f(own * 31.0)));
          alb *= (1.0 - wear * (0.2 * streak + 0.2 * blot)) * (1.0 - 0.1 * wear);
          let film = (1.0 - smoothstep(0.05, 0.2 + 0.1 * vn3(lp * vec3f(2.5, 0.5, 2.5) + vec3f(own * 5.0)), lp.y)) * wear;
          alb = mix(alb, vec3f(0.2, 0.19, 0.11), 0.55 * film);
          // the gelcoat's sheen is still there, unevenly: chalked matte where the sun and the fenders have had it, a soft gloss
          // in the patches a hand has waxed or the dock never touches (orange peel breaks the highlight)
          let chalk = smoothstep(0.3, 0.75, vn3(lp * vec3f(0.9, 1.6, 0.9) + vec3f(own * 23.0)));
          rough = mix(rough, mix(0.26, 0.66, chalk) + 0.05 * vn3(lp * 40.0), wear); spK = mix(spK, mix(0.85, 0.4, chalk), wear);
          alb *= 1.0 - 0.07 * wear * (1.0 - chalk);
        }
      }
      // the waterline: a wet darker band, a faint yellow-brown scum line just over it (the lake's film)
      let wl = 1.0 - smoothstep(0.0, 0.06 + aaY, lp.y);
      let scum = (1.0 - smoothstep(0.035 - aaY, 0.035 + aaY, abs(lp.y - 0.05))) * (0.6 + 0.4 * vn3(lp * vec3f(3.0, 1.0, 3.0)));
      alb = mix(alb, alb * vec3f(0.66, 0.6, 0.48), 0.35 * scum);
      alb = alb * (1.0 - 0.25 * wl); rough = mix(rough, 0.15, wl);
    }
    case ${SLOT.deck}u: {   // moulded non-skid, faded under a few pixels into roughness
      let g = abs(fract(vec2f(lp.x + lp.z, lp.x - lp.z) * 28.0) - 0.5); let fw = max(fwidth(lp.x * 28.0), 1e-3);
      let dia = (1.0 - smoothstep(0.0, 0.08 + fw, min(g.x, g.y))) * (1.0 - smoothstep(0.3, 0.6, fw));
      alb = vec3f(0.7, 0.69, 0.66) * (1.0 - 0.1 * dia); rough = 0.8; spK = 0.45;
      if (wear > 0.0) { alb = mix(alb, vec3f(0.5, 0.45, 0.35), wear * (0.3 + 0.35 * smoothstep(0.4, 0.75, vn3(lp * vec3f(2.2, 1.0, 1.4) + vec3f(own * 13.0))))) * pit; }   // a sand-tan non-skid, trodden darker where feet land
    }
    case ${SLOT.liner}u: { let well = smoothstep(0.0, 0.5, ${f(CRAFT_HULLS.power.sheer)} - lp.y); alb = vec3f(0.76, 0.75, 0.72) * (1.0 - 0.2 * well); rough = 0.5; spK = 0.6;
      if (wear > 0.0) {   // the well's liner: scuffed, footmarks and a tide of dirt on the sole, mould creeping up from the corners
        let dirt = smoothstep(0.35, 0.8, vn3(lp * vec3f(3.0, 1.5, 2.0) + vec3f(own * 19.0)));
        alb = mix(alb, vec3f(0.3, 0.29, 0.26), wear * (0.45 + 0.3 * well + 0.2 * dirt)) * pit; rough = 0.62 + 0.2 * dirt; spK = 0.4;
        // the sole and the seat bases' tops: marine carpet in the stripe's colour, sun-faded and matted (a runabout of her years)
        let rug = smoothstep(0.75, 0.95, n.y) * smoothstep(0.2, 0.45, well);
        let pile = mix(p1.rgb, vec3f(dot(p1.rgb, vec3f(0.33))), 0.55) * 0.55 + vec3f(0.035, 0.033, 0.03);
        alb = mix(alb, pile * (0.75 + 0.5 * vn3(lp * 60.0)) * (0.8 + 0.3 * dirt) * mix(1.0, pit, 0.6), rug); rough = mix(rough, 0.98, rug); spK = mix(spK, 0.08, rug); } }
    case ${SLOT.mat}u: { alb = vec3f(0.22, 0.15, 0.09) * (0.85 + 0.3 * ch3(floor(lp * 30.0))); rough = 0.9; spK = 0.2; }   // the swim platform's teak-look mat
    case ${SLOT.glass}u: { alb = vec3f(0.02, 0.025, 0.03); rough = 0.06; spK = 1.1;
      if (wear > 0.0) { let haze = smoothstep(0.3, 0.8, vn3(lp * vec3f(4.0, 3.0, 4.0) + vec3f(own * 7.0))); alb = mix(alb, vec3f(0.16, 0.17, 0.17), wear * (0.35 + 0.4 * haze)); rough = 0.1 + 0.3 * wear * haze; spK = 0.9; } }   // an acrylic screen crazed and water-spotted
    case ${SLOT.seat}u: { alb = vec3f(0.8, 0.76, 0.67); rough = 0.6; spK = 0.5;   // cream vinyl
      if (wear > 0.0) {   // marine vinyl after its summers: yellowed cream (some re-covered in a grey), pleats sewn across each cushion with
                          // dirt in the stitching, the tops bleached, a satin sheen left on the bolsters
        var tone = mix(vec3f(0.52, 0.47, 0.37), vec3f(0.4, 0.38, 0.33), step(0.6, own));
        let acc = smoothstep(0.1, 0.12, abs(fract(lp.x * 1.72 + 0.5) - 0.5)) ;   // the cushions' middle panels in the stripe's colour, faded
        tone = mix(mix(p1.rgb, vec3f(dot(p1.rgb, vec3f(0.33))), 0.4) * 0.8 + vec3f(0.05), tone, mix(1.0, acc, step(0.35, own)));
        let fw = max(fwidth(lp.z) * 9.0, 1e-3); let pleat = (1.0 - smoothstep(0.03, 0.07 + fw, abs(fract(lp.z * 9.0) - 0.5))) * (1.0 - smoothstep(0.25, 0.6, fw));
        alb = mix(alb, tone, min(1.0, wear * 0.9)) * (0.9 + 0.12 * vn3(lp * 5.0)) * (1.0 - 0.3 * pleat) * mix(1.0, pit, 0.8);
        rough = 0.5 + 0.2 * vn3(lp * 3.0 + vec3f(own)); spK = 0.5; } }
    case ${SLOT.seatDark}u: { alb = vec3f(0.03, 0.03, 0.035); rough = 0.5; spK = 0.6; }
    case ${SLOT.dark}u, ${SLOT.stay}u: { alb = vec3f(0.035, 0.036, 0.04); rough = 0.4; spK = 0.8;
      if (wear > 0.0) {   // sun-greyed black; her outboard's cowl charcoal, a maker's grey or an old off-white, never a gloss black or a pale box
        alb = vec3f(0.06, 0.06, 0.062); rough = 0.6; spK = 0.45;
        alb *= pit;
        if (lp.z > p3.y + 0.004) {   // the cowl: a moulded hood in satin paint, a pale decal band round it under the crown, the air intake's dark louvres
                                     // aft, the split line; the leg and the bracket a flat dark grey
          let hy = lp.y - p3.z; let base = select(select(vec3f(0.022, 0.023, 0.026), vec3f(0.05, 0.053, 0.06), own > 0.6), vec3f(0.17, 0.17, 0.16), own > 0.93);   // black, a charcoal, rarely an old off-white
          let hood = smoothstep(0.3, 0.34, hy);
          let band = smoothstep(0.6 - aaY, 0.6 + aaY, hy) * (1.0 - smoothstep(0.66 - aaY, 0.66 + aaY, hy)) * step(0.3, fract(own * 3.0));
          let split = 1.0 - smoothstep(0.0, 0.012 + aaY, abs(hy - 0.4));
          alb = base * (0.9 + 0.15 * vn3(lp * 6.0)) * (1.0 - 0.5 * split);
          alb = mix(alb, mix(vec3f(0.42, 0.43, 0.44), vec3f(0.3, 0.07, 0.05), step(0.7, fract(own * 5.3))), band * hood * 0.8);
          rough = mix(0.6, 0.42 + 0.15 * vn3(lp * 9.0), hood); spK = mix(0.4, 0.55, hood);
        }
      } }
    case ${SLOT.metal}u: { alb = vec3f(0.75, 0.76, 0.78); rough = 0.22; metal = 0.9;
      if (wear > 0.0) {   // bright work gone dull and spotted; her outboard's mid section and bracket painted, not chromed
        rough = 0.3 + 0.25 * vn3(lp * 30.0); alb *= 0.8;
        if (lp.z > p3.y + 0.004) { alb = vec3f(0.07, 0.072, 0.078) * (0.9 + 0.2 * vn3(lp * 8.0)); metal = 0.0; rough = 0.5; spK = 0.5; }
      } }
    case ${SLOT.spar}u: { alb = vec3f(0.72, 0.73, 0.74); rough = 0.35; metal = 0.7; spK = 0.9; }   // anodised aluminium
    case ${SLOT.canvas}u: {   // acrylic canvas (the instance's cover colour): matte, a weave faded to its mean, the folds a little darker
      let wv = abs(fract(vec2f(lp.x, lp.z) * 60.0) - 0.5); let fw = max(fwidth(lp.x * 60.0), 1e-3);
      alb = p2.rgb * (0.9 + 0.12 * vn3(lp * 6.0)) * (1.0 - 0.06 * (1.0 - smoothstep(0.3, 0.6, fw)) * step(min(wv.x, wv.y), 0.12)); rough = 0.9; spK = 0.15;
      if (wear > 0.0) {   // a cover bleached on top, water-stained in its hollows; sewn in panels (a seam down the ridge, one across every
                          // 1.3 m, each a doubled lap with its stitch shadow), a webbing hem with a snap every 0.3 m, a dark ring of dried
                          // puddle and needles in each belly
        let lum = dot(alb, vec3f(0.2126, 0.7152, 0.0722)); let up = smoothstep(0.35, 0.8, normalize(v.n).y);
        alb = mix(alb, vec3f(lum * 1.25 + 0.03) * vec3f(1.0, 0.98, 0.92), wear * (0.3 + 0.3 * up)) * (1.0 - 0.25 * wear * smoothstep(0.55, 0.85, vn3(lp * vec3f(1.5, 3.0, 1.5) + vec3f(own * 3.0))));
        if (u32(p0.w) == ${MOORED_KINDS.indexOf('covered')}u) {
          let fz = max(fwidth(lp.z), 1e-4); let fx = max(fwidth(lp.x), 1e-4);
          let seamZ = 1.0 - smoothstep(0.012, 0.02 + fz, abs(fract(lp.z / 1.3 + own) - 0.5) * 1.3);
          let seamX = (1.0 - smoothstep(0.012, 0.02 + fx, abs(lp.x))) * up;
          alb *= 1.0 - 0.3 * max(seamZ, seamX) * (1.0 - smoothstep(0.02, 0.08, max(fz, fx)));
          let hb = ${f(CRAFT_HULLS.power.B / 2)}; let cx = clamp(abs(lp.x) / hb, 0.0, 1.0);
          let belly = smoothstep(0.5, 1.0, 0.55 + 0.45 * sin(lp.z * (2.3 + own) + own * 6.283)) * cx * (1.0 - cx) * 4.0 * up;
          let ring = smoothstep(0.35, 0.6, belly) * (1.0 - smoothstep(0.75, 0.95, belly));
          alb = mix(alb, alb * vec3f(0.62, 0.58, 0.5), wear * (0.5 * ring + 0.3 * smoothstep(0.8, 1.0, belly) * smoothstep(0.4, 0.7, vn3(lp * 14.0))));
          let hem = 1.0 - up; let snap = (1.0 - smoothstep(0.012, 0.02 + fz, length(vec2f((fract(lp.z / 0.3) - 0.5) * 0.3, 0.0)))) * hem * (1.0 - smoothstep(0.01, 0.04, fz));
          alb = mix(alb * (1.0 - 0.18 * hem), vec3f(0.5, 0.5, 0.48), snap * 0.8);
        }
      }
    }
    case ${SLOT.ball}u: {   // the mooring ball: white, its blue band over the water
      let b = smoothstep(0.1 - aaY, 0.1 + aaY, lp.y) * (1.0 - smoothstep(0.25 - aaY, 0.25 + aaY, lp.y));
      alb = mix(vec3f(0.8, 0.8, 0.78), vec3f(0.012, 0.075, 0.33), b); rough = 0.35; spK = 0.7;
      alb = mix(alb, vec3f(0.24, 0.24, 0.15), 0.5 * (1.0 - smoothstep(0.0, 0.07, lp.y)));
    }
    default: {}
  }
  return shadeC(v.world, n, alb, rough, metal, spK);
}
@fragment fn fs(v: CV) -> @location(0) vec4f { return finish(litM(v), v.pos.xy, v.world); }`;

export function createMooredCraft({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full', rows = [], ready = () => true }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const mesh = buildMooredMeshes(), fleet = createMooredFleet(rows), MAX = Math.max(1, rows.length + fleet.stats.buoy);
  const vb = device.createBuffer({ label: 'moored-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const inst = new Float32Array(REC * 4 * MAX);
  const ibuf = device.createBuffer({ label: 'moored-instance', size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'moored', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const mod = reg.shader('moored', MOORED_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  reg.add('moored-solid', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const drawM = tier === 'full' ? MOORED_DRAW.full : MOORED_DRAW.lite;
  const stats = { rows: rows.length, boats: fleet.stats.boats, balls: fleet.stats.balls, near: 0, shown: 0, culled: 0, calls: 0, triangles: 0, groups: {}, tier, updateUs: 0 };
  const cols = rows.map((r) => ({ hull: lin(PALETTE.hull[r.hull] ?? PALETTE.hull[0]), stripe: lin(PALETTE.stripe[r.stripe] ?? PALETTE.stripe[0]), cover: lin(PALETTE.cover[r.cover] ?? PALETTE.cover[0]) }));
  const wears = rows.map(wearAt);
  const lods = new Uint8Array(rows.length);   // 0 near, 1 far (last frame's, for the hysteresis)
  const planes = new Float64Array(24), idx = [], pose = {}, off = {}, rowsTmp = new Float32Array(12), flatAt = () => 0;
  const buckets = MOORED_KINDS.flatMap((k) => ['near', 'far'].map((l) => ({ key: `${k}-${l}`, list: [] })));
  const bucketOf = (kind, lod) => buckets[MOORED_KINDS.indexOf(kind) * 2 + (lod === 'near' ? 0 : 1)];
  const groups = [];
  let built = false;
  const now = () => (globalThis.performance?.now?.() ?? 0);
  // a sphere (x, y, z, r) wholly outside one of the view's side planes (Gribb-Hartmann rows, as render/navAids.js)
  const outside = (x, y, z, r) => { for (let k = 0; k < 16; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r * Math.hypot(planes[k], planes[k + 1], planes[k + 2])) return true; return false; };
  function put(n, kind, i, p, scale) {
    poseRows({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll }, rowsTmp, 0, scale);
    const o = n * REC * 4, c = cols[i], D = DIMS[kind];
    inst.set(rowsTmp, o);
    inst[o + 12] = c.hull[0]; inst[o + 13] = c.hull[1]; inst[o + 14] = c.hull[2]; inst[o + 15] = MOORED_KINDS.indexOf(kind) + rows[i].phase;
    inst[o + 16] = c.stripe[0]; inst[o + 17] = c.stripe[1]; inst[o + 18] = c.stripe[2]; inst[o + 19] = D.stripe[0];
    inst[o + 20] = c.cover[0]; inst[o + 21] = c.cover[1]; inst[o + 22] = c.cover[2]; inst[o + 23] = D.stripe[1];
    const ob = OUTBOARD[kind]; inst[o + 24] = wears[i]; inst[o + 25] = ob ? ob[0] : 1e6; inst[o + 26] = ob ? ob[1] : 0; inst[o + 27] = WELL_TOP[kind] ?? 0;
  }
  function update({ eye, viewProj = null, t = 0, dt = 0, windFromDeg = () => 225, waterAt = flatAt, on = true, bodies = null } = {}) {
    const t0 = now();
    groups.length = 0; stats.groups = {}; stats.shown = 0; stats.culled = 0;
    if (!on || !rows.length || !eye) { stats.near = 0; return; }
    const culling = !!viewProj; if (culling) frustumPlanes(viewProj, planes);
    fleet.near(eye, drawM, idx); stats.near = idx.length;
    fleet.step(dt, t, windFromDeg, idx);
    for (const b of buckets) b.list.length = 0;
    for (const i of idx) {
      const r = rows[i], d = Math.hypot(r.x - eye[0], r.z - eye[2]);
      if (d > drawM) continue;
      const lim = LOD_M * (lods[i] === 0 ? 1 + MOORED_DRAW.hyst : 1 - MOORED_DRAW.hyst), lod = d < lim ? 0 : 1; lods[i] = lod;
      const D = KIND_DIMS[r.kind], rad = r.kind === 'sloop' ? RIG.top * r.scale * 0.6 + D.L * r.scale / 2 : D.L * r.scale / 2 + 3;
      if (culling && outside(r.x, 1, r.z, rad + (r.heading == null ? D.L * r.scale + 3 : 0))) { stats.culled++; continue; }
      bucketOf(r.kind, lod ? 'far' : 'near').list.push(i);
      if (r.heading == null && r.kind !== 'ball') bucketOf('ball', lod ? 'far' : 'near').list.push(-1 - i);   // her ball ahead of her bow
    }
    let n = 0;
    for (const b of buckets) {
      if (!b.list.length) continue;
      const first = n, kind = b.key.slice(0, b.key.lastIndexOf('-'));
      for (const e of b.list) {
        if (n >= MAX) break;
        const i = e < 0 ? -1 - e : e, r = rows[i], d = Math.hypot(r.x - eye[0], r.z - eye[2]), ride = d < MOORED_DRAW.rideM;
        if (e < 0) {   // a buoy boat's ball: on the water at its own spot
          const y = ride ? waterAt(r.x, r.z) : 0;
          pose.x = r.x; pose.y = Number.isFinite(y) ? y : 0; pose.z = r.z; pose.yaw = r.phase * 6.283; pose.pitch = 0; pose.roll = 0;
          put(n++, 'ball', i, pose, 1); continue;
        }
        fleet.pose(i, ride ? waterAt : flatAt, pose);
        if (bodies?.active) { const o = bodies.offset(i, off); pose.x += o.ox; pose.z += o.oz; pose.yaw -= o.yaw; pose.roll += o.roll; }   // a bump's give on her lines (v2/sim/mooredBodies.js)
        if (!Number.isFinite(pose.y)) { pose.y = 0; pose.pitch = 0; pose.roll = 0; }
        put(n++, kind, i, pose, kind === 'ball' ? 1 : r.scale);
      }
      if (n > first) { groups.push({ run: mesh.runs[b.key], first, count: n - first }); stats.groups[b.key] = n - first; }
    }
    if (n) device.queue.writeBuffer(ibuf, 0, inst, 0, n * REC * 4);
    stats.shown = n; stats.updateUs = +((now() - t0) * 1000).toFixed(0);
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    if (!groups.length || !(built ||= !!ready())) return;   // its group's pipelines built (a deferred group: drawn once they are)
    pass.setPipeline(reg.get('moored-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (const g of groups) { pass.draw(g.run.count, g.count, g.run.first, g.first); c.calls++; c.triangles += g.run.count / 3 * g.count; stats.calls++; stats.triangles += g.run.count / 3 * g.count; }
  }
  return { update, draw, stats, mesh, fleet };
}
