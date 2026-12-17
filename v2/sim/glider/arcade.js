// The glider's arcade flight: you point the path and it goes. The stick commands the flight path's angle and the bank, the turns are
// coordinated, there is no stall, and the speed is an energy you feel: a dive buys it, a climb spends it, drag eases it back to the
// craft's cruise. A brake drops the craft without speeding it up, and flying low over trees, rock or water fills the flow, which feeds
// speed. The same calls as sim/glider/flight.js, so the played thing swaps one for the other (PRO flies flight.js).
// Pure (no DOM, no clock, no randomness): numbers in, numbers out; tick() and stepFrame() allocate nothing.
//   const c = createCraft('hang', { p, heading, speedMs, w, gw? })   level on the hands-off glide at speedMs (at least the craft's floor)
//   stepFrame(c, ctl, air, groundY, 1 / 60, crownsY?)   one 1/60 s tick (2 × 1/120 s under 2 m over the ground); c.contact as
//                                               flight.js's (crownsY(x, z): the crowns' top there, the ground where none: the guard's
//                                               reading; groundY without)
//   poseOf(c, out), lerpPose(a, b, alpha, out)   the drawn pose (flight.js's record: x, y, z, heading, pitch, bank, airspeed, climb, cl,
//                                               stall 0, flare, ground), plus brake and flow (0..1)
//   airspeed(c), indicated(c), energy(c), teVario(prevE, c, dt)   the path's speed (m/s; no density correction: the table's km/h),
//                                               its energy ½V² + g·y and the total-energy vario
//   ARCADE[id]                                the craft's row: floor, cruise, top and touchdown speeds (km/h), its 180° turn (s), its roll
//                                               rate (°/s)
//   arcadeSpeeds(id) → { floorMs, cruiseMs, topMs, touchMs, glideRad }
// ctl: { pitch −1..1 (+1 nose down to ARC.downDeg, −1 nose up to ARC.upDeg, 0 the hands-off glide), roll −1..1 (the bank, up to
// ARC.bankDeg; let go and the wing levels), brake 0..1, flare 0..1 or a boolean, dragCd 0..1 (the skim's spray: speed lost), waterM
// (a film take's low pass only: the height the guard keeps over the lake, in place of guard.waterM) }; non-finite reads as 0,
// outside is clamped.
// air: flight.js's record { wx, wy, wz, dw, dg, gw, gx, gz } read as the arcade's air: the craft moves with the mean air less the gusts
// (gw, gx, gz), so a gust never pushes it off its line; dg rocks the drawn wing a little (c.rock). air.near (m, optional): the wing's
// distance to the nearest trees, rock or water (Infinity or absent: none within reach), the flow's input.
// World frame as flight.js: x east, y up (m above the lake), z south; heading 0 north, clockwise.
// The speed: dV/dt = −g·sin γ (a climb at 1/eta: only eta of the speed comes back as height) − drag, + flow's push. The drag holds the
// hands-off glide at cruise (g·sin of the glide angle) and pulls a faster craft back toward cruise over tauS; it fades out in a swoop
// (a path steeper than swoopDeg), so a dive and its pull-up give back about 85 % of the height; past the top a steep drag caps it.
// Under the floor the nose eases down by itself, so the speed never falls through the floor: no stall.
// The brake: speed never grows while it is held (with the nose not down it bleeds toward the floor over brakeS), and the craft drops
// brakeMs faster; with the nose down too, the drop deepens until the craft sinks at dropMs (the dive's own sink counted).
// Flow: within flowM of trees, rock or water it fills (faster the closer and the faster), and empties over flowOutS away from them.
// Full flow pushes as hard as the drag at the top speed and gains the rest of the way to it over flowTopS, so a low run reaches the
// top speed and holds it level.
// Never stuck: under floorM over the ground, slow and with no flow, a gentle floor of lift holds the sink to floorSinkMs (not while
// the brake is held or the nose is pushed down), so a slow craft reaches the next lift column. Hands off, the guard raises the path to
// clear the ground ahead (guard.landM over land: the crowns' height and more, and guard.crownM over the crowns read, where they
// stand taller; guard.waterM over the lake) and, where even a full climb will not clear it (too steep, or higher than the speed over
// the floor can buy, where it rises above the height kept here), banks away toward the lower side until the way ahead is clear (never
// so steeply that the low tip comes within guard.tipM of the ground), so a craft left alone skims the lake and climbs the slopes
// instead of flying into them.
// The landing (settle): the brake held within settle.topM of the surface arms it. Let go above fullM, it stands down, so a brake
// dropped to skimming height and let go flies on low with flow and the floor of lift; under fullM it stays armed, so let go there and
// the craft glides in, unless it is still faster than fastK of cruise (a tap of the brake on a fast skim flies on). Armed, the floor
// of lift, flow's push and the guard stand down (the guard still lifts it over ground ahead rising steeper than riseK). From topM
// down to fullM over the ground, armed or flaring, the brake's drop fades out, the path eases to a gentle sink of sinkMs and the
// speed bleeds toward the craft's touchdown speed over tauS (no stall: the floor's nose-down and its floor of lift stand down too),
// and the wind's drift fades: a held flare touches down gently instead of floating, a brake held to the ground lands, and a
// downwind landing is no faster over the ground than a calm one.
import { G, POLARS } from './polars.js';
import { contactStep, lerpPose as lerpFlight, rho } from './flight.js';
import { clamp, clamp01, smooth, wrap } from '../../../src/sim/core/math.js';
import { easeK } from '../ease.js';

const DEG = Math.PI / 180, KMH = 1 / 3.6;
export const ARC = Object.freeze({
  downDeg: 35, upDeg: 25, bankDeg: 60, pathDegS: 120, pathTau: 0.15,
  eta: 0.9, tauS: 9, capK: 0.5, dragMin: 0.3, swoopDeg: Object.freeze([8, 20]),
  brakeMs: 10, dropMs: 28, brakeS: 3, brakeTau: 0.2,
  flowM: 15, flowInS: 1.2, flowOutS: 3, flowTopS: 4,
  floorM: 60, floorSinkMs: 0.3,
  settle: Object.freeze({ fastK: 1.2, topM: 8, fullM: 3, sinkMs: 1, tauS: 1, riseK: 0.15 }),
  guard: Object.freeze({ aheadS: Object.freeze([1, 2.5, 4]), minM: 30, landM: 40, crownM: 25, crownStepM: 6, reachK: 0.5, waterM: 12, turnK: 0.8, offK: 0.4, bankK: 0.75, sideDeg: 45, tipM: 1 }),
  shear: 8, rockK: 0.08, rockMaxDeg: 4, rockTau: 0.4, flareInS: 0.15, flareTau: 0.6, aoaDeg: 4, subH: 2,
  flareBelowM: 3,   // a held S under this over the surface is the flare, not pitch (the page's hands and the course pilot's)
});
// floor, cruise and top (km/h); glideDeg: the hands-off glide's path at cruise (the paraglider about 1 in 9.5, the hang glider 1 in 13,
// the sailplane 1 in 29, as the real wings rank); turnS: a full-input 180° at cruise (the turn's gain is set from it); rollDegS: the bank's rate. The
// tops are what a low run needs to reach a mark 2 km off and 300 m down inside a minute (the paraglider's and the hang glider's
// cruise and floor keep them slow and forgiving hands off)
export const ARCADE = Object.freeze({
  para: Object.freeze({ id: 'para', floor: 25, cruise: 40, top: 135, touch: 20, glideDeg: 6, turnS: 2.5, rollDegS: 150 }),
  hang: Object.freeze({ id: 'hang', floor: 35, cruise: 60, top: 140, touch: 25, glideDeg: 4.5, turnS: 3.5, rollDegS: 120 }),
  sailplane: Object.freeze({ id: 'sailplane', floor: 70, cruise: 110, top: 220, touch: 30, glideDeg: 2, turnS: 6, rollDegS: 90 }),
});
export const arcadeSpeeds = (id) => {
  const A = ARCADE[id] ?? ARCADE.hang;
  return { floorMs: A.floor * KMH, cruiseMs: A.cruise * KMH, topMs: A.top * KMH, touchMs: A.touch * KMH, glideRad: A.glideDeg * DEG };
};

const fin = (v) => (Number.isFinite(v) ? v : 0);
// the drag's deceleration at V (m/s²): the glide's share at cruise and the pull toward cruise either side of it (never under dragMin of
// the glide's share, so level flight never gains), both faded out in a swoop (swoop 0..1); the cap past the top
const dragOf = (S, V, swoop = 0) => {
  const g0 = G * Math.sin(S.glideRad);
  return Math.max(ARC.dragMin * g0, g0 + (V - S.cruiseMs) / ARC.tauS) * (1 - swoop) + (V > S.topMs ? ARC.capK * (V - S.topMs) ** 2 : 0);
};
// the turn's gain: a full bank flown at cruise turns 180° in turnS, the roll-in counted (the bank reaches ARC.bankDeg at rollDegS)
function turnGain(A, S) {
  const rollS = ARC.bankDeg / A.rollDegS, w = Math.PI / (A.turnS - rollS);
  return (w * S.cruiseMs) / (G * Math.tan(ARC.bankDeg * DEG));
}

export function createCraft(id, at) {
  const A = ARCADE[typeof id === 'string' ? id : id?.id];
  if (!A) throw new Error(`no arcade craft ${id?.id ?? id}`);
  const ok = at && Number.isFinite(at.p?.x) && Number.isFinite(at.p?.y) && Number.isFinite(at.p?.z) && Number.isFinite(at.heading) && at.speedMs > 0;
  if (!ok) throw new Error('createCraft needs a finite p, heading and speedMs');
  const S = arcadeSpeeds(A.id), V = Math.max(at.speedMs, S.floorMs), h = at.heading, gam = -S.glideRad;
  const c = {
    polar: POLARS[A.id], arcade: A, speeds: S, kTurn: turnGain(A, S),
    p: { x: at.p.x, y: at.p.y, z: at.p.z },
    v: { x: V * Math.cos(gam) * Math.sin(h), y: V * Math.sin(gam), z: -V * Math.cos(gam) * Math.cos(h) },
    w: { x: fin(at.w?.x), y: fin(at.w?.y), z: fin(at.w?.z) }, gw: fin(at.gw),
    heading: h, bank: 0, rollRate: 0, guardTurn: 0, guardTop: -Infinity, gamma: gam, drop: 0, brake: 0, flow: 0, flare: 0, settle: false, rock: 0, load: 1, clEff: 0, cl: 0,
    stall: 0, brkT: Infinity, held: null, latched: false, broke: false, vPrev: V, ground: false, t: 0,
    contact: { hFeet: Infinity, vDown: 0, groundSpeed: 0, tip: false, hit: 0, touched: false },
    guards: { nan: 0, floor: 0 },
  };
  return c;
}

// the path's speed: the velocity less the brake's and the floor's vertical share (c.drop)
export const airspeed = (c) => Math.hypot(c.v.x, c.v.y - (c.drop ?? 0), c.v.z);
export const indicated = airspeed;
export const energy = (c) => { const V = airspeed(c); return 0.5 * V * V + G * c.p.y; };
export const teVario = (prevE, c, dt) => (energy(c) - prevE) / (G * dt);

function tick(c, ctl, air, groundY, dt, crownsY) {
  const A = c.arcade, S = c.speeds;
  const pitch = clamp(fin(ctl?.pitch), -1, 1), roll = clamp(fin(ctl?.roll), -1, 1);
  const fl = ctl?.flare === true ? 1 : clamp01(fin(ctl?.flare)), brk = clamp01(fin(ctl?.brake));
  c.flare += (fl - c.flare) * easeK(1 / ARC.flareInS, dt);
  c.brake += (brk - c.brake) * easeK(1 / ARC.brakeTau, dt);
  // the state from the velocity (a retry or a placed pose writes v): the path's speed, angle and heading
  let V = airspeed(c);
  const vy0 = c.v.y - c.drop, hV = Math.hypot(c.v.x, c.v.z);
  if (V > 1e-6) { c.gamma = Math.asin(clamp(vy0 / V, -1, 1)); if (hV > 1e-6) c.heading = Math.atan2(c.v.x, -c.v.z); }
  if (!(V > 0.1)) V = S.floorMs;
  const gY = groundY(c.p.x, c.p.z), hAgl = c.p.y - A_FOOT(c) - (Number.isFinite(gY) ? gY : -Infinity);
  // the landing: armed by the brake held near the surface; let go above fullM or fast, it stands down; its strength k low over
  // the ground
  const Z = ARC.settle;
  if (c.brake > 0.5) c.settle ||= hAgl < Z.topM;
  else if (hAgl > Z.fullM || V > S.cruiseMs * Z.fastK) c.settle = false;
  const land = c.settle ? 1 : 0, coming = land || c.flare > 0.01;
  // hands off, the guard: the path that clears the ground ahead, and a turn away from ground it cannot climb over (landing or
  // flaring: only ground rising ahead)
  const handsOff = pitch === 0 && c.brake < 0.05, waterM = ctl?.waterM >= 0 ? ctl.waterM : ARC.guard.waterM, need = handsOff ? clearPath(c, groundY, crownsY, V, coming ? gY : NaN, waterM) : -Infinity;
  const k = coming ? smooth(Z.topM, Z.fullM, hAgl) * Math.max(land, c.flare) : 0;
  // the air: the mean air less the gusts, eased in at ARC.shear m/s² per axis (a lift column's edge is felt, not a step); settling,
  // its drift fades (k), so the craft touches down at its own speed over the ground, whatever the wind
  const cap = ARC.shear * dt;
  c.w.x += clamp((fin(air?.wx) - fin(air?.gx)) * (1 - k) - c.w.x, -cap, cap);
  c.w.y += clamp(fin(air?.wy) - fin(air?.gw) - c.w.y, -cap, cap);
  c.w.z += clamp((fin(air?.wz) - fin(air?.gz)) * (1 - k) - c.w.z, -cap, cap);
  c.gw = fin(air?.gw);
  if (!handsOff || need < ARC.upDeg * DEG * ARC.guard.offK) c.guardTurn = 0;
  else if ((need > ARC.upDeg * DEG * ARC.guard.turnK || c.guardTop > Math.max(c.p.y + reachUp(c, V), keepTop(gY, crownsY(c.p.x, c.p.z), waterM))) && c.guardTurn === 0) c.guardTurn = lowerSide(c, crownsY, V);
  // the bank: toward the stick's bank at the craft's roll rate; let go and the wing levels (or turns away with the guard, never so
  // steeply that the low tip comes within guard.tipM of the ground under the craft)
  const P = c.polar, tipMax = Math.asin(clamp((hAgl + P.footM + P.wingUpM - ARC.guard.tipM) / (P.spanM / 2), 0, 1));
  const want = roll !== 0 ? roll * ARC.bankDeg * DEG : clamp(c.guardTurn * ARC.guard.bankK * ARC.bankDeg * DEG, -tipMax, tipMax), rate = A.rollDegS * DEG;
  const nb = c.bank + clamp((want - c.bank) * 6, -rate, rate) * dt;
  c.rollRate = (nb - c.bank) / dt; c.bank = nb;
  // the gusts rock the drawn wing (a third of PRO's air, never the line)
  c.rock += (clamp(ARC.rockK * fin(air?.dg), -ARC.rockMaxDeg * DEG, ARC.rockMaxDeg * DEG) - c.rock) * easeK(1 / ARC.rockTau, dt);
  // the path: the stick's angle, the hands-off glide at 0 (raised to clear the ground ahead); nose down under the floor; landing, a
  // gentle sink
  const gl = -S.glideRad;
  let gCmd = pitch >= 0 ? gl + pitch * (-ARC.downDeg * DEG - gl) : gl - pitch * (ARC.upDeg * DEG - gl);
  gCmd += (-Math.asin(Math.min(1, Z.sinkMs / V)) - gCmd) * k;
  gCmd = Math.max(gCmd, Math.min(need, ARC.upDeg * DEG));
  if (V < S.floorMs * 1.1) gCmd += (Math.min(gCmd, -ARC.downDeg * DEG * smooth(S.floorMs * 1.1, S.floorMs * 0.8, V)) - gCmd) * (1 - k);
  const dg = clamp((gCmd - c.gamma) * easeK(1 / ARC.pathTau, dt), -ARC.pathDegS * DEG * dt, ARC.pathDegS * DEG * dt);
  const gPrev = c.gamma;
  c.gamma = clamp(c.gamma + dg, -ARC.downDeg * DEG, ARC.upDeg * DEG);
  // flow: fills within flowM of trees, rock or water, faster the closer and the faster; empties away from them
  const near = Number.isFinite(air?.near) ? air.near : Infinity;
  const close = near < ARC.flowM ? 1 - near / ARC.flowM : 0;
  if (close > 0 && !c.ground) c.flow = Math.min(1, c.flow + (close * Math.min(2, V / S.cruiseMs) * dt) / ARC.flowInS);
  else c.flow = Math.max(0, c.flow - dt / ARC.flowOutS);
  // the speed: gravity along the path (a climb pays 1/eta), the drag, flow's push; the brake never lets it grow
  const sg = Math.sin(c.gamma);
  const swoop = smooth(ARC.swoopDeg[0] * DEG, ARC.swoopDeg[1] * DEG, Math.abs(c.gamma));
  const push = c.flow * (dragOf(S, S.topMs) + Math.max(0, S.topMs - V) / ARC.flowTopS) * (1 - Math.max(land, k));
  let dV = -G * sg * (sg > 0 ? 1 / ARC.eta : 1) - dragOf(S, V, swoop) + push - fin(ctl?.dragCd) * 4 * V;
  if (brk > 0) dV = Math.min(dV, 0);   // held, the brake never lets the speed grow; eased in, it bleeds the speed toward the floor
  if (c.brake > 0 && pitch <= 0) dV -= c.brake * Math.max(0, V - S.floorMs) / ARC.brakeS;
  // the flare and the settle bleed the speed toward the touchdown speed (under the floor: the craft is landing)
  dV -= (c.flare / ARC.flareTau + k / Z.tauS) * Math.max(0, V - S.touchMs);
  const vMin = S.floorMs * 0.7;
  V = Math.max(vMin + (Math.min(vMin, S.touchMs) - vMin) * k, V + dV * dt);
  // the drop: the brake's, deepened with the nose down; the floor of lift low, slow and with no flow
  const pathSink = Math.max(0, -V * Math.sin(c.gamma));
  let drop = -c.brake * Math.max(ARC.brakeMs, ARC.dropMs * Math.max(0, pitch) - pathSink) * (1 - k);
  const sinkNow = -(V * Math.sin(c.gamma) + c.w.y + drop);
  const lowK = smooth(ARC.floorM, ARC.floorM * 0.5, hAgl) * (1 - c.flow) * smooth(S.cruiseMs, S.floorMs * 1.2, V)
    * (pitch > 0.2 || c.brake > 0.05 ? 0 : 1) * (1 - Math.max(land, k));
  if (lowK > 0 && sinkNow > ARC.floorSinkMs) drop += lowK * (sinkNow - ARC.floorSinkMs);
  c.drop = drop;
  // the turn: coordinated (the heading turns at g·tan φ / V, the craft's gain), the load drawn from it and the pull
  if (!c.ground) c.heading = wrap(c.heading + (c.kTurn * G * Math.tan(c.bank)) / Math.max(V, 1) * dt);
  c.load = 1 / Math.max(0.3, Math.cos(c.bank)) + ((c.gamma - gPrev) / dt) * V / G;
  const cg = Math.cos(c.gamma);
  if (c.ground) {
    // on the ground: the run-out's friction, no climb (the landing's state machine takes it from here)
    const gs = Math.max(0, hV - c.polar.groundMu * G * dt), k = hV > 1e-6 ? gs / hV : 0;
    c.v.x *= k; c.v.z *= k; c.v.y = 0; c.drop = 0;
  } else {
    c.v.x = V * cg * Math.sin(c.heading); c.v.y = V * Math.sin(c.gamma) + c.drop; c.v.z = -V * cg * Math.cos(c.heading);
  }
  c.p.x += (c.v.x + c.w.x) * dt; c.p.z += (c.v.z + c.w.z) * dt;
  if (!c.ground) c.p.y += (c.v.y + c.w.y) * dt;
  contactStep(c, groundY);
  c.vPrev = V;
  c.t += dt;
  if (!finiteCraft(c)) { c.guards.nan++; reset(c, groundY); }
  return c;
}
const A_FOOT = (c) => c.polar.footM;
// the height the guard keeps over ground g (the lake: g ≤ 0, waterM over it), and over crowns standing at crowns there
const clearTop = (g, waterM) => g + (g > 0 ? ARC.guard.landM : waterM);
const keepTop = (g, crowns, waterM) => Math.max(clearTop(g, waterM), g > 0 ? crowns + ARC.guard.crownM : -Infinity);
// the guard's path: the steepest climb that keeps guard.landM over the ground (guard.waterM over the lake) at each of guard.aheadS
// seconds of flight ahead, and guard.crownM over the crowns read every guard.crownStepM over that reach (a lone pine stands between
// the seconds' points); landing (gHere: the ground under the craft), only where the ground there rises steeper than settle.riseK.
// → the climb angle needed; the highest height to clear on that reach goes to c.guardTop
function clearPath(c, groundY, crownsY, V, gHere, waterM) {
  const ux = Math.sin(c.heading), uz = -Math.cos(c.heading), Gd = ARC.guard;
  let need = -Infinity, top0 = -Infinity;
  for (const k of Gd.aheadS) {
    const d = Math.max(Gd.minM, V * k), g = groundY(c.p.x + ux * d, c.p.z + uz * d);
    if (Number.isFinite(gHere) && !(g - gHere > ARC.settle.riseK * d)) continue;
    if (!Number.isFinite(g)) continue;
    const top = clearTop(g, waterM);
    top0 = Math.max(top0, top); need = Math.max(need, Math.atan2(top - c.p.y, d));
  }
  c.guardTop = top0;
  if (crownsY === groundY) return need;
  const far = Math.max(Gd.minM, V * Gd.aheadS[Gd.aheadS.length - 1]);
  for (let d = Gd.minM; d < far; d += Gd.crownStepM) {
    const x = c.p.x + ux * d, z = c.p.z + uz * d, g = groundY(x, z);
    if (!(g > 0) || (Number.isFinite(gHere) && !(g - gHere > ARC.settle.riseK * d))) continue;
    const top = crownsY(x, z) + Gd.crownM;
    c.guardTop = Math.max(c.guardTop, top); need = Math.max(need, Math.atan2(top - c.p.y, d));
  }
  return need;
}
// the height a climb can be counted on to gain: guard.reachK of the speed over the floor's nose-down, given back at eta (the path's
// lag and the drag take the rest)
const reachUp = (c, V) => (ARC.guard.reachK * ARC.eta * Math.max(0, V * V - (c.speeds.floorMs * 1.1) ** 2)) / (2 * G);
// the side to turn to: the one whose crowns or ground guard.sideDeg off the heading, guard.aheadS[1] seconds out, is lower (+1 right)
function lowerSide(c, crownsY, V) {
  const Gd = ARC.guard, d = Math.max(Gd.minM, V * Gd.aheadS[1]), a = Gd.sideDeg * DEG;
  const at = (s) => crownsY(c.p.x + Math.sin(c.heading + s * a) * d, c.p.z - Math.cos(c.heading + s * a) * d);
  return at(1) <= at(-1) ? 1 : -1;
}
const finiteCraft = (c) => [c.p.x, c.p.y, c.p.z, c.v.x, c.v.y, c.v.z, c.w.x, c.w.y, c.w.z, c.bank, c.gamma, c.drop, c.flow].every(Number.isFinite);
// a NaN never stays: the craft levelled at its cruise where it last was finite (or over the ground)
function reset(c, groundY) {
  if (![c.p.x, c.p.y, c.p.z].every(Number.isFinite)) { c.p.x = 0; c.p.z = 0; c.p.y = Math.max(0, groundY(0, 0)) + 100; }
  const V = c.speeds.cruiseMs, h = Number.isFinite(c.heading) ? c.heading : 0;
  c.v.x = V * Math.sin(h); c.v.y = 0; c.v.z = -V * Math.cos(h); c.w.x = 0; c.w.y = 0; c.w.z = 0;
  c.heading = h; c.bank = 0; c.gamma = 0; c.drop = 0; c.flow = 0; c.rock = 0;
}

export function stepFrame(c, ctl, air, groundY, dt, crownsY = groundY) {
  c.contact.hit = 0; c.contact.touched = false;
  if (c.contact.hFeet < ARC.subH) { tick(c, ctl, air, groundY, dt / 2, crownsY); tick(c, ctl, air, groundY, dt / 2, crownsY); }
  else tick(c, ctl, air, groundY, dt, crownsY);
  return c;
}

export function poseOf(c, out) {
  const V = airspeed(c);
  out.x = c.p.x; out.y = c.p.y; out.z = c.p.z;
  out.heading = c.heading;
  out.pitch = c.gamma + ARC.aoaDeg * DEG * clamp((c.speeds.cruiseMs / Math.max(V, 1)) ** 2, 0.3, 2);
  out.bank = c.bank + c.rock; out.airspeed = V; out.climb = c.v.y + c.w.y;
  const P = c.polar;   // the lift coefficient that carries the turn's and the pull's load at this speed (the drawn wing's flex reads it)
  out.cl = c.clEff = Math.min(P.clMax, (c.load * P.massKg * G) / (0.5 * rho(c.p.y) * Math.max(V, 1) ** 2 * P.areaM2));
  out.stall = 0; out.flare = c.flare; out.ground = c.ground; out.brake = c.brake; out.flow = c.flow;
  return out;
}

export function lerpPose(a, b, alpha, out) {
  lerpFlight(a, b, alpha, out);
  const t = clamp01(alpha);
  out.brake = (a.brake ?? 0) + ((b.brake ?? 0) - (a.brake ?? 0)) * t; out.flow = (a.flow ?? 0) + ((b.flow ?? 0) - (a.flow ?? 0)) * t;
  return out;
}
