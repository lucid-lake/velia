// The glider's one flight: the real polar (sim/glider/flight.js, unchanged physics) flown through assists. The stick points the flight
// path and the assist asks the wing for the lift that turns the path there, so the speed, the sink and the energy are the craft's own:
// a dive gains speed until its drag balances it, a pull spends it, a turn costs height.
// Pure (no DOM, no clock, no randomness): numbers in, numbers out; tick() and stepFrame() allocate nothing.
//   const c = createCraft(polarOrId, { p, heading, speedMs, w, gw? })   flight.js's craft on this module's derived row (GLIDE[id])
//   stepFrame(c, ctl, air, groundY, 1 / 60, surfaceY?)   one 1/60 s tick through flight.js stepFrame (surfaceY(x, z): the crowns, the
//                                               ground or the lake, the ground guard's reading; groundY without)
//   trimMs(polar, y)                            the craft's hands-off speed at height y (m/s true): every launch, respawn and retry flies off at it
//   poseOf(c, out), lerpPose(a, b, alpha, out)   flight.js's pose plus brake (0..1: the descent tool out)
//   airspeed, indicated, energy, teVario         flight.js's
//   GLIDE[id]                                   the assists' row per craft (degrees, s, the brake's added drag coefficient)
//   DESCENT[id]                                 the word for the craft's descent tool on Space (airbrakes, a drogue, big ears)
// ctl: { pitch −1..1 (+1 the dive's path angle, −1 a zoom's, 0 the hands-off glide that holds the craft's trim speed), roll −1..1 (a
// bank angle up to bankDeg; let go and the wing levels), brake 0..1 (the craft's descent tool: added drag dCd), flare 0..1 or a boolean,
// dragCd 0..1 (the skim's spray) }; non-finite reads as 0.
// The assists:
// - the path: the lift asked is m(g cos γ + V(γcmd − γ)/pathS)/cos φ over q S, never over clCap × clMax (no stall break, no wing
//   drop) and never under the row's clMin (the paraglider's is its speed bar: it dives only by turning);
// - hands off, the path holds the trim speed (a faster craft shallows its path, a slower one steepens it), as a speed-stable wing;
// - past 0.9 × the top (topK × the craft's Vne) the dive shallows, so the speed never passes the top; the spiral steepens the dive
//   to spiralPathDeg;
// - under slowK × the stall speed the commanded climb fades out, so a held pull ends in a nose-down mush;
// - the bank: the stick's share of bankDeg at rollDegS; full roll and full nose down held spiralS open it to spiralDeg (the spiral dive);
// - near the ground, hands off or a flare asked (under guardS seconds of the sink to the ground or guardM over it): the wing levels and
//   the path eases to a gentle sink, then flight.js's flare from 0.9 m holds it off: a hands-off wing lands instead of flying in, and a
//   flare asked early never balloons and drops. It spends the craft's own speed;
// - hands off with higher ground ahead, the wing turns toward the lower side (no lift added): a wing left alone runs along a slope or
//   back over the lake instead of into it.
import * as F from './flight.js';
import { POLARS, G, steadyGlide, RHO0 } from './polars.js';
import { clamp, clamp01 } from '../../../src/sim/core/math.js';

const DEG = Math.PI / 180, BANK_S = 0.25;   // the bank follows its command with this time constant, up to the craft's roll rate
const row = (o) => Object.freeze({ zoomDeg: 15, clCap: 0.9, slowK: 1.15, pathS: 0.6, holdK: 0.6, spiralS: 1.5, guardS: 2.5, guardM: 6, sinkMs: 1.2, aheadS: 7, clearM: 25, awayK: 0.7, windMs: 1.5, ...o });
export const GLIDE = Object.freeze({
  para: row({ diveDeg: 30, spiralPathDeg: 50, topK: Infinity, bankDeg: 45, spiralDeg: 70, rollDegS: 40, dCd: 0.22, clMin: 0.372, nMax: 4 }),
  hang: row({ diveDeg: 40, spiralPathDeg: 45, topK: 1.25, bankDeg: 50, spiralDeg: 65, rollDegS: 45, dCd: 0.18, clMin: 0.10, nMax: 3 }),
  sailplane: row({ diveDeg: 45, spiralPathDeg: 45, topK: 0.95, bankDeg: 60, spiralDeg: 60, rollDegS: 35, dCd: 0.13, clMin: 0.08, nMax: 4.5 }),
});

export const DESCENT = Object.freeze({ para: 'big ears', hang: 'drogue', sailplane: 'airbrakes' });
export const trimMs = (polar, y) => { const P = POLARS[polar.id ?? polar]; return steadyGlide(P, P.clTrim, F.rho(y)).speedMs; };

const fin = (v) => (Number.isFinite(v) ? v : 0);
// flight.js's row for the assists: the CL range opened to clMin, no CL damper (the path assist damps), quick roll to the spiral's cap
function derive(P, A) {
  return Object.freeze({
    ...P, clFast: Math.min(P.clFast, A.clMin), kV: 0, tauCl: 0.25, nMax: A.nMax, bankMaxRad: A.spiralDeg * DEG,
    roll: Object.freeze({ ...P.roll, rateMax: A.rollDegS * DEG, tau: 0.05, k: 6 }),
  });
}

export function createCraft(polarOrId, at) {
  const base = typeof polarOrId === 'string' ? POLARS[polarOrId] : polarOrId;
  const A = GLIDE[base?.id];
  if (!A) throw new Error(`no glide craft ${base?.id ?? polarOrId}`);
  const P = derive(base, A), c = F.createCraft(P, at);
  const trim = steadyGlide(base, base.clTrim, RHO0);
  c.base = base; c.assist = A; c.brake = 0; c.spiralT = 0; c.awaySide = 0; c.awayClearS = 0;
  c.trimMs = trim.speedMs; c.trimGamma = -Math.atan(1 / trim.glide);
  c.topMs = (base.vneIasMs ?? base.vneMs) * A.topK;
  c.stallMs = Math.sqrt((2 * base.massKg * G) / (RHO0 * base.areaM2 * base.clMax));
  c.ctl = { pitch: 0, roll: 0, flare: 0, dragCd: 0 };
  return c;
}

// flight.js's pitch input for a CL (its clTarget inverted on the derived row)
function pitchFor(P, cl) {
  if (cl <= P.clTrim) return clamp((P.clTrim - cl) / (P.clTrim - P.clFast), 0, 1);
  return -clamp((cl - P.clTrim) / (P.clSlow - P.clTrim), 0, 1);
}

// the highest surface on a line from (x, z) along (sx, sz), read at AHEAD_K fractions: the crowns stand apart, so one point at d
// would read the gap between them
const AHEAD_K = [0.25, 0.5, 0.75, 1];
function lineTop(surfaceY, x, z, sx, sz) {
  let top = -Infinity;
  for (const k of AHEAD_K) top = Math.max(top, surfaceY(x + sx * k, z + sz * k));
  return top;
}

function assist(c, ctl, surfaceY, groundY, dt) {
  const A = c.assist, P = c.polar, out = c.ctl;
  const pitch = clamp(fin(ctl?.pitch), -1, 1), roll = clamp(fin(ctl?.roll), -1, 1), brk = clamp01(fin(ctl?.brake));
  c.brake += (brk - c.brake) * Math.min(1, dt / 0.2);
  const V = F.airspeed(c), vi = F.indicated(c), gamma = Math.asin(clamp(c.v.y / Math.max(V, 1e-6), -1, 1));
  const gY = surfaceY(c.p.x, c.p.z), hAgl = c.p.y - P.footM - (Number.isFinite(gY) ? gY : -Infinity);
  const flareAsk = ctl?.flare === true ? 1 : clamp01(fin(ctl?.flare));
  const handsOff = pitch === 0 && Math.abs(roll) < 0.05;   // the descent tool may stay out: the guard lands it too
  const sink = Math.max(0.5, -(c.v.y + c.w.y));
  const near = (handsOff || flareAsk > 0) && !c.ground && (hAgl < A.guardM || hAgl / sink < A.guardS);
  // hands off, rising ground ahead (the surface aheadS of flight on, over the surface under it and within clearM of the feet): the
  // wing turns toward the lower side
  // (the surface 45° each side of the line), at awayK of its bank, until the way ahead is clear; it turns, it adds no lift
  let away = 0;
  if (handsOff && !c.ground) {
    const d = V * A.aheadS, h = c.heading, feet = c.p.y - P.footM;
    // Heading and ground track diverge in crosswind. Keep the heading
    // probes for the recovering wing, and check where it will drift too.
    const hx = Math.sin(h) * d, hz = -Math.cos(h) * d;
    const gx = (c.v.x + c.w.x) * A.aheadS, gz = (c.v.z + c.w.z) * A.aheadS;
    let top = lineTop(surfaceY, c.p.x, c.p.z, hx, hz);
    if (Math.abs(gx - hx) + Math.abs(gz - hz) > 1 && (top + A.clearM <= feet || top <= gY + 2)) {
      top = Math.max(top, lineTop(surfaceY, c.p.x, c.p.z, gx, gz));
    }
    if (top + A.clearM > feet && top > gY + 2) {   // rising ground ahead, not the level surface it is gliding down to
      // the side whose surface d out is the lower (where each way leads: the lake, a valley), picked once a turn begins and kept
      // until the way is clear: mid-turn the two sides swing, and a side read anew each tick would rock the wing level between them
      if (!c.awaySide) {
        const l = surfaceY(c.p.x + Math.sin(h - 0.785) * d, c.p.z - Math.cos(h - 0.785) * d), rr = surfaceY(c.p.x + Math.sin(h + 0.785) * d, c.p.z - Math.cos(h + 0.785) * d);
        c.awaySide = l < rr ? -1 : 1;
      }
      c.awayClearS = 0;
      away = c.awaySide;
    } else if (c.awaySide) {
      // Gaps between individual crowns briefly clear the probes. Keep the
      // chosen turn until the path stays clear for about a wing half-span
      // at hang-glider trim. Stick input still cancels the assist this tick.
      c.awayClearS += dt;
      if (c.awayClearS < 0.4) away = c.awaySide;
    }
  }
  if (!away) c.awaySide = 0;
  // the spiral: full roll and full nose down held spiralS
  c.spiralT = pitch > 0.8 && Math.abs(roll) > 0.8 ? c.spiralT + dt : 0;
  const spiral = clamp01((c.spiralT - A.spiralS) / 1.5);
  // the path asked for
  let gCmd;
  if (near) gCmd = -Math.asin(Math.min(1, A.sinkMs / Math.max(V, 1)));
  else if (pitch === 0) gCmd = c.trimGamma + A.holdK * (1 + 8 * c.brake) * (vi - c.trimMs) / c.trimMs;   // the tool out: the speed held firmer, the path steeper
  else {
    const dive = -(A.diveDeg + (A.spiralPathDeg - A.diveDeg) * spiral) * DEG;
    gCmd = pitch > 0 ? c.trimGamma + pitch * (dive - c.trimGamma) : c.trimGamma - pitch * (A.zoomDeg * DEG - c.trimGamma);
  }
  // past the top (the craft's Vne share) the dive shallows: the speed is held there, never past it
  const over = (vi - 0.9 * c.topMs) / (0.1 * c.topMs);
  if (over > 0) gCmd = Math.max(gCmd, gCmd + (c.trimGamma - gCmd) * Math.min(3, 2 * over));
  const slow = clamp01((A.slowK * c.stallMs - vi) / (0.15 * c.stallMs));
  if (slow > 0 && !near) gCmd = Math.min(gCmd, gCmd + (c.trimGamma - 3 * DEG - gCmd) * slow);   // near the ground the flare owns the slow end
  // the bank asked for: the stick's share, the spiral's, or level
  // low (the landing's guard), the turn away no steeper than keeps the low tip a metre clear
  const tipCap = Math.asin(clamp01((hAgl - 1) / (P.spanM / 2)));
  // low over open ground or the lake (no crowns under it), in a wind over windMs, the guard turns into it before the flare (over 2 m,
  // within the tip's room): a landing into the wind is the slowest over the ground, as a pilot lands
  const open = Math.abs(gY - groundY(c.p.x, c.p.z)) < 1, wMs = Math.hypot(c.w.x, c.w.z), into = near && open && !away && wMs > A.windMs && hAgl > 2
    ? clamp(Math.atan2(Math.sin(Math.atan2(-c.w.x, c.w.z) - c.heading), Math.cos(Math.atan2(-c.w.x, c.w.z) - c.heading)), -1, 1) : 0;
  const want = away ? away * Math.min(A.awayK * A.bankDeg * DEG, near ? tipCap : Infinity)
    : into ? Math.sign(into) * Math.min(Math.abs(into) * A.awayK * A.bankDeg * DEG, tipCap) : near ? 0 : roll * (A.bankDeg + (A.spiralDeg - A.bankDeg) * spiral) * DEG;
  const rate = A.rollDegS * DEG;
  let r = (want - c.bank) / (BANK_S * rate);
  r = clamp(r, -1, 1);
  if (r === 0) r = c.bank > 0 ? -1e-6 : 1e-6;
  out.roll = r;
  // the lift that turns the path there, in the bank
  const q = 0.5 * F.rho(c.p.y) * V * V, cb = Math.max(0.2, Math.cos(c.bank));
  const L = (P.massKg * (G * Math.cos(gamma) + (V * (gCmd - gamma)) / A.pathS)) / cb;
  const cl = clamp(L / Math.max(q * P.areaM2, 1e-6), Math.min(A.clMin, P.clFast), A.clCap * P.clMax);
  out.pitch = pitchFor(P, cl);
  out.flare = near ? 1 - clamp01((hAgl - 0.2) / 0.7) : flareAsk;   // near the ground the flare from 0.9 m, full at 0.2 m
  out.dragCd = clamp(c.brake * A.dCd + fin(ctl?.dragCd), 0, 1);
  return out;
}

export function stepFrame(c, ctl, air, groundY, dt, surfaceY = groundY) {
  const k = assist(c, ctl, surfaceY, groundY, dt);
  F.stepFrame(c, k, air, groundY, dt);
  return c;
}

export const airspeed = F.airspeed, indicated = F.indicated, energy = F.energy, teVario = F.teVario;

export function poseOf(c, out) {
  F.poseOf(c, out);
  out.brake = c.brake;
  return out;
}

export function lerpPose(a, b, alpha, out) {
  F.lerpPose(a, b, alpha, out);
  const t = clamp01(alpha);
  out.brake = (a.brake ?? 0) + ((b.brake ?? 0) - (a.brake ?? 0)) * t;
  return out;
}
