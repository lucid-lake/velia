// The hang glider's pilot: the kayakers' own figure (the UBC figure baked in v2/assets/kayak, CC0) on its own twin of the kayaks' skin
// pipeline ('glider-pilot-skin': PILOT_SKIN_SWAPS; the buffers are render/kayaks.js share's), posed by render/figureRig.js in the WING frame (render/gliderMesh.js: x starboard, y up,
// z aft) and carried by the wing's own rows, so the pilot banks, pitches and flexes with it. In flight the pilot lies prone along the
// keel under the hang point, chest just over the basetube, the head held up to look ahead, both hands closed over the basetube a
// shoulder's width apart, the legs together inside the pod. For a landing the body swings upright about the hips by k × 80° (the pod's
// own turn in render/glider.js) and the legs come down out of the pod, the hands moving one at a time (the left first, the right
// 1.25 s later, as the T2 manual asks) from the basetube to the uprights at shoulder height. Dressed as a pilot: a
// dark slate flight suit over the arms and legs, charcoal trousers, dark approach shoes, the harness's chest straps a charcoal vest. The pod, the
// helmet and its visor are the wing's mesh: the helmet is carried by the figure's head (headRows), so it sits on the real head.
//   pilotTargets(k) → the figure's targets in the wing frame (k: 0 prone … 1 upright)   pure
//   waveTargets(targets, k, t) → targets with the right hand raised and waving (the crash's "unhurt")   pure
//   headRows(pal, o, joint, scale, out) → out: the helmet's frame in the wing frame (three rows of a 3 × 4: x the head's left, y its
//                                         up, z its face, origin the head joint), from the head slot's palette rows   pure
//   proneHead(k, out)                     the same frame without the figure (its asset still streaming): the prone head turned by k
//   eyeInHead(rows, head, eye)            true when the eye is in the figure's own head (the sailplane's pilot view): its head and neck not drawn
//   const R = createGliderPilotRender({ device, reg, sky, shadow, kayakRender, frameBGL, frameStruct, hdrTarget, msaa, depthFormat })
//   R.update(rows, k, { eye, focal, sunShare, targets }) → the helmet's rows (12 floats; the figure drawn) or null (not drawn: draw the
//                                         pilot proxy); targets: the pose (the paraglider's seated pilot, render/paraMesh.js seatedTargets),
//                                         else pilotTargets(k); sunShare: the paraglider's, the sun the seated pilot sees through the canopy
//                                         (render/glider.js pilotSunShare), else null: the hang glider's pilot light (render/pilotLight.js)
//                                         cap: a twill cap on the bare head (the sailplane's pilot), else none (a helmet's head)
//   R.draw(pass, c)   R.stats
import { SLOTS, IREC, KIT, SKIN_WGSL } from './kayaks.js';
import { PILOT_LIGHT_WGSL } from './pilotLight.js';
import { CLASSES } from './kayak/asset.js';
import { createFigureRig } from './figureRig.js';
import { PILOT, HANG, GRIP } from './gliderMesh.js';
import { COCKPIT_SUN_WGSL } from './sailplaneMesh.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';

// the look: one fixed seed (the same pilot every flight); no red or green (they mean port and starboard here)
export const PILOT_LOOK = Object.freeze({ seed: 9301, o: Object.freeze({ sex: 'male', pfd: '#2B2E33' }),
  kit: Object.freeze({ top: '#2E3A4C', shorts: '#2B2D31', shoes: '#3A3530' }),
  cap: Object.freeze([0.20, 0.18, 0.14, 1]), cut: Object.freeze({ shirtHem: 1.02, cuff: 0.74, hem: 0.1, knee: 0.548, elbow: 0.463 }) });
export const PILOT_DRAW = Object.freeze({ detailPx: 140 });
// the figure's own twin of the kayaks' skin pipeline ('glider-pilot-skin'): the skin's text with these lines swapped. Its sun is the
// terrain's shadow and the pilot's light (render/pilotLight.js: the sail's shade, the body's capsules, the wing's cover of the sky,
// the ground below) in the wing's frame, the instance's rows (the blade colour's spare alpha carries the landing's upright share, or the paraglider's sun share negated);
// no buoyancy aid on the hang glider's pilot (the pod holds the torso; the aid's shoulders showed over the arms: the paraglider's
// seated pilot keeps it, the harness's chest); a charcoal balaclava over the head under a helmet (the sailplane's capped pilot bare-headed)
// and the neck where the helmet's opening shows them: in the bind frame (m) above y, the line rising rise metres a metre out from x0 off
// the spine, so it takes the neck and the head and stops short of the shoulders and the upper arms (they reach 1.54 m in the bind pose)
export const BALACLAVA = Object.freeze({ y: 1.49, x0: 0.09, rise: 4.0 });
// the shader's rule (capped: the sailplane's pilot, bare-headed)
export const underBalaclava = (bp, capped = false) => !capped && bp[1] > BALACLAVA.y + BALACLAVA.rise * Math.max(Math.abs(bp[0]) - BALACLAVA.x0, 0);
// the eye in the pilot's own head (the pilot's view, and a glance round from it): the head and the neck under the balaclava's line are
// not drawn (the record's spare float: the water cut's height, unused with no cut), so the eye never looks out through the face or
// the cap; eyeInHead(rows, head, eye) → true when the eye is within r of the head joint (rows: the wing's, head: headRows' frame)
export const EYE_IN_HEAD = Object.freeze({ r: 0.3 });
const HEAD_CUT_WGSL = `v.bp.y > ${BALACLAVA.y.toFixed(3)} + ${BALACLAVA.rise.toFixed(3)} * max(abs(v.bp.x) - ${BALACLAVA.x0.toFixed(3)}, 0.0)`;
export function eyeInHead(rows, head, eye) {
  const hx = head[3], hy = head[7], hz = head[11];
  const w = [0, 1, 2].map((r) => rows[r * 4] * hx + rows[r * 4 + 1] * hy + rows[r * 4 + 2] * hz + rows[r * 4 + 3]);
  return Math.hypot(eye[0] - w[0], eye[1] - w[1], eye[2] - w[2]) < EYE_IN_HEAD.r;
}
// prone in the pod (the upright share under k), the legs below the bind frame's height y (m: the calves and the feet) are not drawn:
// the pod hides them, and where its fairing narrows past the knees the loose trousers' cloth and the shoes stood out through it
export const IN_POD = Object.freeze({ k: 0.02, y: 0.75 });
export const hiddenInPod = (bp, w) => w >= 0 && w < IN_POD.k && bp[1] < IN_POD.y;   // w: the instance's spare alpha (the shader's rule)
// the gloves every pilot wears (bind frame, m: the arms out along x at the shoulders' height, over y): from over inside the sleeve's cuff
// (a gauntlet over it) out to the fingertips, its cuff band band wide (the wrist's hook-and-loop strap, a black a shade apart from the dark
// synthetic leather, linear: never pale, where the cockpit's warm bounce read as bare skin); the leather's finish: a soft gloss
// (rough), no velvet rim (sheen, fabric: a cloth's grazing sheen ringed the hands in the sky's pale blue); the leather a worn dark brown,
// so its creases read; the hand's build in it (m past the sleeve's cuff, along the arm): the knuckles' ridge (knuckle: its place, half
// width and height), the creases over the knuckles (crease: their pitch and depth), the gauntlet's seam (seam: its place and width);
// underGlove(bp, cuff) is the shader's rule
export const GLOVE = Object.freeze({ y: 1.25, over: 0.08, band: 0.035, palm: Object.freeze([0.045, 0.031, 0.021]), cuff: Object.freeze([0.018, 0.018, 0.02]),
  rough: 0.5, sheen: 0.06, fabric: 0.15, knuckle: Object.freeze([0.09, 0.01, 0.003]), crease: Object.freeze([0.008, 0.0004]), seam: Object.freeze([0.012, 0.0012]) });
export const underGlove = (bp, cuff) => bp[1] > GLOVE.y && Math.abs(bp[0]) > cuff - GLOVE.over;
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
// the sailplane's pilot (the cap's flag: the instance's cap alpha): the seat's four-point harness over the suit (bind frame, m: each
// shoulder strap webM wide at strapX out, from the lap belt at lapY up over the shoulders at topY; the lap belt across to lapX; the
// round buckle's radius; the webbing's and the buckle's colours, linear), the sunglasses' lenses (linear, their roughness) and the white
// cockpit's warm bounce from below on the pilot (its share k of the sun, its colour)
export const SEAT_HARNESS = Object.freeze({ webM: 0.042, strapX: 0.095, topY: 1.565, lapY: 0.98, lapX: 0.19, buckleR: 0.034,
  web: Object.freeze([0.105, 0.11, 0.12]), metal: Object.freeze([0.42, 0.42, 0.43]), edge: 0.004 });
// every glider pilot's boots (bind frame, m: the boot's top over the sole, the sole's height; linear colours)
const BOOT = Object.freeze({ top: 0.14, sole: 0.025, leather: Object.freeze([0.026, 0.022, 0.019]), rubber: Object.freeze([0.025, 0.025, 0.027]),
  midsole: Object.freeze([0.3, 0.29, 0.27]) });
export const underBoot = (bp) => bp[1] < BOOT.top;   // the shader's rule
// the sailplane pilot's sunglasses on the face (bind frame, m): each lens a rounded rectangle about c (x out, y up) of half sizes half and
// corner r, in front of the face (z over front), a frame rim wide round it, the bridge across between them at bridgeY, the temples
// along the head's sides (|x| over templeX, y within templeW of bridgeY, back to templeZ); the sport lens wrapping round each side of
// the face (|x| over wrapX, z from wrapZ to front: its height half.y tapering to taper of it at the back), so the glasses read from
// the side, where a wingtip camera sees the pilot; the lenses' and the frame's colours (linear) and the lenses' roughness
export const SUNGLASSES = Object.freeze({ lens: Object.freeze([0.012, 0.013, 0.016]), rough: 0.08, frame: Object.freeze([0.016, 0.016, 0.017]),
  c: Object.freeze([0.034, 1.699]), half: Object.freeze([0.024, 0.018]), r: 0.009, rim: 0.003, front: 0.035, bridgeY: 1.706, templeX: 0.058, templeW: 0.0045, templeZ: -0.03,
  wrapX: 0.048, wrapZ: 0.004, taper: 0.6 });
// the shader's rule: { lens, frame } at a bind-frame point (1 on it, 0 off; no soft edge here)
export function onSunglasses(bp) {
  const G = SUNGLASSES, ax = Math.abs(bp[0]);
  const qx = Math.abs(ax - G.c[0]) - G.half[0] + G.r, qy = Math.abs(bp[1] - G.c[1]) - G.half[1] + G.r;
  const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - G.r;
  const front = bp[2] > G.front;
  const wrap = ax > G.wrapX && bp[2] > G.wrapZ && bp[2] <= G.front;
  const wd = Math.abs(bp[1] - G.c[1]) - G.half[1] * (G.taper + (1 - G.taper) * Math.min(Math.max((bp[2] - G.wrapZ) / (G.front - G.wrapZ), 0), 1));
  const lens = (front && d < 0) || (wrap && wd < 0);
  const temple = ax > G.templeX && Math.abs(bp[1] - G.bridgeY) < G.templeW && bp[2] > G.templeZ && bp[2] < G.front + 0.04;
  const frame = !lens && ((front && d < G.rim) || (wrap && wd < G.rim) || (front && ax < G.c[0] - G.half[0] + 0.002 && Math.abs(bp[1] - G.bridgeY) < G.templeW) || temple);
  return { lens, frame };
}
// the sailplane pilot's shirt: a collared flight shirt over the torso and the shoulders to the neck's base (bind frame: under y at the
// neck, the line rising rise metres a metre out past x0 over the shoulders; the arms' sleeves are the kit's), its collar a band collarM
// deep under that line, a shade apart, standing up round the neck's sides to the jaw's angle and up the nape (the line backM higher behind
// the neck, from z back[0] to back[1]), open at the throat (frontM lower ahead of the neck's middle, from z front[0] to front[1], under
// the chin); the face's skin mottle (its share) under the cap. The reclined pilot's head is held level over a chest laid back, so the
// neck's sides and nape face a side camera: a collar at the neck's base left a bare band from the jaw to the shoulder (a tank top)
export const SHIRT = Object.freeze({ y: 1.595, x0: 0.035, rise: 0.8, backM: 0.06, back: Object.freeze([-0.08, -0.015]), frontM: 0.03, front: Object.freeze([0.0, 0.03]),
  collarM: 0.03, mottle: 0.14 });
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const shirtLine = (bp) => SHIRT.y + SHIRT.rise * Math.max(Math.abs(bp[0]) - SHIRT.x0, 0) + SHIRT.backM * (1 - sm(SHIRT.back[0], SHIRT.back[1], bp[2]))
  - SHIRT.frontM * sm(SHIRT.front[0], SHIRT.front[1], bp[2]);
export const inShirt = (bp) => bp[1] < shirtLine(bp);   // the shader's rule (on the capped pilot's bare skin)
// the cap's six gores meeting at its button (bind frame: the crown's axis at x 0, z axisZ; its seams over brimY's height) and the
// brim's rows of stitching (pitch m apart, ahead of brimZ under crownY); the brim's shade on the face (brimM: its reach ahead of the brow,
// brimShade: the sun it takes; brimSky: the sky it hides from the face under it, down to skyM under the crown's line, ahead of skyZ)
export const CAP = Object.freeze({ axisZ: 0.0, gores: 6, seamM: 0.0018, crownY: 1.70, brimZ: 0.11, pitch: 0.008, brimM: 0.065, brimShade: 0.85,
  brimSky: 0.5, skyM: 0.09, skyZ: 0.02 });
// the capped pilot's head (bind frame, m): each ear on the head's side (its centre at y, z, out past the skull's side x; half sizes:
// up and along; tilt: its top leaning aft, rad) drawn into the shading normal as a rim, a bowl and a lobe (rim, bowl: their heights)
// with the crease behind it dark; the jaw's and the lip's stubble (y over the chin to under the nose, ahead of front: its shade);
// the throat under the jaw in the head's own shade (y under jaw, its darkness); the hair a dark brown, its strands' streaks; the sun's
// flush over the nose and the cheekbones (bind frame centres, radius r, the warm tint at their middle: a face of one flat tone read
// as a figurine's)
export const HEAD = Object.freeze({ flush: Object.freeze({ nose: Object.freeze([0, 1.655, 0.105]), cheek: Object.freeze([0.045, 1.645, 0.075]), r: 0.03,
  warm: Object.freeze([1.12, 0.92, 0.88]) }), ear: Object.freeze({ x: 0.066, y: 1.668, z: -0.014, half: Object.freeze([0.031, 0.017]), tilt: 0.25, rim: 0.0025, bowl: 0.003 }),
  stubble: Object.freeze({ y: Object.freeze([1.585, 1.648]), front: 0.035, shade: Object.freeze([0.80, 0.79, 0.82]) }), jaw: Object.freeze({ y: 1.61, dark: 0.35 }),
  hair: Object.freeze([0.030, 0.021, 0.015]) });
// the shader's rule for the ear: its signed distance in its own ellipse (under 1 on the ear), at a bind-frame point
const HEAD_FLUSH = HEAD.flush;
// the flush's share at a bind-frame point (the shader's rule)
export const flushAt = (bp) => { const F = HEAD.flush, g = (c, p) => Math.exp(-((Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) / F.r) ** 2));
  return Math.max(g(F.nose, bp), g(F.cheek, [Math.abs(bp[0]), bp[1], bp[2]])); };
export function earAt(bp) {
  const E = HEAD.ear, dy = bp[1] - E.y, dz = bp[2] - E.z, c = Math.cos(E.tilt), s = Math.sin(E.tilt);
  const u = (dy * c - dz * s) / E.half[0], w = (dy * s + dz * c) / E.half[1];
  return Math.abs(bp[0]) > E.x ? Math.hypot(u, w) : Infinity;
}
// the shader's rule for the seat's harness on the sailplane's pilot: { web, buckle } at a bind-frame point
export function onSeatHarness(bp) {
  const H = SEAT_HARNESS, ax = Math.abs(bp[0]), half = H.webM / 2;
  const strap = Math.abs(ax - H.strapX) < half && bp[1] >= H.lapY && bp[1] <= H.topY, lap = Math.abs(bp[1] - H.lapY) < half && ax <= H.lapX;
  const buckle = Math.hypot(bp[0], bp[1] - H.lapY) < H.buckleR;
  return { web: (strap || lap) && !buckle, buckle };
}
// the seated pilot's mirror of the sky: none where the reflection looks down under SEAT_ENV[0] of the airframe's up, all of it over SEAT_ENV[1]
export const SEAT_ENV = Object.freeze([-0.05, 0.35]);
export const COCKPIT_BOUNCE = Object.freeze({ k: 0.22, warm: Object.freeze([1.0, 0.86, 0.7]) });
// the flight suit's folds (m: the sleeves' drape, the elbow's creases, the wind's ripples along the arm; pull: the sailplane pilot's
// shirt creased by the harness's shoulder straps, their depth, their rate across and their slant down the chest, rad/m; shade: the valleys' and the
// ridges' share of the cloth's colour), deeper than a paddler's shirt; the trousers' creases over a bent knee bunched unevenly (knee:
// their rate along the leg, rad/m, the noise that bends them, rad, and how far each one's depth runs apart, 0 … 1: never a stack of
// even rings); the cloth's weave gone once a pixel covers weave[0] m (fully by weave[1]), before its mottle stipples a close thigh
export const SUIT = Object.freeze({ drape: 0.007, crease: 0.0045, ripple: 0.0028, pull: Object.freeze([0.0035, 70, 40]), shade: 0.16, knee: Object.freeze([110, 16, 0.8]), weave: Object.freeze([0.0004, 0.0012]) });
export const PILOT_SKIN_SWAPS = Object.freeze([
  ['  sunVis = 1.0;   // every paddler sees the whole sun (the hang glider\'s pilot\'s twin swaps this line: render/gliderPilot.js)',
    `  if (INS[I + 3u].w > 0.5 && ${HEAD_CUT_WGSL}) { discard; }
  if (INS[I + 12u].w >= 0.0 && INS[I + 12u].w < ${IN_POD.k.toFixed(3)} && v.bp.y < ${IN_POD.y.toFixed(3)}) { discard; }
  sunVis = shadowAt(v.world, max(dot(nF, normalize(F.sun.xyz)), 0.0));
  { let c0 = vec3f(INS[I].x, INS[I + 1u].x, INS[I + 2u].x); let c1 = vec3f(INS[I].y, INS[I + 1u].y, INS[I + 2u].y); let c2 = vec3f(INS[I].z, INS[I + 1u].z, INS[I + 2u].z);
    let s = normalize(F.sun.xyz); let w = INS[I + 12u].w; pilotLight(v.lp, vec3f(dot(c0, nF), dot(c1, nF), dot(c2, nF)), vec3f(dot(c0, s), dot(c1, s), dot(c2, s)), clamp(w, 0.0, 1.0), select(-1.0, -w, w < 0.0));
    // the sailplane's pilot: the white cockpit's warm bounce from below, then the sills' shade on the sun (render/sailplaneMesh.js cockpitSun)
    if (INS[I + 11u].w > 0.5) { skyAdd += sunPerp() * ${v3(COCKPIT_BOUNCE.warm)} * ${COCKPIT_BOUNCE.k.toFixed(3)} * (0.5 - 0.5 * dot(c1, nF)); sunVis *= cockpitSun(v.lp, vec3f(dot(c0, s), dot(c1, s), dot(c2, s))); seatUp = c1;
      // the cap's brim shades the face under it from a high sun (CAP.brimM: its reach ahead of the brow)
      let e = clamp(dot(s, c1), 0.0, 0.999); let under = ${CAP.crownY.toFixed(4)} - v.bp.y;
      let brim = step(0.0, under) * step(0.02, v.bp.z) * (1.0 - smoothstep(0.7, 1.3, under / max(${CAP.brimM.toFixed(4)} * e / sqrt(1.0 - e * e), 1e-3)));
      sunVis *= 1.0 - ${CAP.brimShade.toFixed(3)} * brim;
      // and the sky over the brow: the face under the brim in its shade, the eyes and the brow darkest, the chin in the open
      skyMul *= 1.0 - ${CAP.brimSky.toFixed(3)} * step(0.0, under) * (1.0 - smoothstep(0.0, ${CAP.skyM.toFixed(4)}, under)) * smoothstep(${(CAP.skyZ - 0.02).toFixed(4)}, ${CAP.skyZ.toFixed(4)}, v.bp.z); } }`],
  // the seated pilot's gloss mirrors the sky only where it looks up out of the cockpit (seatUp: the airframe's up; a downward look sees
  // the tub, not the sky: the sky's pale blue had ringed the gloves and the sleeves)
  ['  let env = skyMirror(R) * fres * (1.0 - 0.8 * rough) * (1.0 - 0.92 * fabric) * (1.0 - 0.5 * skin);',
    `  let env = skyMirror(R) * fres * (1.0 - 0.8 * rough) * (1.0 - 0.92 * fabric) * (1.0 - 0.5 * skin) * select(1.0, smoothstep(${SEAT_ENV[0].toFixed(3)}, ${SEAT_ENV[1].toFixed(3)}, dot(reflect(-V, n), seatUp)), dot(seatUp, seatUp) > 0.5);`],
  ['      alb = b; rough = mix(mix(0.55, 0.9, clothK), 0.85, tights); fabric = clothK; skinK = 1.0 - max(cloth, col.z); sheen = 0.55 * cloth;',
    `      alb = b; rough = mix(mix(0.55, 0.9, clothK), 0.85, tights); fabric = clothK; skinK = 1.0 - max(cloth, col.z); sheen = 0.55 * cloth;
      if (INS[I + 11u].w < 0.5 && v.bp.y > ${BALACLAVA.y.toFixed(3)} + ${BALACLAVA.rise.toFixed(3)} * max(abs(v.bp.x) - ${BALACLAVA.x0.toFixed(3)}, 0.0)) {
        alb = vec3f(0.05, 0.051, 0.056); rough = 0.9; fabric = 1.0; skinK = 0.0; sheen = 0.5;
      }
      if (v.bp.y > ${GLOVE.y.toFixed(3)} && abs(v.bp.x) > INS[I + 6u].w - ${GLOVE.over.toFixed(3)}) {
        let cuffBand = 1.0 - smoothstep(${GLOVE.band.toFixed(3)} - 0.003, ${GLOVE.band.toFixed(3)} + 0.003, abs(v.bp.x) - INS[I + 6u].w + ${GLOVE.over.toFixed(3)});
        alb = mix(${v3(GLOVE.palm)}, ${v3(GLOVE.cuff)}, cuffBand) * (0.92 + 0.16 * vnoise3(v.bp * 160.0) * (1.0 - smoothstep(0.0015, 0.005, length(fwidth(v.bp)))));
        rough = ${GLOVE.rough.toFixed(3)}; fabric = ${GLOVE.fabric.toFixed(3)}; skinK = 0.0; sheen = ${GLOVE.sheen.toFixed(3)};
      }
      // every pilot's boots: dark leather over the foot to the ankle, a rubber sole under a pale midsole line (BOOT)
      if (v.bp.y < ${BOOT.top.toFixed(3)}) {
        let bw = max(length(fwidth(v.bp)), 1e-4);
        let sole = 1.0 - smoothstep(${BOOT.sole.toFixed(3)} - bw, ${BOOT.sole.toFixed(3)} + bw, v.bp.y);
        let mid = (1.0 - smoothstep(0.006 - bw, 0.006 + bw, abs(v.bp.y - ${(BOOT.sole + 0.006).toFixed(3)})));
        alb = mix(mix(${v3(BOOT.leather)}, ${v3(BOOT.rubber)}, sole), ${v3(BOOT.midsole)}, mid * (1.0 - sole));
        rough = mix(0.55, 0.8, sole); fabric = 0.3; skinK = 0.0; sheen = 0.3;
      }
      if (INS[I + 11u].w > 0.5) {
        let hw = max(length(fwidth(v.bp)), 1e-4); let ax = abs(v.bp.x);
        // the shirt over the torso's skin to the neck's base (SHIRT), its collar a band over the line; the face's skin mottled (its
        // blood under the tan: a warmer, a paler patch a few centimetres across)
        let line = ${SHIRT.y.toFixed(4)} + ${SHIRT.rise.toFixed(4)} * max(ax - ${SHIRT.x0.toFixed(4)}, 0.0) + ${SHIRT.backM.toFixed(4)} * (1.0 - smoothstep(${SHIRT.back[0].toFixed(4)}, ${SHIRT.back[1].toFixed(4)}, v.bp.z))
          - ${SHIRT.frontM.toFixed(4)} * smoothstep(${SHIRT.front[0].toFixed(4)}, ${SHIRT.front[1].toFixed(4)}, v.bp.z);
        // its edge a pixel soft (a step stair-stepped across the shoulders); all of the cloth under it, the kit's own neckline too (its
        // vertex colours blend skin into cloth across whole triangles, a stair of pink over the collar)
        let shirt = 1.0 - smoothstep(-hw, hw, v.bp.y - line);
        let collar = (1.0 - smoothstep(${SHIRT.collarM.toFixed(4)} - hw, ${SHIRT.collarM.toFixed(4)} + hw, line - v.bp.y)) * shirt;
        alb = mix(alb * (1.0 + ${SHIRT.mottle.toFixed(3)} * (vnoise3(v.bp * 38.0) - 0.5)) * mix(vec3f(1.0), vec3f(1.06, 0.97, 0.95), vnoise3(v.bp * 11.0 + 4.1)), INS[I + 6u].rgb * (1.0 - 0.25 * collar), shirt);
        rough = mix(rough, 0.9, shirt); fabric = mix(fabric, 1.0, shirt); sheen = mix(sheen, 0.5, shirt); skinK = skinK * (1.0 - shirt);
        // the sunglasses (SUNGLASSES): the lenses' rounded rectangles over the eyes, the frame round them, the bridge and the temples
        let gq = vec2f(abs(ax - ${SUNGLASSES.c[0].toFixed(4)}) - ${SUNGLASSES.half[0].toFixed(4)} + ${SUNGLASSES.r.toFixed(4)}, abs(v.bp.y - ${SUNGLASSES.c[1].toFixed(4)}) - ${SUNGLASSES.half[1].toFixed(4)} + ${SUNGLASSES.r.toFixed(4)});
        let gd = length(max(gq, vec2f(0.0))) + min(max(gq.x, gq.y), 0.0) - ${SUNGLASSES.r.toFixed(4)};
        let gFront = step(${SUNGLASSES.front.toFixed(4)}, v.bp.z);
        let gWrap = step(${SUNGLASSES.wrapX.toFixed(4)}, ax) * step(${SUNGLASSES.wrapZ.toFixed(4)}, v.bp.z) * step(v.bp.z, ${SUNGLASSES.front.toFixed(4)});
        let gwd = abs(v.bp.y - ${SUNGLASSES.c[1].toFixed(4)}) - ${SUNGLASSES.half[1].toFixed(4)} * mix(${SUNGLASSES.taper.toFixed(3)}, 1.0, clamp((v.bp.z - ${SUNGLASSES.wrapZ.toFixed(4)}) / ${(SUNGLASSES.front - SUNGLASSES.wrapZ).toFixed(4)}, 0.0, 1.0));
        let lens = max((1.0 - smoothstep(-hw, hw, gd)) * gFront, (1.0 - smoothstep(-hw, hw, gwd)) * gWrap);
        let band = 1.0 - smoothstep(${SUNGLASSES.templeW.toFixed(4)} - hw, ${SUNGLASSES.templeW.toFixed(4)} + hw, abs(v.bp.y - ${SUNGLASSES.bridgeY.toFixed(4)}));
        let temple = band * step(${SUNGLASSES.templeX.toFixed(4)}, ax) * step(${SUNGLASSES.templeZ.toFixed(4)}, v.bp.z) * step(v.bp.z, ${(SUNGLASSES.front + 0.04).toFixed(4)});
        let gFrame = max(max(max((1.0 - smoothstep(${SUNGLASSES.rim.toFixed(4)} - hw, ${SUNGLASSES.rim.toFixed(4)} + hw, gd)) * gFront, (1.0 - smoothstep(${SUNGLASSES.rim.toFixed(4)} - hw, ${SUNGLASSES.rim.toFixed(4)} + hw, gwd)) * gWrap),
          band * gFront * step(ax, ${(SUNGLASSES.c[0] - SUNGLASSES.half[0] + 0.002).toFixed(4)})), temple) * (1.0 - lens);
        alb = mix(mix(alb, ${v3(SUNGLASSES.frame)}, gFrame), ${v3(SUNGLASSES.lens)}, lens);
        rough = mix(mix(rough, 0.45, gFrame), ${SUNGLASSES.rough.toFixed(3)}, lens); fabric = fabric * (1.0 - max(lens, gFrame)); sheen = mix(sheen, 0.2, max(lens, gFrame)); skinK = skinK * (1.0 - max(lens, gFrame));
        let strap = (1.0 - smoothstep(${(SEAT_HARNESS.webM / 2).toFixed(4)} - hw, ${(SEAT_HARNESS.webM / 2).toFixed(4)} + hw, abs(ax - ${SEAT_HARNESS.strapX.toFixed(4)})))
          * step(${SEAT_HARNESS.lapY.toFixed(4)}, v.bp.y) * step(v.bp.y, ${SEAT_HARNESS.topY.toFixed(4)});
        let lap = (1.0 - smoothstep(${(SEAT_HARNESS.webM / 2).toFixed(4)} - hw, ${(SEAT_HARNESS.webM / 2).toFixed(4)} + hw, abs(v.bp.y - ${SEAT_HARNESS.lapY.toFixed(4)})))
          * step(ax, ${SEAT_HARNESS.lapX.toFixed(4)});
        let buckle = 1.0 - smoothstep(${SEAT_HARNESS.buckleR.toFixed(4)} - hw, ${SEAT_HARNESS.buckleR.toFixed(4)} + hw, length(vec2f(v.bp.x, v.bp.y - ${SEAT_HARNESS.lapY.toFixed(4)})));
        let web = max(strap, lap) * (1.0 - buckle);
        // the webbing's edges rolled darker and stitched (its own thickness reads against the shirt)
        let wd = max(min(abs(ax - ${SEAT_HARNESS.strapX.toFixed(4)}) * step(${SEAT_HARNESS.lapY.toFixed(4)} + ${(SEAT_HARNESS.webM / 2).toFixed(4)}, v.bp.y), abs(v.bp.y - ${SEAT_HARNESS.lapY.toFixed(4)})), 0.0);
        let wEdge = smoothstep(${(SEAT_HARNESS.webM / 2 - SEAT_HARNESS.edge).toFixed(4)}, ${(SEAT_HARNESS.webM / 2).toFixed(4)}, wd);
        let wStitch = (1.0 - smoothstep(0.0, max(0.0008, hw), abs(wd - ${(SEAT_HARNESS.webM / 2 - 2 * SEAT_HARNESS.edge).toFixed(4)}))) * min(1.0, 0.0008 / hw);
        alb = mix(alb, ${v3(SEAT_HARNESS.web)} * (1.0 - 0.45 * wEdge) * (1.0 + 0.6 * wStitch), web); rough = mix(rough, 0.7, web); fabric = mix(fabric, 0.8, web); skinK = skinK * (1.0 - max(web, buckle));
        alb = mix(alb, ${v3(SEAT_HARNESS.metal)}, buckle); rough = mix(rough, 0.35, buckle); fabric = mix(fabric, 0.0, buckle); sheen = mix(sheen, 0.6, buckle);
      }`],
  // the capped pilot's head: the ears drawn into the shading normal over the skin and the hair (HEAD.ear: the helix's rim, the bowl, the
  // crease behind), the stubble on the jaw and the lip, the throat in the jaw's shade, the hair a dark brown with strands
  ['  var lit = shadeM(v.world, nS, alb, rough, metal, sheen, fabric, skinK);',
    `  // the gloves' build (GLOVE): the knuckles' ridge over the back of the hand, the leather's creases over it, the gauntlet's seam a
  // groove; each gone once a pixel covers it
  if (v.bp.y > ${GLOVE.y.toFixed(3)} && abs(v.bp.x) > INS[I + 6u].w - ${GLOVE.over.toFixed(3)}) {
    let gx = abs(v.bp.x) - INS[I + 6u].w; let gw = max(length(fwidth(v.bp)), 1e-4);
    let kn = exp(-pow((gx - ${GLOVE.knuckle[0].toFixed(4)}) / ${GLOVE.knuckle[1].toFixed(4)}, 2.0));
    let cr = sin(gx * ${(2 * Math.PI / GLOVE.crease[0]).toFixed(2)} + 6.0 * vnoise3(v.bp * 60.0)) * (0.3 + vnoise3(v.bp * vec3f(40.0, 90.0, 90.0))) * smoothstep(0.03, 0.06, gx) * (1.0 - smoothstep(0.11, 0.13, gx));
    let sm = 1.0 - smoothstep(${GLOVE.seam[1].toFixed(4)}, ${GLOVE.seam[1].toFixed(4)} + gw, abs(gx - ${GLOVE.seam[0].toFixed(4)}));
    let fine = 1.0 - smoothstep(0.0008, 0.003, gw);
    nS = bumpN(nS, v.rp, (${GLOVE.knuckle[2].toFixed(4)} * kn + ${GLOVE.crease[1].toFixed(4)} * cr - 0.0008 * sm) * fine);
    alb *= (1.0 - 0.35 * sm * fine) * (1.0 + 0.12 * kn * fine);   // the seam's groove darker, the knuckles' leather rubbed paler
  }
  if (INS[I + 11u].w > 0.5 && v.bp.y > 1.5) {
    let ax = abs(v.bp.x); let hw = max(length(fwidth(v.bp)), 1e-4);
    let dy = v.bp.y - ${HEAD.ear.y.toFixed(4)}; let dz = v.bp.z - (${HEAD.ear.z.toFixed(4)});
    let eu = (dy * ${Math.cos(HEAD.ear.tilt).toFixed(4)} - dz * ${Math.sin(HEAD.ear.tilt).toFixed(4)}) / ${HEAD.ear.half[0].toFixed(4)};
    let ew = (dy * ${Math.sin(HEAD.ear.tilt).toFixed(4)} + dz * ${Math.cos(HEAD.ear.tilt).toFixed(4)}) / ${HEAD.ear.half[1].toFixed(4)};
    let ed = length(vec2f(eu, ew)) + 0.25 * max(-eu, 0.0) * step(0.0, ew);   // the lobe's narrower front
    let side = smoothstep(${(HEAD.ear.x - 0.006).toFixed(4)}, ${HEAD.ear.x.toFixed(4)}, ax);
    let onEar = (1.0 - smoothstep(0.95, 1.0, ed)) * side;
    if (onEar > 0.0) {
      // the helix's rolled rim, the bowl inside it, deepest ahead of the middle; the crease behind and under the rim in shade
      let rimH = exp(-pow((ed - 0.75) / 0.25, 2.0)); let bowl = (1.0 - smoothstep(0.2, 0.75, length(vec2f(eu + 0.15, ew - 0.2))));
      // the relief eased to none at the ear's edge (a height cut off there lit its outline as a dotted wire)
      let h = (${HEAD.ear.rim.toFixed(4)} * rimH - ${HEAD.ear.bowl.toFixed(4)} * bowl) * onEar * (1.0 - smoothstep(0.7, 0.95, ed)) * (1.0 - smoothstep(0.004, 0.012, hw));
      nS = bumpN(nS, v.rp, h);
      alb = mix(alb, INS[I + 9u].rgb * 0.9 * mix(1.0, 0.72, bowl) * vec3f(1.06, 0.94, 0.92), onEar);
      rough = mix(rough, 0.6, onEar); fabric = mix(fabric, 0.0, onEar); sheen = mix(sheen, 0.1, onEar); skinK = max(skinK, onEar);
    }
    let crease = (1.0 - smoothstep(0.0, 0.25, abs(ed - 1.06))) * side * step(ew, 0.0);
    alb *= 1.0 - 0.3 * crease;
    if (skinK > 0.5) {
      // the stubble (HEAD.stubble) and the throat under the jaw in the head's shade (HEAD.jaw)
      let stub = smoothstep(${HEAD.stubble.y[0].toFixed(4)}, ${(HEAD.stubble.y[0] + 0.012).toFixed(4)}, v.bp.y) * (1.0 - smoothstep(${(HEAD.stubble.y[1] - 0.008).toFixed(4)}, ${HEAD.stubble.y[1].toFixed(4)}, v.bp.y)) * smoothstep(${(HEAD.stubble.front - 0.02).toFixed(4)}, ${HEAD.stubble.front.toFixed(4)}, v.bp.z);
      alb *= mix(vec3f(1.0), ${v3(HEAD.stubble.shade)}, stub * (0.7 + 0.3 * vnoise3(v.bp * 900.0) * (1.0 - smoothstep(0.0004, 0.0012, hw))));
      alb *= 1.0 - ${HEAD.jaw.dark.toFixed(3)} * (1.0 - smoothstep(${(HEAD.jaw.y - 0.035).toFixed(4)}, ${HEAD.jaw.y.toFixed(4)}, v.bp.y)) * smoothstep(-0.02, 0.04, v.bp.z) * (1.0 - smoothstep(0.0, 0.06, ax - 0.02));
      let fl = max(exp(-pow(length(v.bp - ${v3(HEAD_FLUSH.nose)}) / ${HEAD_FLUSH.r.toFixed(4)}, 2.0)), exp(-pow(length(vec3f(ax, v.bp.y, v.bp.z) - ${v3(HEAD_FLUSH.cheek)}) / ${HEAD_FLUSH.r.toFixed(4)}, 2.0)));
      alb *= mix(vec3f(1.0), ${v3(HEAD_FLUSH.warm)}, fl);
    }
  }
  var lit = shadeM(v.world, nS, alb, rough, metal, sheen, fabric, skinK);`],
  // the capped pilot's hair: a dark brown, its strands streaked along the head (gone once a pixel spans one)
  [`    case ${CLASSES.paddler_hair}u: { alb = INS[I + 10u].rgb; rough = 0.75; fabric = 0.6; sheen = 0.3; }`,
    `    case ${CLASSES.paddler_hair}u: { alb = INS[I + 10u].rgb; rough = 0.75; fabric = 0.6; sheen = 0.3;
      if (INS[I + 11u].w > 0.5) { let hw = max(length(fwidth(v.bp)), 1e-4); alb = ${v3(HEAD.hair)} * (0.8 + 0.4 * vnoise3(v.bp * vec3f(600.0, 40.0, 600.0)) * (1.0 - smoothstep(0.0004, 0.0012, hw)) + 0.2 * (1.0 - smoothstep(0.0004, 0.0012, hw))); rough = 0.6; sheen = 0.5; } }`],
  // the sailplane pilot's sunglasses: dark polarised lenses over the eyes, a gloss that carries the sky
  [`    case ${CLASSES.paddler_eyes}u: { alb = vec3f(0.48, 0.45, 0.40) * 0.62; rough = 0.5; }`,
    `    case ${CLASSES.paddler_eyes}u: { alb = vec3f(0.48, 0.45, 0.40) * 0.62; rough = 0.5; if (INS[I + 11u].w > 0.5) { alb = ${v3(SUNGLASSES.lens)}; rough = ${SUNGLASSES.rough.toFixed(3)}; } }`],
  // the sailplane pilot's cotton twill cap: its diagonal weave (gone once a pixel spans it) and its crown sun-faded
  ['      alb = max(compensate(INS[I + 11u].rgb, nF, 0.7), vec3f(0.04)); rough = 0.9; sheen = 0.45; fabric = 1.0;',
    `      alb = max(compensate(INS[I + 11u].rgb, nF, 0.7), vec3f(0.04)); rough = 0.9; sheen = 0.45; fabric = 1.0;
      let cw = max(length(fwidth(v.bp)), 1e-4);
      alb *= (0.96 + 0.08 * sin((v.bp.x + v.bp.y) * 2400.0) * (1.0 - smoothstep(0.0003, 0.0008, cw))) * (1.0 + 0.25 * smoothstep(0.3, 0.9, nF.y));
      // its six gores' seams running up to the button, each with its top stitching beside it, and the brim's rows of stitching (CAP);
      // a line of each kept to a pixel's energy
      let ga = atan2(v.bp.x, v.bp.z - ${CAP.axisZ.toFixed(4)}) * ${(CAP.gores / (2 * Math.PI)).toFixed(4)};
      let gr = length(vec2f(v.bp.x, v.bp.z - ${CAP.axisZ.toFixed(4)}));
      let gs = abs(fract(ga + 0.5) - 0.5) * gr * ${(2 * Math.PI / CAP.gores).toFixed(4)};   // the distance to the nearest seam (m)
      let crown = step(${CAP.crownY.toFixed(4)}, v.bp.y) * step(v.bp.z, ${CAP.brimZ.toFixed(4)});
      let seam = (1.0 - smoothstep(0.0, max(${CAP.seamM.toFixed(4)}, cw), gs)) * min(1.0, ${CAP.seamM.toFixed(4)} / cw) * crown;
      let topst = (1.0 - smoothstep(0.0, max(0.0007, cw), abs(gs - 0.004))) * min(1.0, 0.0007 / cw) * crown * step(0.5, fract(gr * 300.0 + v.bp.y * 300.0));
      let brim = step(${CAP.brimZ.toFixed(4)}, v.bp.z) * step(v.bp.y, ${CAP.crownY.toFixed(4)});
      let rows = (1.0 - smoothstep(0.0, max(0.0007, cw), abs(fract(v.bp.z / ${CAP.pitch.toFixed(4)} + 0.5) - 0.5) * ${CAP.pitch.toFixed(4)})) * min(1.0, 0.0007 / cw) * brim;
      // each gore's cloth puffed between its seams: darker toward its seams, so the crown reads as sewn panels, not a moulded dome
      let puff = smoothstep(0.0, max(0.25 * gr * ${(2 * Math.PI / CAP.gores).toFixed(4)}, 1e-5), gs) * crown + (1.0 - crown);
      alb *= (1.0 - 0.45 * seam) * (1.0 + 0.5 * max(topst, rows)) * (0.82 + 0.18 * puff); sheen = 0.25;`],
  // no buoyancy aid on the hang glider's pilot (the pod holds the torso) nor on the sailplane's (the seat's harness over the suit)
  ['      let around = col.x; let up = col.y;', '      if (INS[I + 12u].w >= 0.0 || INS[I + 11u].w > 0.5) { discard; }\n      let around = col.x; let up = col.y;'],
  // the trousers' creases at the knee, bunched unevenly (SUIT.knee); the elbow's as the kayakers'
  ['        let crease = sin(y * 150.0 + wob * 7.0) * knee + sin(ax * 165.0 + wob * 7.0) * elb;',
    `        let kneeK = 1.0 + ${SUIT.knee[2].toFixed(3)} * (2.0 * vnoise3(v.bp * vec3f(9.0, 3.0, 9.0) + 5.3) - 1.0);
        let crease = sin(y * ${SUIT.knee[0].toFixed(1)} + wob * ${SUIT.knee[1].toFixed(1)} + drape * 9.0) * kneeK * knee + sin(ax * 165.0 + wob * 7.0) * elb;`],
  // the weave's mottle gone sooner (SUIT.weave): at a close thigh it stippled
  ['      let weave = (vnoise3(v.bp * 190.0) - 0.5) * (1.0 - smoothstep(0.0015, 0.005, fp));',
    `      let weave = (vnoise3(v.bp * 190.0) - 0.5) * (1.0 - smoothstep(${SUIT.weave[0]}, ${SUIT.weave[1]}, fp));`],
  // the flight suit's sleeves in the wind: a deeper drape drawn out along the arm, the elbow's creases bunched where the arm bends, and the wind's long ripples
  // along the arm (the bind frame's x runs down the arm); the folds' valleys and ridges a stronger shade apart, so they read at a glance
  ['        let h = (0.006 * drape * gy + 0.0025 * drape * gx + 0.0022 * crease + 0.002 * gath) * near;',
    `        let drapeA = vnoise3(v.bp * vec3f(4.0, 30.0, 30.0)) - 0.5;
        let ripple = sin(ax * 52.0 + wob * 9.0 + drapeA * 6.0) * v.g.x * smoothstep(0.22, 0.30, ax);
        // the sailplane pilot's shirt pulled by the harness: creases fanning down and out from each shoulder strap across the chest
        // and the back (SUIT.pull: their depth, rate across, slant), bunched unevenly, gone on the arms
        let px = ax - ${SEAT_HARNESS.strapX.toFixed(4)};
        let pull = select(0.0, sin(px * ${SUIT.pull[1].toFixed(1)} + (v.bp.y - 1.3) * ${SUIT.pull[2].toFixed(1)} + drapeA * 5.0) * (0.5 + vnoise3(v.bp * vec3f(12.0, 5.0, 12.0)))
          * smoothstep(0.012, 0.03, abs(px)) * (1.0 - smoothstep(0.17, 0.21, ax)) * smoothstep(1.05, 1.2, v.bp.y) * (1.0 - smoothstep(1.46, 1.52, v.bp.y)) * gx, INS[I + 11u].w > 0.5);
        let h = (0.006 * drape * gy + ${SUIT.drape.toFixed(4)} * drapeA * gx + ${SUIT.crease.toFixed(4)} * crease + 0.002 * gath + ${SUIT.ripple.toFixed(4)} * ripple + ${SUIT.pull[0].toFixed(4)} * pull) * near;`],
  ['        alb *= 1.0 + cloth * (0.07 * ridge + 0.1 * (1.0 - cutLine));', `        alb *= 1.0 + cloth * (${SUIT.shade.toFixed(3)} * ridge + 0.1 * (1.0 - cutLine));`],
]);
// the twin's text (pure; v2/tests/glider-pilot.test.mjs checks every swap lands)
export function pilotSkinWgsl(fs) {
  let t = SKIN_WGSL(fs);
  for (const [x, y] of PILOT_SKIN_SWAPS) { if (!t.includes(x)) throw new Error('glider pilot skin: ' + x.slice(0, 50)); t = t.replace(x, y); }
  return t + PILOT_LIGHT_WGSL + COCKPIT_SUN_WGSL + '\nvar<private> seatUp: vec3f = vec3f(0.0);\n';
}
const DEG = Math.PI / 180;

// a point or a direction of the prone pose turned nose-up by a about the hips (render/glider.js pilotRot, the same turn)
const rotP = (q, a) => { const H = PILOT.hips, dy = q[1] - H[1], dz = q[2] - H[2], c = Math.cos(a), s = Math.sin(a); return [q[0], H[1] + dy * c - dz * s, H[2] + dy * s + dz * c]; };
const rotD = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c]; };

// each hand's move to its upright over the upright turn k: the left from k 0.15 to 0.45, the right from 0.5 to 0.8 (one at a time,
// 1.25 s apart over the 2.5 s turn); 0 on the basetube, 1 on the upright
export const HANDS = Object.freeze({ left: Object.freeze([0.15, 0.45]), right: Object.freeze([0.5, 0.8]), upAt: 0.40 });
const ease = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// a point on the downtube (side −1 left, 1 right) u of the way up from the basetube, the wrist 3 cm inboard of the tube
const onTube = (side, u) => { const F = HANG.frame; return [side * (F.base[0] + (F.top[0] - F.base[0]) * u - 0.03), F.base[1] + (F.top[1] - F.base[1]) * u, F.base[2] + (F.top[2] - F.base[2]) * u]; };
// a hand's place (m: its move, 0 … 1): over the basetube, then along it to the corner and up the upright to shoulder height
const grip = (side, m) => {
  const bar = [side * GRIP[0], GRIP[1], GRIP[2]], corner = onTube(side, 0.08);
  return m < 0.5 ? lerp(bar, corner, ease(m, 0, 0.5)) : onTube(side, 0.08 + (HANDS.upAt - 0.08) * ease(m, 0.5, 1));
};
export function pilotTargets(k = 0) {
  const a = Math.max(0, Math.min(1, k)) * PILOT.uprightDeg * DEG, H = PILOT.hips;
  // prone: the spine from the hips toward the shoulders (forward, 11° up), the shoulders across to starboard (her right); the feet
  // aft in the pod, toes back, turning out and on to point ahead as the legs come down; the knees toward the ground
  const up = rotD([0, 0.2, -1], a), headUp = [0, 1, 0.12 * (1 - k)], toe = Math.PI * (1 - Math.min(1, k / 0.8));
  // on the bar the palms face down over it and the elbows go out and back, level with the shoulders; on the uprights the palms face
  // the tubes and the elbows hang
  const mL = ease(k, ...HANDS.left), mR = ease(k, ...HANDS.right);
  return {
    hip: H.slice(), up, across: [1, 0, 0],
    hands: [grip(-1, mL), grip(1, mR)],
    elbowPole: [lerp([-1, 0.15, 0.45], [-1, -0.35, 0.25], mL), lerp([1, 0.15, 0.45], [1, -0.35, 0.25], mR)],
    palm: [lerp([0, -1, 0.15], [-1, 0, 0.2], mL), lerp([0, -1, 0.15], [1, 0, 0.2], mR)],
    feet: [rotP([-0.09, H[1] + 0.02, H[2] + 0.84], a), rotP([0.09, H[1] + 0.02, H[2] + 0.84], a)],
    kneePole: [rotD([0, -1, 0.1], a), rotD([0, -1, 0.1], a)], footFwds: [[-Math.sin(toe), 0, -Math.cos(toe)], [Math.sin(toe), 0, -Math.cos(toe)]], footTurn: 0.08,
    headLevel: 0.85, headUp, armReach: 1.06,
  };
}

// the wave after a crash (living/gliderCrash.js): the right hand rises over the head and swings side to side, k of the way (0 none,
// 1 up), t the real seconds; on any craft's targets (the hang glider's, the paraglider's seated pilot's), in place
export const WAVE = Object.freeze({ up: 1.05, out: 0.32, swing: 0.14, hz: 1.6 });
export function waveTargets(tg, k, t) {
  if (!(k > 0)) return tg;
  const q = Math.min(1, k), s = WAVE.out + WAVE.swing * Math.sin(2 * Math.PI * WAVE.hz * t);
  const goal = [0, 1, 2].map((i) => tg.hip[i] + tg.up[i] * WAVE.up + tg.across[i] * s);
  tg.hands[1] = lerp(tg.hands[1], goal, q);
  tg.elbowPole[1] = lerp(tg.elbowPole[1], tg.across, q);
  tg.palm[1] = lerp(tg.palm[1], [0, 0, -1], q);
  return tg;
}
// a pilot's head alive in flight (on any craft's targets, in place): it holds the horizon as the craft banks (its up drawn toward the
// world's up in the craft's frame: rows, the craft's pose rows), looks into the turn (LOOK.turn of the bank's lean, at most LOOK.max)
// and glances about slowly (two slow sines of LOOK.glance rad, t the real seconds)
export const LOOK = Object.freeze({ turn: 1.2, max: 0.6, glance: Object.freeze([0.15, 0.07]), hz: Object.freeze([0.059, 0.175]) });
export function pilotLook(tg, rows, t) {
  const ux = rows[4], uy = rows[5], uz = rows[6], lean = tg.headUp?.[2] ?? 0;
  tg.headUp = [ux, uy, uz + lean];
  const into = Math.max(-LOOK.max, Math.min(LOOK.max, -LOOK.turn * ux));
  tg.headYaw = (tg.headYaw ?? 0) + into + LOOK.glance[0] * Math.sin(2 * Math.PI * LOOK.hz[0] * t) + LOOK.glance[1] * Math.sin(2 * Math.PI * LOOK.hz[1] * t + 1.3);
  return tg;
}
// the head slot's rows (s · R, and the joint's place) → the helmet's frame: R without the scale, the origin at the head joint
export function headRows(pal, o, J, s, out) {
  for (let r = 0; r < 3; r++) {
    const m0 = pal[o + r * 4], m1 = pal[o + r * 4 + 1], m2 = pal[o + r * 4 + 2];
    out[r * 4] = m0 / s; out[r * 4 + 1] = m1 / s; out[r * 4 + 2] = m2 / s;
    out[r * 4 + 3] = m0 * J[0] + m1 * J[1] + m2 * J[2] + pal[o + r * 4 + 3];
  }
  return out;
}
// without the figure: the head joint 0.56 m forward of the hips, its face ahead (the bind's +z to the wing's −z), turned by k
export function proneHead(k, out) {
  const a = Math.max(0, Math.min(1, k)) * PILOT.uprightDeg * DEG, p = rotP([0, PILOT.hips[1] + 0.12, PILOT.hips[2] - 0.72], a);
  const x = [-1, 0, 0], y = rotD([0, 1, 0], a), z = rotD([0, 0, -1], a);
  for (let r = 0; r < 3; r++) { out[r * 4] = x[r]; out[r * 4 + 1] = y[r]; out[r * 4 + 2] = z[r]; out[r * 4 + 3] = p[r]; }
  return out;
}

export function createGliderPilotRender({ device, reg, sky, shadow, kayakRender, frameBGL, frameStruct, hdrTarget, msaa = 1, depthFormat = 'depth32float' }) {
  if (kayakRender?.skinBGL) {
    const mod = reg.shader('glider-pilot-skin', pilotSkinWgsl(frameStruct));
    const vbuf = { arrayStride: 24, attributes: [{ shaderLocation: 0, offset: 0, format: 'snorm16x4' }, { shaderLocation: 1, offset: 8, format: 'snorm8x4' }, { shaderLocation: 2, offset: 12, format: 'uint8x4' }, { shaderLocation: 3, offset: 16, format: 'unorm8x4' }, { shaderLocation: 4, offset: 20, format: 'uint8x4' }] };
    reg.add('glider-pilot-skin', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, kayakRender.skinBGL] }), vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] },
      fragment: { module: mod, entryPoint: 'fs', targets: [hdrTarget] }, primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  }
  const look = { ...pickLook(PILOT_LOOK.seed, PILOT_LOOK.o), ...PILOT_LOOK.kit };
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null, detail = false, drawn = false;
  const helmet = new Float32Array(12);
  const stats = { drawn: false, detail: false, eyeInHead: false, calls: 0, triangles: 0 };
  const ensure = (share, clips) => {
    if (!share || !clips) return false;
    if (rig && rigClips === clips && bg && bgl === share.skinBGL) return true;
    rig = createFigureRig(kayakRender.json, clips); rigClips = clips;
    pal = new Float32Array(SLOTS * 12); ins = new Float32Array(IREC * 4); insU = new Uint32Array(ins.buffer);
    palBuf = device.createBuffer({ label: 'glider-pilot-palette', size: pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    insBuf = device.createBuffer({ label: 'glider-pilot-instance', size: ins.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    bgl = share.skinBGL;
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: palBuf } }, { binding: 1, resource: { buffer: insBuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }, { binding: 5, resource: { buffer: share.afloat } }] });
    return true;
  };
  // rows: the wing's three world rows (render/glider.js); k the upright share; null rows: nothing drawn
  function update(rows, k = 0, { eye = [0, 0, 0], focal = 1000, sunShare = null, targets = null, cap = false } = {}) {
    drawn = false; stats.drawn = false; stats.eyeInHead = false;
    const share = kayakRender?.share, clips = kayakRender?.clips;
    if (!rows || !ensure(share, clips)) return null;
    rig.pose(look.sex, targets ?? pilotTargets(k), pal, 0);
    share.writeInst(0, rows, 0, -1e4, share.colours({ colour: 'yellow', look }), null, ins, insU);
    const cut = PILOT_LOOK.cut;
    ins[19] = KIT.sailing;   // the long sleeves and trousers over the figure's limbs (render/kayaks.js KIT)
    ins[23] = cut.shirtHem; ins[27] = cut.cuff; ins[31] = cut.hem; ins[35] = cut.knee; ins[39] = cut.elbow;
    // no cap under the helmet; the sailplane's pilot, bareheaded under the glass, wears a sun-faded stone twill cap (the cap colour: render/kayaks.js)
    if (cap) ins.set(PILOT_LOOK.cap, 44); else ins[47] = 0;
    ins[51] = sunShare == null ? k : -sunShare;   // the pilot's light (the blade colour's spare alpha: PILOT_SKIN_SWAPS): the hang glider's upright share, or the paraglider's sun share negated
    const hi = kayakRender.json.bones.indexOf('Head');
    headRows(pal, hi * 12, rig.joints(look.sex)[hi], rig.scale(look.sex), helmet);
    stats.eyeInHead = eyeInHead(rows, helmet, eye); ins[15] = stats.eyeInHead ? 1 : 0;
    device.queue.writeBuffer(palBuf, 0, pal); device.queue.writeBuffer(insBuf, 0, ins);
    const d = Math.hypot(eye[0] - rows[3], eye[1] - rows[7], eye[2] - rows[11]);
    detail = 1.8 * focal / Math.max(1, d) > PILOT_DRAW.detailPx;
    drawn = true; stats.drawn = true; stats.detail = detail;
    return helmet;
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    const share = kayakRender?.share; if (!drawn || !share) return;
    const p = share.parts[look.sex], n = detail ? p.indexCount : p.coreIndexCount ?? p.indexCount;
    pass.setPipeline(reg.get('glider-pilot-skin')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, share.vb); pass.setIndexBuffer(share.ib, 'uint16');
    pass.drawIndexed(n, 1, p.firstIndex, p.firstVertex, 0);
    stats.calls = 1; stats.triangles = n / 3; c.calls++; c.triangles += n / 3;
  }
  return { update, draw, stats, look };
}
