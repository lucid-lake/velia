// The sailplane: its figures, and its meshes from the Blender models (tools/gliders/build_sailplane.py builds them from these figures:
// v2/assets/gliders/sailplane.glb, the airframe; sailplane-cockpit.glb, the cockpit seen from the seat). The figures are a single-seat
// glass club sailplane's published ones (Wikipedia "Schleicher ASK 23": span 15 m, wing area 12.9 m², aspect ratio 17.4, length 7.1 m,
// height 1.4 m, glass-fibre and honeycomb, a T-tail, a nose wheel, a retracting main wheel and a tail skid; ATTRIBUTION.md "The
// sailplane (facts)"). No maker's shape is traced, no mark or registration.
// Frame: x starboard, y up, z aft (the nose at −z), metres, the origin at the flight model's centre of gravity (polars.js POLARS.sailplane:
// the main wheel's foot 0.58 m under it), the wing's root chord line at WING.y.
// Estimated here, not published: the double-tapered planform (root 1.12 m, 0.90 m at 55 % of the half span, tip 0.48 m; the quarter-
// chord line straight), 3° of dihedral, 2° of washout, a 14.5 % section at the root (13 % at the tip) with 3.5 % camber, the fuselage's
// sections (BODY), the canopy's bubble (CANOPY: from the widest line up, 0.16 m over the fuselage's own top at its peak, a few centimetres
// over the reclined pilot's head, and ending a hand behind the headrest), the tail (a fin 0.75 m tall, a stabiliser of 2.9 m on its
// top), the winglets (WINGLET), the wheels' sizes and the gear doors (DOOR), the cockpit's pod, compass and yaw string.
// A vertex: position (3), normal (3), material slot (render/gliderMesh.js SLOT: the GLB's material names), u, c (its UV map). The wing's
// u is its span (−1 left tip … 1 right tip) and c its chord (0 the leading edge … 1 the trailing edge; negative on the lower skin): the
// wing bends up with the load in the vertex shader and its hinge lines are the shader's. The tail's u, c are its span and chord (the
// same sign rule); the canopy's u runs across it (0 and 1 its sills), c along it (0 its front, 1 its back).
//   SAIL_GLB.airframe, SAIL_GLB.cockpit      the models' URLs
//   loadSailplane(fetchFn) → Promise          fetches the airframe once (the air pack's load waits on it); sailplaneBytes() then has it
//   buildSailMesh(glb) → { data, count, tris, runs: { near, inside, proxy, mid, far, glass, glassMid, head }, parts, planform, wingY }
//     glb: the airframe's bytes; inside: the cockpit seen through the glass (the cockpit model takes its place in the cockpit view);
//     glass, glassMid: the canopy (drawn after the solids, see-through: render/glider.js 'glider-glass'), not in near or mid;
//     proxy: the pilot's stand-in, head: the pilot's sculpted head in the head's frame (render/pilotHead.js), drawn with the figure only;
//     parts: each moving part's node by name ({ pivot, axis }: its hinge, the airframe's frame)
//   buildSailCockpit(glb) → { data, count, tris, runs: { cockpit } }   the cockpit model (the eye's view only)
//   sailTargets() → the seated pilot's targets (render/figureRig.js) in this frame; sailHead(k, out) the head's frame without the figure
//   sailPoints() → the fuselage's line from the nose to the tail (the shadow's capsule: render/glider.js SHAPES)
//   wingAt(s, c, up) → a point of the wing's skin (up true: the top)   bodyAt(z) → { yc, a, top, low }: the fuselage's section at z
//   podAt(i, j) → a point of the instrument pod's shroud (i round its outline, j from its visor forward)
import { meshBuilder, SLOT, VF } from './gliderMesh.js';
import { parseGlb, sceneNodes, meshPrimitives, materialOf } from '../engine/gltf.js';
import { buildPilotHead } from './pilotHead.js';

const DEG = Math.PI / 180;
// the airbrakes: a plate on each wing's top skin under the airbrake's cover (render/glider.js AIRBRAKE: 30 to 42 % of the half span, at
// half the chord), h m tall when out, t m thick; built standing, its height share in c past SPOILER.code (the shader folds it into the
// skin by the pose's spoiler: 0 in, 1 out)
export const SPOILER = Object.freeze({ s: Object.freeze([0.31, 0.41]), c: 0.5, h: 0.14, t: 0.008, code: 10 });
export const WING = Object.freeze({ spanM: 15, root: 1.12, brk: 0.90, tip: 0.48, brkAt: 0.55, quarterZ: -0.02, y: 0.05, dihedralDeg: 3, washoutDeg: 2,
  thick: Object.freeze([0.145, 0.13]), camber: 0.035, camberAt: 0.4, tipFrom: 0.955 });
// the fuselage's sections along z: (z, centre y, half width, half height over the centre, half height under it); the nose rounds off
// ahead of the first row to noseZ
export const BODY = Object.freeze({ noseZ: -2.75, e: 2.3, rows: Object.freeze([
  [-2.45, -0.12, 0.21, 0.15, 0.23], [-2.15, -0.10, 0.27, 0.21, 0.32], [-1.70, -0.08, 0.31, 0.32, 0.36], [-1.10, -0.08, 0.32, 0.33, 0.39],
  [-0.50, -0.06, 0.31, 0.33, 0.39], [0.00, -0.05, 0.28, 0.31, 0.37], [0.60, -0.02, 0.21, 0.24, 0.29], [1.30, 0.03, 0.145, 0.165, 0.19],
  [2.20, 0.07, 0.11, 0.12, 0.13], [3.20, 0.10, 0.088, 0.095, 0.10], [4.00, 0.12, 0.075, 0.085, 0.085], [4.35, 0.13, 0.03, 0.04, 0.04],
].map(Object.freeze)) });
// the canopy over the cockpit (z0 … z1), its bubble's height over the fuselage's top at its peak (at peakAt along it)
export const CANOPY = Object.freeze({ z0: -2.30, z1: -0.50, bulgeM: 0.16, peakAt: 0.70, panelZ: -1.78 });
// the compass on its post on the pod's top (m): the post's foot behind the face (back), its height and radius; the bowl's radius and
// depth in its squared housing (box: the housing's half width in the bowl's radius); tilted back toward the pilot by tiltDeg; its face
// (u, c: −1 … 1 across it) drawn by the shader with the card turning to the heading
export const COMPASS = Object.freeze({ back: 0.07, r: 0.034, depth: 0.05, tiltDeg: 62, postM: 0.07, postR: 0.009, box: 1.35 });
// the yaw string: red wool taped on the glass's front ahead of the pilot (from z0 + at, len long, w wide, in n pieces; its tape's half
// size), its free end trailing aft; it streams in the airflow (flutterM: its free end's flutter at 30 m/s) and swings with the slip
// (render/yawString.js; the vertex shader, render/glider.js)
export const YAW_STRING = Object.freeze({ at: 0.25, len: 0.22, w: 0.004, n: 8, tapeM: 0.009, flutterM: 0.003 });
// the winglets (m): each rises from the wing's section at `from` (its span share) on a bend of bendM to h over it, canted out cantDeg
// from upright, its chord down to tipChord and its leading edge swept back sweepM at the top
export const WINGLET = Object.freeze({ from: 0.973, h: 0.42, bendM: 0.14, cantDeg: 12, tipChord: 0.2, sweepM: 0.22 });
// the gear doors on the belly over each bay (SAIL_GEAR.door: their half sizes): two a bay, each hinged at its outer edge, gapM proud of
// the skin, their seam seamM; code: the shader's mark in c (with the hinge's depth); openDeg: how far they swing open with the wheel down
export const DOOR = Object.freeze({ code: 30, gapM: 0.002, seamM: 0.004, openDeg: 84 });
// the instrument pod: a narrow moulded box sitting low ahead of the pilot's knees, its black face at CANOPY.panelZ (PANEL_POD: half wide at its
// foot y0, its top an arch up to top: a superellipse of power e), its flocked shroud running forward from a visor visorM proud of the
// face to the coaming at the canopy's front frame, narrowing and dropping (to frontHalf wide, dropM lower) to stay under the glass; the
// coaming closes the nose's inside at the frame (CANOPY.z0), so beside the pod the tub's walls and the side glass show, as in the seat
// of a club sailplane
// its round instruments (render/glider.js PANEL paints their faces): the vario low on the left, the airspeed high right of the middle,
// the altimeter low on the right, each [x, y, radius] in the face's plane; each bezel a tube bezelR round standing bezelM proud
export const PANEL_POD = Object.freeze({ half: 0.25, y0: -0.11, top: 0.13, e: 3, visorM: 0.035, lipH: 0.02, frontHalf: 0.19, dropM: 0.08, bezelR: 0.004, bezelM: 0.006,
  gauges: Object.freeze([[-0.17, -0.035, 0.04], [0.065, 0.045, 0.04], [0.16, -0.04, 0.036]].map(Object.freeze)) });
// the canopy's frame: its rails along the sills (in: how far inside the fuselage's widest line they run) and its bow over the coaming,
// a tube frameR round (m)
export const SILL = Object.freeze({ in: 0.016, frameR: 0.02 });
// the tail: the fin (its root on the boom, its top under the stabiliser), the stabiliser on the fin's top; the rudder and elevator hinge
// lines are the shader's (render/glider.js)
export const TAIL = Object.freeze({ finRoot: Object.freeze({ y: 0.17, z0: 3.50, c: 0.85 }), finTop: Object.freeze({ y: 0.92, z0: 3.80, c: 0.56 }), finThick: 0.11,
  stabSpanM: 2.9, stabRoot: 0.60, stabTip: 0.36, stabThick: 0.10, bullet: Object.freeze({ ahead: 0.16, behind: 0.0, half: Object.freeze([0.05, 0.045]) }) });
export const WHEELS = Object.freeze({ main: Object.freeze({ z: 0.05, r: 0.19, w: 0.10 }), nose: Object.freeze({ z: -1.95, r: 0.10, w: 0.06, rise: 0.06 }), footY: -0.58 });
// the pilot, reclined: the hips low in the seat, the feet on the pedals, the right hand on the stick
// (the chest leanDeg aft of upright over a pelvis pelvisDeg aft: the back lies along the seat, so only the head, the shoulders and the
// harness's straps show over the sills), the head held toward level by headLevel against the headrest
export const SEAT = Object.freeze({ hip: Object.freeze([0, -0.39, -1.18]), leanDeg: 54, pelvisDeg: 34, headLevel: 0.8, head: Object.freeze([0, 0.096, -0.76]), stick: Object.freeze([0.02, -0.17, -1.47]) });

// what the pilot lies against, in the chest's frame (along: up the back from the hip by SEAT.leanDeg; behind: aft of that line, m;
// across: half widths, m): the parachute pack worn on the back (its harness's container: a padded slab), the moulded seat shell behind
// it (its sides curling forward round the pack), the headrest's pad behind the head on its post from the shell's top. Each a rounded
// slab: [along0, along1], [behind0, behind1], half width, the power that squares it (2 an ellipse, more a box); u codes the part
export const SEAT_BACK = Object.freeze({
  chute: Object.freeze({ along: Object.freeze([0.18, 0.76]), behind: Object.freeze([0.095, 0.19]), half: 0.205, e: 5, u: 1 }),
  shell: Object.freeze({ along: Object.freeze([0.25, 0.72]), behind: Object.freeze([0.19, 0.215]), half: 0.22, e: 6, u: 0, curl: 0.07 }),
  rest: Object.freeze({ along: Object.freeze([0.65, 0.81]), behind: Object.freeze([-0.048, 0.012]), half: 0.095, e: 4, u: 2 }),
  post: Object.freeze({ r: 0.012, u: 3 }) });
export const SEAT_PART = Object.freeze({ shell: 0, chute: 1, rest: 2, post: 3 });
// a point of the chest's frame in the airframe's
export function seatPt(along, behind, x = 0) {
  const a = SEAT.leanDeg * DEG, H = SEAT.hip;
  return [x, H[1] + along * Math.cos(a) - behind * Math.sin(a), H[2] + along * Math.sin(a) + behind * Math.cos(a)];
}

// the cockpit's handles in the colour code every glider pilot knows: the airbrake's blue lever on the left wall by the pilot's left
// hand, the trim's green lever ahead of it, the tow release's yellow T under the pod's middle, a red canopy lock on each sill; each
// a lever (from, to, its radius) and its knob (radius, length) past its end (m, this frame); the release's T a bar across its end (half
// length, radius)
// the rudder pedals (m, this frame): each plate's centre across (x), up (y) and along (z, just ahead of the feet's soles), its width
// across and its height
export const PEDALS = Object.freeze({ x: 0.085, y: -0.225, z: -2.13, w: 0.08, h: 0.11 });
export const KNOB_CODE = Object.freeze({ airbrake: 0, release: 1, canopy: 2, trim: 3 });
export const KNOBS = Object.freeze([
  { code: 'airbrake', from: [-0.27, -0.18, -1.24], to: [-0.25, -0.12, -1.37], lever: 0.009, knob: [0.016, 0.04] },
  { code: 'trim', from: [-0.27, -0.19, -1.50], to: [-0.25, -0.12, -1.54], lever: 0.006, knob: [0.012, 0.03] },
  { code: 'release', from: [0, -0.155, -1.79], to: [0, -0.155, -1.75], lever: 0.005, knob: [0.011, 0.02], tee: [0.032, 0.008] },
  { code: 'canopy', from: [0.285, -0.09, -1.02], to: [0.25, -0.085, -0.98], lever: 0.006, knob: [0.011, 0.025] },
  { code: 'canopy', from: [-0.285, -0.09, -1.02], to: [-0.25, -0.085, -0.98], lever: 0.006, knob: [0.011, 0.025] },
].map(Object.freeze));
// each handle's moulded shape: its radius (a share of the knob's) at shares of its length from the lever: the airbrake's and the
// trim's long grips swelling under the fingers to a rounded end, the release's neck under its T, the canopy locks' short tapered knobs;
// the last station ends on the axis (the knob's end closed)
export const KNOB_SHAPE = Object.freeze({
  airbrake: [[0, 0.65], [0.12, 0.9], [0.35, 1.0], [0.6, 0.92], [0.82, 1.0], [0.94, 0.8], [1, 0]],
  trim: [[0, 0.7], [0.2, 1.0], [0.7, 0.95], [0.9, 0.75], [1, 0]],
  release: [[0, 0.45], [0.25, 0.5], [0.45, 0.95], [0.7, 1.0], [0.9, 0.75], [1, 0]],
  canopy: [[0, 0.8], [0.5, 1.0], [0.85, 0.85], [1, 0]],
});
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sp = (v, e) => Math.sign(v) * Math.abs(v) ** (2 / e);

// ── the wing ──
const HALF = WING.spanM / 2;
export function chordAt(s) {
  const a = Math.abs(s), base = a < WING.brkAt ? lerp(WING.root, WING.brk, a / WING.brkAt) : lerp(WING.brk, WING.tip, (a - WING.brkAt) / (1 - WING.brkAt));
  const t = a > WING.tipFrom ? (a - WING.tipFrom) / (1 - WING.tipFrom) : 0;
  return base * (1 - 0.45 * t * t);   // the tip rounds off in plan
}
const tipK = (s) => { const a = Math.abs(s); return a > WING.tipFrom ? Math.sqrt(Math.max(0, 1 - ((a - WING.tipFrom) / (1 - WING.tipFrom)) ** 2)) : 1; };
// the section's top and bottom at chord c (fractions of the chord), the NACA four-digit thickness form on a camber line
function section(s, c) {
  const t = lerp(WING.thick[0], WING.thick[1], Math.abs(s)) * tipK(s), m = WING.camber, p = WING.camberAt;
  const yt = 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
  const yc = c < p ? (m / (p * p)) * (2 * p * c - c * c) : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * c - c * c);
  return [yc + yt, yc - yt];
}
const leZ = (s) => WING.quarterZ - 0.25 * chordAt(s);
export function wingAt(s, c, up) {
  const ch = chordAt(s), a = Math.abs(s), [yu, yl] = section(s, c);
  const wash = Math.tan(WING.washoutDeg * DEG * a) * (c - 0.25) * ch;   // the tip's trailing edge up against its leading edge
  return [s * HALF, WING.y + a * HALF * Math.tan(WING.dihedralDeg * DEG) + (up ? yu : yl) * ch + wash, leZ(s) + c * ch];
}
export const SAIL_PLANFORM = Object.freeze([[0, leZ(0)], [HALF, leZ(1)], [HALF, leZ(1) + chordAt(1)], [0, leZ(0) + chordAt(0)], [-HALF, leZ(1) + chordAt(1)], [-HALF, leZ(1)]].map(Object.freeze));

// ── the fuselage ──
// its section at z: the rows interpolated on a Catmull-Rom spline, the nose rounding off as an ellipse ahead of the first row
// the root fairing's radius (m) at the chord's middle, tapering to nothing at the leading and trailing edges (taper: the power on the
// chord's sine)
export const ROOT_FILLET = Object.freeze({ r: 0.09, taper: 0.6 });
// the fuselage's half width at height y over its section at z (its superellipse)
export function bodyHalfAt(z, y) {
  const b = bodyAt(z), h = y > b.yc ? b.top + bulgeAt(z) : b.low, q = Math.min(1, Math.abs(y - b.yc) / h);
  return b.a * Math.max(0, 1 - q ** BODY.e) ** (1 / BODY.e);
}
// a point of the root fairing (the right side; i along the root chord, j from the wing's skin to the fuselage's side; up: over the wing)
export function filletAt(i, j, up) {
  const sgn = up ? 1 : -1, z0 = wingAt(0, i, up)[2], sec = bodyAt(z0);
  // over the wing the fillet stays under half the room to the fuselage's top (the wing sits high on the body)
  const x0 = bodyHalfAt(z0, WING.y), room = up ? (sec.yc + sec.top + bulgeAt(z0) - wingAt(x0 / HALF, i, up)[1]) / 2 : Infinity;
  const R = Math.min(ROOT_FILLET.r, room) * Math.sin(Math.PI * i) ** ROOT_FILLET.taper;
  const w = wingAt((x0 + R) / HALF, i, up);
  const xc = bodyHalfAt(w[2], w[1]), xt = bodyHalfAt(w[2], w[1] + sgn * R);
  const p0 = [xc + R, w[1]], p1 = [xc, w[1]], p2 = [xt, w[1] + sgn * R], a = (1 - j) * (1 - j), b = 2 * j * (1 - j), c = j * j;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], w[2]];
}
export function bodyAt(z) {
  const R = BODY.rows, n = R.length;
  if (z <= R[0][0]) { const k = Math.sqrt(Math.max(0, 1 - ((R[0][0] - z) / (R[0][0] - BODY.noseZ)) ** 2)); return { yc: R[0][1], a: R[0][2] * k, top: R[0][3] * k, low: R[0][4] * k }; }
  let i = 0; while (i < n - 2 && z > R[i + 1][0]) i++;
  const t = Math.max(0, Math.min(1, (z - R[i][0]) / (R[i + 1][0] - R[i][0])));
  const at = (k) => { const p0 = R[Math.max(0, i - 1)][k], p1 = R[i][k], p2 = R[i + 1][k], p3 = R[Math.min(n - 1, i + 2)][k];
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t); };
  return { yc: at(1), a: at(2), top: at(3), low: at(4) };
}
const bodyPt = (z, phi, lift = 0) => { const b = bodyAt(z), sn = Math.sin(phi); return [b.a * sp(Math.cos(phi), BODY.e), b.yc + (sn > 0 ? b.top + lift : b.low) * sp(sn, BODY.e), z]; };
// the canopy's bubble over the fuselage's top at z (0 at its ends, bulgeM at its peak)
export const bulgeAt = (z) => { const t = (z - CANOPY.z0) / (CANOPY.z1 - CANOPY.z0); if (t <= 0 || t >= 1) return 0; const k = t < CANOPY.peakAt ? t / CANOPY.peakAt : (1 - t) / (1 - CANOPY.peakAt); return CANOPY.bulgeM * Math.sin((Math.PI / 2) * k) ** 0.8; };

// the pod's point round its outline (i: 0 the right foot, over the top, 1 the left foot) and along (j: 0 its visor's lip over the face,
// 1 its front at the coaming)
export function podAt(i, j) {
  const ph = Math.PI * i, z = lerp(CANOPY.panelZ + PANEL_POD.visorM, CANOPY.z0 + 0.005, j), h = lerp(PANEL_POD.half, PANEL_POD.frontHalf, j), top = PANEL_POD.top - PANEL_POD.dropM * j;
  return [h * sp(Math.cos(ph), PANEL_POD.e), PANEL_POD.y0 + (top - PANEL_POD.y0) * sp(Math.abs(Math.sin(ph)), PANEL_POD.e), z];
}

// ── the pilot ──
// the cockpit's sun (COCKPIT_SUN_WGSL, the airframe's frame), for the tub, its handles and the seated pilot: a point over the sills
// under the bubble takes the sun through the acrylic (glass); a point in the cockpit under
// the sills (the canopy's widest line: the section's centre height and half width, render/sailplaneMesh.js BODY) is lit where its ray
// to the sun climbs out over them between the canopy's front and rear frames, through the smoked acrylic (glass: its
// share); the edge soft by soft m, wider by spread m a metre along the ray (the sun's disc, the sills' rounding)
export const COCKPIT_SUN = Object.freeze({ glass: 0.72, soft: 0.006, spread: 0.012 });
const w4 = (x) => x.toFixed(4);
export const COCKPIT_SUN_WGSL = `
// the fuselage's section at z (the centre's height, the half width, the half height over the centre: BODY's rows, linear between
// them), the canopy's bubble over the cockpit
fn sailSec(z: f32) -> vec3f {
  var s = vec3f(${w4(BODY.rows[0][1])}, ${w4(BODY.rows[0][2])}, ${w4(BODY.rows[0][3])});
${BODY.rows.slice(1).map((r, i) => `  s = mix(s, vec3f(${w4(r[1])}, ${w4(r[2])}, ${w4(r[3])}), clamp((z - (${w4(BODY.rows[i][0])})) / ${w4(r[0] - BODY.rows[i][0])}, 0.0, 1.0));`).join('\n')}
  let t = clamp((z - (${w4(CANOPY.z0)})) / ${w4(CANOPY.z1 - CANOPY.z0)}, 0.0, 1.0);
  let k = select((1.0 - t) / ${w4(1 - CANOPY.peakAt)}, t / ${w4(CANOPY.peakAt)}, t < ${w4(CANOPY.peakAt)});
  return s + vec3f(0.0, 0.0, ${w4(CANOPY.bulgeM)} * pow(sin(1.5708 * clamp(k, 0.0, 1.0)), 0.8));
}
fn cockpitSun(p: vec3f, s: vec3f) -> f32 {
  let s0 = sailSec(p.z);
  if (abs(p.x) >= s0.y || p.z > ${w4(CANOPY.z1)}) { return 1.0; }
  // over the sills, under the bubble (the pilot's head and shoulders): the sun through the smoked acrylic
  if (p.y >= s0.x) { return select(1.0, ${w4(COCKPIT_SUN.glass)}, p.y < s0.x + s0.z && p.z > ${w4(CANOPY.z0)}); }
  if (s.y <= 0.01) { return 0.0; }
  var t = (s0.x - p.y) / s.y; var q = p + s * t;
  let s1 = sailSec(q.z); t = max((s1.x - p.y) / s.y, 0.0); q = p + s * t;
  let w = ${w4(COCKPIT_SUN.soft)} + ${w4(COCKPIT_SUN.spread)} * t;
  let side = 1.0 - smoothstep(-w, w, abs(q.x) - s1.y);
  let fore = smoothstep(${w4(CANOPY.z0)} - w, ${w4(CANOPY.z0)} + w, q.z);
  let aft = 1.0 - smoothstep(${w4(CANOPY.z1)} - w, ${w4(CANOPY.z1)} + w, q.z);
  return side * fore * aft * ${w4(COCKPIT_SUN.glass)};
}`;
export function sailTargets() {
  const lean = SEAT.leanDeg * DEG, H = SEAT.hip;
  return {
    hip: H.slice(), up: [0, Math.cos(lean), Math.sin(lean)], pelvisUp: [0, Math.cos(SEAT.pelvisDeg * DEG), Math.sin(SEAT.pelvisDeg * DEG)], across: [1, 0, 0],
    // the left hand rests on the thigh by the airbrake lever, the right holds the stick between the knees
    hands: [[-0.15, -0.24, -1.42], [SEAT.stick[0] + 0.01, SEAT.stick[1] - 0.02, SEAT.stick[2] + 0.02]],
    elbowPole: [[-1, -0.6, 0.6], [1, -0.6, 0.6]], palm: [[0.4, -0.3, -1], [-0.6, 0, -0.6]],
    feet: [[-0.085, -0.235, -2.06], [0.085, -0.235, -2.06]],
    kneePole: [[-0.15, 1, -0.2], [0.15, 1, -0.2]], footFwds: [[-0.05, 0.5, -1], [0.05, 0.5, -1]], footTurn: 0.05,
    headLevel: SEAT.headLevel, headUp: [0, 1, 0.1], armReach: 1.0,
  };
}
export function sailHead(k, out) {
  const x = [-1, 0, 0], y = [0, 1, 0], z = [0, 0, -1], p = SEAT.head;
  for (let r = 0; r < 3; r++) { out[r * 4] = x[r]; out[r * 4 + 1] = y[r]; out[r * 4 + 2] = z[r]; out[r * 4 + 3] = p[r]; }
  return out;
}
export const sailPoints = () => [[0, -0.1, BODY.noseZ + 0.2], [0, -0.05, -1.0], [0, 0, 1.0], [0, 0.12, 4.2]];


// ── the models ──
export const SAIL_GLB = Object.freeze({ airframe: new URL('../assets/gliders/sailplane.glb', import.meta.url), cockpit: new URL('../assets/gliders/sailplane-cockpit.glb', import.meta.url) });
let airframeBytes = null, airframeLoad = null;
export function loadSailplane(fetchFn = globalThis.fetch) {
  airframeLoad ??= fetchFn(SAIL_GLB.airframe).then((r) => { if (!r.ok) throw new Error(`sailplane model: ${r.status}`); return r.arrayBuffer(); })
    .then((b) => { airframeBytes = b; return b; }, (e) => { airframeLoad = null; throw e; });
  return airframeLoad;
}
export function sailplaneBytes() {
  if (!airframeBytes) throw new Error('the sailplane model is not loaded');
  return airframeBytes;
}
// the GLB's triangles as the game's vertices, gathered by the group each node hangs under (its root's name): positions and normals
// carried into the airframe's frame by the node's transform, the slot by the material's name, u and c from the UV map; moving parts
// (a node with an axis in its extras) by name with their hinge
function readModel(glb) {
  const g = parseGlb(glb), groups = {}, parts = {};
  const nodes = sceneNodes(g), byIndex = new Map(nodes.map((n) => [n.index, n]));
  const rootOf = (n) => { while (n.parent != null) n = byIndex.get(n.parent); return n.name; };
  for (const n of nodes) {
    const ex = g.json.nodes[n.index].extras;
    if (ex?.axis) parts[n.name] = { pivot: [n.world[12], n.world[13], n.world[14]], axis: ex.axis };
    if (n.mesh == null) continue;
    const out = (groups[rootOf(n)] ??= []), W = n.world;
    for (const pr of meshPrimitives(g, n.mesh)) {
      const slot = SLOT[materialOf(g, pr.material).name];
      if (slot == null) throw new Error(`sailplane model: no slot ${materialOf(g, pr.material).name}`);
      const P = pr.attributes.POSITION.array, N = pr.attributes.NORMAL.array, T = pr.attributes.TEXCOORD_0.array;
      const idx = pr.indices ? pr.indices.array : Array.from({ length: P.length / 3 }, (_, i) => i);
      for (const i of idx) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2];
        out.push(W[0] * x + W[4] * y + W[8] * z + W[12], W[1] * x + W[5] * y + W[9] * z + W[13], W[2] * x + W[6] * y + W[10] * z + W[14],
          W[0] * a + W[4] * b + W[8] * c, W[1] * a + W[5] * b + W[9] * c, W[2] * a + W[6] * b + W[10] * c, slot, T[i * 2], T[i * 2 + 1]);
      }
    }
  }
  return { groups, parts };
}
// the pilot's stand-in (the figure still streaming, and the mid level): the torso reclined in the seat and the head; and the pilot's
// sculpted head (render/pilotHead.js) in the head's own frame
function pilotParts() {
  const { v, tube, push } = meshBuilder();
  const lean = SEAT.leanDeg * DEG, H = SEAT.hip, sh = [0, H[1] + 0.48 * Math.cos(lean), H[2] + 0.48 * Math.sin(lean)];
  tube(H, sh, 0.17, 0.12, 8, SLOT.sleeve, [1, 0, 0]);
  // the head: the neck and the face in skin, the cap over them (u 1: render/glider.js STAND_IN)
  const nk = [0, sh[1] + 0.04, sh[2] + 0.02], top = [0, SEAT.head[1] + 0.12, SEAT.head[2] + 0.02], brow = nk.map((x, i) => x + (top[i] - x) * 0.7);
  tube(nk, brow, 0.09, 0.10, 8, SLOT.glove, null, 1); tube(brow, top, 0.105, 0.09, 8, SLOT.trouser, null, 1);
  const proxy = v.length;
  buildPilotHead({ push }, { skin: SLOT.face, cap: SLOT.capCloth, shades: SLOT.shades });
  return { proxy: v.slice(0, proxy), head: v.slice(proxy) };
}
const ORDER = ['near', 'inside', 'proxy', 'mid', 'far', 'glass', 'glassMid', 'head'];
export function buildSailMesh(glb) {
  const { groups, parts } = readModel(glb), pilot = pilotParts(), all = { ...groups, ...pilot }, runs = {}, data = [];
  for (const k of ORDER) {
    const a = all[k];
    if (!a) throw new Error(`sailplane model: no ${k}`);
    runs[k] = { first: data.length / VF, count: a.length / VF };
    for (let i = 0; i < a.length; i++) data.push(a[i]);
  }
  const d = new Float32Array(data);
  return { data: d, count: d.length / VF, tris: (runs.near.count + runs.inside.count + runs.proxy.count) / 3, runs, parts, planform: SAIL_PLANFORM, wingY: WING.y };
}
export function buildSailCockpit(glb) {
  const { groups } = readModel(glb), a = groups.cockpit;
  if (!a) throw new Error('sailplane cockpit model: no cockpit');
  const data = new Float32Array(a);
  return { data, count: data.length / VF, tris: data.length / VF / 3, runs: { cockpit: { first: 0, count: data.length / VF } } };
}
