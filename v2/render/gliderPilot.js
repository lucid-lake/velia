// The hang glider's pilot: the kayakers' own figure (the UBC figure baked in v2/assets/kayak, CC0) on its own twin of the kayaks' skin
// pipeline ('glider-pilot-skin': PILOT_SKIN_SWAPS; the buffers are render/kayaks.js share's), posed by render/figureRig.js in the WING frame (render/gliderMesh.js: x starboard, y up,
// z aft) and carried by the wing's own rows, so the pilot banks, pitches and flexes with it. In flight the pilot lies prone along the
// keel under the hang point, chest just over the basetube, the head held up to look ahead, both hands closed over the basetube a
// shoulder's width apart, the legs together inside the pod. For a landing the body swings upright about the hips by k × 80° (the pod's
// own turn in render/glider.js) and the legs come down out of the pod, the hands moving one at a time (the left first, the right
// 1.25 s later, as the T2 manual asks) from the basetube to the uprights at shoulder height. Dressed as a pilot: a
// faded blue flight jacket (up close Blender's shell over the torso and the arms, its collar, hem and cuffs turned in: KIT_FILE) and
// leather gloves with gauntlets over the cuffs, khaki trousers, dark approach shoes, the harness's chest straps a charcoal vest. The pod, the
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
//                                         cap: the sailplane's pilot (its own sculpted head over the figure's: render/pilotHead.js), else a helmet's head
//   R.draw(pass, c)   the figure, then up close (a helmeted pilot's) the flying kit over it   R.stats
import { SLOTS, IREC, KIT, SKIN_WGSL } from './kayaks.js';
import { PILOT_LIGHT_WGSL } from './pilotLight.js';
import { CLASSES } from './kayak/asset.js';
import { createFigureRig } from './figureRig.js';
import { PILOT, HANG, GRIP } from './gliderMesh.js';
import { COCKPIT_SUN_WGSL, COCKPIT_SUN } from './sailplaneMesh.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';
import { NECK_CUT } from './pilotHead.js';
import { craftBytes } from './craftModels.js';
import { CRAFT_RIM } from './gliderLook.js';

// the look: one fixed seed (the same pilot every flight); no red or green (they mean port and starboard here); the kit a faded blue
// jacket over khaki trousers, two colours apart, so the pilot reads as a person in clothes from any light, never a grey mannequin
export const PILOT_LOOK = Object.freeze({ seed: 9301, o: Object.freeze({ sex: 'male', pfd: '#2B2E33' }),
  kit: Object.freeze({ top: '#2F3E52', shorts: '#57503F', shoes: '#3A3530' }),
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
// the pod hides them, and where it narrows toward its end the loose trousers' cloth and the shoes would stand out through it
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
// the flying kit Blender builds over the figure (tools/gliders/build_kit.py; v2/assets/gliders/pilot-kit.bin, loaded with the air
// pack's models: render/craftModels.js): the jacket's shell over the torso and the arms, its hem at hem (bind frame, m), its neckline
// (neck: y at the middle, rising rise a metre out past x0) with a stand-up collar, its sleeves to the cuff (PILOT_LOOK.cut.cuff); the
// gloves' shells over the hands, a gauntlet over the cuff. Each point rides the figure's bones as the body point under it does, so the
// kit keeps to the pose; drawn on the figure's own pipeline at its detailed level. code: each shell's kit code in the build
export const KIT_FILE = Object.freeze({ hem: 1.04, neck: Object.freeze({ y: 1.56, x0: 0.04, rise: 1.0 }), code: Object.freeze({ jacket: 0, glove: 1 }) });
// the kit file's vertices and indices (its 12 B head: 'KIT1', the vertex count, the index count; then the vertices, render/kayak/asset.js's
// 24 B form, and the uint16 indices)
export function parseKit(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'KIT1') throw new Error('not a KIT1 pilot kit');
  const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
  return { vertexBytes: u8.slice(12, 12 + nv * 24), indices: new Uint16Array(u8.slice(12 + nv * 24, 12 + nv * 24 + ni * 2).buffer), vertexCount: nv, indexCount: ni };
}
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`;
// the sailplane's pilot (the cap's flag: the instance's cap alpha): the seat's four-point harness over the suit (bind frame, m: each
// shoulder strap webM wide at strapX out, from the lap belt at lapY up over the shoulders at topY; the lap belt across to lapX; the
// round buckle's radius; the webbing's and the buckle's colours, linear), the sunglasses' lenses (linear, their roughness) and the white
// cockpit's warm bounce from below on the pilot (its share k of the sun, its colour)
export const SEAT_HARNESS = Object.freeze({ webM: 0.042, strapX: 0.095, topY: 1.565, lapY: 0.98, lapX: 0.19, buckleR: 0.034,
  web: Object.freeze([0.105, 0.11, 0.12]), metal: Object.freeze([0.42, 0.42, 0.43]), edge: 0.004 });
// every glider pilot's boots (bind frame, m: the boot's top over the sole, the sole's height; linear colours): the midsole's line a shade
// over the rubber (a pale 0.3 grey ring read as a toy's trim), its soft half height (m) over the sole
export const BOOT = Object.freeze({ top: 0.14, sole: 0.025, leather: Object.freeze([0.026, 0.022, 0.019]), rubber: Object.freeze([0.025, 0.025, 0.027]),
  midsole: Object.freeze([0.055, 0.052, 0.048]), midM: 0.005 });
export const underBoot = (bp) => bp[1] < BOOT.top;   // the shader's rule
// the sailplane pilot's shirt: a collared flight shirt over the torso and the shoulders to the neck's base (bind frame: under y at the
// neck, the line rising rise metres a metre out past x0 over the shoulders; the arms' sleeves are the kit's), its collar a band collarM
// deep under that line, a shade apart, standing up round the neck's sides to the jaw's angle and up the nape (the line backM higher behind
// the neck, from z back[0] to back[1]), open at the throat (frontM lower ahead of the neck's middle, from z front[0] to front[1], under
// the chin). The reclined pilot's head is held level over a chest laid back, so the
// neck's sides and nape face a side camera: a collar at the neck's base left a bare band from the jaw to the shoulder (a tank top)
export const SHIRT = Object.freeze({ y: 1.595, x0: 0.035, rise: 0.8, backM: 0.06, back: Object.freeze([-0.08, -0.015]), frontM: 0.03, front: Object.freeze([0.0, 0.03]),
  collarM: 0.03 });
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const shirtLine = (bp) => SHIRT.y + SHIRT.rise * Math.max(Math.abs(bp[0]) - SHIRT.x0, 0) + SHIRT.backM * (1 - sm(SHIRT.back[0], SHIRT.back[1], bp[2]))
  - SHIRT.frontM * sm(SHIRT.front[0], SHIRT.front[1], bp[2]);
export const inShirt = (bp) => bp[1] < shirtLine(bp) && bp[1] >= PILOT_LOOK.cut.shirtHem && Math.abs(bp[0]) < PILOT_LOOK.cut.cuff - GLOVE.over;
// the sailplane pilot's jeans under the shirt's hem down to the boots (linear): a dark indigo denim, faded toward a grey-blue where it
// wears (wear: its share; the fronts of the thighs in patches and the fronts of the knees most, knee: the band's half height, m of the
// bind frame), matte cotton (rough, sheen) with its twill's fine diagonal (twill: its pitch, m, and its share of the colour) and the yarn's
// uneven dye in streaks along the leg (slub: its share), so it never reads as a smooth suit; the legs'
// seams (seam: the leg's middle in z, z0 + zk × y, the inseam and the outseam on that plane either side of it; w: the felled seam's
// half width, its ridge rubbed paler; the topstitch's offset from it and its half width, in a gold thread)
export const JEANS = Object.freeze({ dye: Object.freeze([0.019, 0.016, 0.042]), fade: Object.freeze([0.044, 0.047, 0.095]), wear: 0.8, knee: 0.085,
  rough: 0.95, sheen: 0.12, twill: Object.freeze([0.0035, 0.16]), slub: 0.4,
  seam: Object.freeze({ z0: -0.095, zk: 0.07, w: 0.005, stitch: 0.009, sw: 0.0009, thread: Object.freeze([0.36, 0.22, 0.06]) }) });
export const inJeans = (bp) => bp[1] < PILOT_LOOK.cut.shirtHem && bp[1] >= BOOT.top;   // the shader's rule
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
// the flight suit's finish (the free-flight pilots' jacket and trousers: the nylon's roughness and its grazing sheen) and its folds (m: the sleeves' drape, its rate along the arm and round it, drapeK, per m, and the footprint it fades over,
// drapeFade, m of the bind frame per pixel; the elbow's creases, the wind's ripples along the arm; pull: the sailplane pilot's
// shirt creased by the harness's shoulder straps, their depth, their rate across and their slant down the chest, rad/m; shade: the valleys' and the
// ridges' share of the cloth's colour: shade the valleys' darkening, lift the ridges' paling, legShade the trousers' share of shade), deeper than a paddler's shirt; the trousers' creases over a bent knee bunched unevenly (knee:
// their rate along the leg, rad/m, the noise that bends them, rad, how far each one's depth runs apart, 0 … 1: never a stack of
// even rings, and their depth's share of crease: shallow, broad folds, never deep swirls that shine like latex round a bent knee); the cloth's weave gone once a pixel covers weave[0] m (fully by weave[1]), before its mottle stipples a close thigh
export const SUIT = Object.freeze({ finish: Object.freeze([0.95, 0.18]), drape: 0.018, drapeK: Object.freeze([4, 28]), drapeFade: Object.freeze([0.012, 0.03]), crease: 0.009, ripple: 0.009,
  pull: Object.freeze([0.0035, 70, 40]), shade: 0.6, lift: 0.15, legShade: 0.3, knee: Object.freeze([60, 6, 0.8, 0.12]), weave: Object.freeze([0.0004, 0.0012]) });
export const PILOT_SKIN_SWAPS = Object.freeze([
  ['  sunVis = 1.0;   // every paddler sees the whole sun (the hang glider\'s pilot\'s twin swaps this line: render/gliderPilot.js)',
    `  if (INS[I + 3u].w > 0.5 && ${HEAD_CUT_WGSL}) { discard; }
  // the capped pilot's own head and neck over the cut: the sculpted head takes their place (render/pilotHead.js NECK_CUT)
  if (INS[I + 11u].w > 0.5 && v.bp.y > ${NECK_CUT.y.toFixed(3)} + ${NECK_CUT.rise.toFixed(3)} * max(abs(v.bp.x) - ${NECK_CUT.x0.toFixed(3)}, 0.0)) { discard; }
  if (INS[I + 12u].w >= 0.0 && INS[I + 12u].w < ${IN_POD.k.toFixed(3)} && v.bp.y < ${IN_POD.y.toFixed(3)}) { discard; }
  sunVis = shadowAt(v.world, max(dot(nF, normalize(F.sun.xyz)), 0.0)) * crestLit(v.world, normalize(F.sun.xyz)) * cloudSunAt(v.world, normalize(F.sun.xyz));   // and the west crest's shadow at sunset, as the craft's
  rimGlow = ${CRAFT_RIM.toFixed(4)};
  { let c0 = vec3f(INS[I].x, INS[I + 1u].x, INS[I + 2u].x); let c1 = vec3f(INS[I].y, INS[I + 1u].y, INS[I + 2u].y); let c2 = vec3f(INS[I].z, INS[I + 1u].z, INS[I + 2u].z);
    let s = normalize(F.sun.xyz); let w = INS[I + 12u].w; pilotLight(v.lp, vec3f(dot(c0, nF), dot(c1, nF), dot(c2, nF)), vec3f(dot(c0, s), dot(c1, s), dot(c2, s)), clamp(w, 0.0, 1.0), select(-1.0, -w, w < 0.0));
    // the sailplane's pilot: the white cockpit's warm bounce from below, then the sills' shade on the sun (render/sailplaneMesh.js cockpitSun)
    // and the sky's light through the smoked acrylic
    if (INS[I + 11u].w > 0.5) { skyAdd += sunPerp() * ${v3(COCKPIT_BOUNCE.warm)} * ${COCKPIT_BOUNCE.k.toFixed(3)} * (0.5 - 0.5 * dot(c1, nF)); sunVis *= cockpitSun(v.lp, vec3f(dot(c0, s), dot(c1, s), dot(c2, s))); skyMul *= ${COCKPIT_SUN.glass.toFixed(3)}; seatUp = c1; } }`],
  // the seated pilot's gloss mirrors the sky only where it looks up out of the cockpit (seatUp: the airframe's up; a downward look sees
  // the tub, not the sky: the sky's pale blue had ringed the gloves and the sleeves)
  ['  let env = skyMirror(R) * fres * (1.0 - 0.8 * specRough(rough, n)) * (1.0 - 0.92 * fabric) * (1.0 - 0.5 * skin);',
    `  let env = skyMirror(R) * fres * (1.0 - 0.8 * specRough(rough, n)) * (1.0 - 0.92 * fabric) * (1.0 - 0.5 * skin) * select(1.0, smoothstep(${SEAT_ENV[0].toFixed(3)}, ${SEAT_ENV[1].toFixed(3)}, dot(reflect(-V, n), seatUp)), dot(seatUp, seatUp) > 0.5);`],
  ['      alb = b; rough = mix(mix(0.55, 0.9, clothK), 0.85, tights); fabric = clothK; skinK = 1.0 - max(cloth, col.z); sheen = 0.55 * cloth;',
    `      alb = b; rough = mix(mix(0.55, 0.9, clothK), 0.85, tights); fabric = clothK; skinK = 1.0 - max(cloth, col.z); sheen = 0.55 * cloth;
      // the free-flight pilot's jacket and trousers: a dull wind-proof nylon (SUIT.finish: its roughness and its grazing sheen), never a satin's pale rim
      if (INS[I + 11u].w < 0.5) { rough = mix(rough, ${SUIT.finish[0].toFixed(3)}, cloth); sheen = mix(sheen, ${SUIT.finish[1].toFixed(3)}, cloth); }
      if (INS[I + 11u].w < 0.5 && ${HEAD_CUT_WGSL}) {
        alb = vec3f(0.05, 0.051, 0.056); rough = 0.9; fabric = 1.0; skinK = 0.0; sheen = 0.5;
      }
      if (v.bp.y > ${GLOVE.y.toFixed(3)} && abs(v.bp.x) > INS[I + 6u].w - ${GLOVE.over.toFixed(3)}) {
        let cuffBand = 1.0 - smoothstep(${GLOVE.band.toFixed(3)} - 0.003, ${GLOVE.band.toFixed(3)} + 0.003, abs(v.bp.x) - INS[I + 6u].w + ${GLOVE.over.toFixed(3)});
        alb = mix(${v3(GLOVE.palm)}, ${v3(GLOVE.cuff)}, cuffBand) * (0.92 + 0.16 * vnoise3(v.bp * 160.0) * (1.0 - smoothstep(0.0015, 0.005, length(fwidth(v.bp)))));
        rough = ${GLOVE.rough.toFixed(3)}; fabric = ${GLOVE.fabric.toFixed(3)}; skinK = 0.0; sheen = ${GLOVE.sheen.toFixed(3)};
      }
      // every pilot's boots: dark leather over the foot to the ankle, a rubber sole under a soft midsole line a shade over it (BOOT)
      if (v.bp.y < ${BOOT.top.toFixed(3)}) {
        let bw = max(length(fwidth(v.bp)), 1e-4);
        let sole = 1.0 - smoothstep(${BOOT.sole.toFixed(3)} - bw, ${BOOT.sole.toFixed(3)} + bw, v.bp.y);
        let mid = 1.0 - smoothstep(0.0, ${BOOT.midM.toFixed(3)} + bw, v.bp.y - ${BOOT.sole.toFixed(3)});
        alb = mix(mix(${v3(BOOT.leather)}, ${v3(BOOT.rubber)}, sole), ${v3(BOOT.midsole)}, mid * (1.0 - sole));
        rough = mix(0.55, 0.8, sole); fabric = 0.3; skinK = 0.0; sheen = 0.3;
      }
      if (INS[I + 11u].w > 0.5) {
        let hw = max(length(fwidth(v.bp)), 1e-4); let ax = abs(v.bp.x);
        // the shirt over the torso's skin to the neck's base (SHIRT), its collar a band over the line
        let line = ${SHIRT.y.toFixed(4)} + ${SHIRT.rise.toFixed(4)} * max(ax - ${SHIRT.x0.toFixed(4)}, 0.0) + ${SHIRT.backM.toFixed(4)} * (1.0 - smoothstep(${SHIRT.back[0].toFixed(4)}, ${SHIRT.back[1].toFixed(4)}, v.bp.z))
          - ${SHIRT.frontM.toFixed(4)} * smoothstep(${SHIRT.front[0].toFixed(4)}, ${SHIRT.front[1].toFixed(4)}, v.bp.z);
        // its edge a pixel soft (a step stair-stepped across the shoulders); all of the cloth under it to its hem, the kit's own neckline
        // too (its vertex colours blend skin into cloth across whole triangles, a stair of pink over the collar); jeans under the hem
        let hemK = smoothstep(${PILOT_LOOK.cut.shirtHem.toFixed(4)} - hw, ${PILOT_LOOK.cut.shirtHem.toFixed(4)} + hw, v.bp.y);
        // End the sleeve at the glove's wrist strap. The wrist joint lies
        // inside the gauntlet, so stopping at the old cuff painted the palm blue.
        let sleeveEnd = INS[I + 6u].w - ${GLOVE.over.toFixed(3)};
        if (ax > sleeveEnd && v.bp.y > ${GLOVE.y.toFixed(3)}) {
          rough = mix(0.84, 0.64, smoothstep(0.0, 0.01, ax - sleeveEnd - ${GLOVE.band.toFixed(3)}));
        }
        let shirt = (1.0 - smoothstep(-hw, hw, v.bp.y - line)) * hemK * (1.0 - smoothstep(sleeveEnd - hw, sleeveEnd + hw, ax));
        let jeans = (1.0 - hemK) * smoothstep(${BOOT.top.toFixed(4)} - hw, ${BOOT.top.toFixed(4)} + hw, v.bp.y);
        // the leg's front (lz over its middle), the wear there: patches down the thighs and the knee's band, most at the knee's front
        let lz = v.bp.z - (${JEANS.seam.z0.toFixed(4)} + ${JEANS.seam.zk.toFixed(4)} * v.bp.y);
        let front = smoothstep(0.0, 0.045, lz);
        let worn = smoothstep(0.35, 0.8, vnoise3(v.bp * vec3f(7.0, 2.5, 7.0) + 2.1)) * front * 0.5
          + exp(-pow((v.bp.y - INS[I + 8u].w) / ${JEANS.knee.toFixed(4)}, 2.0)) * (0.25 + 0.75 * front) * (0.8 + 0.4 * vnoise3(v.bp * 40.0));
        // the seams on the leg's middle plane (the inseam and the outseam), their felled ridge rubbed paler, the gold topstitch beside
        let sd = abs(lz); let fine = 1.0 - smoothstep(0.0006, 0.002, hw);
        let ridge = (1.0 - smoothstep(${JEANS.seam.w.toFixed(4)}, ${JEANS.seam.w.toFixed(4)} + hw, sd)) * (0.4 + 0.6 * fine);
        let stitch = (1.0 - smoothstep(${JEANS.seam.sw.toFixed(4)}, ${JEANS.seam.sw.toFixed(4)} + hw, abs(sd - ${JEANS.seam.stitch.toFixed(4)}))) * fine;
        let twill = sin((v.bp.y + v.bp.z + v.bp.x) * ${(2 * Math.PI / JEANS.twill[0]).toFixed(1)}) * fine;
        let slub = 1.0 + ${JEANS.slub.toFixed(3)} * (vnoise3(v.bp * vec3f(70.0, 8.0, 70.0)) - 0.5);
        let denim = mix(${v3(JEANS.dye)}, ${v3(JEANS.fade)}, ${JEANS.wear.toFixed(3)} * min(worn + 0.6 * ridge, 1.0)) * (1.0 + ${JEANS.twill[1].toFixed(3)} * twill) * slub;
        alb = mix(alb, mix(denim, ${v3(JEANS.seam.thread)}, stitch), jeans);
        rough = mix(rough, ${JEANS.rough.toFixed(3)}, jeans); fabric = mix(fabric, 1.0, jeans); sheen = mix(sheen, ${JEANS.sheen.toFixed(3)}, jeans); skinK = skinK * (1.0 - jeans);
        let collar = (1.0 - smoothstep(${SHIRT.collarM.toFixed(4)} - hw, ${SHIRT.collarM.toFixed(4)} + hw, line - v.bp.y)) * shirt;
        alb = mix(alb, INS[I + 6u].rgb * (1.0 - 0.25 * collar), shirt);
        rough = mix(rough, 0.9, shirt); fabric = mix(fabric, 1.0, shirt); sheen = mix(sheen, 0.5, shirt); skinK = skinK * (1.0 - shirt);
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
  // the gloves' build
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
  var lit = shadeM(v.world, nS, alb, rough, metal, sheen, fabric, skinK);`],
  // no buoyancy aid on the hang glider's pilot (the pod holds the torso) nor on the sailplane's (the seat's harness over the suit)
  ['      let around = col.x; let up = col.y;', '      if (INS[I + 12u].w >= 0.0 || INS[I + 11u].w > 0.5) { discard; }\n      let around = col.x; let up = col.y;'],
  // the trousers' creases at the knee, bunched unevenly (SUIT.knee); the elbow's as the kayakers'
  ['        let crease = sin(y * 150.0 + wob * 7.0) * knee + sin(ax * 165.0 + wob * 7.0) * elb;',
    `        let kneeK = 1.0 + ${SUIT.knee[2].toFixed(3)} * (2.0 * vnoise3(v.bp * vec3f(9.0, 3.0, 9.0) + 5.3) - 1.0);
        let crease = sin(y * ${SUIT.knee[0].toFixed(1)} + wob * ${SUIT.knee[1].toFixed(1)} + drape * 9.0) * kneeK * ${SUIT.knee[3].toFixed(3)} * knee + sin(ax * 165.0 + wob * 7.0) * elb;`],
  // the weave's mottle gone sooner (SUIT.weave): at a close thigh it stippled
  ['      let weave = (vnoise3(v.bp * 190.0) - 0.5) * (1.0 - smoothstep(0.0015, 0.005, fp));',
    `      let weave = (vnoise3(v.bp * 190.0) - 0.5) * (1.0 - smoothstep(${SUIT.weave[0]}, ${SUIT.weave[1]}, fp));`],
  // the flight suit's sleeves in the wind: a deeper drape drawn out along the arm, the elbow's creases bunched where the arm bends, and the wind's long ripples
  // along the arm (the bind frame's x runs down the arm); the folds' valleys and ridges a stronger shade apart, so they read at a glance
  ['        let h = (0.006 * drape * gy + 0.0025 * drape * gx + 0.0022 * crease + 0.002 * gath) * near;',
    `        // the drape's folds as cloth folds: sharp creases between broad rounded ridges (the noise folded about its middle), never a
        // smooth wave's even light and dark bands (a satin's)
        let drapeA = 2.0 * abs(vnoise3(v.bp * vec3f(${SUIT.drapeK[0].toFixed(1)}, ${SUIT.drapeK[1].toFixed(1)}, ${SUIT.drapeK[1].toFixed(1)})) - 0.5) - 0.5;
        let ripple = sin(ax * 52.0 + wob * 9.0 + drapeA * 6.0) * v.g.x * smoothstep(0.22, 0.30, ax);
        // the sailplane pilot's shirt pulled by the harness: creases fanning down and out from each shoulder strap across the chest
        // and the back (SUIT.pull: their depth, rate across, slant), bunched unevenly, gone on the arms
        let px = ax - ${SEAT_HARNESS.strapX.toFixed(4)};
        let pull = select(0.0, sin(px * ${SUIT.pull[1].toFixed(1)} + (v.bp.y - 1.3) * ${SUIT.pull[2].toFixed(1)} + drapeA * 5.0) * (0.5 + vnoise3(v.bp * vec3f(12.0, 5.0, 12.0)))
          * smoothstep(0.012, 0.03, abs(px)) * (1.0 - smoothstep(0.17, 0.21, ax)) * smoothstep(1.05, 1.2, v.bp.y) * (1.0 - smoothstep(1.46, 1.52, v.bp.y)) * gx, INS[I + 11u].w > 0.5);
        // the sleeve's drape and the wind's ripples are several centimetres across, so they stay until a pixel covers a third of a fold
        // (SUIT.drapeFade, the bind frame's m), long after the fine creases have gone: the chase camera sees the sleeves' folds
        let nearA = 1.0 - smoothstep(${SUIT.drapeFade[0].toFixed(4)}, ${SUIT.drapeFade[1].toFixed(4)}, fp);
        let h = (0.006 * drape * gy + ${SUIT.crease.toFixed(4)} * crease + 0.002 * gath + ${SUIT.pull[0].toFixed(4)} * pull) * near
          + (${SUIT.drape.toFixed(4)} * drapeA * gx + ${SUIT.ripple.toFixed(4)} * ripple) * nearA;`],
  // the folds' valleys in their own shade, the ridges only a little paler (SUIT.lift): a ridge as bright as a valley is dark read as a
  // satin's gloss on the saturated blue; the trousers' valleys a share of it (SUIT.legShade: deep dark folds round a knee read as latex)
  ['        alb *= 1.0 + cloth * (0.07 * ridge + 0.1 * (1.0 - cutLine));', `        alb *= 1.0 + cloth * (${SUIT.shade.toFixed(3)} * mix(1.0, ${SUIT.legShade.toFixed(3)}, gy) * min(ridge, 0.0) + ${SUIT.lift.toFixed(3)} * max(ridge, 0.0) + 0.1 * (1.0 - cutLine));`],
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
  if (tg.gripAxis) tg.gripAxis[1] = null;
  tg.hands[1] = lerp(tg.hands[1], goal, q);
  tg.elbowPole[1] = lerp(tg.elbowPole[1], tg.across, q);
  tg.palm[1] = lerp(tg.palm[1], [0, 0, -1], q);
  return tg;
}
// the run down a launch ramp (sim/hillLaunch.js): standing (k 1 of pilotTargets, the paraglider's seated pilot stood up), the feet
// stride fore and aft RUN_STRIDE.reach m about where they stand, each lifted RUN_STRIDE.lift m as it swings through; on any craft's
// targets, in place; k 0..1 the stride's share (0: as they stand), phase (rad) the cycle's
export const RUN_STRIDE = Object.freeze({ reach: 0.32, lift: 0.18 });
export function runTargets(tg, k, phase) {
  if (!(k > 0)) return tg;
  tg.feet = tg.feet.map((f, i) => { const a = phase + i * Math.PI; return [f[0], f[1] + k * RUN_STRIDE.lift * Math.max(0, Math.cos(a)), f[2] - k * RUN_STRIDE.reach * Math.sin(a)]; });
  return tg;
}
// a pilot's head alive in flight (on any craft's targets, in place): it holds the horizon as the craft banks (its up drawn toward the
// world's up in the craft's frame: rows, the craft's pose rows), looks into the turn (LOOK.turn of the bank's lean, at most LOOK.max)
// and glances about slowly (two slow sines of LOOK.glance rad, t the real seconds)
export const LOOK = Object.freeze({ turn: 1.2, max: 0.6, glance: Object.freeze([0.15, 0.07]), hz: Object.freeze([0.059, 0.175]) });
export function pilotLook(tg, rows, t, spanLift = 0) {
  const ux = rows[4], uy = rows[5], uz = rows[6], lean = tg.headUp?.[2] ?? 0;
  tg.headUp = [ux, uy, uz + lean];
  // A wing lifting first draws a glance toward that side.
  const into = Math.max(-LOOK.max, Math.min(LOOK.max, -LOOK.turn * ux - 0.16 * Math.tanh(spanLift)));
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
  let rig = null, rigClips = null, pal = null, ins = null, insU = null, palBuf = null, insBuf = null, bg = null, bgl = null, detail = false, drawn = false, capped = false;
  let kit = null;   // the flying kit's buffers (KIT_FILE), made from the air pack's file the first time the figure is drawn
  const kitBuffers = () => {
    if (kit) return kit;
    const k = parseKit(craftBytes('kit'));
    const vb = device.createBuffer({ label: 'glider-pilot-kit-vertices', size: k.vertexBytes.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(vb, 0, k.vertexBytes);
    const ib = device.createBuffer({ label: 'glider-pilot-kit-indices', size: Math.ceil(k.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(ib, 0, k.indices.buffer, 0, Math.ceil(k.indices.byteLength / 4) * 4);
    return (kit = { vb, ib, count: k.indexCount });
  };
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
    // no cap under the helmet; the sailplane's pilot flagged by the cap's colour (its alpha): the figure's head cut for the sculpted one
    if (cap) ins.set(PILOT_LOOK.cap, 44); else ins[47] = 0;
    ins[51] = sunShare == null ? k : -sunShare;   // the pilot's light (the blade colour's spare alpha: PILOT_SKIN_SWAPS): the hang glider's upright share, or the paraglider's sun share negated
    const hi = kayakRender.json.bones.indexOf('Head');
    headRows(pal, hi * 12, rig.joints(look.sex)[hi], rig.scale(look.sex), helmet);
    stats.eyeInHead = eyeInHead(rows, helmet, eye); ins[15] = stats.eyeInHead ? 1 : 0;
    device.queue.writeBuffer(palBuf, 0, pal); device.queue.writeBuffer(insBuf, 0, ins);
    const d = Math.hypot(eye[0] - rows[3], eye[1] - rows[7], eye[2] - rows[11]);
    detail = 1.8 * focal / Math.max(1, d) > PILOT_DRAW.detailPx;
    capped = cap;
    if (detail && !cap) kitBuffers();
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
    // the flying kit over the figure up close (a helmeted pilot's: the sailplane's capped pilot uses the shirt and gloves on the base mesh)
    if (detail && !capped) {
      pass.setVertexBuffer(0, kit.vb); pass.setIndexBuffer(kit.ib, 'uint16'); pass.drawIndexed(kit.count, 1, 0, 0, 0);
      stats.calls++; stats.triangles += kit.count / 3; c.calls++; c.triangles += kit.count / 3;
    }
  }
  // its buffers given back (render/glider.js free); the next drawn frame makes them again
  function free() { palBuf?.destroy(); insBuf?.destroy(); kit?.vb.destroy(); kit?.ib.destroy(); palBuf = null; insBuf = null; kit = null; bg = null; rig = null; drawn = false; stats.drawn = false; }
  return { update, draw, free, stats, look };
}
