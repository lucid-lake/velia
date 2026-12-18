// The ridge line at Launch: the first 20 s of a hands-off flight run along a wooded slope low over the crowns, the launch thermal's
// edge met at 4–6 s, and the next two minutes hands off never come near the trees, the ground or the water. Pure.
//   const fly = createHandsOff({ makeAir, groundY, crownsAt })   makeAir(clock) → a fresh air (sim/glider/lift.js createAir) whose
//     real seconds are clock() (the look-ahead's own air: the flown air's state, its pins' drift, is never touched; its gusts are the
//     ones a launch's fresh flown air meets, the craft feeling them as it will: lift.js feel); groundY(x, z)
//     the ground or the lake (m above the lake); crownsAt(x, z) the crowns' top there (m above the lake; the ground where none)
//   fly(polar, at, seconds, circling?, precise?) → [{ t, x, y, z, over, wood, dCore }] every RIDGE.everyS: the flight model (sim/glider/flight.js)
//     with nothing held (the edge roll still turns the wing), or circling: the scripted pilot (circleRoll) round the launch column;
//     over: the feet over the surface (the canopy: canopyOf; the ground or the lake), wood: the canopy under the wing, dCore: m from the launch
//     column at the wing's height (Infinity with no launch pin near)
//   circleRoll(craft, centre, st, P = PILOT) → the roll command of a pilot who circles where the eagle circles: toward the column's
//     centre (x, z) at the wing's height, then round it P.radiusM out (wider for a craft too fast for that circle at the base bank), the heading steered to the orbit's tangent turned in or out by
//     the radius error, which sets the bank (the base bank plus the error, within ±32°); st { orbit } carries the join
//   climbOf(path) → m the circling pilot gained (the last sample's height over the first's)
//   ridgeOf(path) → { ok, lowS, minM, metS, trackM }   the rule on a 20 s path: over minM or more everywhere, maxM or less over the
//     crowns for lowS, the thermal's edge (dCore ≤ edgeM) first met inside metS, and trackM or more over the ground (a wing hanging
//     into the wind sees no crowns pass)
//   clearOf(path) → the least height over the surface along a path (the hands-off rule: RIDGE.clearM or more for handsS)
//   ridgeTrack({ core, heading, side, V, sink, footM, wind, surface, wood }) → { p, lowS } | null   the start on a heading whose
//     straight glide (in the air mass, carried by the wind) passes the core circleM to the turning side and meets its edge at metS's
//     middle, raised until the glide clears the surface by minM + padM; lowS: the predicted seconds over crowns (wood(x, z)) within
//     maxM − padM; null under RIDGE.lowS, or where the ground track would cover under RIDGE.trackM. passM: how far off the core the glide passes (RIDGE.passes; negative: the other side);
//     metAt: when it meets the edge (s)
//   canopyOf(crownsAt, r = RIDGE.nearM) → (x, z) → the canopy a wing flies over: the highest of the crowns' top at the point and r m to
//     each side (crowns stand apart; the gaps of a stand are under its canopy, not open ground). The look-ahead's height over the
//     trees, its wood and its clearance read it, so they never see a gap where a crown stands a few metres off the sampled point
import { createCraft, stepFrame } from './flight.js';

export const RIDGE = Object.freeze({
  lookS: 20, minM: 60, maxM: 100, lowS: 8, edgeM: 90, metS: Object.freeze([4, 6]), handsS: 120, clearM: 15, trackM: 160,
  everyS: 0.25, nearM: 10, padM: 6, circleM: 32, tries: 16, refine: 2, weak: 3, climbM: 60,   // climbM: what the circling pilot gains in handsS from the start
  passes: Object.freeze([32, 60, -32]), metAts: Object.freeze([4.5, 5.5]),   // the glides tried on each heading: off the core (m), the edge's time (s)
});
const DT = 1 / 60, R = RIDGE;

export function canopyOf(crownsAt, r = R.nearM) {
  return (x, z) => Math.max(crownsAt(x, z), crownsAt(x + r, z), crownsAt(x - r, z), crownsAt(x, z + r), crownsAt(x, z - r));
}

export const PILOT = Object.freeze({ radiusM: 30, joinM: 60, baseDeg: 30, kBank: 0.6, kRadiusM: 40, maxDeg: 32 });
const DEG = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function circleRoll(craft, centre, st, P = PILOT) {
  const dx = craft.p.x - centre.x, dz = craft.p.z - centre.z, r = Math.hypot(dx, dz);
  // the circle a craft can fly at the base bank (a fast sailplane's is wider than radiusM), and its join twice as far out
  const vh = craft.v ? Math.hypot(craft.v.x, craft.v.z) : 0, R0 = Math.max(P.radiusM, (vh * vh) / (9.81 * Math.tan(P.baseDeg * DEG)));
  if (!st.orbit && r < Math.max(P.joinM, 2 * R0)) st.orbit = true;
  const fromC = Math.atan2(dx, -dz);   // the bearing from the centre to the wing
  const want = st.orbit ? fromC + Math.PI / 2 + Math.atan((r - R0) / P.kRadiusM) : fromC + Math.PI;
  const target = Math.max(-P.maxDeg * DEG, Math.min(P.maxDeg * DEG, (st.orbit ? P.baseDeg * DEG : 0) + P.kBank * wrap(want - craft.heading)));
  return Math.max(-1, Math.min(1, (target - craft.bank) / 0.1));
}
export const climbOf = (path) => (path.length ? path[path.length - 1].y - path[0].y : 0);

export function createHandsOff({ makeAir, groundY, crownsAt }) {
  const canopy = canopyOf(crownsAt);
  const rec = { wx: 0, wy: 0, wz: 0, dw: 0, dq: 0, gw: 0, gx: 0, gz: 0 }, ctl = { pitch: 0, roll: 0, flare: 0 }, cues = [], col = { x: 0, z: 0, ok: false };
  return function fly(polar, at, seconds, circling = false, precise = false) {
    let t = 0, lowest = Infinity;
    const air = makeAir(() => t), st = { orbit: false };
    air.frame(at.p, polar); air.feel(at.p, at.heading, 0, polar, rec);
    const c = createCraft(polar, { ...at, w: { x: rec.wx, y: rec.wy, z: rec.wz }, gw: rec.gw });
    const out = [], every = Math.round(R.everyS / DT);
    col.ok = false; ctl.roll = 0;
    for (let i = 0; i <= seconds / DT; i++) {
      if (precise || i % every === 0) air.frame(c.p, polar);
      // For borderline routes keep the lowest clearance between records.
      if (precise) lowest = Math.min(lowest, c.p.y - polar.footM - crownsAt(c.p.x, c.p.z));
      if (i % every === 0) {
        const g = groundY(c.p.x, c.p.z), top = canopy(c.p.x, c.p.z), n = air.cues(c.p, cues, 6);
        let d = Infinity;
        for (let k = 0; k < n; k++) if (cues[k].launch) { const q = cues[k]; col.x = q.x + q.leanX * (c.p.y - q.y0); col.z = q.z + q.leanZ * (c.p.y - q.y0); col.ok = true; d = Math.hypot(col.x - c.p.x, col.z - c.p.z); }
        out.push({ t, x: c.p.x, y: c.p.y, z: c.p.z, over: Math.min(lowest, c.p.y - polar.footM - Math.max(g, top)), wood: top > g, dCore: d });
        lowest = Infinity;
        if (c.ground) break;
      }
      if (circling && col.ok) ctl.roll = circleRoll(c, col, st);
      air.feel(c.p, c.heading, c.bank, polar, rec);
      stepFrame(c, ctl, rec, groundY, DT);
      t += DT;
    }
    return out;
  };
}

export function ridgeOf(path) {
  let minM = Infinity, low = 0, metS = null, trackM = 0;
  for (let i = 0; i < path.length; i++) {
    const s = path[i];
    if (s.t > R.lookS + 1e-9) break;
    if (i) trackM += Math.hypot(s.x - path[i - 1].x, s.z - path[i - 1].z);
    minM = Math.min(minM, s.over);
    if (s.wood && s.over <= R.maxM) low += R.everyS;
    if (metS == null && s.dCore <= R.edgeM) metS = s.t;
  }
  const ok = minM >= R.minM && low >= R.lowS && metS != null && metS >= R.metS[0] && metS <= R.metS[1] && trackM >= R.trackM;
  return { ok, lowS: low, minM, metS, trackM };
}

export const clearOf = (path) => path.reduce((m, s) => Math.min(m, s.over), Infinity);

export function ridgeTrack({ core, heading, side, V, sink, footM = 0, wind = { vx: 0, vz: 0 }, surface, wood, passM = R.circleM, metAt = (R.metS[0] + R.metS[1]) / 2 }) {
  const fx = Math.sin(heading), fz = -Math.cos(heading), rx = Math.cos(heading), rz = Math.sin(heading);
  if (Math.hypot(fx * V + wind.vx, fz * V + wind.vz) * R.lookS < R.trackM) return null;   // into the wind: the ground hardly passes
  const along = Math.sqrt(R.edgeM * R.edgeM - passM * passM) + V * metAt;
  // the start in the air mass: the core passM to the turning side (side 1: on her right), along m before the abeam point
  const ax = core.x - side * rx * passM - fx * along, az = core.z - side * rz * passM - fz * along;
  const n = Math.round(R.lookS / R.everyS) + 1, gx = new Float64Array(n), gz = new Float64Array(n), hs = new Float64Array(n);
  let need = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = i * R.everyS;
    gx[i] = ax + (fx * V + wind.vx) * t; gz[i] = az + (fz * V + wind.vz) * t;
    hs[i] = surface(gx[i], gz[i]);
    need = Math.max(need, hs[i] + R.minM + R.padM + sink * t);
  }
  let low = 0;
  for (let i = 0; i < n; i++) if (wood(gx[i], gz[i]) && need - sink * i * R.everyS - hs[i] <= R.maxM - R.padM) low += R.everyS;
  return low >= R.lowS ? { p: { x: ax, y: need + footM, z: az }, lowS: low } : null;
}
