// The player's sloop crewed: a helmsman at the wheel and one crew on the windward side, drawn as the kayakers' figure
// (render/figureRig.js: the limbs two-bone chains to their targets, the spine in three segments, the head on its own up). This
// module is the choreography and the balance: the boat's drawn state in, each figure's targets out, in the HULL frame (x
// starboard, y up from the waterline, z aft). Pure: no DOM, no GPU, no randomness, no allocation per step after creation; the
// same inputs give the same pose (tests/boat-crew.test.mjs).
//
// Balance is dynamic, not a pose held upright: each body's chest is an actively balanced pendulum on its hips. Its lean in the
// world (across the boat and fore and aft) is a spring-damper toward where a sailor would hold it (BAL: a share of the heel
// and the pitch taken out, the rest ridden with the boat) and is pushed by what the hips feel: the roll's acceleration at the
// hips' height, the turn's lateral pull, the surge. So the chest lags a roll, catches up, overshoots a little and settles. The
// pelvis takes most of the boat's motion (sitting: nearly all of it), the spine bends between; the head holds the horizon on a
// faster, better damped loop (a vestibular head); a standing helmsman's knees take the heave.
// The helmsman stands behind the wheel, stance wide, knees flexed, his weight on the low foot (the hips drop to leeward as she
// heels), his hands on the rim where the wheel's own turn carries them (render/boat.js: 4 x the rudder; a hand that has followed
// it far lets go and grips again, one at a time); when she rolls hard he firms on the wheel (pulled in, elbows bent).
// The crew sits on the windward seat facing inboard, compensating about half the heel, hips riding the seat; past ~12-22° of
// windward heel she leans out over the coaming (the aft hand on its top). When she crosses (a tack or a gybe, a job on the other
// side) she moves as a person does in a small cockpit: up off the seat leaning over her feet, a push-off, across upright in a few
// planned steps (render/boat/crewSteps.js: the feet first, the pelvis carried between them, PACE, PELVIS), the knees bent under a boom overhead, a braking last step, down onto the new seat with a little bounce
// (the landing excites the same spring). She turns the least (TURN, 2026-11-28): her facing goes the short way between stations, never over 180° in a move; across she faces the bow and side
// steps (as crews are coached to cross a small boat: facing forward, sideways), backing onto the new seat; along her side she side steps
// and turns as she backs onto the winch seat. Rising and sitting she leans over her own feet; the push and the walk lean along her
// travel (LEAN). In a knockdown or a sudden roll both hold on with effort: elbows bent, the body pulled
// in toward the grip, the pull harder as she rolls. Idle life: breathing, a weight shift every few seconds, a glance up at the
// sails or under the boom.
// Her job (2026-11-27): she works the jib from the high side, the working sheet's tail in her aft hand: easing as the sheet runs
// out (a puff, a bear-away), taking in hand over hand as it comes in (a header, a luff), her hand moving the sheet's own length
// (render/boat/crewMind.js says where her eyes and her free hand go: the luff, a gust on the water upwind, a closing boat, a
// point, a brace, small business between tasks). She hikes as deep as the heel asks (further out in a puff, inboard in a lull),
// sits forward in light air and aft running. In a tack she lets the old tail go, trims the new sheet at her winch, carries the
// tail across to the new high side. At the winch she sits on the side seat aft of the drum facing forward (WINCHAT), cranking the
// handle ahead of her and tailing past her hip, her eyes on the jib she trims, a glance down at the drum now and then; she walks
// the metre aft to it along her side, not a slide. Her feet are planted while they bear weight and step where the body goes (render/boat/
// crewFeet.js); a side step never crosses her legs (crewSteps.js STEPS.minGap).
//   const C = createBoatCrew()
//   C.step(dt, { heel, pitch, boom, rudder, heave, u, yawRate, jibSheet, jibFill, furl, awa, aws, gust, boat, dock })   once a frame
//     (dt: the living clock; boom: drawn, + to starboard; jibSheet: rad, the jib sheet's angle (else `sheet`); awa: the apparent
//     wind's angle (rad, + from starboard); gust { dir, ratio, inS } and boat { dir, dist, cpa, tcpa } in the HULL frame or null;
//     dock { docked, side (her lines' side, or 0), motoring } or null)
//   C.targets('helm' | 'crew', sc) → the figure rig's targets T (render/figureRig.js), reused
//   C.tail() → { held (0–1), end [x, y, z] the tail's end in her hand (HULL frame), winch side } or null: the working sheet's tail to draw
//   C.state → { side, cross, hold, hike, duck, grips, mind, tail, holds [left, right] (the hold each hand is on as she crosses, or null:
//     render/boat/crewHolds.js, GRIP), body: { helm, crew } (each: psi, th the chest's world lean across and
//     fore-aft) }
//   HALCYON: the deck's numbers the poses are built on (HULL frame, measured from models/boat/*.glb)
import { createFeet, FEET as FEET_K } from './crewFeet.js';
import { planSteps, routeOf, STEPS } from './crewSteps.js';
import { createHands } from './crewHolds.js';
import { createCrewMind, MIND as MIND_K } from './crewMind.js';
import { helmHipX, CREW_ENGINE_SEAT } from '../../sim/crewWeight.js';
const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

// the deck (HULL frame, m): the cockpit sole, the seats' cushion tops (|x| 0.78-1.26), the coaming's top and inner face, the
// side deck, the wheel (axle, the rim's centre line), the boom's gooseneck and length (src/boat/rig.js GOOSENECK_PIN in the
// RIG frame + the mast step), the dodger's aft edge
export const HALCYON = Object.freeze({
  sole: 0.49, seat: 1.05, seatX: [0.78, 1.26], coamingTop: 1.2, coamingX: [1.27, 1.40], sideDeck: 0.97, beam: 1.58,
  wheel: Object.freeze({ at: [0, 1.2, 2.59], r: 0.39 }),
  boom: Object.freeze({ pin: [0, 2.513, -0.619], len: 3.277, bottom: 0.07 }), dodgerZ: 1.38,
});
// the choreography's numbers: the helmsman's stand, the crew's seat, the cross's time (s), the hold's triggers (heel deg, heel
// rate deg/s), the hike's band (windward heel deg), the boom angle that says which side is windward
export const CREW = Object.freeze({
  helm: Object.freeze({ z: 2.91, feetX: 0.22, hipY: 0.86, leanDeg: 14, lowHipM: 0.07, glanceS: 9, glance: Object.freeze([6.4, 8.2]), glanceDeg: 24,
    grip: Object.freeze([118, 62]), regripDeg: 30, regripTo: 18, slipDeg: 52, regripS: 0.32 }),   // regripDeg: a hand lets go about as it reaches the wheel's top
  crew: Object.freeze({ z: 2.0, hipX: 1.02, hipY: 0.1, footX: 0.52, footDz: 0.13, backDeg: 8, hikeDeg: Object.freeze([12, 22]), hikeLeanDeg: 34,
    hikeFrom: 3, lullX: 0.1, puffLeadS: 0.7, zLight: -0.38, zRun: 0.22, lightMs: 3.6, runDeg: 115, zStep: 0.15, standHip: 0.84 }),   // standHip: the hips standing over the sole (m); hikeFrom: the heel (deg) the hike starts to follow; lullX: inboard when flat (m); zLight/zRun: her seat forward in light air, aft running (m)
  tail: Object.freeze({ mPerRad: 4.5, regrab: Object.freeze([-0.17, 0.24]), regrabS: 0.38, pickS: 0.9, settleS: 0.7, assist: 1.2 * Math.PI / 180 }),   // the working sheet's tail: m of tail per rad of sheet; the hand's travel before it slides back for a new grip; the assist hand's rate
  waitS: 1.2, riseK: 1.4, sitK: 1.25, crossS: 2.8, crossWinchS: 3.3, slideS: 0.9, walkS: 1.4, walkM: 0.5, tailS: 1.8, releaseS: 0.5, lingerS: 2.5, trimDegS: 3, restS: 5, settleS: 1.5, sideDeg: 4, holdHeelDeg: 30, holdRateDeg: 30, holdRateMinDeg: 12, holdIn: 0.25, holdOut: 1.4, duckDeg: Object.freeze([12, 28]),
  prep: Object.freeze({ closeDeg: 50, minDeg: 8, fastDeg: 25, rateDeg: 6, rudder: 0.15, holdS: 0.2, giveUpS: 5 }),   // the tack coming: |awa| under closeDeg and over minDeg, closing faster than fastDeg/s (or rateDeg/s with the rudder over), held holdS; giveUpS with no tack: back to her seat
});
// the balance (per body): k the share of the heel (and kp of the pitch) the chest takes out (1: held world-upright, 0: rides the
// boat); w (rad/s) and z the chest's loop; roll: the gain on the roll's acceleration at the hips (m of lever over the chest's), turn
// the lateral pull of a turn (u × yaw rate), surge the fore-and-aft (u'); pelvis: the pelvis's share of the chest's lean against
// the boat; head: the head's loop (w, z) and the share of the heel it still shows; knee: the standing knees' heave loop (w, z, gain)
export const BAL = Object.freeze({
  helm: Object.freeze({ k: 0.78, kp: 0.6, w: 4.6, z: 0.42, roll: 0.35, turn: 0.18, surge: 0.12, pelvis: 0.45, head: Object.freeze({ w: 8, z: 0.75, keep: 0.08 }), knee: Object.freeze({ w: 7, z: 0.45, gain: 0.5, max: 0.09 }) }),
  crew: Object.freeze({ k: 0.5, kp: 0.4, w: 3.8, z: 0.5, roll: 0.25, turn: 0.15, surge: 0.1, pelvis: 0.15, head: Object.freeze({ w: 7.5, z: 0.7, keep: 0.12 }), knee: Object.freeze({ w: 9, z: 0.5, gain: 0.15, max: 0.04 }) }),
});

// the gait (GAIT, 2026-12-01): a person on a moving deck carries the centre of mass over the foot that bears the weight. Before
// a foot lifts the pelvis sways over the other one (crewFeet holds the double support stanceS once the foot to go is picked, so
// the sway has time), stays over it through the swing and sways back as the next foot is due; the chest leans a little over the
// stance foot (leanPerM rad per m of sway) and the hips rise a little at mid-stance (bob, m). The sway goes from the feet's
// middle to insideM inside the stance foot, at most maxM, across her facing (a side step's way), on top of the walk's path; w
// (rad/s) its spring, swayV (m/s) its top speed. Only while she walks (eased in over the move's ramp[0..1], out over
// ramp[2..3]); seated the seat bears her. On her feet in a crossing the pelvis's place between the feet (PELVIS, in crew())
// carries this weight shift itself and the sway on top fades out. Rail to rail she crosses in crossS (was 2.4 s), to or from the winch in crossWinchS
export const GAIT = Object.freeze({ stanceS: 0.09, insideM: 0.03, maxM: 0.07, w: 25, swayV: 0.8, leanPerM: 0.9, bob: 0.012, ramp: Object.freeze([0.04, 0.2, 0.62, 0.8]) });

const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// the world's up seen in the HULL frame (Boat.update: Ry(-heading) · Rx(pitch) · Rz(-heel)): (Rx Rz)ᵀ ŷ
export function worldUpInHull(heel, pitch) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [-cp * Math.sin(heel), cp * Math.cos(heel), -sp];
}
// an up in the HULL frame from a lean across (+ to starboard, rad) and fore and aft (+ toward the bow) relative to the boat's own up
const upOf = (across, fore, out) => { const c = Math.cos(fore); out[0] = Math.sin(across) * c; out[1] = Math.cos(across) * c; out[2] = -Math.sin(fore); return out; };
// a point on the wheel's rim at angle a (rad, from +x toward +y; the wheel's own turn is in a)
export const rimPoint = (a, r = HALCYON.wheel.r, W = HALCYON.wheel.at) => [W[0] + Math.cos(a) * r, W[1] + Math.sin(a) * r, W[2]];
// the boom's axis at `along` m from the gooseneck (HULL frame; boomPoint's, + the mast step)
export const boomAxis = (boom, along, B = HALCYON.boom) => [B.pin[0] + Math.sin(boom) * along, B.pin[1], B.pin[2] + Math.cos(boom) * along];
// a deterministic unit number from an integer (the idle life's schedule)
const hashU = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

// when she crosses the cockpit (RULES, 2026-12-01): only when a sailor would. Each row: the situation, what she does. The step
// below asks crewMayCross(reason, situation) before any crossing; a small balance change is a weight shift (hips and chest, the
// feet planted, or one foot set forward or back), never a crossing.
export const CREW_RULES = Object.freeze([
  Object.freeze({ when: 'under sail, a tack or a gybe', reason: 'tack', does: 'one crossing: the new leeward winch to tail the new sheet, then the new windward seat' }),
  Object.freeze({ when: 'under sail, a tack coming (close-hauled, the bow swinging up)', reason: 'prep', does: 'to her own winch on her side (a walk, no crossing)' }),
  Object.freeze({ when: 'under sail, the player trims the jib in', reason: 'trim', does: 'across to the leeward winch, back to the rail after' }),
  Object.freeze({ when: 'under sail, the breeze builds or eases', reason: 'hike', does: 'stays on her seat: hikes out or comes inboard (hips and chest)' }),
  Object.freeze({ when: 'under sail, light air', reason: 'light', does: 'forward and inboard on her seat (the bow down, the transom out)' }),
  Object.freeze({ when: 'tied up at the dock, her lines on the other side', reason: 'lines', does: 'one crossing while the boat is still, to the lines\' side' }),
  Object.freeze({ when: 'under engine, the jib furled (the marina exit, the arrival)', reason: 'engine', does: 'stays put; the coil on her own side; balance by a weight shift and a braced foot' }),
  Object.freeze({ when: 'the boat rolls or surges', reason: 'balance', does: 'a weight shift with the feet planted (hips and chest), no step across' }),
]);
// may she cross for this reason? sit: { furled (the jib rolled away), docked (tied up and still) }
export function crewMayCross(reason, sit) {
  if (reason === 'lines') return !!sit.docked;
  if (reason === 'tack' || reason === 'trim' || reason === 'prep') return !sit.furled;
  return false;
}

// one body's balance: the chest's world lean (psi across, th fore-aft) on a spring-damper, the head's on a faster one, the knees'
// heave on a third
function createBody(B) {
  return { B, psi: 0, psiV: 0, th: 0, thV: 0, hp: 0, hpV: 0, ht: 0, htV: 0, y: 0, yV: 0, init: false };
}
// tgtAcross/tgtFore: the lean the body wants against the boat (rad); the chest settles to that less what it takes out of the
// heel and pitch: world target = boat-relative target + (1 − k) · heel
function stepBody(b, dt, m, tgtAcross, tgtFore, headAcross, headFore) {
  const B = b.B, psiT = tgtAcross + m.heel, thT = tgtFore - m.pitch;
  const hpT = headAcross + B.head.keep * m.heel, htT = headFore - 0.85 * m.pitch;
  if (!b.init) { b.init = true; b.psi = psiT; b.th = thT; b.hp = hpT; b.ht = htT; }
  // the hips' push: the roll's acceleration at the hips (they swing with the boat, the chest's inertia leans it the other way), the
  // turn's pull outward, a surge's pitch
  const fa = -B.roll * m.rollAcc - B.turn * m.u * m.yawRate, ft = -B.surge * m.surgeAcc;
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let i = 0; i < n; i++) {
    b.psiV += (B.w * B.w * (psiT - b.psi) - 2 * B.z * B.w * b.psiV + fa) * h; b.psi += b.psiV * h;
    b.thV += (B.w * B.w * (thT - b.th) - 2 * B.z * B.w * b.thV + ft) * h; b.th += b.thV * h;
    const H = B.head; b.hpV += (H.w * H.w * (hpT - b.hp) - 2 * H.z * H.w * b.hpV) * h; b.hp += b.hpV * h;
    b.htV += (H.w * H.w * (htT - b.ht) - 2 * H.z * H.w * b.htV) * h; b.ht += b.htV * h;
    const K = B.knee; b.yV += (-K.w * K.w * b.y - 2 * K.z * K.w * b.yV - K.gain * m.heaveAcc) * h; b.y += b.yV * h;
  }
  b.psi = clamp(b.psi, m.heel - 1.2, m.heel + 1.2); b.th = clamp(b.th, -1, 1.2);
  b.y = clamp(b.y, -B.knee.max, B.knee.max);
}

export function createBoatCrew({ C = CREW, D = HALCYON, BL = BAL, idle = true } = {}) {   // idle false: no breathing, shifts or glances (the tests' clean steps)
  const IDLE = idle ? 1 : 0;
  const st = { side: 0, cross: -1, from: 0, arrived: -99, at: { k: 'rail', s: 1, z: C.crew.z }, mv: null, plan: [], sheet: null, sheetRate: 0, trimT: 0, work: 0, workE: 0, workT: 0, release: 0, hold: 0, hike: 0, lull: 0, duck: 0, firm: 0, grips: [{ off: 0, q: -1, from: 0, to: 0 }, { off: 0, q: -1, from: 0, to: 0 }], t: 0, heel: 0, rate: 0, wheel: 0, first: true, holds: [null, null], holdK: 0,
    railZ: C.crew.z, light: false, run: false, heaveAcc: 0, awaAbs: null, awaRate: 0, luffT: 0, prep: 0,
    tail: { held: 0, want: false, off: 0, rg: -1, rgFrom: 0, rgE: 0, sheet: null, rate: 0, end: [0, 0, 0], drawn: false, w: 1 },
    task: null, dock: { docked: false, side: 0, motoring: false }, gait: { next: -1, shift: [0, 0] },
    mind: null, body: { helm: createBody(BL.helm), crew: createBody(BL.crew) } };
  // the helmsman's own mind (HELM_MIND): his eyes on the sails after a trim, a gust on the water, a closing boat, a look round; his
  // small business in calm water (the cap, a hand off the wheel, a shift onto one hip, a look back at the wake), on his own schedule
  const HELM_MIND = Object.freeze({ ...MIND_K, glance: Object.freeze([1.8, 4.6]),
    idle: Object.freeze({ gap: Object.freeze([7, 18]), acts: Object.freeze(['cap', 'hand', 'shift', 'wake']), dur: Object.freeze({ cap: 1.8, hand: 3.2, shift: 2.6, wake: 2.0 }) }) });
  const HM = createCrewMind(HELM_MIND, 7919), HCUES = { free: false, busy: true, gust: null, boat: null, sheetRate: 0, jibFill: 1, waveAcc: 0, awa: 0 };
  const MIND = createCrewMind(), FEET = createFeet({ ...FEET_K, stance: GAIT.stanceS }), HANDS = createHands();
  st.mind = MIND.state; st.helmMind = HM.state;
  const CUES = { free: false, busy: false, gust: null, boat: null, sheetRate: 0, jibFill: 1, waveAcc: 0, awa: 0 };
  let P = { heel: 0, pitch: 0, boom: 0, rudder: 0 };
  const M = { heel: 0, pitch: 0, rollAcc: 0, surgeAcc: 0, heaveAcc: 0, u: 0, yawRate: 0 };
  const prev = { rate: 0, heave: 0, heaveV: 0, u: 0, ok: false };
  // the figure's targets (render/figureRig.js): the elbows' ways in the chest's frame [out, up, fwd], the palms' ways (a grip's
  // surface), elbowPrev the rig's own scratch (last frame's elbow: no flip between two ways out)
  const mkT = (across, footTurn, footFwd) => ({ hip: [0, 0, 0], up: [0, 1, 0], pelvisUp: [0, 1, 0], headUp: [0, 1, 0], across, hands: [[0, 0, 0], [0, 0, 0]], elbowLocal: [[0.6, -0.7, -0.2], [0.6, -0.7, -0.2]], palm: [[0, -1, 0], [0, -1, 0]], elbowPrev: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0, 0], [0, 0, 0]], kneePole: [[0, 0.5, -1], [0, 0.5, -1]], headLevel: 1, armReach: 1, armMax: 1.08, footTurn, footFwd, headPitch: 0, headYaw: 0 });
  const TH = mkT([1, 0, 0], 0.16, null), TC = mkT([0, 0, 1], 0.1, [1, 0, 0]);
  TC.footFwds = [[1, 0, 0], [1, 0, 0]];   // each foot's own way (planted feet keep theirs as the body turns)
  TH.armMax = 1.15;   // the helmsman's reach to a low hand on the rim before the regrip (a little stretch, not a rubber arm)
  TH.footFwd = [0, 0, -1];   // his feet stay planted along the boat as his shoulders turn with the wheel
  // the arms' ease (ARMS): each wrist's target follows what the choreography asks through a critically damped spring (w rad/s: a
  // little lag, the keys' corners softened, as arms move after the body), each elbow's way through a first-order lag (tau s); the
  // palms' ways are set from the eased hands. Keyed on the clock: a second read in one frame gives the same pose
  const ARMS = Object.freeze({ wHelm: 32, wCrew: 26, poleTau: 0.12, palmTau: 0.1 });
  const mkEase = () => ({ t: -1, hands: [[0, 0, 0], [0, 0, 0]], v: [[0, 0, 0], [0, 0, 0]], poles: [[0, 0, 0], [0, 0, 0]] });
  const EH = mkEase(), EC = mkEase(), PE = { t: -1, p: [[0, -1, 0], [0, -1, 0]] };
  function settle(E, T, w, hands, poles) {
    const dt = E.t < 0 ? -1 : Math.min(0.1, st.t - E.t);
    if (dt !== 0) {
      E.t = st.t;
      for (let h = 0; h < 2; h++) for (let i = 0; i < 3; i++) {
        if (dt < 0) { E.hands[h][i] = hands[h][i]; E.v[h][i] = 0; E.poles[h][i] = poles[h][i]; continue; }
        const n = Math.max(1, Math.ceil(dt / (1 / 120))), hh = dt / n;
        for (let k = 0; k < n; k++) { E.v[h][i] += (w * w * (hands[h][i] - E.hands[h][i]) - 2 * w * E.v[h][i]) * hh; E.hands[h][i] += E.v[h][i] * hh; }
        E.poles[h][i] += (poles[h][i] - E.poles[h][i]) * Math.min(1, dt / ARMS.poleTau);
      }
    }
    for (let h = 0; h < 2; h++) for (let i = 0; i < 3; i++) { T.hands[h][i] = E.hands[h][i]; T.elbowLocal[h][i] = E.poles[h][i]; }
  }
  // the bodies' wanted leans against the boat this frame (set by the poses, read by the next step: one frame's lag is nothing)
  const want = { helm: { a: 0, f: 14 * DEG, ha: 0, hf: 0 }, crew: { a: 0, f: 0, ha: 0, hf: 0 } };

  const slideM = (a, b) => Math.abs((b.k === 'winch' ? WINCHAT.z : b.z ?? C.crew.z) - (a.k === 'winch' ? WINCHAT.z : a.z ?? C.crew.z));   // along her seat (m)
  const SIT0 = () => st.dock.motoring || (P.furl ?? 0) >= 0.5;
  function startTask(k, dur, side) { st.task = { k, t0: st.t, dur, side: side > 0 ? 1 : side < 0 ? -1 : st.side }; }
  function step(dt, pose) {
    P = pose;
    const heel = pose.heel ?? 0, boom = pose.boom ?? 0;
    st.wheel = -4 * (pose.rudder ?? 0);
    if (st.first) {   // the first frame: the crew already on the windward side, the hands on their grips
      st.first = false; st.side = Math.abs(boom) > C.sideDeg * DEG ? -Math.sign(boom) : (heel > 0 ? -1 : 1); st.heel = heel;
      for (let h = 0; h < 2; h++) st.grips[h].off = C.helm.grip[h] * DEG - st.wheel;
    }
    dt = clamp(dt, 0, 0.1);
    st.t += dt;
    // the boat's motion felt at the hips: the roll's rate and acceleration (a frame's noise smoothed), the heave's and the surge's
    let rollAcc = 0, heaveAcc = 0, surgeAcc = 0;
    if (dt > 0) {
      const r = (heel - st.heel) / dt, r0 = st.rate; st.rate += (r - st.rate) * Math.min(1, dt / 0.06);
      const hv = ((pose.heave ?? 0) - prev.heave) / dt, hv0 = prev.heaveV; prev.heaveV += (hv - prev.heaveV) * Math.min(1, dt / 0.06);
      if (prev.ok) { rollAcc = clamp((st.rate - r0) / dt, -12, 12); heaveAcc = clamp((prev.heaveV - hv0) / dt, -15, 15); surgeAcc = clamp(((pose.u ?? 0) - prev.u) / dt, -5, 5); }
      prev.ok = true; prev.heave = pose.heave ?? 0; prev.u = pose.u ?? 0;
    }
    st.heel = heel;
    M.heel = heel; M.pitch = pose.pitch ?? 0; M.rollAcc = rollAcc; M.heaveAcc = heaveAcc; M.surgeAcc = surgeAcc; M.u = pose.u ?? 0; M.yawRate = pose.yawRate ?? 0;
    // the hold: a knockdown's heel or a sudden roll (a strike) past holdRateMinDeg grips both at once; it lets go slowly once she is up
    const wantHold = Math.abs(heel) > C.holdHeelDeg * DEG || (Math.abs(st.rate) > C.holdRateDeg * DEG && Math.abs(heel) > C.holdRateMinDeg * DEG) ? 1 : 0;
    st.hold = wantHold ? Math.min(1, st.hold + dt / C.holdIn) : Math.max(0, st.hold - dt / C.holdOut);
    // the helmsman firms on the wheel as she rolls (quick in, slow out)
    const fm = smooth(4 * DEG, 18 * DEG, Math.abs(st.rate));
    st.firm = fm > st.firm ? st.firm + (fm - st.firm) * Math.min(1, dt / 0.12) : st.firm + (fm - st.firm) * Math.min(1, dt / 0.9);
    // windward: the side away from the boom (a boom near the centreline keeps the last side)
    // (upwind and reaching, the apparent wind says it as the bow passes through the wind: she moves with the tack, not seconds later
    // when a luffing boom finally crosses; running, the boom)
    const aw = pose.awa, byWind = aw != null && Math.abs(aw) > 12 * DEG && Math.abs(aw) < 110 * DEG ? Math.sign(aw) : 0;
    const windward = byWind || (boom > C.sideDeg * DEG ? -1 : boom < -C.sideDeg * DEG ? 1 : st.side);
    // the player trimming: the sheets' angle moving (W/S, or the crew's own trim), smoothed; held 0.4 s it is real work
    if (dt > 0) { const sh = pose.sheet ?? 0; if (st.sheet == null) st.sheet = sh; const r = (sh - st.sheet) / dt; st.sheet = sh; st.sheetRate += (r - st.sheetRate) * Math.min(1, dt / 0.15); }
    const trimming = st.sheetRate < -C.trimDegS * DEG;   // the sheet coming in: a job for the winch (an ease runs out through her hand on the tail)
    st.trimT = trimming ? st.trimT + dt : 0;
    // her seat along the rail: forward in light air (the bow down, the transom out), aft running (the bow up); held a while either way
    const aws = pose.aws, awa = Math.abs(pose.awa ?? 0) / DEG;
    if (aws != null) { st.light = st.light ? aws < C.crew.lightMs + 0.6 : aws < C.crew.lightMs; st.run = st.run ? awa > C.crew.runDeg - 10 : awa > C.crew.runDeg; }
    st.railZ = C.crew.z + (st.light ? C.crew.zLight : st.run ? C.crew.zRun : 0);
    // the marina: tied up or let go, under engine (the tackle's own state); the coil when the lines are let go
    const dkP = pose.dock, D0 = st.dock;
    if (dkP) {
      if (D0.docked && !dkP.docked) startTask('coil', 4.6, dkP.side || D0.side || st.side);
      D0.docked = !!dkP.docked; D0.side = dkP.side || 0; D0.motoring = !!dkP.motoring;
    } else { D0.docked = false; D0.side = 0; D0.motoring = false; }
    if (st.task && st.t - st.task.t0 > st.task.dur) st.task = null;
    if (SIT0()) st.railZ = C.crew.z + C.crew.zRun * 0.5;   // under engine, the jib furled: she sits aft of the beam, out of the way, her weight off the bow
    // the tack coming: close-hauled, the bow swinging toward the wind (the apparent wind's angle closing fast, or closing with the
    // helm over): she goes to the new sheet's winch (on her own side, the leeward one after the tack) before the bow is through, as a
    // crew does on "ready about", so the new sheet comes in as the jib crosses; no tack within PREP.giveUpS: back to her seat
    if (aw != null && dt > 0) { const ab = Math.abs(aw); if (st.awaAbs != null) st.awaRate += ((ab - st.awaAbs) / dt - st.awaRate) * Math.min(1, dt / 0.15); st.awaAbs = ab; }
    const PR = C.prep, closing = aw != null && Math.abs(aw) < PR.closeDeg * DEG && Math.abs(aw) > PR.minDeg * DEG && (st.awaRate < -PR.fastDeg * DEG || (st.awaRate < -PR.rateDeg * DEG && Math.abs(pose.rudder ?? 0) > PR.rudder));
    st.luffT = closing ? st.luffT + dt : 0;
    const SIT = { furled: (pose.furl ?? 0) >= 0.5, docked: D0.docked };
    if (windward !== st.side) st.prep = 0;
    else if (!st.prep && st.luffT > PR.holdS && st.t >= C.settleS && !st.mv && !st.plan.length && st.at.k === 'rail' && st.hold < 0.1 && !st.task && crewMayCross('prep', SIT)) { st.prep = st.t; st.plan.push({ go: { k: 'winch', s: st.side } }); }
    else if (st.prep && st.t - st.prep > PR.giveUpS && !st.mv && !st.plan.length && st.at.k === 'winch' && st.at.s === st.side) { st.prep = 0; st.plan.push({ go: { k: 'rail', s: st.side, z: st.railZ } }); }
    if (st.t < C.settleS) { st.side = windward; st.at = SIT.furled && !SIT.docked ? { k: 'centre', s: 0, z: CREW_ENGINE_SEAT.z } : { k: 'rail', s: windward, z: st.railZ }; st.mv = null; st.plan.length = 0; }   // the first seconds: settled, no move
    else {
      // a tack or a gybe (the windward side changed): tail the new sheet on the new leeward winch (her side before the tack), then
      // to the new windward seat; at the old leeward winch she lets the old sheet go first (a moment), then crosses to tail the new
      // (under engine with the jib furled there is no sheet to tend: the bow swinging through the wind is no tack for her, she stays
      // on her side; tied up, her side is the lines')
      if (SIT.docked && D0.side && st.side !== D0.side && st.hold < 0.5 && crewMayCross('lines', SIT)) {
        st.side = D0.side; st.plan.length = 0; st.plan.push({ go: { k: 'rail', s: D0.side, z: st.railZ } }); st.tail.want = false;
      } else if (windward !== st.side && st.hold < 0.5 && crewMayCross('tack', SIT) && !(SIT.docked && D0.side)) {
        st.side = windward; st.plan.length = 0;
        const nl = -windward, here = st.mv ? st.mv.b : st.at;
        if (here.k === 'winch' && here.s !== nl) st.plan.push({ dwell: C.releaseS, work: 'release' });
        st.plan.push({ go: { k: 'winch', s: nl } }, { dwell: C.tailS, work: 'tail' }, { go: { k: 'rail', s: windward, z: st.railZ } });
        st.tail.want = false;   // the old sheet's tail let go as she comes through the wind
      }
      // the player trims: to the working sheet's winch (the leeward one) and work it while the trim goes on, back to the rail after
      // (not while she is heeled hard or rolling: then she stays up on the rail, holding on; not in her first restS back on the rail:
      // the sheets settling after a tack are the trim's own)
      // a task on the other side (the lines): across to it; the seat's place along the rail changed: slide to it
      // under engine, the jib furled, under way: to the engine seat once her lines are done (CREW_ENGINE_SEAT: her weight where
      // the sim counts it); tied up, back to the lines' side; the sails set, back to the windward rail
      const idle0 = !st.plan.length && !st.mv && st.hold < 0.1;
      if (idle0 && SIT.furled && !SIT.docked && !st.task && st.at.k === 'rail' && st.t - st.arrived > 1) st.plan.push({ go: { k: 'centre', s: 0, z: CREW_ENGINE_SEAT.z } });
      else if (idle0 && st.at.k === 'centre' && SIT.docked && D0.side) { st.side = D0.side; st.plan.push({ go: { k: 'rail', s: D0.side, z: st.railZ } }); }
      else if (idle0 && st.at.k === 'centre' && !SIT.furled) { st.side = windward || st.side || 1; st.plan.push({ go: { k: 'rail', s: st.side, z: st.railZ } }); }
      const tside = st.task?.side;
      if (!st.plan.length && !st.mv && st.at.k === 'rail' && st.hold < 0.1 && tside && tside !== st.at.s && st.t - st.task.t0 < 1 && crewMayCross('lines', SIT)) st.plan.push({ go: { k: 'rail', s: tside, z: st.railZ } });
      if (!st.plan.length && !st.mv && st.at.k === 'rail' && st.hold < 0.1 && st.t - st.arrived > 2 && Math.abs(st.railZ - (st.at.z ?? C.crew.z)) > C.crew.zStep && Math.abs(heel) < 20 * DEG) st.plan.push({ go: { k: 'rail', s: st.at.s, z: st.railZ } });
      if (!st.plan.length && !st.mv && st.at.k === 'rail' && st.t - st.arrived > C.restS && st.trimT > 0.6 && st.hold < 0.1 && crewMayCross('trim', SIT) && Math.abs(heel) < 18 * DEG && Math.abs(st.rate) < 8 * DEG) st.plan.push({ go: { k: 'winch', s: -st.side } }, { dwell: C.lingerS, work: 'trim' }, { go: { k: 'rail', s: st.side, z: st.railZ } });   // (back up to her seat)
    }
    // the plan: a move (a slide along her seat, or a scramble across the cockpit), a dwell (at the winch: tailing, releasing, trimming)
    if (st.mv) {
      { const m = st.mv, u1 = m.u + dt / m.dur * (m.u < (m.uUp ?? -1) ? C.riseK : m.gate === 1 && m.u >= m.uS ? C.sitK : 1), g = m.gate ?? 1; if (u1 > g && (m.waitS = (m.waitS ?? 0) + dt) > C.waitS) m.gate = 1; m.u = Math.max(m.u, Math.min(u1, m.gate ?? 1)); }   // (gate: the clock waits for her feet before she sits, crew(); never longer than waitS in all; with planned steps she comes up off the seat riseK and backs onto the new one sitK as fast as the keys say: the steps take the time)
      if (st.mv.u >= 1) {
        st.at = st.mv.b; st.arrived = st.t;
        if (st.mv.cross || st.at.k === 'rail') st.body.crew.yV -= st.mv.cross ? 0.45 : 0.2;   // down onto the seat: the landing's bounce
        st.mv = null;
      }
    } else for (let n = 0; n < 3 && !st.mv && st.plan.length && st.hold < 0.5; n++) {   // a dwell done goes straight on to the next move
      const q = st.plan[0];
      if (q.go) {
        st.plan.shift();
        if (q.go.k !== st.at.k || q.go.s !== st.at.s || Math.abs((q.go.z ?? C.crew.z) - (st.at.z ?? C.crew.z)) > 0.01) {
          // (along her own side to or from the winch, a metre aft of her seat: she gets up and walks it, as across; a shorter move
          // along the seat is a slide)
          const cross = q.go.s !== st.at.s, walk = !cross && (q.go.k === 'winch' || st.at.k === 'winch') && slideM(st.at, q.go) > C.walkM;
          st.mv = { a: st.at, b: q.go, u: 0, cross, walk, dur: cross ? (st.at.k === 'winch' || q.go.k === 'winch' ? C.crossWinchS : C.crossS) : walk ? C.walkS : C.slideS, turn: 0 };
        }
      } else {
        if (!q.counted) { q.t = (q.t ?? 0) + dt; q.counted = true; }
        if (q.work === 'trim' && trimming) q.t = 0;   // still trimming: stay at it
        if (q.t >= q.dwell) st.plan.shift(); else { q.counted = false; break; }
      }
    }
    const dw = !st.mv && st.plan[0]?.dwell != null ? st.plan[0] : null;
    st.work = dw ? (dw.work === 'release' ? 0 : dw.work === 'trim' ? (trimming ? 1 : 0) : 1) : 0;
    st.release = dw?.work === 'release' ? clamp((dw.t ?? 0) / C.releaseS, 0, 1) : 0;
    st.workE += ((st.work ? 1 : 0) - st.workE) * Math.min(1, dt / 0.25);
    if (st.workE > 0.01) st.workT += dt;
    st.cross = st.mv ? st.mv.u : -1; st.from = st.mv ? st.mv.a.s : st.at.s;
    // the hike: at the rail, her own side up past the band (its windward heel), eased like a body moving (0.8 s)
    // the hike follows the heel all the way (from hikeFrom), a puff's rising heel leading it (she goes out as it hits, not after);
    // a lull (nearly flat) brings her inboard off the coaming
    const atRail = !st.mv && st.at.k === 'rail', up = -st.at.s * heel / DEG, upRate = -st.at.s * st.rate / DEG;
    const hk = atRail && !st.task ? smooth(C.crew.hikeFrom, C.crew.hikeDeg[1], up + clamp(upRate * C.crew.puffLeadS, 0, 6)) : 0;
    st.hike = st.t <= 0.02 ? hk : st.hike + (hk - st.hike) * Math.min(1, dt / (hk > st.hike ? 0.55 : 1.1));   // (set on the first frames, eased after: a body moving)
    const ll = atRail && !st.task ? 1 - smooth(1, 5, up) : 0;
    st.lull = st.t <= 0.02 ? ll : st.lull + (ll - st.lull) * Math.min(1, dt / 1.4);
    // the duck: while crossing, as low as the boom is near the centreline (its real swing overhead): knees bent, the head down
    const dk = st.mv?.cross ? 1 - smooth(C.duckDeg[0] * DEG, C.duckDeg[1] * DEG, Math.abs(boom)) : 0;
    st.duck += (dk - st.duck) * Math.min(1, dt / 0.12);
    // the helmsman's hands: each follows the rim; one past regripDeg from its home lets go and grips again regripTo short of home
    const H = C.helm;
    for (let h = 0; h < 2; h++) {
      const g = st.grips[h], o = st.grips[1 - h];
      if (g.q >= 0) { g.q += dt / H.regripS; if (g.q >= 1) { g.q = -1; g.off = g.to; } continue; }
      const a = st.wheel + g.off, home = H.grip[h] * DEG, dev = a - home;
      if (Math.abs(dev) > H.regripDeg * DEG && o.q < 0) { g.q = 0; g.from = a; g.to = home - Math.sign(dev) * H.regripTo * DEG - st.wheel; }
      else if (Math.abs(dev) > H.slipDeg * DEG) g.off = home + Math.sign(dev) * H.slipDeg * DEG - st.wheel;   // the rim slips through the hand
    }
    // the working sheet's tail (her aft hand at the rail): picked up once she is settled on the high side, let go in a tack; while held
    // the hand travels the sheet's own run (eased out: toward the winch; taken in: toward her), sliding back for a new grip at the
    // ends of its travel
    const TL = C.tail, tl = st.tail, js = pose.jibSheet ?? pose.sheet ?? null;
    const jibSet = (pose.furl ?? 0) < 0.5 && !D0.docked && !D0.motoring;
    const shuffle = st.mv && !st.mv.cross && st.mv.a.k === 'rail' && st.mv.b.k === 'rail';   // along her own seat: the tail stays in her hand
    tl.want = jibSet && (shuffle ? tl.want : !st.mv && st.at.k === 'rail' && !st.plan.length && st.t - st.arrived > TL.settleS) && st.hold < 0.5 && !st.task && (tl.want || st.at.s === st.side);
    tl.held = tl.want ? Math.min(1, tl.held + dt / TL.pickS) : Math.max(0, tl.held - dt / 0.3);
    if (js != null && dt > 0) {
      if (tl.sheet == null) tl.sheet = js;
      let d = js - tl.sheet; tl.sheet = js; if (Math.abs(d) > 0.06) d = 0;   // a jump (a tack's swap, a reset) is no trim
      tl.rate += (d / dt - tl.rate) * Math.min(1, dt / 0.25);
      if (tl.held > 0.98) tl.off += d * TL.mPerRad;
    }
    if (tl.held < 0.5) { tl.off = 0; tl.rg = -1; }
    if (tl.rg >= 0) { tl.rg = Math.min(1, tl.rg + dt / TL.regrabS); const e = smooth(0, 1, tl.rg); tl.off -= tl.rgFrom * (e - tl.rgE); tl.rgE = e; if (tl.rg >= 1) tl.rg = -1; }
    else if (tl.off < TL.regrab[0] || tl.off > TL.regrab[1]) { tl.rg = 0; tl.rgFrom = tl.off * 0.9; tl.rgE = 0; }
    // the mind: free when settled on her seat with nothing else asked; the cues from the boat
    st.heaveAcc = heaveAcc;
    CUES.free = !st.mv && !st.plan.length && st.at.k === 'rail' && st.hold < 0.1 && st.t - st.arrived > 1.2 && !st.task;
    CUES.busy = !CUES.free; CUES.gust = pose.gust ?? null; CUES.boat = pose.boat ?? null; CUES.sheetRate = tl.rate; CUES.jibFill = pose.jibFill ?? 1;
    CUES.waveAcc = heaveAcc; CUES.awa = pose.awa ?? 0;
    MIND.step(IDLE ? dt : 0, CUES);
    // his: free when the boat is quiet (no hold, not firming, the helm near amidships); a wave's slam or a gust arriving firms him
    HCUES.free = st.hold < 0.1 && st.firm < 0.25 && Math.abs(pose.rudder ?? 0) < 0.12; HCUES.busy = !HCUES.free; HCUES.gust = CUES.gust; HCUES.boat = CUES.boat;
    HCUES.sheetRate = st.sheetRate; HCUES.jibFill = CUES.jibFill; HCUES.waveAcc = heaveAcc; HCUES.awa = CUES.awa;
    HM.step(IDLE ? dt : 0, HCUES);
    { const g = pose.gust, gb = g && g.inS < 1.2 ? smooth(1.12, 1.4, g.ratio) : 0, bf = Math.max(HM.state.brace, gb); if (bf > st.firm) st.firm += (bf - st.firm) * Math.min(1, dt / 0.15); }
    // the balance: each chest toward its wanted lean with the share of the heel it takes out
    for (const who of ['helm', 'crew']) {
      const b = st.body[who], w = want[who], k = b.B.k * (1 - (who === 'crew' ? 0.5 : 0.25) * st.hold), kp = b.B.kp;
      stepBody(b, dt, M, w.a - k * heel, w.f + kp * M.pitch, w.ha, w.hf);
    }
  }

  // idle life: breathing (a chest's slow pitch), a weight shift every few seconds (eased between deterministic picks), a glance
  const breath = (t, ph) => IDLE * 1.1 * DEG * Math.sin(2 * Math.PI * (t / 4.3 + ph));
  const shift = (t, per, ph) => { const i = Math.floor(t / per + ph), f = smooth(0, 0.35, t / per + ph - i); return IDLE * lerp(hashU(i) * 2 - 1, hashU(i + 1) * 2 - 1, f); };
  const relOf = (b) => [b.psi - M.heel, b.th + M.pitch];   // the chest's lean against the boat (across, fore)

  const HH = [[0, 0, 0], [0, 0, 0]], HP = [[0, 0, 0], [0, 0, 0]];   // the hands and the elbows asked for this frame, before the ease
  // the helmsman: standing behind the wheel
  function helm(sc) {
    const H = C.helm, T = TH, heel = P.heel ?? 0, hold = st.hold, firm = Math.max(st.firm, hold), b = st.body.helm, w = want.helm;
    const lowSide = heel > 0 ? 1 : -1, hk = smooth(2 * DEG, 20 * DEG, Math.abs(heel));
    // what he wants: leaning to the wheel (more as he firms), a weight shift now and then; the head level, a glance at the sails
    const ws = shift(st.t, 4.7, 0.3);
    // a hand carried low on the rim (far from its shoulder) draws the chest over toward it, as a helmsman leans into a long reach
    let far = 0;
    for (let h = 0; h < 2; h++) { const g = st.grips[h], a = g.q >= 0 ? lerp(g.from, st.wheel + g.to, smooth(0, 1, g.q)) : st.wheel + g.off, p = rimPoint(a, D.wheel.r), sg = h === 0 ? -1 : 1; const dx = p[0] - sg * 0.19, dy = p[1] - (D.sole + H.hipY + 0.47); far += Math.sign(p[0]) * smooth(0.46, 0.56, Math.hypot(dx, dy, 0.2)); }
    w.a = 0.02 * ws + 7 * DEG * far; w.f = (H.leanDeg + 8 * firm) * DEG;
    w.ha = 0; w.hf = 0;
    // his small business (HELM_MIND): which act, how far into it (a bump: in, held, out)
    const I = HM.state.idle, act = I.act, ak = act ? smooth(0, 0.25, I.u) * (1 - smooth(0.75, 1, I.u)) : 0, shSide = (HM.state.acts.length & 1) ? 1 : -1;
    // the hips: down into flexed knees (the heave on them), dropped onto the low foot as she heels, the idle shift, in to the wheel firming
    // (helmHipX, sim/crewWeight.js: the roll counts his weight where he is drawn; a relaxed shift onto one hip, one knee soft, in calm)
    const hipOut = act === 'shift' ? 0.045 * ak * shSide : 0;
    T.hip[0] = helmHipX(heel) + 0.025 * ws + hipOut; T.hip[1] = D.sole + H.hipY + b.y - 0.05 * firm - 0.02 * hk - 0.012 * Math.abs(hipOut) / 0.045; T.hip[2] = H.z - 0.04 * firm;
    // the chest from the balance; the pelvis takes a share of its lean (the spine bends between); breathing on the chest
    const [ra, rf] = relOf(b);
    upOf(ra, rf + breath(st.t, 0), T.up); upOf(ra * BAL.helm.pelvis, rf * 0.5, T.pelvisUp);
    upOf(b.hp - heel, b.ht + M.pitch, T.headUp);   // the head's own up (the world's, nearly: a vestibular head)
    T.across = [1, 0, 0];
    for (let f = 0; f < 2; f++) {
      const sg = f === 0 ? -1 : 1;
      T.feet[f][0] = sg * (H.feetX + 0.05 * hk); T.feet[f][1] = D.sole + 0.085 * sc; T.feet[f][2] = H.z + 0.02 + (sg * lowSide > 0 ? 0.04 : -0.04) * hk;
      T.kneePole[f][0] = sg * 0.12; T.kneePole[f][1] = 0.3; T.kneePole[f][2] = -1;
    }
    // the hands on the rim (the wrist a little aft of it and outside, as a hand wraps it), a regrip lifted off; the elbows down and
    // out, more out as he firms; the palms toward the axle (a hand wraps the rim)
    for (let h = 0; h < 2; h++) {
      const g = st.grips[h];
      let a, lift = 0;
      if (g.q >= 0) { const e = smooth(0, 1, g.q); a = lerp(g.from, st.wheel + g.to, e); lift = Math.sin(Math.PI * g.q); }
      else a = st.wheel + g.off;
      const p = rimPoint(a, D.wheel.r + 0.03);
      HH[h][0] = p[0]; HH[h][1] = p[1] + 0.02 * lift; HH[h][2] = p[2] + 0.07 + 0.07 * lift;
      HP[h][0] = 0.55 + 0.4 * firm; HP[h][1] = -0.75 + 0.3 * firm; HP[h][2] = -0.15;
    }
    // a hand off the wheel in calm water (the other steers): the right to his cap's peak and back, or the left down by his thigh a while
    const offH = act === 'cap' ? 1 : act === 'hand' ? 0 : -1;
    if (offH >= 0 && ak > 0 && st.grips[offH].q < 0) {
      const sg = offH === 1 ? 1 : -1, tgt = act === 'cap' ? [T.hip[0] + sg * 0.06, T.hip[1] + 0.9, T.hip[2] - 0.13] : [T.hip[0] + sg * 0.22, T.hip[1] - 0.04, T.hip[2] - 0.06];
      for (let i = 0; i < 3; i++) HH[offH][i] = lerp(HH[offH][i], tgt[i], ak);
      HP[offH][0] = lerp(HP[offH][0], act === 'cap' ? 0.8 : 0.2, ak); HP[offH][1] = lerp(HP[offH][1], act === 'cap' ? -0.3 : -0.95, ak);
    }
    settle(EH, T, ARMS.wHelm, HH, HP);
    for (let h = 0; h < 2; h++) { const W = D.wheel.at, dx = W[0] - T.hands[h][0], dy = W[1] - T.hands[h][1], l = Math.hypot(dx, dy) || 1; T.palm[h][0] = dx / l; T.palm[h][1] = dy / l; T.palm[h][2] = 0; }
    // the shoulders turn with the wheel: a hand carried past the wheel's top brings its shoulder forward (up to 20°), as a helmsman's
    // chest follows a far hand rather than reaching across it
    if (offH >= 0 && ak > 0) { const p = T.palm[offH]; p[0] = lerp(p[0], 0, ak); p[1] = lerp(p[1], -1, ak); p[2] = lerp(p[2], act === 'cap' ? -0.6 : 0, ak); }
    // his eyes (HELM_MIND's gaze): the head turns first (a quick, well damped spring), the shoulders follow a share of it (up to
    // GAZE.twist: his hands are on the wheel), the head's own turn within the neck's reach (GAZE.neck); held on, he looks ahead
    const Qh = { hip: T.hip }, d = gazeDir(HM.state.gaze, Qh);
    const gy = Math.atan2(d[0], -d[2]), gp = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.45, 0.8), calm = 1 - Math.max(hold, 0.6 * firm);
    easeHelmHead(gy * calm, gp * calm, clamp(GAZE.share * gy, -GAZE.twist, GAZE.twist) * calm);
    const yaw = 20 * DEG * (smooth(-0.02, 0.14, T.hands[0][0]) - smooth(-0.02, 0.14, -T.hands[1][0])) + HHD.tw;   // (+ the gaze's share: the shoulders after the head, as hers: crew() a + HD.tw)
    T.across[0] = Math.cos(yaw); T.across[2] = Math.sin(yaw);
    T.headLevel = 1; T.headPitch = HHD.p + 0.05 * firm; T.headYaw = HHD.y;
    return T;
  }

  // the helmsman's head and shoulders toward his gaze: critically damped springs on the clock (head w GAZE.wHead, shoulders
  // GAZE.wTwist: the head leads, the body follows); the head's yaw is against the chest, within the neck's reach
  const GAZE = Object.freeze({ wHead: 9, wTwist: 3.5, share: 0.3, twist: 0.26, neck: 1.25 });
  const HHD = { t: -1, y: 0, yv: 0, p: 0, pv: 0, tw: 0, twv: 0 };
  function easeHelmHead(yT, pT, twT) {
    if (HHD.t < 0) { HHD.t = st.t; HHD.tw = twT; HHD.y = clamp(yT - twT, -GAZE.neck, GAZE.neck); HHD.p = pT; return; }
    const dt = Math.min(0.1, st.t - HHD.t); if (!(dt > 0)) return; HHD.t = st.t;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n, W = GAZE.wHead, V = GAZE.wTwist;
    for (let i = 0; i < n; i++) {
      HHD.twv += (V * V * (twT - HHD.tw) - 2 * V * HHD.twv) * h; HHD.tw += HHD.twv * h;
      const yt = clamp(yT - HHD.tw, -GAZE.neck, GAZE.neck);
      HHD.yv += (W * W * (yt - HHD.y) - 2 * W * HHD.yv) * h; HHD.y += HHD.yv * h;
      HHD.pv += (W * W * (pT - HHD.p) - 2 * W * HHD.pv) * h; HHD.p += HHD.pv * h;
    }
  }

  // the crew's stations (HULL frame): rail(s), the windward seat facing inboard; winch(w), on that side's seat aft of the primary
  // winch (the working jib sheet's: COCKPIT.winch), facing forward and a little inboard (the jib ahead), the drum beside her forward
  // knee, feet on the sole forward and inboard. A pose fills: hip, a (the torso's
  // facing angle: facing = (cos a, 0, sin a)), fa (the feet's), feet, hands, poles (elbows), wa/wf (the lean wanted against the
  // boat, across and fore), hp/hy (the head's pitch and yaw)
  const WINCH = (w) => [w * 1.33, 1.40, 2.65];   // the winch's top (models/boat/cockpit.json winch_primary_*: the drum at y 1.30)
  // (the seat runs aft past the winch: cockpit.json seats, |x| 1.10-1.24 for z 1.99-3.31)
  const WINCHAT = Object.freeze({ chestDeg: 20, feetDeg: 5, hipX: 1.12, z: 3.05, feetX: 0.82, feetZ: 2.65 });
  const DODGER = (s) => [s * 1.12, 1.62, 1.40];  // the sprayhood's aft frame low on its side (cockpit.glb dodger_trim): a handhold
  const mkPose = () => ({ hip: [0, 0, 0], a: 0, fa: 0, feet: [[0, 0, 0], [0, 0, 0]], hands: [[0, 0, 0], [0, 0, 0]], rest: [0, 0], poles: [[0.6, -0.7, -0.2], [0.6, -0.7, -0.2]], palms: [[0, -1, 0], [0, -1, 0]], wa: 0, wf: 0, hp: 0, hy: 0 });   // rest[h]: 1 where that hand rests on its thigh
  // a hand resting on its own thigh, seated: a little forward of the hip, over the thigh, palm down (the elbow then bends about 110°)
  const onThigh = (out, hip, feet, h) => {   // along the thigh (the hip toward the feet), a little to its own side
    const k = h === 1 ? 1 : -1; let dx = (feet[0][0] + feet[1][0]) / 2 - hip[0], dz = (feet[0][2] + feet[1][2]) / 2 - hip[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    out[0] = hip[0] + dx * 0.18 - dz * k * 0.12; out[1] = hip[1] + 0.09; out[2] = hip[2] + dz * 0.18 + dx * k * 0.12; return out;
  };
  const setPole = (P, h, o, u, f) => { P.poles[h][0] = o; P.poles[h][1] = u; P.poles[h][2] = f; };
  const setPalm = (P, h, x, y, z) => { P.palms[h][0] = x; P.palms[h][1] = y; P.palms[h][2] = z; };
  const PA = mkPose(), PB = mkPose();
  // at the winch she sits aft of it on the side seat facing forward, turned a little inboard (WINCHAT: the chest's and the feet's turn
  // off the bow, the hips' place): the jib she trims ahead of her, the drum beside her forward knee
  const railA = (s) => (s > 0 ? Math.PI : 0), winchA = (w) => Math.atan2(-Math.cos(WINCHAT.chestDeg * DEG), -w * Math.sin(WINCHAT.chestDeg * DEG)), winchFA = (w) => Math.atan2(-Math.cos(WINCHAT.feetDeg * DEG), -w * Math.sin(WINCHAT.feetDeg * DEG));
  const fwdOf = (a) => [Math.cos(a), 0, Math.sin(a)], acrossOf = (a) => [-Math.sin(a), 0, Math.cos(a)];
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  function footPair(out, cx, cz, fa, sc, half) {   // two ankles round a centre, apart along the feet's right (f 0 left, 1 right)
    const r = acrossOf(fa);
    for (let f = 0; f < 2; f++) { const k = (f === 1 ? 1 : -1) * half; out[f][0] = cx + r[0] * k; out[f][1] = D.sole + 0.085 * sc; out[f][2] = cz + r[2] * k; }
  }
  function stationPose(S, sc, P) {
    const K = C.crew, hold = st.hold, b = st.body.crew;
    if (S.k === 'centre') {
      // under engine, the jib furled (CREW_ENGINE_SEAT, sim/crewWeight.js: the sim counts her weight here): on the companionway's
      // sill 0.3 m to starboard of the centreline (beside the helmsman as seen from astern), under the dodger, facing aft, her feet on the sole ahead of her, hands on her thighs
      const E = CREW_ENGINE_SEAT, ws = shift(st.t, 6.7, 0.3);
      P.hip[0] = E.x + 0.02 * ws; P.hip[1] = E.y; P.hip[2] = E.z;
      P.a = Math.PI / 2; P.fa = P.a;
      footPair(P.feet, E.x, E.z + E.feetDz, P.fa, sc, 0.14);
      for (let h = 0; h < 2; h++) { onThigh(P.hands[h], P.hip, P.feet, h); P.rest[h] = 1 - hold; setPole(P, h, 0.55, -0.75, -0.2); setPalm(P, h, 0, -1, 0); }
      if (hold > 0) for (let h = 0; h < 2; h++) { const g = [h === 1 ? 0.3 : -0.3, E.y + 0.05, E.z - 0.05]; for (let i = 0; i < 3; i++) P.hands[h][i] = lerp(P.hands[h][i], g[i], hold); }   // a roll: a hand each side on the sill
      P.wa = 0.02 * ws; P.wf = 0.06 + 0.25 * hold; P.hp = 0.05; P.hy = 0;
      return P;
    }
    if (S.k === 'rail') {
      // (the hike and the lull ease off as she leaves her seat: the seat she leaves keeps them, so the hips do not jump as a move starts)
      const s = S.s, z = S.z ?? K.z, rest = !st.mv, keep = rest || st.mv.a === S, hk = keep ? st.hike : 0, lull = keep ? st.lull : 0, pull = hold * (0.6 + 0.4 * smooth(0, 25 * DEG, Math.abs(st.rate)));
      const task = rest ? st.task : null, tu = task ? (st.t - task.t0) / task.dur : 0, tk = task ? smooth(0, 0.12, tu) * (1 - smooth(0.88, 1, tu)) * smooth(0, 0.5, st.t - st.arrived) : 0;   // (a task met on arrival eases in)
      const coil = task?.k === 'coil' ? tk : 0;
      const idle = rest ? st.mind.idle : null, act = idle?.act, au = idle?.u ?? 0, ak = act ? Math.sin(Math.PI * clamp(au, 0, 1)) : 0;
      const shiftUp = act === 'shift' ? 0.035 * ak : 0;
      P.hip[0] = s * (K.hipX + 0.12 * hk - K.lullX * lull + 0.07 * pull); P.hip[1] = D.seat + K.hipY + 0.04 * hk - 0.03 * pull + shiftUp; P.hip[2] = z;
      P.a = railA(s); P.fa = P.a;
      footPair(P.feet, s * (K.footX + 0.1 * hk - 0.07 * lull), z, P.fa, sc, K.footDz);
      const ws = shift(st.t, 5.9, 0.7);
      // the lean: back over the coaming as deep as the hike, forward over a coil in her lap
      P.wa = s * ((K.backDeg + K.hikeLeanDeg * hk) * DEG * (1 - pull) + 0.03 * ws) + s * 0.12 * pull; P.wf = 0.05 * ws + 0.32 * pull + 0.22 * coil;
      // the hands. The aft hand: the working sheet's tail (picked up off the sole, held in front of her lap, travelling the sheet's run),
      // else on its thigh. The forward hand: on the coaming top in the hike, a point at a gust or a boat, a brace on a wave, on the
      // line hand over hand while the sheet comes in fast, the cap; else on its thigh. Holding on: both on the coaming
      const aftH = s < 0 ? 1 : 0, fwdH = 1 - aftH, fw = fwdOf(P.a), M = st.mind, tl = st.tail;
      const grip = (aft) => [s * (D.coamingX[0] + 0.06), D.coamingTop + 0.09, z + (aft ? 0.24 : -0.24) * (1 - 0.3 * pull)];
      const gripFwd = [s * (D.coamingX[0] + 0.03), D.coamingTop + 0.08, z - 0.34];   // hiking: her forward hand on the coaming's top beside and ahead of her hip
      const holdPt = [P.hip[0] + fw[0] * 0.3, P.hip[1] + 0.13, z + 0.1];
      const W = WINCH(-s), td = unit([W[0] - holdPt[0], W[1] - holdPt[1], W[2] - holdPt[2]]);
      const lie = [s * 0.66, D.sole + 0.03, z + 0.42];
      for (let h = 0; h < 2; h++) {
        const aft = h === aftH, thigh = onThigh([0, 0, 0], P.hip, P.feet, h), hand = P.hands[h];
        for (let i = 0; i < 3; i++) hand[i] = thigh[i];
        P.rest[h] = 1; setPole(P, h, 0.55, -0.75, -0.2); setPalm(P, h, 0, -1, 0);
        if (aft) {
          // the tail: reach down to it on the sole, bring it up; then the sheet's run along the line; the release a flick up and open
          const hd = tl.held, picking = tl.want && hd < 1;
          const up = [holdPt[0] + td[0] * tl.off, holdPt[1] + td[1] * tl.off + 0.03 * Math.sin(Math.PI * Math.max(0, tl.rg)), holdPt[2] + td[2] * tl.off];
          if (act === 'flick' && hd > 0.9) { const f = Math.sin(2 * Math.PI * 2 * au) * ak; up[1] += 0.07 * f; up[0] += td[0] * 0.05 * f; up[2] += td[2] * 0.05 * f; }
          const reach = picking ? smooth(0, 0.45, hd) * (1 - smooth(0.5, 0.95, hd)) : 0, carry = picking ? smooth(0.45, 1, hd) : hd;
          for (let i = 0; i < 3; i++) hand[i] = lerp(lerp(thigh[i], up[i], carry), lie[i], reach);
          if (!tl.want && hd > 0) hand[1] += 0.12 * Math.sin(Math.PI * hd);   // let go: thrown up off the hand
          P.rest[h] = 1 - Math.max(carry, reach);
          setPole(P, h, 0.6, -0.7, -0.15); setPalm(P, h, lerp(0, -s * 0.5, carry), -1, 0);
          if (coil > 0) { const c = 2 * Math.PI * 1.1 * (st.t - st.task.t0); for (let i = 0; i < 3; i++) hand[i] = lerp(hand[i], [holdPt[0] - fw[0] * 0.05 + 0.1 * Math.cos(c) * fw[0], holdPt[1] + 0.08 + 0.12 * Math.sin(c), z + 0.1][i], coil); P.rest[h] *= 1 - coil; }
        } else {
          // the forward hand's jobs, in order of what wins
          const hike = hk, pt = M.point.k, br = M.brace, assist = tl.held > 0.9 && Math.abs(tl.rate) > C.tail.assist ? 1 : 0;
          const g = gripFwd;
          let k = 0;
          const to = (q, w) => { if (w <= 0) return; for (let i = 0; i < 3; i++) hand[i] = lerp(hand[i], q[i], w); k = Math.max(k, w); };
          if (act === 'cap') { const eye = [P.hip[0] + fw[0] * 0.12, P.hip[1] + 0.86, z - 0.02]; to(eye, smooth(0, 0.3, au) * (1 - smooth(0.7, 1, au))); setPalm(P, h, 0, -0.2, -1); }
          if (assist) { const ph = (st.t * 1.4) % 1, a = 0.28 - 0.18 * smooth(0, 0.7, ph); to([holdPt[0] + td[0] * a, holdPt[1] + td[1] * a + 0.04 * (ph > 0.7 ? 1 : 0), holdPt[2] + td[2] * a], 1); }
          to(g, br);   // (hiking, the tail in her aft hand, the forward hand stays on its thigh: she sits out on her legs)
          if (pt > 0) {
            // the arm out straight toward it from the forward shoulder; a gust behind her (upwind, over the coaming) is pointed at past
            // her forward shoulder along the rail (no arm reaches behind the back), her chest turned toward it (crew(): the gaze)
            const d0 = M.point.dir, al = d0[0] * fw[0] + d0[2] * fw[2], dx = d0[0] + fw[0] * Math.max(0, 0.25 - al), dz = d0[2] + fw[2] * Math.max(0, 0.25 - al);
            const dy = Math.max(d0[1], 0) + 0.15, l = Math.hypot(dx, dy, dz) || 1, sh = [P.hip[0] + fw[0] * 0.04, P.hip[1] + 0.48, z - 0.17];
            to([sh[0] + dx / l * 0.62, sh[1] + dy / l * 0.62, sh[2] + dz / l * 0.62], pt);
            setPole(P, h, 0.5, -0.6, -0.3); setPalm(P, h, 0, -1, 0);
          }
          if (coil > 0) { const c = 2 * Math.PI * 1.1 * (st.t - st.task.t0) + Math.PI; to([holdPt[0] + 0.1 * Math.cos(c) * fw[0], holdPt[1] + 0.06 + 0.1 * Math.sin(c), z - 0.08], coil); }
          P.rest[h] = 1 - k;
          if (k > 0 && pt <= 0) setPole(P, h, 0.55 + 0.25 * k, -0.75 + 0.25 * k, -0.2 - 0.3 * k);
        }
        if (hold > 0) { const q = grip(aft); for (let i = 0; i < 3; i++) hand[i] = lerp(hand[i], q[i], hold); P.rest[h] *= 1 - hold; setPole(P, h, 0.8, -0.5, -0.5); setPalm(P, h, 0, -1, 0); }
      }
      P.hp = 0.08; P.hy = s * 0.9;   // the head: the gaze (crew()) turns it
      return P;
    }
    // at the winch: seated aft of it, facing forward; working it (one hand cranking the handle round the drum's top at
    // ≈ 1 turn a second, the other tailing the sheet off the self-tailer hand over hand), letting the old sheet fly, or resting a
    // hand on it between trims
    const w = S.s, Wt = WINCH(w), we = st.workE, WA = WINCHAT;
    P.hip[0] = w * WA.hipX; P.hip[1] = D.seat + K.hipY - 0.02; P.hip[2] = WA.z;
    P.a = winchA(w); P.fa = winchFA(w);
    footPair(P.feet, w * WA.feetX, WA.feetZ, P.fa, sc, 0.11);
    const th = 2 * Math.PI * 1.05 * st.workT, crank = w > 0 ? 1 : 0, tail = 1 - crank;
    const rest = [[Wt[0] - w * 0.04, Wt[1] + 0.05, Wt[2] - 0.05], onThigh([0, 0, 0], P.hip, P.feet, w > 0 ? 0 : 1)];   // a hand on the winch, the other on her thigh
    const handle = [Wt[0] + 0.19 * Math.cos(th), Wt[1] + 0.06, Wt[2] + 0.19 * Math.sin(th)];
    const pp = (st.workT * 0.85) % 1, pullK = pp < 0.75 ? smooth(0, 0.75, pp) : 1 - smooth(0.75, 1, pp);   // the tail pulled in, the hand back
    const tailA = [Wt[0] - w * 0.1, Wt[1] + 0.06, Wt[2] + 0.06], tailB = [w * 0.98, D.seat + 0.3, WA.z + 0.14];   // the tail off the self-tailer, pulled back past her hip
    for (let i = 0; i < 3; i++) {
      P.hands[crank][i] = lerp(crank === 0 ? rest[0][i] : rest[0][i], handle[i], we);
      P.hands[tail][i] = lerp(rest[1][i], lerp(tailA[i], tailB[i], pullK) + (i === 1 ? 0.04 * Math.sin(Math.PI * pullK) : 0), we);
    }
    P.rest[crank] = 0; P.rest[tail] = (1 - we) * (1 - hold);
    if (st.release > 0) { const r = Math.sin(Math.PI * st.release); P.hands[crank][1] += 0.22 * r; P.hands[crank][0] -= w * 0.12 * r; }   // the old sheet thrown off the drum
    if (hold > 0) for (let h = 0; h < 2; h++) { const g = [Wt[0] - w * 0.06, Wt[1] + 0.06, Wt[2] - (h ? 0.02 : 0.2)]; for (let i = 0; i < 3; i++) P.hands[h][i] = lerp(P.hands[h][i], g[i], hold); }
    // the cranking elbow out and down (a hand going round a winch top), the tailing elbow down and a little back; the palms down on
    // the handle and the winch, the tailing palm toward her middle (a sheet pulled hand over hand)
    setPole(P, crank, 0.7, -0.6, -0.1); setPole(P, tail, 0.45, -0.8, -0.25);
    setPalm(P, crank, 0, -1, 0); const fc = fwdOf(P.a), tr = acrossOf(P.a), ts = tail === 1 ? -1 : 1; setPalm(P, tail, lerp(0, tr[0] * ts, we), -1 + we, lerp(0, tr[2] * ts, we));
    P.wa = w * 0.1; P.wf = (10 + 5 * we * Math.sin(th)) * DEG + 0.15 * hold;   // over the winch, rocking with the handle
    // eyes on the jib ahead (up and a little outboard: its luff and telltales), a glance down at the drum every few seconds
    const gp = (st.workT * 0.3) % 1, down = we * smooth(0.62, 0.7, gp) * (1 - smooth(0.88, 0.96, gp));
    P.hp = lerp(0.22, -0.75, down); P.hy = w * lerp(0.18, 0.45, down);
    return P;
  }
  // Catmull-Rom through keyed points [u, x, y, z] at u (C1: no stop at a key)
  function cr(keys, u, out) {
    const n = keys.length; let i = 0; while (i < n - 2 && u > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)], t = clamp((u - k1[0]) / (k2[0] - k1[0]), 0, 1);
    const t2 = t * t, t3 = t2 * t;
    for (let c = 1; c <= 3; c++) {
      const m1 = (k2[c] - k0[c]) / Math.max(1e-6, k2[0] - k0[0]) * (k2[0] - k1[0]), m2 = (k3[c] - k1[c]) / Math.max(1e-6, k3[0] - k1[0]) * (k2[0] - k1[0]);
      out[c - 1] = (2 * t3 - 3 * t2 + 1) * k1[c] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * k2[c] + (t3 - t2) * m2;
    }
    return out;
  }
  // the crossing's steps are planned as it begins (render/boat/crewSteps.js): the feet first, the pelvis carried between them
  // the steps' pace (PACE): the first foot lifts at u0 of the move (as she comes up off the seat), each next one as the one ahead
  // lands; she starts down onto the new seat (after the last of the hips' keys at standing height) when only the closing step is left
  const PACE = Object.freeze({ u0: 0.08, overM: 0.22, overS: 0.18, leadS: 0.1, waitS: 0.4, sitQ: 0.7, standM: 0.05, downM: 0.08, most: Object.freeze([6, 4]), sep: Object.freeze([[0.6, 0.45], [0.66, 0.5], [0.72, 0.55], [0.72, 0.6]]) });   // downM: a foot this near its step's place is down; most: the most steps wanted (across, along her side), sep: the widest step tried in turn to keep to it (m: to her side, ahead)
  // the pelvis between the feet (PELVIS): on her feet it is carried by them, not by the clock. From the foot that bears the weight
  // (the one not swinging or due to step: crewFeet's next) a share of the way to the other: with the feet close, GAIT's sway off
  // their middle (to insideM inside the stance foot, at most maxM); k of the way when they are sep[1] apart or more to her side, kFwd ahead or behind (the weight stays over the stance foot until the other is down;
  // a side step's far leg has the hip's width to help it reach, a stride's has not; over fall of the swing, its last part, the share
  // goes to half: she is falling onto the foot coming down), back (m) behind the ankles
  // in her facing; w (rad/s) the spring that carries the weight from one foot to the other, v (m/s) its top speed. y: the hips'
  // height over the seat's top (m) from which the feet carry it (below: rising off a seat or backing onto one, the keyed path);
  // and from the moment the hips come over the feet as she rises (PACE.overM), eased in over onS (s), until she starts to sit
  const PELVIS = Object.freeze({ k: 0.32, kFwd: 0.42, sep: Object.freeze([0.2, 0.55]), ss: 0.16, ds: 0.0, back: 0.03, onS: 0.2, fall: Object.freeze([0.4, 1]), w: 24, v: 2.2, y: Object.freeze([0.13, 0.2]) });
  const shareOf = (sep, along) => 0.5 - Math.max(clamp(sep / 2 - GAIT.insideM, 0, GAIT.maxM), (0.5 - lerp(PELVIS.k, PELVIS.kFwd, along * along)) * sep * smooth(PELVIS.sep[0], PELVIS.sep[1], sep)) / Math.max(sep, 1e-3);
  const PF = { t: -1, x: 0, z: 0, vx: 0, vz: 0, w: 0 };   // (w: the share of her weight her feet carry, PELVIS.y)
  // (LEAN: the crossing's forward lean (rad) in her own way; upShare: the share of the rising lean taken off once her feet carry her)
  const LEAN = Object.freeze({ upShare: 0.35, rise: 0.55, push: 0.14, walk: 0.1, brake: 0.08, sit: 0.5, duck: 0.12 });
  // the least turn (TURN): her facing from her old station's way to her new one's the short way (never over 180° in a move); when the
  // bow lies on that arc (a crossing: or the two ways opposite) she turns to face it as she gets up, sidesteps across facing it, and
  // turns the rest as she backs onto the new seat; else (along her own side) one turn as she slows to sit. Windows on the move's u
  const TURN = Object.freeze({ up: Object.freeze([0.04, 0.3]), sit: Object.freeze([0.72, 0.98]), along: Object.freeze([0.58, 0.97]) });
  const BOW = -Math.PI / 2;
  function turnPlan(mv, a0, a1) {
    let d = wrap(a1 - a0); const db = wrap(BOW - a0);
    if (Math.PI - Math.abs(d) < 0.03) d = (db >= 0 ? 1 : -1) * Math.abs(d);   // opposite ways: through the bow, never round behind her
    // (to the far winch, aft of the wheel: she walks across facing her way, which is her seat's own, sidesteps aft along the far
    // side facing its coaming and turns only as she backs onto the winch seat: never backing a metre aft)
    const farWinch = mv.cross && mv.a.k === 'rail' && mv.b.k === 'winch';
    const onArc = mv.cross && !farWinch && Math.abs(db) > 1e-3 && Math.sign(db) === Math.sign(d) && Math.abs(db) <= Math.abs(d) + 1e-6;
    mv.lt = onArc ? { a0, d1: db, d2: d - db, w1: TURN.up, w2: TURN.sit } : { a0, d1: 0, d2: d, w1: TURN.up, w2: mv.cross ? TURN.sit : TURN.along };
  }
  const turnAt = (mv, u) => { const L = mv.lt; return L.a0 + L.d1 * smooth(L.w1[0], L.w1[1], u) + L.d2 * smooth(L.w2[0], L.w2[1], u); };
  const FYA = [0, 0]; let hasFya = false;
  const HK = [0, 0, 0], RIDE = [0, 0, 0], TA = [0, 0, 0], TB = [0, 0, 0], WALK = [[0, 0, 0], [0, 0, 0]], WANT = [[0, 0], [0, 0]], WYAW = [0, 0], HIPXZ = [0, 0, 0];
  const WS = { init: false, t: 0, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 };   // the pelvis's weight shift over the stance foot (GAIT)
  // the legs under the body (STEP): on her feet no leg is ever straight: if a foot (planted or swinging) is further from its
  // hip joint (hipX, hipY off the pelvis) than legFrac of the leg (legM: the figure's thigh + shin, all × its scale; legFrac short
  // of straight, as the rig's pelvis tilts with the lean), the hips sink until it bends (at most dropM; down over downS, up over
  // upS): a wide step dips the body, as a person's does, instead of a straight leg reaching for the sole
  const STEP = Object.freeze({ legM: 0.876, hipX: 0.112, hipY: 0, legFrac: 0.95, dropM: 0.16, downS: 0.06, upS: 0.15, seat: Object.freeze([0.76, 1.0, 2.3]) });   // seat: the seats' fronts (|x|, m) forward and aft of z seat[2] (HALCYON.seatX; aft the footwell is wider: the winch stance)
  const LD = { t: -1, drop: 0 };
  function stepHold(T, Q, sc) {
    const dt = LD.t < 0 ? 0 : Math.min(0.1, Math.max(0, st.t - LD.t)); LD.t = st.t;
    const moving = !!(st.mv && (st.mv.cross || st.mv.walk));
    let drop = 0;
    if (moving) {
      const r = acrossOf(Q.a), L = STEP.legFrac * STEP.legM * sc, fy = D.sole + 0.085 * sc, hy = T.hip[1] + STEP.hipY * sc;
      for (let f = 0; f < 2; f++) {
        const o = FEET.foot(f), k = f === 1 ? 1 : -1, hx = T.hip[0] + r[0] * k * STEP.hipX * sc, hz = T.hip[2] + r[2] * k * STEP.hipX * sc;
        const hor = Math.hypot(o.x - hx, o.z - hz), v = hy - (fy + o.lift), sink = (h, y) => { if (Math.hypot(h, y) > L) drop = Math.max(drop, y - Math.sqrt(Math.max(0, L * L - h * h))); };
        sink(hor, v);
        if (!o.planted) {   // (a swinging foot: where it will land too, from where the pelvis will be then, so the body is down as it lands)
          const S = FEET.foot(1 - f), wx = Q.feet[f][0], wz = Q.feet[f][2], dx = wx - S.x, dz = wz - S.z, sep = Math.hypot(dx, dz) || 1, fw = fwdOf(Q.a), al = Math.abs(dx * fw[0] + dz * fw[2]) / sep;
          const kk = Math.min(PELVIS.ss / sep, shareOf(sep, al)), px = S.x + dx * kk - fw[0] * PELVIS.back + r[0] * k * STEP.hipX * sc, pz = S.z + dz * kk - fw[2] * PELVIS.back + r[2] * k * STEP.hipX * sc;
          sink(Math.hypot(wx - px, wz - pz) * smooth(0, 0.5, o.q), hy - fy);
        }
      }
      const overSeat = Math.abs(T.hip[0]) > (T.hip[2] >= STEP.seat[2] ? STEP.seat[1] : STEP.seat[0]);   // (over a seat's top the hips cannot go down through it)
      drop = clamp(drop, 0, overSeat ? Math.max(0, T.hip[1] - (D.seat + C.crew.hipY)) : STEP.dropM);
    }
    LD.drop += (drop - LD.drop) * Math.min(1, dt / (drop > LD.drop ? STEP.downS : STEP.upS));   // (down quickly, up eased: no jump)
    T.hip[1] -= LD.drop;
  }
  // a hand on the boat (render/boat/crewHolds.js): crossing a cockpit heeled past heel[0..1]° or moving faster than u[0..1] m/s, her
  // hands go hand over hand along the holds in reach (the winch, the coaming, the seats' edges, the pedestal guard), planned along
  // her steps' route. nearZ: her crossing line runs this far aft (HULL z, m), beside the guard; low: her hips that much of the boom's
  // duck lower (a crouch: the shoulders down to the holds); on: over the move's u (off the seat, back onto the new one); armMax: the
  // arm's stretch on the holds (none: a hand short of a hold stays short); pole: a holding arm's elbow out to her side (out, up,
  // forward: never a hinge with no side to flip to); late: past this u she sits: the hands keep their holds, no new reach
  const GRIP = Object.freeze({ heel: Object.freeze([6, 9]), u: Object.freeze([2.5, 4]), nearZ: 2.12, low: 1.4, lowEnd: 0.06, on: Object.freeze([0, 0.04, 0.97, 1]), armMax: 1.02, pole: Object.freeze([1, 0, 0]), poleM: Object.freeze([0.32, 0.42]), late: 0.85 });
  const gripNeed = () => Math.max(smooth(GRIP.heel[0] * DEG, GRIP.heel[1] * DEG, Math.abs(P.heel ?? 0)), smooth(GRIP.u[0], GRIP.u[1], Math.abs(P.u ?? 0)));
  const WAYB = [0, 0, 0], SH = [[0, 0, 0], [0, 0, 0]], HB = [[0, 0, 0], [0, 0, 0]], HCTX = { late: false, route: null, shoulders: SH, hip: [0, 0, 0], fwd: [1, 0, 0], across: [0, 0, 1], way: [1, 0, 0], base: HB };
  function holdOn(T, Q) {
    const mv = st.mv, need = gripNeed();
    if (!mv || !mv.cross || need <= 0) { st.holds[0] = st.holds[1] = null; st.holdK = 0; return; }
    const u = mv.u, k = need * smooth(GRIP.on[0], GRIP.on[1], u) * (1 - smooth(GRIP.on[2], GRIP.on[3], u));
    const fw = fwdOf(Q.a), ac = acrossOf(Q.a), up = unit(T.up);
    for (let h = 0; h < 2; h++) { const sd = h === 1 ? 1 : -1; for (let i = 0; i < 3; i++) { SH[h][i] = T.hip[i] + up[i] * 0.46 + ac[i] * sd * 0.17; HB[h][i] = Q.hands[h][i]; } }
    for (let i = 0; i < 3; i++) { HCTX.hip[i] = T.hip[i]; HCTX.fwd[i] = fw[i]; HCTX.across[i] = ac[i]; }
    const wx = WAYB[0] - T.hip[0], wz = WAYB[2] - T.hip[2], wl = Math.hypot(wx, wz) || 1; HCTX.way[0] = wx / wl; HCTX.way[1] = 0; HCTX.way[2] = wz / wl; HCTX.late = u >= GRIP.late; HCTX.route = mv.route ? (mv.hroute ??= [...mv.route, [WAYB[0], WAYB[2]]]) : null;   // (the hands look ahead along her steps' route and on to her new seat)
    HANDS.step(st.t, HCTX);
    st.holds[0] = HANDS.holdOf(0); st.holds[1] = HANDS.holdOf(1); st.holdK = k;
    for (let h = 0; h < 2; h++) { const o = HANDS.hand(h); Q.hands[h][0] = lerp(Q.hands[h][0], o.x, k); Q.hands[h][1] = lerp(Q.hands[h][1], o.y, k); Q.hands[h][2] = lerp(Q.hands[h][2], o.z, k); const kp = k * o.held * smooth(GRIP.poleM[0], GRIP.poleM[1], Math.hypot(o.x - SH[h][0], o.y - SH[h][1], o.z - SH[h][2])); for (let i = 0; i < 3; i++) { Q.palms[h][i] = lerp(Q.palms[h][i], o.palm[i], k); Q.poles[h][i] = lerp(Q.poles[h][i], GRIP.pole[i], kp); } }   // (the elbow out once the arm reaches: a hand near the shoulder keeps the keys' elbow)
  }
  function crew(sc) {
    const T = TC, heel = P.heel ?? 0, hold = st.hold, b = st.body.crew, w = want.crew;
    let Q; hasFya = false;
    if (!st.mv) Q = stationPose(st.at, sc, PA);
    else {
      const mv = st.mv, u = mv.u, A = stationPose(mv.a, sc, PA), Bp = stationPose(mv.b, sc, PB), sA = mv.a.s, sB = mv.b.s, dk = st.duck;
      Q = PA;   // blended in place over A's
      for (let i = 0; i < 3; i++) WAYB[i] = Bp.hip[i];
      if (mv.cross || mv.walk) {
        // the scramble: up off the seat, low over the centreline under the boom with the weight leading, down onto the new seat
        const zA = A.hip[2], zB = Bp.hip[2];
        const zM = Math.min(zA, zB, 2.1);   // over the centreline forward of the wheel (from or to the winch: forward first, then across)
        // (a person crossing a small cockpit: up off the seat leaning forward over the feet, a push-off, upright across at a walk, a
        // braking last step and down onto the new seat; the keys' spacing is the speed: slow off the seat, about 1.2 m/s mid-cockpit,
        // slowing to sit; standing hips, the knees bent under a boom overhead, never a crouched shuffle)
        const HS = D.sole + C.crew.standHip;
        const HKEYS = mv.walk
          // (least turn, along her own side: up, a few side steps along the footwell at an even pace, backing onto the winch seat)
          ? [[0, ...A.hip], [0.14, sA * 0.92, D.seat + 0.1, lerp(zA, zB, 0.08)], [0.3, sA * 0.92, HS - 0.02, lerp(zA, zB, 0.3)], [0.46, sA * 0.92, HS, lerp(zA, zB, 0.66)], [0.6, sA * 0.94, HS - 0.02, lerp(zA, zB, 0.94)], [0.78, sA * 1.0, D.seat + 0.14, lerp(zA, zB, 0.995)], [1, ...Bp.hip]]
          : mv.a.k === 'winch' && mv.b.k === 'rail'
          // (least turn, off the winch: forward along her side facing the bow, then side steps across forward of the wheel at an
          // even walking pace, a braking step, back and down onto the new seat)
          ? [[0, ...A.hip], [0.12, sA * 0.92, D.seat + 0.1, lerp(zA, zM, 0.4)], [0.26, sA * 0.8, HS - 0.02, lerp(zA, zM, 0.95)], [0.42, sA * 0.4, HS, zM], [0.57, sB * 0.02, HS, zM], [0.69, sB * 0.42, HS - 0.01, zM], [0.8, sB * 0.68, HS - 0.04, lerp(zM, zB, 0.55)], [0.9, sB * 0.84, D.seat + 0.14, lerp(zM, zB, 0.95)], [1, ...Bp.hip]]
          : mv.a.k === 'rail' && mv.b.k === 'winch'
          // (least turn, to the far winch: side steps across forward of the wheel facing the bow, then backing slowly aft along the new
          // side, outboard of the rim, onto the winch seat)
          ? [[0, ...A.hip], [0.1, sA * 0.86, D.seat + 0.1, lerp(zA, zM, 0.5)], [0.2, sA * 0.46, HS - 0.02, zM], [0.31, sB * 0.38, HS, zM], [0.42, sB * 0.8, HS, lerp(zM, zB, 0.1)], [0.55, sB * 0.83, HS - 0.02, lerp(zM, zB, 0.37)], [0.68, sB * 0.85, HS - 0.03, lerp(zM, zB, 0.64)], [0.8, sB * 0.88, HS - 0.04, lerp(zM, zB, 0.87)], [0.9, sB * 0.97, D.seat + 0.12, lerp(zM, zB, 0.98)], [1, ...Bp.hip]]
          : mv.a.k === 'winch'   // (from the winch aft of the wheel: forward along her side first, outboard of the rim, then across)
            ? [[0, ...A.hip], [0.16, sA * 0.9, D.seat + 0.1, lerp(zA, zM, 0.5)], [0.32, sA * 0.78, HS - 0.02, lerp(zA, zM, 0.97)], [0.5, sB * 0.04, HS, zM], [0.66, sB * 0.54, HS - 0.01, lerp(zM, zB, 0.3)], [0.82, sB * 0.85, D.seat + 0.12, lerp(zM, zB, 0.8)], [1, ...Bp.hip]]
          : [[0, ...A.hip], [0.16, sA * 0.86, D.seat + 0.1, lerp(zA, zM, 0.5)], [0.32, sA * 0.48, HS - 0.02, lerp(zA, zM, 0.95)], [0.5, sB * 0.04, HS, zM], [0.66, sB * 0.54, HS - 0.01, lerp(zM, zB, 0.3)], [0.82, sB * 0.85, D.seat + 0.12, lerp(zM, zB, 0.8)], [1, ...Bp.hip]];
        cr(HKEYS, u, HK);
        HK[1] -= 0.1 * Math.max(Math.max(dk, hold) * (1 - smooth(0.75, 0.9, u)), GRIP.low * gripNeed() * (1 - smooth(GRIP.on[2] - 0.08, GRIP.on[3], u))) * smooth(0.12, 0.3, u) + GRIP.lowEnd * gripNeed() * smooth((mv.uS ?? 1) - 0.12, mv.uS ?? 1, u) * (1 - smooth(GRIP.on[2] - 0.08, GRIP.on[3], u));   // (a crouch to the holds until she sits, lower over her last steps: a hand down to the new seat)
        // (the way of her travel: from where she is toward where she will be ~0.3 s on; unwrapped against its last value, so it never jumps a turn)
        const tau = (uu) => { cr(HKEYS, uu, TB); cr(HKEYS, Math.min(1, uu + 0.12), TA); const dx = TA[0] - TB[0], dz = TA[2] - TB[2]; return Math.hypot(dx, dz) > 1e-3 ? Math.atan2(dz, dx) : null; };
        if (mv.turn === 0) { const k = mv.walk || mv.b.k === 'winch' ? clamp(HD.tw, -0.12, 0.12) : HD.tw; turnPlan(mv, A.a + k, Bp.a); HD.tw -= k; mv.turn = 1; }   // (from where her chest is: a glance's twist carried into the turn, not undone first; along her side only a little of it, so she steps aft square, not backing)
        const a = turnAt(mv, u), fwd = fwdOf(a);
        const fa = a;
        // the feet first (render/boat/crewSteps.js): the steps planned as the move begins, from the stance she stands in to the new
        // one along a route clear of the wheel; each lifts on the move's clock (PACE), a foot wanted where it stands until its step,
        // then where that step lands, so it steps once (render/boat/crewFeet.js); the last two land on the new seat's stance, turned
        // to sit (a step-turn: the toes already round). The lead foot: the one on the side she goes, off her facing mid-move
        const gx = Bp.hip[0] - A.hip[0], gz = Bp.hip[2] - A.hip[2];
        const rm5 = acrossOf(turnAt(mv, 0.5)), lead = gx * rm5[0] + gz * rm5[2] >= 0 ? 1 : 0, fl = [0, 0, 0], ft = [0, 0, 0];
        if (!mv.plan) {
          const xz = (q) => [q[0], q[2]], mid = (q) => [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], Af = A.feet.map(xz), Bf = Bp.feet.map(xz);
          const cA = mid(Af), cB = mid(Bf), route = mv.route = routeOf(cA, cB, undefined, gripNeed() > 0.5 ? GRIP.nearZ : 0), yawW = turnAt(mv, 0.5);
          for (const [sepMax, sepFwd] of PACE.sep) { mv.plan = planSteps({ A: Af, B: Bf, yawW, yawB: Bp.fa, route, lead, K: { ...STEPS, sepMax, sepFwd } }); if (mv.plan.length <= PACE.most[mv.cross ? 0 : 1]) break; }
          mv.pi = 0; PF.w = 0; HANDS.reset(); mv.uS = PACE.u0; mv.uUp = -1; for (const k of HKEYS) if (k[2] >= HS - PACE.standM) { mv.uS = k[0]; if (mv.uUp < 0) mv.uUp = k[0]; }   // the first and the last of the hips' keys at standing height
          if (mv.cross && mv.uS > mv.lt.w2[0]) mv.lt = { ...mv.lt, w2: [mv.uS, mv.lt.w2[1]] };   // (the turn to sit starts with the sit: she steps across facing the bow until then)
        }
        // (the first step is let go as she comes up, her hips within overM of over her feet or at standing height; each next one when the step ahead of it is down: one foot in the
        // air at a time, at the stepper's own cadence. The move's clock waits at the last standing key until the step onto the new
        // stance is down and the closing step nearly so (sitQ of its swing): she backs onto the seat once her feet are there,
        // never ahead of them)
        if (mv.onT == null && (u >= mv.uUp || Math.hypot((A.feet[0][0] + A.feet[1][0]) / 2 - HK[0], (A.feet[0][2] + A.feet[1][2]) / 2 - HK[2]) < PACE.overM)) mv.onT = st.t;   // on her feet: the hips have come over them
        if (mv.pi === 0 && u >= PACE.u0 && (mv.onT != null || (FEET.ready && Math.hypot(HK[0] - FEET.foot(1 - mv.plan[0].f).x, HK[2] - FEET.foot(1 - mv.plan[0].f).z) < PACE.overS))) mv.pi = 1;   // (the first step: once her hips are over her feet, or over the foot that stays)
        for (; FEET.ready && mv.pi > 0 && mv.pi < mv.plan.length; mv.pi++) {
          const q = mv.plan[mv.pi - 1], o = FEET.foot(q.f), tx = q.last ? Bp.feet[q.f][0] : q.x, tz = q.last ? Bp.feet[q.f][2] : q.z;
          if (!o.planted || Math.hypot(o.x - tx, o.z - tz) > PACE.downM) break;
          // (the weight first: the next foot lifts once the hips will be within overS of the foot that will bear her as it lifts, leadS (s) on: the stepper's own pick and double support; never a wait over waitS)
          const nq = mv.plan[mv.pi], sF = FEET.foot(1 - nq.f);
          if (!mv.walk && PF.w > 0.5 && Math.hypot(PF.x + PF.vx * PACE.leadS - sF.x, PF.z + PF.vz * PACE.leadS - sF.z) > PACE.overS) { mv.wT ??= st.t; if (st.t - mv.wT < PACE.waitS) break; }
          mv.wT = null;
        }
        if (mv.gate !== 1 && FEET.ready) {
          const n = mv.plan.length, q = mv.plan[n - 1], o = FEET.foot(q.f);
          mv.gate = mv.pi >= n && (o.q >= PACE.sitQ || (o.planted && Math.hypot(o.x - Bp.feet[q.f][0], o.z - Bp.feet[q.f][2]) <= PACE.downM)) ? 1 : mv.uS;
        }
        for (const [f, o] of [[lead, fl], [1 - lead, ft]]) {
          let q = null; for (let i = 0; i < mv.pi; i++) if (mv.plan[i].f === f) q = mv.plan[i];
          if (!q) { for (let i = 0; i < 3; i++) o[i] = A.feet[f][i]; FYA[f] = A.fa; }
          else if (q.last) { for (let i = 0; i < 3; i++) o[i] = Bp.feet[f][i]; FYA[f] = Bp.fa; }
          else { o[0] = q.x; o[1] = A.feet[f][1]; o[2] = q.z; FYA[f] = q.yaw; }
        }
        // the pelvis between the feet (PELVIS), as they stand and swing (last frame's: a frame's lag is nothing)
        if (FEET.ready) {
          const K = PELVIS, f0 = FEET.foot(0), f1 = FEET.foot(1), nx = FEET.next >= 0 ? FEET.next : mv.pi > 0 && mv.pi < mv.plan.length ? mv.plan[mv.pi].f : -1, S = nx === 0 ? f1 : f0, O = nx === 0 ? f0 : f1;   // (the foot to go: swinging or picked, else the plan's next)
          const sw = nx >= 0 && !O.planted, W = nx === lead ? fl : ft, ox = sw ? W[0] : O.x, oz = sw ? W[2] : O.z;   // (a swinging foot: toward where it lands)
          const dx = ox - S.x, dz = oz - S.z, sep = Math.hypot(dx, dz), along = sep > 1e-3 ? Math.abs(dx * fwd[0] + dz * fwd[2]) / sep : 0;   // along: 1 a stride ahead or behind, 0 a side step
          // (the share of the way, held within reach of the foot that bears her: ss while the other swings, ds while both are down and
          // the next is due: the weight goes over the new foot before the old one lifts; as the swinging foot comes down she leans onto it)
          const d = nx < 0 ? 0.5 * sep : Math.min(sw ? K.ss : K.ds, (sw ? lerp(shareOf(sep, along), 0.5, smooth(K.fall[0], K.fall[1], O.q)) : shareOf(sep, along)) * sep), k = sep > 1e-3 ? d / sep : 0;
          let tx = S.x + dx * k - fwd[0] * K.back, tz = S.z + dz * k - fwd[2] * K.back;
          if (mv.walk) tx = mv.onT != null ? (mv.sideX ??= HK[0]) : HK[0];   // (along her own side the feet carry her fore and aft; across the boat her hips stay where she got up, back by the seat she has just left, clear of the wheel: a side step along the footwell, never a diagonal backed)
          if (!mv.pf) { mv.pf = true; PF.t = st.t; PF.x = tx; PF.z = tz; PF.vx = PF.vz = 0; }
          const dt = Math.min(0.1, Math.max(0, st.t - PF.t)); PF.t = st.t;
          const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
          for (let i = 0; i < n && dt > 0; i++) {
            PF.vx += (K.w * K.w * (tx - PF.x) - 2 * K.w * PF.vx) * h; PF.vz += (K.w * K.w * (tz - PF.z) - 2 * K.w * PF.vz) * h;
            const sv = Math.hypot(PF.vx, PF.vz); if (sv > K.v) { PF.vx *= K.v / sv; PF.vz *= K.v / sv; }
            PF.x += PF.vx * h; PF.z += PF.vz * h;
          }
          const sitting = mv.gate === 1 && u >= mv.uS && f0.planted && f1.planted, w = PF.w = Math.max(smooth(K.y[0], K.y[1], HK[1] - D.seat), mv.onT != null && !sitting ? smooth(0, K.onS, st.t - mv.onT) : 0);
          HK[0] = lerp(HK[0], PF.x, w); HK[2] = lerp(HK[2], PF.z, w);
        }
        hasFya = true;
        // the hands: the trailing hand on a handhold as she rises (the sprayhood's frame from the seat, the seat's edge from the winch), the lead
        // hand to the new seat's edge across the way, then onto the new side's handhold as she sits
        const ar = acrossOf(a), ready = (side) => { const x = HK[0] + fwd[0] * 0.26 + ar[0] * side * 0.16, z = HK[2] + fwd[2] * 0.26 + ar[2] * side * 0.16; return [x, HK[1] + 0.14, Math.abs(x) < 0.62 ? Math.min(2.2, z) : z]; };   // (forward of the wheel near the centreline; outboard of it, where she walks to the winch, free)   // low by the knees, ahead of her as she turns
        const holdA = mv.a.k !== 'winch' ? [sA * 0.94, D.seat + 0.06, zA - 0.12] : [sA * 1.06, D.seat + 0.06, zA - 0.45], rB = acrossOf(Bp.a), holdB = (side) => (mv.b.k !== 'winch' ? [sB * 1.1, D.seat + 0.08, zB + rB[2] * side * 0.3] : [WINCH(sB)[0] - sB * 0.05, WINCH(sB)[1] + 0.08, WINCH(sB)[2] - 0.06]);   // down onto the new seat: a hand on it beside her hip (the sprayhood's frame would be behind her shoulders once she faces inboard); off the winch: a push on the seat
        const toWinch = mv.b.k === 'winch', seatB = (side) => [sB * (toWinch ? 1.0 : 0.9), toWinch ? 1.36 : D.seat + 0.06, lerp(Math.min(zA, 2.3), zB, 0.7) - side * sB * 0.2];   // (from the winch aft of the wheel: she reaches ahead of it)   // the new seat's edge (or, to the winch, over its island)
        for (let h = 0; h < 2; h++) {
          const side = h === 1 ? 1 : -1, isLead = (side > 0) === (sB > 0), r0 = ready(side);
          const offW = [sA * 0.98, WINCH(sA)[1] - 0.04, WINCH(sA)[2] - 0.22];   // off the winch: inboard first, then down (the fingers clear of the coaming)
          // (least turn, across facing the bow: the hands kept ahead of her hips, never left behind as she goes forward off the winch;
          // the lead hand reaches for the new seat's edge only once it is in reach, as she backs onto it)
          const sk0 = 0.62, sk1 = 0.72, sk2 = 0.86;
          const keys = mv.walk   // (along her own side: hands low by her knees as she walks, then to the winch or her thighs)
            ? (() => { const ws = 0.24, fk = 0.02, hw = [HK[0] + ar[0] * side * ws + fwd[0] * fk, HK[1] + 0.05, HK[2] + ar[2] * side * ws + fwd[2] * fk]; hw[0] = sA > 0 ? Math.max(hw[0], 0.78) : Math.min(hw[0], -0.78); return [[0, ...A.hands[h]], [0.2, ...hw], [0.76, ...hw], [1, ...Bp.hands[h]]]; })()   // (by her sides as she walks, the inboard hand close in, past the helmsman's hands)
            : isLead
            ? (mv.a.k === 'winch' ? [[0, ...A.hands[h]], [0.07, ...offW], [0.2, HK[0] + fwd[0] * 0.3 + sA * 0.1, HK[1] + 0.05, HK[2] + fwd[2] * 0.3], [0.34, ...r0], [sk0, ...seatB(side)], [sk1, ...seatB(side)], [sk2, ...(mv.b.k === 'rail' ? r0 : holdB(side))], [1, ...Bp.hands[h]]] : [[0, ...A.hands[h]], [0.16, ...r0], [sk0, ...seatB(side)], [sk1, ...seatB(side)], [sk2, ...(mv.b.k === 'rail' ? r0 : holdB(side))], [1, ...Bp.hands[h]]])
            : mv.a.k === 'winch' ? [[0, ...A.hands[h]], [0.06, ...holdA], [0.1, ...holdA], [0.18, HK[0] + ar[0] * side * 0.3 + fwd[0] * 0.1, HK[1] + 0.02, HK[2] + ar[2] * side * 0.3 + fwd[2] * 0.1], [0.32, ...r0], [0.82, ...r0], [1, ...Bp.hands[h]]]   // (off the winch she goes forward: a short push, the hand never left behind)
              : [[0, ...A.hands[h]], [0.08, ...holdA], [0.2, ...holdA], [0.42, ...r0], [0.82, ...r0], [1, ...Bp.hands[h]]];
          cr(keys, u, Q.hands[h]);
          if (hold > 0) { const sx = HK[0] !== 0 ? Math.sign(HK[0]) : sB, g = [sx * 0.86, D.seat + 0.04, 2.0 + side * 0.22]; for (let i = 0; i < 3; i++) Q.hands[h][i] = lerp(Q.hands[h][i], g[i], hold); }
          { const tuck = mv.walk ? 1 : mv.a.k === 'winch' ? 1 - smooth(0.25, 0.4, u) : 0; setPole(Q, h, lerp(0.6, 0.25, tuck), lerp(-0.75, -0.95, tuck), -0.1); }   // the elbows out and down (tucked in, getting up beside the helmsman)
          // the palms: down and a little forward on a seat's edge (the push off the old seat, the hand on the new one beside her hip),
          // by the knees the same (a palm turned inboard twisted the forearm round and back; a palm straight down along a hanging
          // forearm has no way round it and flipped: the handholds are seats now, not the sprayhood's frame)
          setPalm(Q, h, 0, -0.85, -0.5);
        }
        for (let i = 0; i < 3; i++) { Q.hip[i] = HK[i]; Q.feet[lead][i] = fl[i]; Q.feet[1 - lead][i] = ft[i]; }
        Q.a = a; Q.fa = fa;
        // the lean, forward in her own way (never sideways): over the feet to rise, into the push-off, nearly upright at a walk, back
        // a touch on the braking step, forward again to lower herself onto the seat; a little more under a boom overhead
        const bump = (x0, x1, x2) => smooth(x0, x1, u) * (1 - smooth(x1, x2, u));
        // (least turn: rising and sitting she bends over her own feet; the push, the walk and the braking step lean along her travel, which
        // across is to her side)
        const leanF = LEAN.rise * bump(0.0, 0.1, 0.26) * (1 - LEAN.upShare * PF.w) + LEAN.sit * bump(0.74, 0.88, 1.0) + LEAN.duck * dk;
        const leanT = LEAN.push * bump(0.18, 0.3, 0.44) + LEAN.walk * smooth(0.2, 0.32, u) * (1 - smooth(0.66, 0.78, u)) - LEAN.brake * bump(0.6, 0.7, 0.8);
        const tw = fwdOf(tau(u) ?? a);
        Q.wa = leanF * fwd[0] + leanT * tw[0]; Q.wf = -(leanF * fwd[2] + leanT * tw[2]); Q.hp = 0.25 * dk; Q.hy = 0;
      } else {
        // a slide along the seat: the hips shuffled over, the feet stepped one then the other, turned to the new place
        const e = smooth(0.08, 0.92, u);
        for (let i = 0; i < 3; i++) Q.hip[i] = lerp(A.hip[i], Bp.hip[i], e);
        Q.hip[1] -= 0.02 * Math.sin(Math.PI * u);   // a shuffle along the seat, not a stand
        // (turned to the new place's way at the end, as she slows: along the seat toward the winch she scoots sideways, then turns
        // forward to it, never backing along the seat with her chest already forward)
        const et = smooth(0.5, 1, u), da = wrap(Bp.a - A.a), dfa = wrap(Bp.fa - A.fa); Q.a = A.a + da * et; Q.fa = A.fa + dfa * et;
        for (let f = 0; f < 2; f++) for (let i = 0; i < 3; i++) Q.feet[f][i] = lerp(A.feet[f][i], Bp.feet[f][i], smooth(0.05, 0.75, u));   // stepped there (crewFeet)
        // the hands: a hand resting on her thigh at both ends rides with her (the thigh's place from the blended hips and feet);
        // one lifting to a grip, or off one, blends with a little lift
        for (let h = 0; h < 2; h++) {
          const rr = Math.min(A.rest[h], Bp.rest[h]), ride = onThigh(RIDE, Q.hip, Q.feet, h), k = smooth(0.2, 0.8, u);
          for (let i = 0; i < 3; i++) { Q.hands[h][i] = lerp(lerp(A.hands[h][i], Bp.hands[h][i], k) + (i === 1 ? 0.05 * Math.sin(Math.PI * u) : 0), ride[i], rr); Q.poles[h][i] = lerp(A.poles[h][i], Bp.poles[h][i], e); Q.palms[h][i] = lerp(A.palms[h][i], Bp.palms[h][i], e); }
        }
        Q.wa = lerp(A.wa, Bp.wa, e); Q.wf = lerp(A.wf, Bp.wf, e) + 0.12 * Math.sin(Math.PI * u); Q.hp = lerp(A.hp, Bp.hp, e); Q.hy = lerp(A.hy, Bp.hy, e);
      }
    }
    // the targets: the hips on the body's heave spring (the landing's bounce), the chest from the balance, the pelvis a share
    // the weight over the stance foot (GAIT): the feet as they stand (last frame's: a frame's lag is nothing), the one due to step
    // or swinging (crewFeet's next). The pelvis sways from the feet's middle toward the other one (to just inside it, at most
    // maxM, across her facing), on top of the walk's path; the chest leans over it; a little rise at mid-stance
    {
      const G = GAIT, nx = FEET.next, f0 = FEET.foot(0), f1 = FEET.foot(1);
      const mvW = st.mv && (st.mv.cross || st.mv.walk) ? smooth(G.ramp[0], G.ramp[1], st.mv.u) * (1 - smooth(G.ramp[2], G.ramp[3], st.mv.u)) : 0;   // (eased in as she rises, out as she sits: no snap)
      const walking = !!(st.mv && (st.mv.cross || st.mv.walk)), stand = mvW * (1 - hold) * (walking ? 1 - PF.w : 1);   // (on her feet PELVIS carries the weight over the stance foot: no second sway on top)
      let tx = 0, tz = 0, ty = 0;
      if (stand > 0 && nx >= 0) {
        const S = nx === 0 ? f1 : f0, O = nx === 0 ? f0 : f1, mx = (S.x + O.x) / 2, mz = (S.z + O.z) / 2, r = acrossOf(Q.a);
        const half = (S.x - mx) * r[0] + (S.z - mz) * r[2], sway = Math.sign(half) * clamp(Math.abs(half) - G.insideM, 0, G.maxM);   // (across her facing: toward the stance foot)
        tx = r[0] * sway * stand; tz = r[2] * sway * stand; ty = G.bob * stand * (FEET.foot(nx).planted ? 0.3 : 1);
      }
      const dt = WS.init ? Math.min(0.1, Math.max(0, st.t - WS.t)) : 0; WS.init = true; WS.t = st.t;
      const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
      for (let i = 0; i < n && dt > 0; i++) {
        WS.vx += (G.w * G.w * (tx - WS.x) - 2 * G.w * WS.vx) * h; WS.vz += (G.w * G.w * (tz - WS.z) - 2 * G.w * WS.vz) * h;
        const sv = Math.hypot(WS.vx, WS.vz); if (sv > G.swayV) { WS.vx *= G.swayV / sv; WS.vz *= G.swayV / sv; }   // (a sway's pace, not a whip)
        WS.x += WS.vx * h; WS.z += WS.vz * h;
        WS.vy += (G.w * G.w * (ty - WS.y) - 2 * G.w * WS.vy) * h; WS.y += WS.vy * h;
      }
      // (the weight's shift off the feet's middle: the sway, and on her feet the pelvis's place between them)
      const pw = walking ? PF.w : 0, sx = WS.x + pw * (PF.x - (f0.x + f1.x) / 2), sz = WS.z + pw * (PF.z - (f0.z + f1.z) / 2), sl = Math.hypot(sx, sz), sk = sl > G.maxM ? G.maxM / sl : 1;
      st.gait.next = nx; st.gait.shift[0] = sx; st.gait.shift[1] = sz;
      Q.wa += G.leanPerM * sx * sk; Q.wf -= G.leanPerM * sz * sk;   // (wf: + toward the bow, -z; the chest's lean over the stance foot, to maxM's worth)
    }
    T.hip[0] = Q.hip[0] + WS.x; T.hip[1] = Q.hip[1] + b.y + WS.y; T.hip[2] = Q.hip[2] + WS.z;
    stepHold(T, Q, sc);
    // the gaze (render/boat/crewMind.js) on her seat: the head turns first (a quick, well damped spring), the chest follows a share
    // of it (seated, up to 26°); elsewhere the pose's own head
    let yT = Q.hy, pT = Q.hp, twT = 0;
    if (!st.mv && st.at.k === 'rail' && hold < 0.5) {
      const d = gazeDir(st.mind.gaze, Q), f0 = fwdOf(Q.a), r0 = acrossOf(Q.a);
      const yaw = Math.atan2(d[0] * r0[0] + d[2] * r0[2], d[0] * f0[0] + d[2] * f0[2]);
      twT = clamp((0.35 + 0.25 * st.mind.point.k) * yaw, -0.6, 0.6) * (1 - st.hike * (1 - st.mind.point.k)); yT = yaw;   // hiking, her hand on the coaming behind her: the chest stays square pT = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.5, 0.75);
    }
    easeHead(yT, pT, twT);
    const a = Q.a + HD.tw, fwd = fwdOf(a); T.across = acrossOf(a); T.footFwd = fwdOf(Q.fa);
    w.a = Q.wa; w.f = Q.wf; w.ha = 0; w.hf = 0;
    const [ra, rf] = relOf(b), crossing = st.mv?.cross ? 1 : 0;
    upOf(ra, rf - breath(st.t, 0.4), T.up); upOf(ra * lerp(BAL.crew.pelvis, 0.5, crossing), rf * lerp(0.3, 0.45, crossing), T.pelvisUp);
    upOf(b.hp - heel, b.ht + M.pitch, T.headUp);
    // the feet: planted where they were set down, stepped where the pose wants them (crewFeet: no slide, steps as long as the way)
    for (let f = 0; f < 2; f++) { WANT[f][0] = Q.feet[f][0]; WANT[f][1] = Q.feet[f][2]; WYAW[f] = hasFya ? FYA[f] : Q.fa; }
    // (the hips as drawn, with the sway: a leg out of reach of them steps)
    const dy = T.hip[1] - 0.07 - (D.sole + 0.085 * sc), legR = 0.84 * sc;   // the leg's reach from the hips' middle (the figure's 0.82 m leg from its hip joint, a little short of straight)
    HIPXZ[0] = T.hip[0]; HIPXZ[1] = T.hip[2]; HIPXZ[2] = Math.sqrt(Math.max(0.04, legR * legR - dy * dy)); FEET.update(st.t, WANT, WYAW, HIPXZ);
    for (let f = 0; f < 2; f++) {
      const o = FEET.foot(f);
      T.feet[f][0] = o.x; T.feet[f][1] = D.sole + 0.085 * sc + o.lift; T.feet[f][2] = o.z;
      T.footFwds[f][0] = Math.cos(o.yaw); T.footFwds[f][1] = 0; T.footFwds[f][2] = Math.sin(o.yaw);
      T.kneePole[f][0] = fwd[0] * 0.2 + T.footFwds[f][0] * 0.6; T.kneePole[f][1] = 0.6; T.kneePole[f][2] = fwd[2] * 0.2 + T.footFwds[f][2] * 0.6;   // the knee over the toes (a step-turn turns the body over planted feet: the knee stays with its foot)
    }
    if (!st.mv && st.at.k === 'rail') for (let f = 0; f < 2; f++) { T.kneePole[f][0] = -st.at.s * 0.7; T.kneePole[f][1] = 0.7; T.kneePole[f][2] = 0; }
    holdOn(T, Q);
    T.armMax = st.holdK > 0 ? GRIP.armMax : undefined;   // (on the holds: no longer arm than hers, a hand short of a hold stays short)
    settle(EC, T, ARMS.wCrew, Q.hands, Q.poles);
    // the palms' ways eased (a first-order lag, ARMS.palmTau): a pose's palm way changes at once from one station or key to the next
    { const dtp = PE.t < 0 ? -1 : Math.min(0.1, st.t - PE.t); if (dtp !== 0) { PE.t = st.t; for (let h = 0; h < 2; h++) { const q = Q.palms[h], e = PE.p[h], k = dtp < 0 ? 1 : Math.min(1, dtp / ARMS.palmTau); for (let i = 0; i < 3; i++) e[i] += (q[i] - e[i]) * k; const l = Math.hypot(e[0], e[1], e[2]) || 1; for (let i = 0; i < 3; i++) e[i] /= l; } }
      for (let h = 0; h < 2; h++) for (let i = 0; i < 3; i++) T.palm[h][i] = PE.p[h][i]; }
    T.headLevel = 1; T.headPitch = HD.p; T.headYaw = HD.y; T.pelvisAcross = null;
    tailEnd(Q);
    return T;
  }
  // the head's turn and the chest's twist toward the gaze: critically damped springs on the clock (a second read in one frame: the same)
  const HD = { t: -1, y: 0, yv: 0, p: 0, pv: 0, tw: 0, twv: 0 };
  function easeHead(yT, pT, twT) {
    const hy = clamp(yT - HD.tw, -1.35, 1.35);
    if (HD.t < 0) { HD.t = st.t; HD.y = hy; HD.p = pT; HD.tw = twT; return; }
    const dt = Math.min(0.1, st.t - HD.t); if (!(dt > 0)) return; HD.t = st.t;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n, wh = 9, wt = st.mv ? 7 : 3.6;   // (least turn: getting up to go, her chest squares to her way quickly)
    for (let i = 0; i < n; i++) {
      HD.yv += (wh * wh * (clamp(yT - HD.tw, -1.35, 1.35) - HD.y) - 2 * wh * HD.yv) * h; HD.y += HD.yv * h;
      HD.pv += (wh * wh * (pT - HD.p) - 2 * wh * HD.pv) * h; HD.p += HD.pv * h;
      HD.twv += (wt * wt * (twT - HD.tw) - 2 * wt * HD.twv) * h; HD.tw += HD.twv * h;
    }
  }
  // where her eyes go (HULL frame, from her eyes): the jib's luff and telltales (on the leeward side), forward over the bow, the water
  // upwind (from the apparent wind), the main's leech, back at the wake; a gust or a boat: the mind's own way
  const GZ = [0, 0, 0];
  function gazeDir(g, Q) {
    const e0 = Q.hip[0], e1 = Q.hip[1] + 0.78, e2 = Q.hip[2], sd = st.side || 1, boom = P.boom ?? 0;
    const to = (x, y, z) => { GZ[0] = x - e0; GZ[1] = y - e1; GZ[2] = z - e2; return GZ; };
    let d;
    switch (g.k) {
      case 'gust': case 'boat': d = g.dir ? (GZ[0] = g.dir[0], GZ[1] = g.dir[1] - 0.05, GZ[2] = g.dir[2], GZ) : to(0, 1.6, -5); break;
      case 'bow': d = to(0, 1.5, -5.5); break;
      case 'upwind': { const aw = P.awa ?? -sd * 0.6; GZ[0] = Math.sin(aw); GZ[1] = -0.07; GZ[2] = -Math.cos(aw); d = GZ; break; }
      case 'main': d = to(Math.sin(boom) * 2.6, 4.3, HALCYON.boom.pin[2] + Math.cos(boom) * 2.6); break;
      case 'wake': d = to(-sd * 0.4, 0.6, 9); break;
      default: d = to(-sd * 0.35, 3.3, -2.4);   // the jib's telltales
    }
    const l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    return d;
  }
  // the tail's end for the boat's line set: her aft hand while she holds it (the line lying on the sole as she reaches for it); at the
  // winch, her tailing hand
  const TAIL = { held: 0, end: [0, 0, 0], side: 1 };
  function tailEnd(Q) {
    const tl = st.tail;
    tl.drawn = false;
    if (!st.mv && st.at.k === 'winch' && st.at.s === -st.side) {
      const tailH = st.at.s > 0 ? 0 : 1; for (let i = 0; i < 3; i++) tl.end[i] = TC.hands[tailH][i];
      tl.drawn = st.workE > 0.3; tl.w = st.at.s; TAIL.held = st.workE; return;
    }
    const shuffle = st.mv && !st.mv.cross && st.mv.a.k === 'rail' && st.mv.b.k === 'rail';
    if (tl.held <= 0.02 || (st.mv && !shuffle) || st.at.k !== 'rail') { TAIL.held = 0; return; }
    const s = st.at.s, h = s < 0 ? 1 : 0, lie = [s * 0.66, D.sole + 0.03, (st.at.z ?? C.crew.z) + 0.42], k = tl.want ? smooth(0.3, 0.5, tl.held) : 1;
    for (let i = 0; i < 3; i++) tl.end[i] = lerp(lie[i], TC.hands[h][i], k);
    tl.drawn = true; tl.w = -s; TAIL.held = tl.held;
  }

  return {
    step,
    targets: (who, sc = 1) => (who === 'helm' ? helm(sc) : crew(sc)),
    tail: () => (st.tail.drawn ? { held: TAIL.held, end: st.tail.end, side: st.tail.w } : null),
    get state() { return st; },
    reset() { st.first = true; st.cross = -1; st.hold = 0; st.hike = 0; st.duck = 0; st.firm = 0; st.t = 0; for (const g of st.grips) g.q = -1; for (const b of Object.values(st.body)) b.init = false; EH.t = EC.t = -1; PE.t = -1; HD.t = -1; FEET.reset(); for (const E of [TH, TC]) for (const p of E.elbowPrev) p[0] = p[1] = p[2] = 0; },
  };
}

// shown or why not (a string: hidden): the Helm view (its blend past half: the helmsman is the player there, and nobody stands
// in the skipper's face), an eye on board or beside her (any camera within nearM of the hull's origin, nearer than the Boat view's closest zoom of 1.5 hull lengths: no faces up close), too far to read
// CREW_NEAR: the on-board cut (m from her middle); actionM the Action camera's (it sits on her port stern pulpit, about 4.7 m from her middle:
// the crew working the boat are the shot)
export const CREW_NEAR = Object.freeze({ m: 10, actionM: 3 });
export function crewShown({ helmK = 0, distM = 0, maxM = 160, nearM = CREW_NEAR.m } = {}) {
  if (helmK > 0.5) return 'helm view';
  if (distM < nearM) return 'on board';
  if (distM > maxM) return 'far';
  return '';
}
