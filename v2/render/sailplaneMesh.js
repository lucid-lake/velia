// The sailplane and its pilot, built by code from a single-seat glass club sailplane's published figures (Wikipedia "Schleicher ASK 23":
// span 15 m, wing area 12.9 m², aspect ratio 17.4, length 7.1 m, height 1.4 m, glass-fibre and honeycomb, a T-tail, a nose wheel, a
// fixed main wheel and a tail skid; ATTRIBUTION.md "The sailplane (facts)"). No maker's shape is traced, no mark or registration.
// Pure: plain arrays, no GPU (render/glider.js uploads them; v2/tests/sailplane-mesh.test.mjs reads them).
// Frame: x starboard, y up, z aft (the nose at −z), metres, the origin at the flight model's centre of gravity (polars.js POLARS.sailplane:
// the main wheel's foot 0.58 m under it), the wing's root chord line at WING.y.
// Estimated here, not published: the double-tapered planform (root 1.12 m, 0.90 m at 55 % of the half span, tip 0.48 m; the quarter-
// chord line straight), 3° of dihedral, 2° of washout, a 14.5 % section at the root (13 % at the tip) with 3.5 % camber, the fuselage's
// sections (BODY), the canopy's bubble (CANOPY: from the widest line up, 0.16 m over the fuselage's own top at its peak, a few centimetres
// over the reclined pilot's head, and ending a hand behind the headrest), the tail
// (a fin 0.75 m tall, a stabiliser of 2.9 m on its top), the wheels' sizes.
// A vertex: position (3), normal (3), material slot (render/gliderMesh.js SLOT), u, c. The wing's u is its span (−1 left tip … 1 right
// tip) and c its chord (0 the leading edge … 1 the trailing edge; negative on the lower skin): the wing bends up with the load in the
// vertex shader and its hinge lines are the shader's. The tail's u, c are its span and chord (the same sign rule); the canopy's u runs
// across it (0 and 1 its sills), c along it (0 its front, 1 its back).
//   buildSailMesh() → { data, count, tris, runs: { near, proxy, mid, far, glass, glassMid }, planform: SAIL_PLANFORM, wingY }
//     glass, glassMid: the canopy (drawn after the solids, see-through: render/glider.js 'glider-glass'), not in near or mid
//     head: the pilot's sculpted head in the head's frame (render/pilotHead.js), drawn with the figure only
//   sailTargets() → the seated pilot's targets (render/figureRig.js) in this frame; sailHead(k, out) the head's frame without the figure
//   sailPoints() → the fuselage's line from the nose to the tail (the shadow's capsule: render/glider.js SHAPES)
//   wingAt(s, c, up) → a point of the wing's skin (up true: the top)   bodyAt(z) → { yc, a, top, low }: the fuselage's section at z
//   hoodAt(i, j) → a point of the glare shield (i across, j from its lip forward)
import { meshBuilder, SLOT, VF } from './gliderMesh.js';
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
  [-2.45, -0.12, 0.21, 0.20, 0.23], [-2.15, -0.10, 0.27, 0.27, 0.32], [-1.70, -0.08, 0.31, 0.32, 0.36], [-1.10, -0.08, 0.32, 0.33, 0.39],
  [-0.50, -0.06, 0.31, 0.33, 0.39], [0.00, -0.05, 0.28, 0.31, 0.37], [0.60, -0.02, 0.21, 0.24, 0.29], [1.30, 0.03, 0.145, 0.165, 0.19],
  [2.20, 0.07, 0.11, 0.12, 0.13], [3.20, 0.10, 0.088, 0.095, 0.10], [4.00, 0.12, 0.075, 0.085, 0.085], [4.35, 0.13, 0.03, 0.04, 0.04],
].map(Object.freeze)) });
// the canopy over the cockpit (z0 … z1), its bubble's height over the fuselage's top at its peak (at peakAt along it)
export const CANOPY = Object.freeze({ z0: -2.30, z1: -0.50, bulgeM: 0.16, peakAt: 0.70, panelZ: -1.78, panelTop: 0.06 });
// the glare shield: a moulded visor over the panel, flocked black, sill to sill: its lip an arch over the panel's outline (backM behind
// the panel over the middle, a little less at the sides, lipY high at the top, down to the panel's foot at the sides; its rim lipH deep,
// facing the pilot), its top running straight forward to the canopy's front frame just inside the glass, so from the seat the panel
// sits in its shade and nothing of the nose's inside shows; the canopy's frame (its rim inside the glass: frameR round), and the yaw
// string taped on the glass's front ahead of the pilot (wool: from z0 + at, len long, its free end trailing aft)
// the compass on the glare shield's top (m): its place along the shield (j of hoodAt from the lip), its bowl's radius and depth; tilted
// back toward the pilot by tiltDeg; its face (u, c: −1 … 1 across it) drawn by the shader with the card turning to the heading, under
// a domed glass (dome: how far its rim's normal leans out)
export const COMPASS = Object.freeze({ j: 0.16, r: 0.03, depth: 0.035, tiltDeg: 55, dome: 0.8 });
// the sills: how far inside the fuselage's widest line their rail runs (m)
export const SILL = Object.freeze({ in: 0.016 });
export const HOOD = Object.freeze({ backM: 0.12, lipY: 0.078, lipH: 0.022, frameR: 0.02, wool: Object.freeze({ at: 0.035, len: 0.12, w: 0.004 }) });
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
// hand, the trim's green lever ahead of it, the tow release's yellow knob under the panel's left, a red canopy lock on each sill; each
// a lever (from, to, its radius) and its knob (radius, length) past its end (m, this frame)
// the rudder pedals (m, this frame): each plate's centre across (x), up (y) and along (z, just ahead of the feet's soles), its width
// across and its height
export const PEDALS = Object.freeze({ x: 0.085, y: -0.225, z: -2.13, w: 0.08, h: 0.11 });
export const KNOB_CODE = Object.freeze({ airbrake: 0, release: 1, canopy: 2, trim: 3 });
export const KNOBS = Object.freeze([
  { code: 'airbrake', from: [-0.27, -0.18, -1.24], to: [-0.25, -0.12, -1.37], lever: 0.009, knob: [0.016, 0.04] },
  { code: 'trim', from: [-0.27, -0.19, -1.50], to: [-0.25, -0.12, -1.54], lever: 0.006, knob: [0.012, 0.03] },
  { code: 'release', from: [-0.12, -0.19, -1.76], to: [-0.12, -0.19, -1.71], lever: 0.005, knob: [0.016, 0.022] },
  { code: 'canopy', from: [0.285, -0.09, -1.02], to: [0.25, -0.085, -0.98], lever: 0.006, knob: [0.011, 0.025] },
  { code: 'canopy', from: [-0.285, -0.09, -1.02], to: [-0.25, -0.085, -0.98], lever: 0.006, knob: [0.011, 0.025] },
].map(Object.freeze));
// each handle's moulded shape: its radius (a share of the knob's) at shares of its length from the lever: the airbrake's and the
// trim's long grips swelling under the fingers to a rounded end, the release's ball on a neck, the canopy locks' short tapered knobs;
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

// the glare shield's point across (i: 0 the right sill, 1 the left) and along (j: 0 its lip over the panel, 1 its front under the canopy's
// front frame): a squared arch (a flat top, rounded shoulders, its feet at the sills) from the lip's arch to the front frame's
export function hoodAt(i, j) {
  const ph = Math.PI * i, c = Math.cos(ph), s = Math.abs(Math.sin(ph)), ax = Math.sign(c) * Math.abs(c) ** 0.6, ay = s ** 0.45;
  const bp = bodyAt(CANOPY.panelZ), y0 = bp.yc - 0.05, lipZ = CANOPY.panelZ + HOOD.backM * (0.75 + 0.25 * s);
  const zf = CANOPY.z0 + 0.02, bf = bodyAt(zf);
  const lip = [bp.a * 0.92 * ax, y0 + (HOOD.lipY - y0) * ay, lipZ], front = [bf.a * 0.95 * ax, bf.yc + (bf.top - 0.012) * ay, zf];
  return [lerp(lip[0], front[0], j), lerp(lip[1], front[1], j), lerp(lip[2], front[2], j)];
}

// ── the pilot ──
// the cockpit's sun (COCKPIT_SUN_WGSL, the airframe's frame), for the tub, its handles and the seated pilot: a point over the sills
// under the bubble takes the sun through the acrylic (glass); a point in the cockpit under
// the sills (the canopy's widest line: the section's centre height and half width, render/sailplaneMesh.js BODY) is lit where its ray
// to the sun climbs out over them between the glare shield's lip and the canopy's rear frame, through the smoked acrylic (glass: its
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
  let fore = smoothstep(${w4(CANOPY.panelZ + HOOD.backM)} - w, ${w4(CANOPY.panelZ + HOOD.backM)} + w, q.z);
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

export function buildSailMesh() {
  const { v, grid, tube, loft, cap, run, push } = meshBuilder();
  const Z0 = BODY.noseZ, Z1 = BODY.rows[BODY.rows.length - 1][0];
  const zAt = (j) => Z0 + (Z1 - Z0) * j;
  // the wing: the skin wrapped round its section, the trailing edge to the leading edge over the top and back under (j), root to tip (i)
  const wing = (nu, nv) => grid((i, j) => { const ph = 2 * Math.PI * j, c = (1 + Math.cos(ph)) / 2; return wingAt(i, c, j < 0.5); }, nu, nv, () => SLOT.sailWing,
    { uv: (i, j) => [i, (j < 0.5 ? 1 : -1) * (1 + Math.cos(2 * Math.PI * j)) / 2], flip: true });
  // the fuselage below its widest line along its length, and above it ahead of and behind the canopy (the canopy is the glass)
  const lower = (nu, nv) => grid((i, j) => bodyPt(zAt(j), Math.PI + Math.PI * i), nu, nv, () => SLOT.sailBody, { both: false, flip: true });
  const upper = (za, zb, nu, nv) => grid((i, j) => bodyPt(lerp(za, zb, j), Math.PI * i), nu, nv, () => SLOT.sailBody, { both: false, flip: true });
  // the canopy: from the widest line up, the fuselage's top plus the bubble; u across (0 the right sill), c along
  const glass = (nu, nv) => grid((i, j) => { const z = lerp(CANOPY.z0, CANOPY.z1, j); return bodyPt(z, Math.PI * i, bulgeAt(z)); }, nu, nv, () => SLOT.glass, { both: false, flip: true, uv: (i, j) => [i, j] });
  // a lifting surface of the tail between two sections: root (r) and tip (t) each { p: [x, y, z] of the leading edge, c chord, a: the
  // span's axis (the thickness's way is the other) }
  const surface = (root, tip, axis, thick, nu, nv, both) => grid((i, j) => {
    const ph = 2 * Math.PI * j, c = (1 + Math.cos(ph)) / 2, yt = 5 * thick * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4) * (j < 0.5 ? 1 : -1);
    const ch = lerp(root.c, tip.c, i), le = root.p.map((q, k) => lerp(q, tip.p[k], i)), tk = i > 0.9 ? Math.sqrt(Math.max(0, 1 - ((i - 0.9) / 0.1) ** 2)) : 1;
    const p = [le[0], le[1], le[2] + c * ch]; p[axis] += yt * ch * tk; return p;
  }, nu, nv, () => SLOT.sailTail, { both, flip: true, uv: (i, j) => [i, (j < 0.5 ? 1 : -1) * (1 + Math.cos(2 * Math.PI * j)) / 2] });
  const fin = (nu, nv) => surface({ p: [0, TAIL.finRoot.y, TAIL.finRoot.z0], c: TAIL.finRoot.c }, { p: [0, TAIL.finTop.y, TAIL.finTop.z0], c: TAIL.finTop.c }, 0, TAIL.finThick, nu, nv, false);
  const stabY = TAIL.finTop.y + 0.02, sw = 0.10;
  // the T-tail's bullet: the fairing where the stabiliser sits on the fin's top, a slim body from ahead of the stabiliser's leading
  // edge back to its trailing edge (TAIL.bullet: its length's share ahead, its half width and height), so the two read as one moulding
  const bullet = (n) => { const B = TAIL.bullet, z0 = TAIL.finTop.z0 - 0.04 - B.ahead, z1 = TAIL.finTop.z0 - 0.04 + TAIL.stabRoot + B.behind;
    loft([0, 0.08, 0.3, 0.55, 0.8, 1].map((t) => { const k = Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.04)) ** 0.5 * (t < 0.6 ? 1 : 1 - 0.75 * ((t - 0.6) / 0.4) ** 1.5);
      return { y: stabY + 0.005, a: B.half[0] * k, b: B.half[1] * k, z: lerp(z0, z1, t), e: 2 }; }), SLOT.sailBody, n); };
  const stab = (nu, nv) => surface({ p: [0, stabY, TAIL.finTop.z0 - 0.04], c: TAIL.stabRoot }, { p: [TAIL.stabSpanM / 2, stabY + 0.03, TAIL.finTop.z0 - 0.04 + sw], c: TAIL.stabTip }, 1, TAIL.stabThick, nu, nv, true);
  // a wheel: the tyre as a short drum with its sides, half in the fuselage; its foot rise over the main wheel's foot (the nose wheel
  // clears the ground while the sailplane sits level on its main wheel)
  const wheel = (W, seg) => {
    const y = WHEELS.footY + (W.rise ?? 0) + W.r;
    tube([-W.w / 2, y, W.z], [W.w / 2, y, W.z], W.r, W.r, seg, SLOT.tyre, [0, 0, 1]);
    for (const sx of [-1, 1]) for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * 2 * Math.PI, a1 = ((k + 1) / seg) * 2 * Math.PI, x = (sx * W.w) / 2;
      push([x, y, W.z], [sx, 0, 0], SLOT.tyre); push([x, y + Math.sin(a0) * W.r, W.z + Math.cos(a0) * W.r], [sx, 0, 0], SLOT.tyre); push([x, y + Math.sin(a1) * W.r, W.z + Math.cos(a1) * W.r], [sx, 0, 0], SLOT.tyre);
    }
  };
  // the cockpit: its tub inside the lower skin from the nose (dark: the legs' well under the panel too), the panel's half disc under its glare shield, the bulkhead behind the seat, the seat back
  const cockpit = (nu, nv, knobs = false) => {
    grid((i, j) => { const z = lerp(BODY.noseZ + 0.15, CANOPY.z1 - 0.02, j), p = bodyPt(z, Math.PI + Math.PI * i); const b = bodyAt(z); return [p[0] * 0.94, b.yc + (p[1] - b.yc) * 0.95, z]; }, nu, nv, () => SLOT.cockpit, { both: false, uv: (i) => [i, 0] });
    // the glare shield over it (hoodAt), forward to the canopy's front frame
    grid(hoodAt, 2 * nu, Math.max(2, nv >> 1), () => SLOT.hood, { both: false, uv: (i, j) => [i, j] });
    // its rim: the lip turned down toward the pilot (v −1: the rim's own shade, the worn edge)
    grid((i, j) => { const p = hoodAt(i, 0); return [p[0], p[1] - HOOD.lipH * j, p[2] + 0.006 * j]; }, 2 * nu, 1, () => SLOT.hood, { both: false, uv: (i) => [i, -1] });
    // the panel: the upper half of an ellipse from just under the widest line to its top (the legs pass under it to the pedals);
    // the bulkhead behind the seat closes the fuselage under the canopy's back
    const disc = (z, y0, yTop, yLow, w, slot, n) => {
      for (let k = 0; k < (yLow === y0 ? n / 2 : n); k++) {
        const ring = (q) => { const ph = Math.PI * 2 * q, sn = Math.sin(ph); return [w * sp(Math.cos(ph), BODY.e), y0 + (sn > 0 ? yTop - y0 : yLow - y0) * sp(Math.abs(sn), BODY.e) * Math.sign(sn), z]; };
        push([0, y0, z], [0, 0, 1], slot); push(ring(k / n), [0, 0, 1], slot); push(ring((k + 1) / n), [0, 0, 1], slot);
      }
    };
    { const b = bodyAt(CANOPY.panelZ), y0 = b.yc - 0.05; disc(CANOPY.panelZ, y0, CANOPY.panelTop, y0, b.a * 0.92, SLOT.panel, 2 * nu); }
    { const z = CANOPY.z1 - 0.02, b = bodyAt(z); disc(z, b.yc, b.yc + b.top + bulgeAt(z), b.yc - b.low * 0.95, b.a * 0.95, SLOT.cockpit, 2 * nu); }
    // the stick: a black rod from the floor between the knees to its grip under the right hand
    tube([SEAT.stick[0], bodyAt(SEAT.stick[2]).yc - bodyAt(SEAT.stick[2]).low * 0.9, SEAT.stick[2] - 0.05], SEAT.stick, 0.012, 0.012, 6, SLOT.frame);
    tube([SEAT.stick[0], SEAT.stick[1] - 0.06, SEAT.stick[2]], [SEAT.stick[0], SEAT.stick[1] + 0.05, SEAT.stick[2]], 0.02, 0.02, knobs ? 10 : 6, SLOT.frame);
    if (knobs) cap([SEAT.stick[0], SEAT.stick[1] + 0.05, SEAT.stick[2]], [0, 1, 0], 0.02, 0.02, 10, SLOT.frame);   // the grip's rounded top closed
    // the rudder pedals under the pilot's feet: each a plate on its arm from the floor (PEDALS, the near level only, with the handles)
    if (knobs) for (const sx of [-1, 1]) {
      const P = PEDALS, x = sx * P.x, floor = bodyAt(P.z).yc - bodyAt(P.z).low * 0.85;
      tube([x, floor, P.z + 0.04], [x, P.y, P.z], 0.008, 0.008, 6, SLOT.frame);
      tube([x - P.w / 2, P.y, P.z], [x + P.w / 2, P.y, P.z], P.h / 2, 0.006, 6, SLOT.fitting, [0, 1, 0.3]);
    }
    // the compass on the glare shield's top (COMPASS, the near level only): a black bowl (u 2) with its face toward the pilot
    if (knobs) {
      const C = COMPASS, base = hoodAt(0.5, C.j), t = C.tiltDeg * DEG, ax = [0, Math.cos(t), Math.sin(t)], top = base.map((x, i) => x + ax[i] * C.depth);
      tube([base[0], base[1] - 0.01, base[2]], top, C.r, C.r, 10, SLOT.compass, null, 2);
      const across = [1, 0, 0], up = [0, Math.sin(t), -Math.cos(t)], n = 16, at = (a, k) => top.map((x, i) => x + (across[i] * Math.cos(a) + up[i] * Math.sin(a)) * C.r * k);
      // its glass domed: the rim's normals lean out (COMPASS.dome), so the sun glints in a spot, never across the whole face
      const nAt = (a) => { const d = [0, 1, 2].map((r) => ax[r] + (across[r] * Math.cos(a) + up[r] * Math.sin(a)) * C.dome), l = Math.hypot(...d); return d.map((x) => x / l); };
      for (let k = 0; k < n; k++) {
        const a0 = (2 * Math.PI * k) / n, a1 = (2 * Math.PI * (k + 1)) / n;
        push(top, ax, SLOT.compass, 0, 0); push(at(a0, 1), nAt(a0), SLOT.compass, Math.cos(a0), Math.sin(a0)); push(at(a1, 1), nAt(a1), SLOT.compass, Math.cos(a1), Math.sin(a1));
      }
    }
    // the seat (SEAT_BACK, the near level only): the shell, the parachute pack on the pilot's back, the headrest on its post
    if (knobs) {
      const slab = (P, nu, nv) => grid((i, j) => {
        // round the slab's section (i: across and through) along its length (j), its ends closed by the same power
        const t = 2 * Math.PI * i, ph = Math.PI * (j - 0.5), ce = Math.cos(ph), se = Math.sin(ph);
        const r = sp(Math.abs(ce), P.e) * 1, x = P.half * sp(Math.cos(t), P.e) * r, th = sp(Math.sin(t), P.e) * r;
        const mid = (P.behind[0] + P.behind[1]) / 2, hw = (P.behind[1] - P.behind[0]) / 2, am = (P.along[0] + P.along[1]) / 2, ah = (P.along[1] - P.along[0]) / 2;
        // the shell's sides curl forward round the pack (curl m at its edges)
        const curl = (P.curl ?? 0) * (Math.abs(x) / P.half) ** 4;
        return seatPt(am + ah * sp(se, P.e), mid + hw * th - curl, x);
      }, nu, nv, () => SLOT.seat, { both: false, uv: () => [P.u, 0] });
      slab(SEAT_BACK.shell, 12, 8); slab(SEAT_BACK.chute, 10, 6); slab(SEAT_BACK.rest, 10, 6);
      const R = SEAT_BACK.rest, S = SEAT_BACK.shell, pb = (R.behind[1] + S.behind[0]) / 2;
      tube(seatPt(S.along[1] - 0.06, pb), seatPt(R.along[0] + 0.04, pb), SEAT_BACK.post.r, SEAT_BACK.post.r, 6, SLOT.seat, null, SEAT_BACK.post.u);
    }
    // the handles a pilot knows by colour (KNOBS, the near level only): each a black lever from its wall or the panel's foot to its knob
    if (knobs) for (const k of KNOBS) {
      tube(k.from, k.to, k.lever, k.lever, 6, SLOT.frame);
      const d = k.to.map((x, i) => x - k.from[i]), l = Math.hypot(...d), e = k.to.map((x, i) => x + (d[i] / l) * k.knob[1]);
      knob(k.to, e, k.knob[0], KNOB_SHAPE[k.code], 8, KNOB_CODE[k.code]);   // its moulded shape, its end closed, in its colour
    }
  };
  // a handle's knob turned from a to b by its profile (KNOB_SHAPE: [share of the length, share of the radius r]); its colour code in u,
  // the share of its length in c (the shader's grip rings and the thumb's rubbed end)
  function knob(a, b, r, prof, seg, code) {
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax), z = ax.map((x) => x / L);
    const u0 = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ux = [z[1] * u0[2] - z[2] * u0[1], z[2] * u0[0] - z[0] * u0[2], z[0] * u0[1] - z[1] * u0[0]];
    const ul = Math.hypot(...ux), u = ux.map((x) => x / ul), w = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]];
    const at = (k, t) => { const [s0, q] = prof[k], c = Math.cos(t), sn = Math.sin(t); return [0, 1, 2].map((i) => a[i] + z[i] * s0 * L + (u[i] * c + w[i] * sn) * q * r); };
    const nAt = (k, t) => {   // the profile's slope tilts the normal along the axis
      const k0 = Math.max(0, k - 1), k1 = Math.min(prof.length - 1, k + 1), dr = (prof[k1][1] - prof[k0][1]) * r, dz = (prof[k1][0] - prof[k0][0]) * L;
      const c = Math.cos(t), sn = Math.sin(t), rad = [0, 1, 2].map((i) => u[i] * c + w[i] * sn), n = [0, 1, 2].map((i) => rad[i] * dz - z[i] * dr), l = Math.hypot(...n);
      return n.map((x) => x / l);
    };
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
      const t0 = (i / seg) * 2 * Math.PI, t1 = ((i + 1) / seg) * 2 * Math.PI, c0 = prof[k][0], c1 = prof[k + 1][0];
      push(at(k, t0), nAt(k, t0), SLOT.knob, code, c0); push(at(k + 1, t0), nAt(k + 1, t0), SLOT.knob, code, c1); push(at(k + 1, t1), nAt(k + 1, t1), SLOT.knob, code, c1);
      push(at(k, t0), nAt(k, t0), SLOT.knob, code, c0); push(at(k + 1, t1), nAt(k + 1, t1), SLOT.knob, code, c1); push(at(k, t1), nAt(k, t1), SLOT.knob, code, c0);
    }
  }
  // the stand-in pilot (the figure still streaming, and the mid level): the torso reclined in the seat and the head
  const body = (seg) => {
    const lean = SEAT.leanDeg * DEG, H = SEAT.hip, sh = [0, H[1] + 0.48 * Math.cos(lean), H[2] + 0.48 * Math.sin(lean)];
    tube(H, sh, 0.17, 0.12, seg, SLOT.sleeve, [1, 0, 0]);
    // the head: the neck and the face in skin, the cap over them (u 1: render/glider.js STAND_IN)
    const nk = [0, sh[1] + 0.04, sh[2] + 0.02], top = [0, SEAT.head[1] + 0.12, SEAT.head[2] + 0.02], brow = nk.map((x, i) => x + (top[i] - x) * 0.7);
    tube(nk, brow, 0.09, 0.10, seg, SLOT.glove, null, 1); tube(brow, top, 0.105, 0.09, seg, SLOT.trouser, null, 1);
  };

  // the wing's root fairing: a fillet top and bottom from the wing's skin round into the fuselage's side (ROOT_FILLET), so the wing
  // grows out of the body as a moulded glass-fibre airframe does, never a slab pushed into it
  const fillet = (nu, nv) => { for (const up of [true, false]) grid((i, j) => filletAt(i, j, up), nu, nv, () => SLOT.sailBody, { flip: !up }); };
  // the airbrake plates (SPOILER, the near level only: at the mid level's distance a 14 cm plate is under a pixel): round the plate's
  // thin section (j: up its front face, over the top, down its back) along the span (i), based 4 mm into the skin; c carries code + the height over the base (the shader's fold)
  const SP = SPOILER, spoilers = (nu) => grid((i, j) => {
    const sh = lerp(SP.s[0], SP.s[1], i), b = wingAt(sh, SP.c, true), y0 = b[1] - 0.004, k = j < 1 / 3 ? 3 * j : j < 2 / 3 ? 1 : 3 * (1 - j);
    return [b[0], y0 + k * SP.h, b[2] + (j < 0.5 ? -SP.t / 2 : SP.t / 2)];
  }, nu, 3, () => SLOT.sailWing, { uv: (i, j) => [lerp(SP.s[0], SP.s[1], i), SP.code + (j < 1 / 3 ? 3 * j : j < 2 / 3 ? 1 : 3 * (1 - j)) * SP.h] });

  // ── near ──
  wing(38, 22); fillet(16, 6); spoilers(4);
  lower(14, 40); upper(Z0, CANOPY.z0, 14, 10); upper(CANOPY.z1, Z1, 14, 28);
  fin(10, 16); stab(10, 14); bullet(12);
  wheel(WHEELS.main, 16); wheel(WHEELS.nose, 10);
  cockpit(12, 10, true);
  // the canopy's frame: its rim along each sill and its bow across the front (inside the glass, the arch over the glare shield's front)
  // the sills (u 1: the cockpit's edge, white gelcoat under the canopy's black rubber seal), sunk SILL.in inside the skin so from outside
  // only the seal's line shows along the canopy's foot
  for (const sx of [-1, 1]) for (let k = 0; k < 10; k++) {
    const za = lerp(CANOPY.z0, CANOPY.z1, k / 10), zb = lerp(CANOPY.z0, CANOPY.z1, (k + 1) / 10), a = bodyPt(za, sx > 0 ? 0 : Math.PI), b = bodyPt(zb, sx > 0 ? 0 : Math.PI);
    tube([a[0] - sx * SILL.in, a[1], a[2]], [b[0] - sx * SILL.in, b[1], b[2]], HOOD.frameR, HOOD.frameR, 6, SLOT.frame, null, 1);
  }
  for (let k = 0; k < 16; k++) { const a = bodyPt(CANOPY.z0 + HOOD.frameR, Math.PI * k / 16), b = bodyPt(CANOPY.z0 + HOOD.frameR, Math.PI * (k + 1) / 16); tube([a[0] * 0.97, a[1] - 0.008, a[2]], [b[0] * 0.97, b[1] - 0.008, b[2]], HOOD.frameR, HOOD.frameR, 6, SLOT.frame); }
  // the yaw string: a strand of wool on the glass's front ahead of the pilot, lying aft along the pane with a slight curl (u 0 its taped
  // end, 1 its free end)
  { const W = HOOD.wool, glassY = (z) => bodyAt(z).yc + bodyAt(z).top + bulgeAt(z) + 0.003, n = 5, up = [0, 1, 0];
    for (let k = 0; k < n; k++) {
      const za = CANOPY.z0 + W.at + W.len * k / n, zb = CANOPY.z0 + W.at + W.len * (k + 1) / n, xa = 0.006 * Math.sin(Math.PI * k / n), xb = 0.006 * Math.sin(Math.PI * (k + 1) / n);
      const A = [xa - W.w / 2, glassY(za), za], B = [xa + W.w / 2, glassY(za), za], C = [xb + W.w / 2, glassY(zb), zb], D = [xb - W.w / 2, glassY(zb), zb];
      push(A, up, SLOT.wool, k / n); push(B, up, SLOT.wool, k / n); push(C, up, SLOT.wool, (k + 1) / n); push(A, up, SLOT.wool, k / n); push(C, up, SLOT.wool, (k + 1) / n); push(D, up, SLOT.wool, (k + 1) / n);
    } }
  const proxyFrom = v.length / VF;
  body(8);
  const near = { first: 0, count: proxyFrom }, proxy = run(proxyFrom);
  // ── mid: the silhouette ──
  const midFrom = v.length / VF;
  wing(14, 8); lower(8, 14); upper(Z0, CANOPY.z0, 8, 3); upper(CANOPY.z1, Z1, 8, 8); fin(3, 6); stab(3, 6); cockpit(4, 3); body(4);
  const mid = run(midFrom);
  // ── far: the wing's line and the fuselage's ──
  const farFrom = v.length / VF;
  wing(3, 4); lower(4, 4); upper(Z0, Z1, 4, 4); fin(1, 4); stab(1, 4);
  const far = run(farFrom);
  // ── the canopy, drawn after the solids ──
  const gFrom = v.length / VF;
  glass(14, 16);
  const glassRun = run(gFrom), gmFrom = v.length / VF;
  glass(6, 5);
  const glassMid = run(gmFrom);
  // ── the pilot's head (render/pilotHead.js), in the head's own frame: drawn with the figure, carried by its head ──
  const hFrom = v.length / VF;
  buildPilotHead({ push }, { skin: SLOT.face, cap: SLOT.capCloth, shades: SLOT.shades });
  const head = run(hFrom);
  const data = new Float32Array(v);
  return { data, count: data.length / VF, tris: (near.count + proxy.count) / 3, runs: { near, proxy, mid, far, glass: glassRun, glassMid, head }, planform: SAIL_PLANFORM, wingY: WING.y };
}
