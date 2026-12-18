// The crash's motion: a small jointed simulation of the craft and its pilot from the contact on, so the hit has weight and parts that
// give way. Point masses joined by distance links (rigid bones and tubes, ropes that only pull, ranges that stand for a joint's
// limits), under gravity, drag and contact with the crowns, the ground and the lake; position-based (Verlet with the links solved in
// turn), at a fixed 120 Hz, so the same hit plays the same way every time. Pure: no DOM, no clock, no allocation per step.
//   const tb = createTumble({ craft, pose, vel, surfaceAt, height, into, seed })   craft 'hang' | 'para' | 'sailplane'; pose: the drawn
//     pose at the contact { x, y, z, heading, pitch, bank, upright, swing }; vel [x, y, z] m/s over the ground; surfaceAt(x, z): the
//     crowns, the ground or the lake (sim/glider/canopyTop.js at); height(x, z): the ground (negative: the lake bed); into: what the
//     landing met ('trees' | 'water' | 'ground'…, sim/glider/landing.js end.kind), or null
//   tb.at(u, out) → out   the drawing's pose u s after the contact (stepped on to u as needed; at most TUMBLE.maxS): x, y, z,
//     heading, pitch, bank, V, and by craft: the hang glider's fold (the broken side, signed by its side: −1 port … 1 starboard) and
//     upright (the pilot turned up about the hips), the paraglider's swing { roll, pitch } (the canopy about the carabiners), fold (its
//     collapse, 0 flying … 1 a heap of cloth) and brake; limbs { hands, feet } in the craft's frame (render/figureRig.js targets)
//   tb.parts(u) → [{ name, kind, x, y, z, v }]   the parts at u (the tests)        tb.marks: the places the parts struck the ground
//     or the lake hard (the dust and the spray along the slide: { t, x, y, z, kind })      tb.rest: settled      tb.stats()
// What real footage shows, in order (the beats each case is judged against):
//   hang glider into trees: a tip catches first; the wing yaws round it and the nose drops; the struck side's leading edge breaks and
//     folds up; the wing settles 1–2 m into the crown; the pilot swings forward on the hang strap and ends hanging under the keel.
//   paraglider into trees: the pilot stops in the branches, the canopy overflies, drapes over the crown and deflates; the pilot drops
//     until the lines come taut and hangs, upright, a few metres down.
//   water: a shallow fast arrival skips once, then digs in; a steep one goes nose-in; the wing (air in the sail) or the canopy (spread
//     on the surface ahead) floats; the pilot comes up head first.
//   sailplane into trees: the low tip catches and is torn off at a panel joint, staying in the crown; the fuselage, slowed by the
//     boughs, slides down through them nose first a few metres and stops hung in the lower branches.
//   ground: the nose or a tip digs in, the craft tumbles along its track, slides a few metres and stops; the pilot sits up.
// The hit lasts about 1.2 s; from TUMBLE.settle[0] the swing and the slide are damped out (never the fall), and the parts are at rest
// once all are under restMs for stillS (at maxS whatever comes).
import { poseRows } from '../kayak-clip.js';
import { mulberry32 } from '../../../src/sim/core/rng.js';

const DEG = Math.PI / 180;
export const TUMBLE = Object.freeze({ hz: 120, iters: 6, g: 9.81, recHz: 60, maxS: 4, settle: Object.freeze([1.2, 2.2]), damp: 9, restMs: 0.15, stillS: 0.2,
  ground: Object.freeze({ mu: 2, e: 0.1, dig: 8 }), water: Object.freeze({ drag: 1.6, lin: 2, skip: Object.freeze({ deg: 14, ms: 9, keep: 0.3, up: 0.6, upMs: 2.5, rearmS: 0.15 }) }),
  crownM: 0.3, shedS: 0.25, shedM: 4, shedKeep: 0.3, bentM: 0.05, downFold: 0.9, snagMs: 2, foldMs: 7, right: Object.freeze({ from: 1.0, k: 90 }), crumple: 0.6, crumpleMs: 4, marks: Object.freeze({ n: 14, gapM: 0.8, ms: 2.5 }) });
// by kind: air drag (1/m), the crowns' drag (1/m), how far under its entry the branches let it sink (m), buoyancy at full immersion
// (m/s²), the share of such parts a branch catches; slide: the boughs' brake on a part sinking through them (1/s: it slides down at
// about g / slide m/s, the fuselage's way down through a crown)
const KIND = Object.freeze({
  wing: { air: 0.06, crown: 1.5, hold: 1.2, buoy: 16, snag: 0.15 }, tip: { air: 0.06, crown: 1.5, hold: 1.2, buoy: 16, snag: 0.85 },
  canopy: { air: 0.3, crown: 1.8, hold: 0.3, buoy: 13, snag: 0.7 }, frame: { air: 0.01, crown: 1.2, hold: 1.6, buoy: 5, snag: 0.1 },
  body: { air: 0.01, crown: 1.2, hold: 3, buoy: 9.6, snag: 0.2 }, head: { air: 0.01, crown: 1.2, hold: 3, buoy: 15, snag: 0.2 },
  hull: { air: 0.01, crown: 1.5, hold: 5, buoy: 14, snag: 0, slide: 3 }, panel: { air: 0.04, crown: 0.8, hold: 5, buoy: 16, snag: 0 },
});
const RIGID = [1, 1], ROPE = [0, 1];

// each craft's parts in its frame (x starboard, y up, z aft; m, kg, radius m, kind) and its links ([a, b, lo, hi] as shares of the
// rest length; brk: the link breaks to [lo, hi] when its part strikes at foldMs or more); frame: the parts its pose is read from
// (o the origin's part, u across, w along)
function hangCraft() {
  const P = [
    ['nose', [0, 1.3, -1.3], 4, 0.15, 'wing'], ['keel', [0, 1.3, 1.15], 4, 0.15, 'wing'], ['rootL', [-2.08, 1.3, 0.27], 5, 0.2, 'wing'], ['rootR', [2.08, 1.3, 0.27], 5, 0.2, 'wing'],
    ['tipL', [-4.95, 1.25, 1.38], 3, 0.2, 'tip'], ['tipR', [4.95, 1.25, 1.38], 3, 0.2, 'tip'], ['bar', [0, -0.27, -0.38], 5, 0.1, 'frame'], ['hang', [0, 1.3, 0.15], 3, 0.1, 'frame'],
    ['pelvis', [0, -0.12, 0.15], 30, 0.15, 'body'], ['chest', [0, -0.02, -0.33], 30, 0.18, 'body'], ['head', [0, 0.08, -0.62], 6, 0.12, 'head'],
    ['elbowL', [-0.4, -0.05, -0.2], 2, 0.06, 'body'], ['elbowR', [0.4, -0.05, -0.2], 2, 0.06, 'body'], ['handL', [-0.34, -0.22, -0.34], 1, 0.05, 'body'], ['handR', [0.34, -0.22, -0.34], 1, 0.05, 'body'],
    ['kneeL', [-0.09, -0.12, 0.6], 7, 0.1, 'body'], ['kneeR', [0.09, -0.12, 0.6], 7, 0.1, 'body'], ['footL', [-0.09, -0.12, 0.99], 3, 0.08, 'body'], ['footR', [0.09, -0.12, 0.99], 3, 0.08, 'body'],
  ];
  const core = ['nose', 'keel', 'rootL', 'rootR', 'bar', 'hang'], L = [];
  for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) L.push([core[i], core[j], ...RIGID]);
  for (const s of ['L', 'R']) {
    // the tip on its leading edge: rigid until it strikes hard, then the tube bent at the crossbar's end, folding up to about 70°, never down
    L.push([`tip${s}`, `root${s}`, ...RIGID], [`tip${s}`, 'nose', 1, 1, { brk: [0.87, 1] }], [`tip${s}`, 'keel', 1, 1, { brk: [0.87, 1] }], [`tip${s}`, 'bar', 1, 1, { brk: [0.98, 9] }]);
    // the arm: the shoulder to the elbow, the forearm, the elbow's bend (the hand 0.2 to 0.62 m from the chest); the grip on the basetube,
    // let go at the hit
    L.push([`elbow${s}`, 'chest', ...RIGID], [`hand${s}`, `elbow${s}`, ...RIGID], [`hand${s}`, 'chest', 0.45, 1.4], [`elbow${s}`, 'pelvis', 0.6, 9]);
    L.push([`hand${s}`, 'bar', 1, 1, { grip: true }], [`hand${s}`, 'nose', 1, 1, { grip: true }], [`hand${s}`, 'hang', 1, 1, { grip: true }]);
    // the legs in the pod: the thigh, the shin, the knee's bend
    L.push([`knee${s}`, 'pelvis', ...RIGID], [`foot${s}`, `knee${s}`, ...RIGID], [`foot${s}`, 'pelvis', 0.75, 1], [`knee${s}`, 'chest', 0.8, 9]);
  }
  // the body: the spine, the neck and its bend; the hang strap and the harness's shoulder loop (ropes from the hang point)
  L.push(['pelvis', 'chest', ...RIGID], ['head', 'chest', ...RIGID], ['head', 'pelvis', 0.9, 1.02], ['kneeL', 'kneeR', 0.8, 2.5], ['footL', 'footR', 0.8, 3]);
  L.push(['pelvis', 'hang', ...ROPE], ['chest', 'hang', ...ROPE], ['pelvis', 'bar', 0.5, 9], ['chest', 'bar', 0.4, 9]);
  return { P, L, frame: { o: 'hang', u: ['rootL', 'rootR'], w: ['keel', 'nose'] } };
}
// the paraglider: five points across the canopy's arc (render/paraMesh.js PARA: 11.2 m flat, 82° at the tip, 7.6 m over the seat),
// each on its lines from the carabiners (ropes); the cloth between them folds (ranges); the pilot seated in the harness
function paraCraft(swing) {
  const B = 5.6, ARC = 82 * DEG, pts = [];
  for (const s of [-1, -0.5, 0, 0.5, 1]) {
    let x = 0, y = 0;
    for (let i = 0; i < 40; i++) { const u = ((i + 0.5) / 40) * Math.abs(s), th = ARC * u ** 1.7; x += (Math.cos(th) * B * Math.abs(s)) / 40; y -= (Math.sin(th) * B * Math.abs(s)) / 40; }
    pts.push([Math.sign(s) * x * 0.95, 7.6 + y, 0]);
  }
  // the canopy as flown: turned by the swing about the carabiners (render/glider.js canopyRows)
  const r = -(swing?.roll ?? 0), a = -(swing?.pitch ?? 0), cz = Math.cos(r), sz = Math.sin(r), cx = Math.cos(a), sx = Math.sin(a), pv = 0.3;
  const turn = ([x, y, z]) => { const q = [x, y - pv, z]; return [cz * q[0] - sz * q[1], cx * sz * q[0] + cx * cz * q[1] - sx * q[2] + pv, sx * sz * q[0] + sx * cz * q[1] + cx * q[2]]; };
  const C = ['c0', 'c1', 'c2', 'c3', 'c4'];
  const P = [
    ...C.map((n, i) => [n, turn(pts[i]), 1, 0.3, 'canopy']),
    ['seat', [0, 0, 0], 30, 0.18, 'body'], ['carL', [-0.2, 0.3, 0], 2, 0.05, 'frame'], ['carR', [0.2, 0.3, 0], 2, 0.05, 'frame'],
    ['chest', [0, 0.36, 0.12], 25, 0.18, 'body'], ['head', [0, 0.66, 0.2], 6, 0.12, 'head'],
    ['handL', [-0.25, 0.5, -0.1], 1, 0.05, 'body'], ['handR', [0.25, 0.5, -0.1], 1, 0.05, 'body'],
    ['kneeL', [-0.12, -0.1, -0.4], 7, 0.1, 'body'], ['kneeR', [0.12, -0.1, -0.4], 7, 0.1, 'body'], ['footL', [-0.12, -0.52, -0.46], 3, 0.08, 'body'], ['footR', [0.12, -0.52, -0.46], 3, 0.08, 'body'],
  ];
  const L = [];
  C.forEach((n, i) => {
    if (i < 2) L.push([n, 'carL', ...ROPE]); else if (i > 2) L.push([n, 'carR', ...ROPE]); else L.push([n, 'carL', ...ROPE], [n, 'carR', ...ROPE]);
    if (i < 4) L.push([n, C[i + 1], 0.35, 1]);
    if (i < 3) L.push([n, C[i + 2], 0.2, 1]);
  });
  // the harness with the torso (rigid), the neck, the arms on the toggles (the hand 0.15 to 0.65 m from the chest), the legs (thigh,
  // shin, the knee's bend 0.3 to 0.85 m seat to foot, never through the chest)
  for (const [a, b] of [['seat', 'carL'], ['seat', 'carR'], ['carL', 'carR'], ['chest', 'carL'], ['chest', 'carR'], ['chest', 'seat'], ['head', 'chest']]) L.push([a, b, ...RIGID]);
  L.push(['head', 'seat', 0.92, 1.02]);
  for (const s of ['L', 'R']) L.push([`hand${s}`, 'chest', 0.4, 1.6], [`knee${s}`, 'seat', ...RIGID], [`foot${s}`, `knee${s}`, ...RIGID], [`foot${s}`, 'seat', 0.45, 1.25], [`knee${s}`, 'chest', 0.75, 9]);
  L.push(['kneeL', 'kneeR', 0.6, 2.5], ['footL', 'footR', 0.6, 3]);
  return { P, L, frame: { o: 'seat', u: ['carL', 'carR'], w: ['chest', 'seat'] } };
}
// the sailplane: the fuselage, the fin and the inner wing one rigid body (the pilot in the closed cockpit); each outer wing panel (its
// joint SAIL_SHED.joint and its tip SAIL_SHED.tip, starboard's; render/glider.js turns the drawn wing outboard of the joint as the
// two move) rigid to it until it strikes hard in a crown or on the ground: then the panel is shed (its links to the airframe let go)
// and the fuselage slides on down through the boughs without it
export const SAIL_SHED = Object.freeze({ joint: Object.freeze([5.2, 0.5, 0]), tip: Object.freeze([7.5, 0.6, 0.05]) });
function sailCraft() {
  const [A, Ay, Az] = SAIL_SHED.joint, [T, Ty, Tz] = SAIL_SHED.tip;
  const P = [['body', [0, 0.25, 0], 200, 0.45, 'hull'], ['nose', [0, 0, -3], 40, 0.35, 'hull'], ['tail', [0, 0.2, 4], 40, 0.25, 'hull'], ['fin', [0, 1.4, 4.2], 10, 0.15, 'hull'],
    ['rootL', [-2.5, 0.45, 0], 25, 0.15, 'hull'], ['rootR', [2.5, 0.45, 0], 25, 0.15, 'hull'],
    ['jointL', [-A, Ay, Az], 20, 0.12, 'panel'], ['jointR', [A, Ay, Az], 20, 0.12, 'panel'], ['tipL', [-T, Ty, Tz], 15, 0.15, 'panel'], ['tipR', [T, Ty, Tz], 15, 0.15, 'panel']];
  const core = ['body', 'nose', 'tail', 'fin', 'rootL', 'rootR'], L = [];
  for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) L.push([core[i], core[j], ...RIGID]);
  for (const s of ['L', 'R']) {
    L.push([`joint${s}`, `tip${s}`, ...RIGID]);
    for (const c of [`root${s}`, 'nose', 'tail', 'fin']) L.push([`joint${s}`, c, 1, 1, { shed: s }], [`tip${s}`, c, 1, 1, { shed: s }]);
  }
  return { P, L, frame: { o: 'body', u: ['rootL', 'rootR'], w: ['tail', 'nose'] } };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// an orthonormal frame (columns e0, e1, e2) from an across and an along: e0 the across, e1 the along made square to it
const frameOf = (u, w) => { const e0 = unit(u), e1 = unit(sub(w, e0.map((v) => v * dot(w, e0)))); return [e0, e1, crs(e0, e1)]; };
const smooth01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

export function createTumble({ craft, pose, vel, surfaceAt, height, into = null, seed = 1, T = TUMBLE }) {
  const def = craft === 'para' ? paraCraft(pose.swing) : craft === 'sailplane' ? sailCraft() : hangCraft();
  const n = def.P.length, idx = Object.fromEntries(def.P.map((p, i) => [p[0], i]));
  const X = new Float64Array(3 * n), O = new Float64Array(3 * n), W = new Float64Array(n), Rr = new Float64Array(n), kinds = def.P.map((p) => KIND[p[4]]);
  const loc = def.P.map((p) => p[1]), snagA = new Float64Array(3 * n).fill(NaN), floorY = new Float64Array(n).fill(-Infinity), struck = new Uint8Array(n);
  // the pilot as flown: turned up about the hips by the pose's upright share (the hang glider's flare), the hands on the bar
  if (craft === 'hang' && pose.upright > 0) {
    const a = Math.min(1, pose.upright) * 80 * DEG, c = Math.cos(a), s = Math.sin(a), H = loc[idx.pelvis];
    for (const k of ['chest', 'head', 'kneeL', 'kneeR', 'footL', 'footR', 'elbowL', 'elbowR']) { const p = loc[idx[k]], dy = p[1] - H[1], dz = p[2] - H[2]; loc[idx[k]] = [p[0], H[1] + dy * c - dz * s, H[2] + dy * s + dz * c]; }
  }
  const R0 = poseRows({ x: pose.x, y: pose.y, z: pose.z, yaw: -pose.heading, pitch: pose.pitch ?? 0, roll: -(pose.bank ?? 0) });
  for (let i = 0; i < n; i++) {
    const [lx, ly, lz] = loc[i];
    for (let r = 0; r < 3; r++) X[3 * i + r] = R0[r * 4] * lx + R0[r * 4 + 1] * ly + R0[r * 4 + 2] * lz + R0[r * 4 + 3];
    W[i] = 1 / def.P[i][2]; Rr[i] = def.P[i][3];
  }
  // a part that starts under the ground or the lake lifts the whole craft clear (the contact is found a frame late at speed); a craft
  // that met the surface at its feet (a standing pilot's footM under the CG) falls the rest of the way on its own speed
  let under = 0;
  for (let i = 0; i < n; i++) under = Math.max(under, Math.max(height(X[3 * i], X[3 * i + 2]), 0) - (X[3 * i + 1] - Rr[i]));
  for (let i = 0; i < n; i++) X[3 * i + 1] += under;
  const h = 1 / T.hz;
  // into the crowns (into 'trees', or a crown under the contact): the part nearest them caught on its branch at once (the paraglider's
  // harness, else the wing's, the frame's or the fuselage's: a wingtip that met them first, and the wing yaws round it), so the craft
  // hangs where it struck however steep the crown's face (a glancing pass over a crown's top would carry it on and down)
  let caught = -1;
  if (into === 'trees' || surfaceAt(pose.x, pose.z) > Math.max(height(pose.x, pose.z), 0) + T.crownM) {
    if (craft === 'para') caught = idx.seat;
    else for (let i = 0; i < n; i++) if (kinds[i] !== KIND.body && kinds[i] !== KIND.head && (craft !== 'sailplane' || kinds[i] === KIND.panel) && (caught < 0 || X[3 * i + 1] - Rr[i] - surfaceAt(X[3 * i], X[3 * i + 2]) < X[3 * caught + 1] - Rr[caught] - surfaceAt(X[3 * caught], X[3 * caught + 2]))) caught = i;
  }
  if (caught >= 0) { const a = 3 * caught; for (let r = 0; r < 3; r++) snagA[a + r] = X[a + r]; }
  // on the ground or the lake the contact is the first blow itself (the feet, the bar or the harness met it): it takes crumple of the
  // speed at once, so a glancing touch on a crest does not fly on down the slope; on the lake a shallow fast arrival skips instead
  // (thrown up off the water with keep of its speed, the blow taken at the next touch)
  const sp0 = Math.hypot(...vel), wetAt = height(pose.x, pose.z) < 0, hard = caught < 0 && sp0 >= T.foldMs;
  const skip0 = hard && wetAt && sp0 >= T.water.skip.ms && Math.atan2(-vel[1], Math.hypot(vel[0], vel[2])) <= T.water.skip.deg * DEG;
  const blow = hard && !skip0, k0 = blow ? Math.min(1 - T.crumple, T.crumpleMs / sp0) : 1, S0 = T.water.skip;
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) O[3 * i + r] = X[3 * i + r] - (skip0 ? (r === 1 ? S0.up * Math.abs(vel[1]) + S0.upMs : vel[r] * S0.keep) : vel[r] * k0) * h;
  // the links: a, b, rest, lo, hi (m), and how each breaks (brk: to new shares; grip: let go; shed: the side whose panel lets go)
  const links = def.L.map(([a, b, lo, hi, o]) => {
    const i = idx[a], j = idx[b], d = Math.hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]);
    return { i, j, d, lo: lo * d, hi: hi * d, brk: o?.brk ?? null, grip: !!o?.grip, shed: o?.shed ?? null, bent: false };
  });
  const rng = mulberry32(seed >>> 0 || 1), snaggy = kinds.map((k) => rng() < k.snag), letGo = 0.08 + 0.12 * rng();
  const frame = { o: idx[def.frame.o], u: def.frame.u.map((k) => idx[k]), w: def.frame.w.map((k) => idx[k]) };
  const F0 = frameOf(sub(loc[frame.u[1]], loc[frame.u[0]]), sub(loc[frame.w[0]], loc[frame.w[1]]));
  // the record: every part's place at recHz, from the contact
  const every = Math.round(T.hz / T.recHz), nRec = Math.ceil(T.maxS * T.recHz) + 1, rec = new Float32Array(nRec * 3 * n), marks = [];
  let steps = 0, nr = 0, t = 0, vmax = 0, still = 0, crumpled = hard, crumpleNow = false, skipped = hard && wetAt, rearm = skip0 ? T.water.skip.rearmS : 0, broke = [false, false], shed = null, shedAt = Infinity, rest = false, work = 0;
  const record = () => { if (nr < nRec) { for (let k = 0; k < 3 * n; k++) rec[nr * 3 * n + k] = X[k]; nr++; } };
  record();
  const lowest = () => { let lo = 0; for (let i = 1; i < n; i++) if (X[3 * i + 1] - Rr[i] < X[3 * lo + 1] - Rr[lo]) lo = i; return lo; };
  const mark = (i, kind) => {
    if (marks.length >= T.marks.n) return;
    const x = X[3 * i], z = X[3 * i + 2];
    if (marks.some((m) => Math.hypot(m.x - x, m.z - z) < T.marks.gapM)) return;
    marks.push({ t, x, y: kind === 'water' ? 0 : X[3 * i + 1] - Rr[i], z, kind });
  };
  const xyz = (i) => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  // a link to its length range; a part pinned to its branch
  function solve() {
    for (const L of links) {
      const a = 3 * L.i, b = 3 * L.j, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz);
      if (d < 1e-9) continue;
      if (L.bent && d + T.bentM < L.hi) L.hi = d + T.bentM;   // a bent tube stays bent: it folds further, never back
      const goal = d < L.lo ? L.lo : d > L.hi ? L.hi : d;
      if (goal === d) continue;
      const k = (d - goal) / d / (W[L.i] + W[L.j]), wa = W[L.i] * k, wb = W[L.j] * k;
      X[a] += dx * wa; X[a + 1] += dy * wa; X[a + 2] += dz * wa; X[b] -= dx * wb; X[b + 1] -= dy * wb; X[b + 2] -= dz * wb;
      work++;
    }
    // a broken leading edge folds up and back, never down: the tip kept on the wing's upper side of its root
    if (broke[0] || broke[1]) {
      const up = frameOf(sub(xyz(idx.rootR), xyz(idx.rootL)), sub(xyz(idx.nose), xyz(idx.keel)))[2];
      for (const [s, tip, root] of [[0, idx.tipL, idx.rootL], [1, idx.tipR, idx.rootR]]) {
        if (!broke[s]) continue;
        const a = 3 * tip, b = 3 * root, d = (X[a] - X[b]) * up[0] + (X[a + 1] - X[b + 1]) * up[1] + (X[a + 2] - X[b + 2]) * up[2];
        if (d >= 0) continue;
        const ka = -d * W[tip] / (W[tip] + W[root]), kb = -d * W[root] / (W[tip] + W[root]);
        for (let r = 0; r < 3; r++) { X[a + r] += up[r] * ka; X[b + r] -= up[r] * kb; }
      }
    }
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(snagA[3 * i])) continue;
      const dx = X[3 * i] - snagA[3 * i], dy = X[3 * i + 1] - snagA[3 * i + 1], dz = X[3 * i + 2] - snagA[3 * i + 2], d = Math.hypot(dx, dy, dz);
      if (d > 0.3) { const k = (d - 0.3) / d; X[3 * i] -= dx * k; X[3 * i + 1] -= dy * k; X[3 * i + 2] -= dz * k; }
    }
  }
  // a part's first touch of the crowns, the ground or the lake (where): the first hard blow on the ground or the lake bends the tubes
  // and digs the sail and the harness in, and the craft loses crumple of its speed (the branches' drag takes it in a crown), and
  // more past crumpleMs (a craft broken at any speed stops within a few metres)
  function strike(i, speed, where) {
    if (struck[i]) return;
    struck[i] = 1;
    if (where !== 'trees' && !crumpled && speed >= T.foldMs) { crumpled = true; crumpleNow = true; }
    // a tip struck hard on a branch or the ground: its leading edge breaks (the hang glider's; the lake takes the wing whole)
    if (speed >= T.foldMs && where !== 'water' && craft === 'hang' && kinds[i] === KIND.tip) {
      const side = i === idx.tipL ? 0 : 1;
      if (!broke[side]) { broke[side] = true; for (const L of links) if (L.brk && (L.i === i || L.j === i)) { L.lo = L.brk[0] * L.d; L.hi = L.brk[1] * L.d; L.bent = L.brk[1] <= 1; } }
    }
    // the sailplane's tip struck hard on a branch or the ground with the fuselage within shedM over the crowns or the ground under
    // it: the airframe yaws round it, and shedS on its outer panel is torn off at the joint (the first side only); a tip clipping a
    // crown with the fuselage high over open ground holds, the craft hanging from it
    if (speed >= T.foldMs && where !== 'water' && craft === 'sailplane' && kinds[i] === KIND.panel && !shed) {
      const b = 3 * idx.body, top = surfaceAt(X[b], X[b + 2]), g = Math.max(height(X[b], X[b + 2]), 0);
      if (X[b + 1] - Math.max(top, g) < T.shedM && (top > g + T.crownM || where === 'ground')) { shed = i === idx.tipL || i === idx.jointL ? 'L' : 'R'; shedAt = t + T.shedS; }
    }
  }
  // the contact's own blow: the part that met the ground or the branches (a tip breaks)
  // Capture the struck part once, before integration. Both views emit debris from the same point on the rig.
  const first = caught >= 0 ? caught : lowest();
  const impact = { x: X[3 * first], y: X[3 * first + 1] - Rr[first], z: X[3 * first + 2] };
  if (caught < 0) {
    const { x, z } = impact;
    impact.y = wetAt ? 0 : Math.max(0, height(x, z));
    // Tangent plane at the strike, sampled once. Dust follows the slope without querying terrain per particle.
    if (!wetAt) {
      impact.dx = height(x + 0.5, z) - height(x - 0.5, z);
      impact.dz = height(x, z + 0.5) - height(x, z - 0.5);
    }
  }
  if (blow) strike(first, sp0, wetAt ? 'water' : 'ground'); else if (caught >= 0) strike(caught, sp0, 'trees');
  function step() {
    t += h; steps++;
    vmax = 0;
    const settle = smooth01((t - T.settle[0]) / (T.settle[1] - T.settle[0])), keep = Math.exp(-T.damp * settle * h);
    // the hands let go of the bar
    if (t >= letGo) for (const L of links) if (L.grip) { L.lo = 0; L.hi = Infinity; L.grip = false; }
    // the panel torn off: its links let go, and the tearing takes all but shedKeep of the airframe's way over the ground
    if (t >= shedAt) {
      shedAt = Infinity;
      for (const L of links) if (L.shed === shed) { L.lo = 0; L.hi = Infinity; }
      for (let i = 0; i < n; i++) if (kinds[i] === KIND.hull) { const a = 3 * i; O[a] = X[a] - (X[a] - O[a]) * T.shedKeep; O[a + 2] = X[a + 2] - (X[a + 2] - O[a + 2]) * T.shedKeep; }
    }
    if (rearm > 0 && t >= rearm) { rearm = 0; crumpled = false; struck.fill(0); }
    // the first touch of the lake: a shallow fast arrival skips once
    if (!skipped) {
      let wet = false;
      for (let i = 0; i < n && !wet; i++) wet = X[3 * i + 1] < Rr[i] && height(X[3 * i], X[3 * i + 2]) < 0;
      if (wet) {
        skipped = true;
        let vx = 0, vy = 0, vz = 0, m = 0;
        for (let i = 0; i < n; i++) { const w = 1 / W[i]; vx += (X[3 * i] - O[3 * i]) * w; vy += (X[3 * i + 1] - O[3 * i + 1]) * w; vz += (X[3 * i + 2] - O[3 * i + 2]) * w; m += w; }
        vx /= m * h; vy /= m * h; vz /= m * h;
        const sp = Math.hypot(vx, vy, vz), ang = Math.atan2(-vy, Math.hypot(vx, vz)), S = T.water.skip;
        // (the skip takes the blow: no crumple on its touch; the next touch, rearmS on, takes it)
        if (sp >= S.ms && ang <= S.deg * DEG) { crumpled = true; rearm = t + S.rearmS; }
        if (rearm > 0) for (let i = 0; i < n; i++) {
          const ux = (X[3 * i] - O[3 * i]) / h, uz = (X[3 * i + 2] - O[3 * i + 2]) / h, uy = S.up * Math.abs(vy) + S.upMs;
          O[3 * i] = X[3 * i] - ux * S.keep * h; O[3 * i + 1] = X[3 * i + 1] - uy * h; O[3 * i + 2] = X[3 * i + 2] - uz * S.keep * h;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const a = 3 * i, K = kinds[i];
      let vx = (X[a] - O[a]) / h, vy = (X[a + 1] - O[a + 1]) / h, vz = (X[a + 2] - O[a + 2]) / h;
      const g = height(X[a], X[a + 2]), s = surfaceAt(X[a], X[a + 2]), y = X[a + 1];
      let drag = K.air, ay = -T.g, afloat = false;
      // in a crown: the branches drag at it; a part they catch is pinned near where it went in
      const crown = s > Math.max(g, 0) + T.crownM && (y < s || (K.slide && y - Rr[i] < s)) && y > g;   // (the fuselage's belly on the boughs)
      if (crown) {
        drag += K.crown;
        if (K.slide && vy < 0) vy *= Math.exp(-K.slide * h);
        if (floorY[i] === -Infinity) {
          floorY[i] = y - K.hold;
          const sp = Math.hypot(vx, vy, vz);
          strike(i, sp, 'trees');
          if (snaggy[i] && sp >= T.snagMs) { snagA[a] = X[a] + 0.4 * vx / sp; snagA[a + 1] = X[a + 1] + 0.4 * vy / sp; snagA[a + 2] = X[a + 2] + 0.4 * vz / sp; }
        }
      } else if (y >= s) floorY[i] = -Infinity;
      // in the lake: buoyancy by the share under, the water's drag
      if (g < 0 && y < Rr[i]) {
        afloat = true;
        const wet = Math.min(1, (Rr[i] - y) / (2 * Rr[i]));
        ay += K.buoy * wet; drag += T.water.drag * wet;
        const k = Math.exp(-T.water.lin * wet * h); vx *= k; vy *= k; vz *= k;
        if (!struck[i]) { const sp = Math.hypot(vx, vy, vz); strike(i, sp, 'water'); if (sp >= T.marks.ms) mark(i, 'water'); }
      }
      // the pilot sits up, or hangs upright: the chest and the head drawn up to their height over the pelvis, as a person moves once the hit is over
      if (t >= T.right.from && def.right?.[i]) {
        const [base, up] = def.right[i], b = 3 * base;
        const k = T.right.k * smooth01((t - T.right.from) / 0.6);
        ay += (X[b + 1] + up - X[a + 1]) * k;
      }
      const sp = Math.hypot(vx, vy, vz), q = 1 / (1 + drag * sp * h);
      vx *= q * keep; vy = vy * q * (vy > 0 || afloat ? keep : 1) + ay * h; vz *= q * keep;   // (a part afloat bobs: its swing down is damped too)
      vmax = Math.max(vmax, Math.hypot(vx, vy, vz));
      O[a] = X[a]; O[a + 1] = X[a + 1]; O[a + 2] = X[a + 2];
      X[a] += vx * h; X[a + 1] += vy * h; X[a + 2] += vz * h;
    }
    for (let k = 0; k < T.iters; k++) solve();
    // the contacts: the ground (a little bounce, friction from the push, the brush dragging) and the branches' hold under the entry
    for (let i = 0; i < n; i++) {
      const a = 3 * i, g0 = height(X[a], X[a + 2]), gl = g0 >= 0 ? g0 : -Infinity, lo = Math.max(gl, floorY[i]) + Rr[i];
      if (!(X[a + 1] < lo)) continue;
      const vy = (X[a + 1] - O[a + 1]) / h, push = lo - X[a + 1], ground = gl >= floorY[i];
      X[a + 1] = lo;
      let tx = X[a] - O[a], tz = X[a + 2] - O[a + 2];
      const tl = Math.hypot(tx, tz), sp = Math.hypot(tx / h, vy, tz / h);
      if (ground && !struck[i]) { strike(i, sp, 'ground'); if (sp >= T.marks.ms) mark(i, 'ground'); }
      const fr = tl > 0 ? Math.max(0, tl - T.ground.mu * (push + Math.max(0, -vy) * h)) / tl / (1 + T.ground.dig * (tl / h) * h) : 0;
      tx *= fr; tz *= fr;
      O[a] = X[a] - tx; O[a + 2] = X[a + 2] - tz; O[a + 1] = X[a + 1] + T.ground.e * Math.min(0, vy) * h;
    }
    if (crumpleNow) {
      crumpleNow = false;
      let m = 0, vx = 0, vy = 0, vz = 0;
      for (let i = 0; i < n; i++) { const w = 1 / W[i]; m += w; vx += (X[3 * i] - O[3 * i]) * w; vy += (X[3 * i + 1] - O[3 * i + 1]) * w; vz += (X[3 * i + 2] - O[3 * i + 2]) * w; }
      const k = Math.min(1 - T.crumple, T.crumpleMs / Math.max(1e-6, Math.hypot(vx, vy, vz) / m / h));
      for (let j = 0; j < 3 * n; j++) O[j] = X[j] - (X[j] - O[j]) * k;
    }
    if (steps % every === 0) record();
  }
  // the pilot's righting pull (the chest and the head over the pelvis or the seat, the hands brought in to the lap or the risers)
  const base = idx.pelvis ?? idx.seat;
  if (base != null) def.right = { [idx.chest]: [base, 0.49], [idx.head]: [base, 0.78], [idx.handL]: [base, 0.3], [idx.handR]: [base, 0.3] };
  const P = new Float64Array(3 * n), out3 = [0, 0, 0];
  const at3 = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  function fill(u) {
    const target = Math.min(T.maxS, Math.max(0, u));
    while (t < target - 1e-9 && !rest) {
      step();
      still = vmax < T.restMs ? still + h : 0;
      if ((t >= T.settle[1] && still >= T.stillS) || t >= T.maxS - h) rest = true;
    }
    const f = Math.min(nr - 1, target * T.recHz), i0 = Math.floor(f), i1 = Math.min(nr - 1, i0 + 1), w = f - i0;
    for (let k = 0; k < 3 * n; k++) P[k] = rec[i0 * 3 * n + k] * (1 - w) + rec[i1 * 3 * n + k] * w;
    return f;
  }
  const self = {
    get rest() { return rest; },
    impact,
    get marks() { return marks; },
    at(u, out) {
      const f = fill(u);
      // the frame: the parts' across and along now against the same in the craft's own frame
      const Fw = frameOf(sub(at3(frame.u[1]), at3(frame.u[0])), sub(at3(frame.w[0]), at3(frame.w[1])));
      const R = [0, 1, 2].map((r) => [0, 1, 2].map((c) => Fw[0][r] * F0[0][c] + Fw[1][r] * F0[1][c] + Fw[2][r] * F0[2][c]));
      const lo = loc[frame.o], o = at3(frame.o);
      for (let r = 0; r < 3; r++) out3[r] = o[r] - (R[r][0] * lo[0] + R[r][1] * lo[1] + R[r][2] * lo[2]);
      out.x = out3[0]; out.y = out3[1]; out.z = out3[2];
      out.pitch = Math.asin(Math.max(-1, Math.min(1, -R[1][2]))); out.heading = -Math.atan2(R[0][2], R[2][2]); out.bank = -Math.atan2(R[1][0], R[1][1]);
      const local = (q) => { const d = sub(q, out3); return [R[0][0] * d[0] + R[1][0] * d[1] + R[2][0] * d[2], R[0][1] * d[0] + R[1][1] * d[1] + R[2][1] * d[2], R[0][2] * d[0] + R[1][2] * d[1] + R[2][2] * d[2]]; };
      const i0 = Math.floor(f), i1 = Math.min(nr - 1, i0 + 1), ob = 3 * frame.o, dtr = (i1 - i0) / T.recHz;
      out.V = dtr > 0 ? Math.hypot(...[0, 1, 2].map((r) => rec[i1 * 3 * n + ob + r] - rec[i0 * 3 * n + ob + r])) / dtr : 0;
      if (craft === 'hang') {
        // the broken side: its tip's turn up about the hinge, as a share of HANG_FOLD's 65°
        let fold = 0;
        for (const [s, tip, root] of [[-1, idx.tipL, idx.rootL], [1, idx.tipR, idx.rootR]]) {
          if (!broke[s < 0 ? 0 : 1]) continue;
          const a = local(at3(tip)), b = local(at3(root)), ang = Math.atan2(a[1] - b[1], Math.abs(a[0] - b[0])) - Math.atan2(loc[tip][1] - loc[root][1], Math.abs(loc[tip][0] - loc[root][0]));
          const k = Math.max(0, Math.min(1, ang / (65 * DEG)));
          if (k > Math.abs(fold)) fold = s * k;
        }
        out.fold = fold;
        // the pilot turned up from prone (the drawing turns the body about the hips): the spine's angle from prone in the wing's frame,
        // up or to the side as the wing lies
        const sp = unit(sub(local(at3(idx.chest)), local(at3(idx.pelvis)))), sp0 = unit(sub(loc[idx.chest], loc[idx.pelvis]));
        out.upright = Math.min(1, Math.acos(Math.max(-1, Math.min(1, dot(sp, sp0)))) / (80 * DEG));
        out.limbs = { hands: [local(at3(idx.handL)), local(at3(idx.handR))] };
      } else if (craft === 'para') {
        // the canopy about the carabiners: its middle's way from them; its collapse by how far its span has closed, or by its share
        // lying on the lake, the ground or a crown (the cloth down on them, the air out of it)
        const c = [0, 0, 0];
        let down = 0;
        for (let k = 0; k < 5; k++) {
          const w = at3(idx[`c${k}`]), q = local(w); c[0] += q[0] / 5; c[1] += q[1] / 5; c[2] += q[2] / 5;
          if (w[1] - Rr[idx.c0] <= Math.max(height(w[0], w[2]), 0) + 0.15 || w[1] < surfaceAt(w[0], w[2]) + 0.15) down += 0.2;
        }
        const d = unit(sub(c, [0, 0.3, 0])), span = Math.hypot(...sub(at3(idx.c4), at3(idx.c0))), span0 = Math.hypot(...sub(loc[idx.c4], loc[idx.c0]));
        out.swing = { roll: Math.asin(Math.max(-1, Math.min(1, d[0]))), pitch: Math.atan2(-d[2], d[1]) };
        out.fold = Math.max(0, Math.min(1, Math.max((1 - span / span0) / 0.5, T.downFold * down)));
        out.brake = [Math.max(out.fold, 0), Math.max(out.fold, 0)];
        out.upright = 0;
        out.limbs = { hands: [local(at3(idx.handL)), local(at3(idx.handR))], feet: [local(at3(idx.footL)), local(at3(idx.footR))] };
      } else {
        out.fold = 0; out.limbs = null;
        // the shed panel: its joint and its tip in the airframe's frame (render/glider.js draws the outer wing there), or null
        out.shed = shed ? { side: shed === 'L' ? -1 : 1, joint: local(at3(idx[`joint${shed}`])), tip: local(at3(idx[`tip${shed}`])) } : null;
      }
      return out;
    },
    parts(u) {
      fill(u);
      return def.P.map((p, i) => ({ name: p[0], kind: p[4], r: Rr[i], x: P[3 * i], y: P[3 * i + 1], z: P[3 * i + 2] }));
    },
    // each part's speed at u (m/s; the last record's step)
    speeds(u) {
      const f = fill(u), i0 = Math.max(0, Math.floor(f) - 1), i1 = i0 + 1;
      return def.P.map((p, i) => Math.hypot(...[0, 1, 2].map((r) => rec[i1 * 3 * n + 3 * i + r] - rec[i0 * 3 * n + 3 * i + r])) * T.recHz);
    },
    stats() { return { caught: caught >= 0 ? def.P[caught][0] : null, t: +t.toFixed(3), steps, work, rest, broke: [...broke], shed, marks: marks.length, snags: snagA.filter((v, k) => k % 3 === 0 && !Number.isNaN(v)).length, parts: n }; },
  };
  return self;
}
