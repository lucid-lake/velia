// The glider's flight: a point mass flying a commanded CL and a commanded roll rate through real lift, drag and gravity.
// Pure (no DOM, no clock, no randomness): numbers in, numbers out; tick() and stepFrame() allocate nothing.
//   const c = createCraft('hang', { p: { x, y, z }, heading, speedMs, w: { x, y, z }, gw? });   a steady glide at that speed (gw: the gust's
//                                              vertical air there, so the first tick feels no change)
//   stepFrame(c, ctl, air, groundY, 1 / 60)    one 1/60 s tick (2 × 1/120 s under 2 m or over 200 km/h); c.contact.touched and .hit:
//                                              a touchdown in this frame and its speed down (m/s), though the lift may have carried it off again
//   tick(c, ctl, air, groundY, dt)             one tick of dt
//   contactStep(c, groundY)                    the feet and the wingtip against the ground after a move (sim/glider/arcade.js shares it)
//   poseOf(c, out), lerpPose(a, b, alpha, out) the drawn pose { x, y, z, heading, pitch, bank, airspeed, climb, cl, stall, flare, ground }
//   teVario(prevE, c, dt), energy(c), airspeed(c), indicated(c), rho(y), clTarget(polar, pitch), steadyGlide (from polars.js)
//   indicated(c): the airspeed a pitot reads (the true airspeed x sqrt(rho / RHO0)), so the stall is one figure at any height
// ctl: { pitch −1..1 (+1 faster), roll −1..1 (+1 right), flare 0..1 or a boolean, dragCd 0..1 (an added drag coefficient: the feet in the
// water's spray on a skim) }; non-finite reads as 0, outside is clamped.
// air: { wx, wy, wz, dw, dg?, dq?, gw?, gx?, gz? } (m/s; dw = vertical air at the left tip minus the right tip, dg the gusts' share
// of it (rolled at kGust: the wing rolls with the air's own turn, dg over the span), dq the gust's vertical air at the nose minus the
// tail; gw, gx, gz the gust over the wing, inside wy, wx, wz: lift.js feel). groundY(x, z): the ground or water
// height (m above the lake). World frame: x east, y up (m above the lake surface), z south; heading 0 north, clockwise.
// The velocity step keeps energy exactly: gravity and drag do their work, the lift turns the velocity (it does no work),
// and the new speed comes from the energy equation, so ½V² + g·y changes only by drag and the air's own motion.
// The craft flies in the air mass (ground track v + w, less the gust's horizontal air: the eddies carry the thermals with the mean air,
// so a gust changes the airspeed and the heading but never drifts the wing off its column); a change of the air keeps the inertial
// velocity (the thermal's real nudge), spread at most 6 m/s² per axis. A gust also moves the angle of attack: a change of its vertical air tilts the airflow by
// Δw/V while the wing's attitude holds, and its pitch across the craft (dq over lengthM, rad/s) turns the nose; both move the CL,
// which eases back to the demand as the pilot holds the bar (the bump), never past GUST_CL × clMax (a gust never stalls the wing).
// Bad states are impossible by construction: CL in [0, clMax] (clFlare in a flare),
// load factor ≤ nMax, bank within ±70°, lift faded out between 30° and 45° of climb, no sideslip (no spin), and a NaN guard
// that restores the last good tick.
import { POLARS, G, RHO0, cdOf, steadyGlide } from './polars.js';
import { easeK } from '../ease.js';
import { Y0 } from '../../../src/sim/geo.js';
import { smooth, clamp, clamp01 } from '../../../src/sim/core/math.js';

export { steadyGlide };
const DEG = Math.PI / 180;
const BANK_LIMIT = 70 * DEG, SHEAR_ACC = 6, SUB_H = 2, SUB_V = 55.6, GUST_CL = 0.95;
const fin = (v) => (Number.isFinite(v) ? v : 0);

export function rho(y) {
  const h = clamp(y + Y0, -500, 11000);
  return RHO0 * Math.pow(1 - 2.2558e-5 * h, 4.2559);
}

export function clTarget(polar, pitch) {
  const p = clamp(fin(pitch), -1, 1);
  return p >= 0 ? polar.clTrim - p * (polar.clTrim - polar.clFast) : polar.clTrim - p * (polar.clSlow - polar.clTrim);
}

const stallSpeed = (polar, r) => Math.sqrt((2 * polar.massKg * G) / (r * polar.areaM2 * polar.clMax));

// the CL that flies a steady straight glide at speedMs in air of density r (fixed point on cos γ)
function clForSpeed(polar, speedMs, r) {
  let cl = (2 * polar.massKg * G) / (r * polar.areaM2 * speedMs * speedMs);
  for (let i = 0; i < 40; i++) {
    const cd = cdOf(polar, cl), cosG = cl / Math.hypot(cl, cd);
    cl = (2 * polar.massKg * G * cosG) / (r * polar.areaM2 * speedMs * speedMs);
  }
  return cl;
}

const vec = (o) => ({ x: o.x, y: o.y, z: o.z });
const finite3 = (o) => o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
const KEYS = ['bank', 'held', 'rollRate', 'cl', 'clEff', 'flare', 'stall', 'latched', 'broke', 'brkT', 'brkSide', 'vPrev', 'ground', 'heading', 't', 'gw'];

export function createCraft(polarOrId, at) {
  const polar = typeof polarOrId === 'string' ? POLARS[polarOrId] : polarOrId;
  if (!polar) throw new Error(`no polar ${polarOrId}`);
  if (!at || !finite3(at.p) || !finite3(at.w) || !Number.isFinite(at.heading) || !(at.speedMs > 0)) throw new Error('createCraft needs a finite p, w, heading and speedMs');
  const r = rho(at.p.y), V = at.speedMs, cl = clForSpeed(polar, V, r), cd = cdOf(polar, cl);
  const sinG = cd / Math.hypot(cl, cd), cosG = cl / Math.hypot(cl, cd), h = at.heading;
  const c = {
    polar, p: vec(at.p),
    v: { x: V * cosG * Math.sin(h), y: -V * sinG, z: -V * cosG * Math.cos(h) },
    bank: 0, held: null, rollRate: 0, cl, clEff: cl, flare: 0, stall: 0, latched: false, broke: false, brkT: Infinity, brkSide: 1,
    w: vec(at.w), gw: fin(at.gw), vPrev: V, ground: false, heading: h, t: 0,
    contact: { hFeet: Infinity, vDown: 0, groundSpeed: 0, tip: false, hit: 0, touched: false },
    guards: { nan: 0, floor: 0 },
    good: null,
  };
  c.good = { p: vec(c.p), v: vec(c.v), w: vec(c.w) };
  saveGood(c);
  return c;
}

// the NaN guard's last good state taken from the craft as it stands (createCraft, each finite tick, and a retry's restore, so a
// non-finite tick after a retry falls back to the restored place, not to the crash)
export function saveGood(c) {
  const g = c.good;
  g.p.x = c.p.x; g.p.y = c.p.y; g.p.z = c.p.z; g.v.x = c.v.x; g.v.y = c.v.y; g.v.z = c.v.z; g.w.x = c.w.x; g.w.y = c.w.y; g.w.z = c.w.z;
  for (const k of KEYS) g[k] = c[k];
}
function restoreGood(c) {
  const g = c.good;
  c.p.x = g.p.x; c.p.y = g.p.y; c.p.z = g.p.z; c.v.x = g.v.x; c.v.y = g.v.y; c.v.z = g.v.z; c.w.x = g.w.x; c.w.y = g.w.y; c.w.z = g.w.z;
  for (const k of KEYS) c[k] = g[k];
}
function isFiniteCraft(c) {
  return finite3(c.p) && finite3(c.v) && finite3(c.w) && Number.isFinite(c.gw) && Number.isFinite(c.bank) && Number.isFinite(c.rollRate) &&
    Number.isFinite(c.cl) && Number.isFinite(c.clEff) && Number.isFinite(c.flare) && Number.isFinite(c.stall) && Number.isFinite(c.vPrev);
}

// scratch for one tick (module-level: no allocation per tick)
const T = { x: 0, y: 0, z: 0 }, S = { x: 0, y: 0, z: 0 }, U = { x: 0, y: 0, z: 0 };

// the lift direction for velocity direction T and bank φ: u = (s × t)·cos φ + s·sin φ, s the right-hand horizontal
function liftDir(c, bank) {
  if (Math.abs(T.y) > 0.97) { S.x = Math.cos(c.heading); S.y = 0; S.z = Math.sin(c.heading); }
  else { const l = Math.hypot(T.z, T.x); S.x = -T.z / l; S.y = 0; S.z = T.x / l; }
  const u0x = S.y * T.z - S.z * T.y, u0y = S.z * T.x - S.x * T.z, u0z = S.x * T.y - S.y * T.x;
  const cb = Math.cos(bank), sb = Math.sin(bank);
  U.x = u0x * cb + S.x * sb; U.y = u0y * cb + S.y * sb; U.z = u0z * cb + S.z * sb;
}

function setDir(c) {
  const V = Math.hypot(c.v.x, c.v.y, c.v.z);
  if (V > 1e-9) { T.x = c.v.x / V; T.y = c.v.y / V; T.z = c.v.z / V; }
  else { T.x = Math.sin(c.heading); T.y = 0; T.z = -Math.cos(c.heading); }
  if (Math.abs(T.y) <= 0.97) c.heading = Math.atan2(T.x, -T.z);
  return V;
}

// ground effect on the induced drag (McCormick's form): hw is the wing's height above the ground
const groundEffect = (hw, span) => { const x = (16 * Math.max(hw, 0.01)) / span; return (x * x) / (1 + x * x); };

export function tick(c, ctl, air, groundY, dt) {
  const P = c.polar, m = P.massKg, St = P.stall;
  // 1. inputs
  const pitch = clamp(fin(ctl?.pitch), -1, 1), roll = clamp(fin(ctl?.roll), -1, 1);
  const fl = ctl?.flare === true ? 1 : clamp01(fin(ctl?.flare));
  c.flare += (fl - c.flare) * easeK(1 / P.tauFlare, dt);
  let V = setDir(c);
  const dVdt = (V - c.vPrev) / dt;
  c.vPrev = V;
  // 2. the CL demand
  if (c.latched && pitch > St.ease) c.latched = false;
  let target = clTarget(P, pitch);
  target += (P.clFlare - target) * c.flare;
  if (c.latched) target = Math.min(target, St.latch * P.clMax);
  target = Math.max(0, target + (P.kV * dVdt) / G);
  c.cl += (target - c.cl) * easeK(1 / (c.flare > 0.3 ? P.tauClFlare : P.tauCl), dt);
  // 3. the stall: builds while the demand is past clMax (not in a flare), one break per pull. The break (St.brk) drops the nose and
  // the low wing: the lift falls by up to brk.drop over brk.s, then comes back under the latch, so the wing dives, gathers speed and
  // flies again, having lost about 10–14 m (none of it below 3 m: there S is the flare)
  if (c.cl > P.clMax && c.flare <= 0.3) c.stall += (1 - c.stall) * easeK(1 / St.tauIn, dt);
  else c.stall -= c.stall * easeK(1 / St.tauOut, dt);
  if (pitch > St.ease) c.broke = false;
  if (c.stall > 0.5 && !c.broke) { c.broke = true; c.brkT = 0; c.brkSide = c.bank < 0 ? -1 : 1; }
  if (c.stall > 0.5 && pitch <= St.ease) c.latched = true;
  const brkOn = c.brkT < St.brk.s, brkK = brkOn ? Math.sin((Math.PI * c.brkT) / St.brk.s) : 0;
  // 4. the roll: a rate command toward the bank cap; let go above 10° holds that bank (the pilot holds the bar against a
  // thermal's push on one tip), below 8° rolls level
  const bankMax = P.bankMaxRad;
  let pCmd;
  if (roll !== 0) {
    c.held = null;
    const lim = Math.abs(roll) * P.roll.rateMax * (1 - 0.5 * c.stall);
    pCmd = clamp(P.roll.k * (Math.sign(roll) * bankMax - c.bank), -lim, lim);
  } else {
    if (c.held == null && Math.abs(c.bank) > 10 * DEG && !(c.brkT < St.brk.flyS)) c.held = c.bank;
    pCmd = c.held != null ? clamp(P.roll.kHold * (c.held - c.bank), -P.roll.rateMax, P.roll.rateMax) : brkOn ? 0 : -P.roll.k * c.bank * (1 - smooth(8 * DEG, 10 * DEG, Math.abs(c.bank)));
  }
  c.rollRate += (pCmd - c.rollRate) * easeK(1 / P.roll.tau, dt);
  const pEdge = clamp((P.kEdge * fin(air?.dw) + P.kGust * fin(air?.dg)) / P.spanM, -P.edgeMaxRad, P.edgeMaxRad);
  const pBrk = brkOn ? c.brkSide * St.brk.rollRad * (Math.PI / (2 * St.brk.s)) * brkK : 0;   // the low wing drops brk.rollRad over the break
  c.bank = clamp(c.bank + (c.rollRate + pEdge + pBrk) * dt, -BANK_LIMIT, BANK_LIMIT);
  // 5. the shear step: the inertial velocity holds when the air changes (capped at 6 m/s² per axis)
  const cap = SHEAR_ACC * dt;
  const dwx = clamp(air.wx - c.w.x, -cap, cap), dwy = clamp(air.wy - c.w.y, -cap, cap), dwz = clamp(air.wz - c.w.z, -cap, cap);
  c.v.x -= dwx; c.v.y -= dwy; c.v.z -= dwz; c.w.x += dwx; c.w.y += dwy; c.w.z += dwz;
  V = setDir(c);
  // the gust's angle of attack (the same 6 m/s² spread): the bump, eased back by the CL's own lag
  const dg = clamp(fin(air?.gw) - c.gw, -cap, cap);
  c.gw += dg;
  const dCl = P.liftSlope * (dg / Math.max(V, 1) + (fin(air?.dq) / P.lengthM) * dt);
  c.cl = dCl > 0 ? Math.min(c.cl + dCl, Math.max(c.cl, GUST_CL * P.clMax)) : Math.max(0, c.cl + dCl);
  // forces
  const r = rho(c.p.y), q = 0.5 * r * V * V, gY0 = groundY(c.p.x, c.p.z), hx = fin(air?.gx), hz = fin(air?.gz);
  liftDir(c, c.bank);
  const gamma = Math.asin(clamp(T.y, -1, 1));
  let clEff = Math.min(c.cl, P.clMax + (P.clFlare - P.clMax) * c.flare) * (1 - St.drop * c.stall);
  if (brkOn) clEff *= 1 - St.brk.drop * brkK;
  if (q > 0) clEff = Math.min(clEff, (P.nMax * m * G) / (q * P.areaM2));
  clEff = Math.max(0, clEff) * (1 - smooth(30 * DEG, 45 * DEG, gamma));
  c.clEff = clEff;
  const ge = groundEffect(c.p.y - gY0 + P.wingUpM, P.spanM);
  const vne = V > P.vneMs ? 0.02 * ((V / P.vneMs) ** 2 - 1) : 0;
  const CD = P.cd[0] + P.cd[1] * clEff + P.cd[2] * clEff * clEff * ge + St.dCd * c.stall + P.dCdFlare * c.flare + vne + clamp(fin(ctl?.dragCd), 0, 1);
  const L = q * P.areaM2 * clEff, D = q * P.areaM2 * CD;
  // 6. the ground mode: horizontal only; drag and friction slow it, gravity does no work; lift-off when the lift carries the weight
  if (c.ground && L * U.y < m * G) {
    c.v.x -= (D / m) * T.x * dt; c.v.z -= (D / m) * T.z * dt; c.v.y = 0;
    const N = Math.max(0, m * G - L * U.y), gx = c.v.x + c.w.x, gz = c.v.z + c.w.z, gs = Math.hypot(gx, gz);
    if (gs > 0) { const dv = Math.min(gs, (P.groundMu * N * dt) / m); c.v.x -= (gx / gs) * dv; c.v.z -= (gz / gs) * dv; }
    c.p.x += (c.v.x + c.w.x) * dt; c.p.z += (c.v.z + c.w.z) * dt;
  } else {
    c.ground = false;
    // 7–8. gravity and drag do work; the lift turns the velocity; the speed from the energy equation
    let vx = c.v.x + (-(D / m) * T.x) * dt, vy = c.v.y + (-(D / m) * T.y - G) * dt, vz = c.v.z + (-(D / m) * T.z) * dt;
    const Vn = Math.hypot(vx, vy, vz) || 1e-9;
    vx /= Vn; vy /= Vn; vz /= Vn;
    const ud = U.x * vx + U.y * vy + U.z * vz;
    let px = U.x - ud * vx, py = U.y - ud * vy, pz = U.z - ud * vz;
    const pl = Math.hypot(px, py, pz);
    let dx = vx, dy = vy, dz = vz;
    if (pl > 1e-12 && L > 0) {
      px /= pl; py /= pl; pz /= pl;
      const th = ((L / m) * dt) / Math.max(V, 0.5), ct = Math.cos(th), st = Math.sin(th);
      dx = vx * ct + px * st; dy = vy * ct + py * st; dz = vz * ct + pz * st;
    }
    const gd = G * dy * dt;
    let V2 = -gd + Math.sqrt(Math.max(0, gd * gd + V * V - 2 * (D / m) * V * dt));
    const floor = 0.3 * stallSpeed(P, r);
    if (V2 < floor) { V2 = floor; c.guards.floor++; }
    c.v.x = V2 * dx; c.v.y = V2 * dy; c.v.z = V2 * dz;
    // 9. position: the new velocity, carried by the air
    c.p.x += (c.v.x + c.w.x - hx) * dt; c.p.y += (c.v.y + c.w.y) * dt; c.p.z += (c.v.z + c.w.z - hz) * dt;
  }
  // 10. the ground: feet, tip, contact facts
  contactStep(c, groundY);
  // 11. guards
  if (!isFiniteCraft(c)) { restoreGood(c); c.guards.nan++; }
  else saveGood(c);
  if (c.brkT !== Infinity) c.brkT += dt;
  c.t += dt;
  return c;
}

export function contactStep(c, groundY) {
  const P = c.polar, k = c.contact, gY = groundY(c.p.x, c.p.z);
  k.hFeet = c.p.y - P.footM - gY;
  k.vDown = 0;
  if (!c.ground && k.hFeet <= 0 && Number.isFinite(gY)) {
    k.vDown = Math.max(0, -(c.v.y + c.w.y)); k.hit = Math.max(k.hit, k.vDown); k.touched = true;
    c.p.y = gY + P.footM; c.v.y = 0; c.ground = true; k.hFeet = 0;
  } else if (c.ground && Number.isFinite(gY)) { c.p.y = gY + P.footM; k.hFeet = 0; }
  k.groundSpeed = Math.hypot(c.v.x + c.w.x, c.v.z + c.w.z);
  k.tip = false;
  const half = P.spanM / 2;
  if (c.p.y - gY < half + P.wingUpM) {
    const sgn = c.bank >= 0 ? 1 : -1, ca = Math.cos(c.bank) * half * sgn;
    const tx = c.p.x + Math.cos(c.heading) * ca, tz = c.p.z + Math.sin(c.heading) * ca;
    k.tip = c.p.y + P.wingUpM - half * Math.sin(Math.abs(c.bank)) - groundY(tx, tz) <= 0;
  }
}

export function stepFrame(c, ctl, air, groundY, dt) {
  const V = Math.hypot(c.v.x, c.v.y, c.v.z);
  c.contact.hit = 0; c.contact.touched = false;   // this frame's touchdowns (a touch in its first half tick that lifts off in the second still counts)
  if (c.contact.hFeet < SUB_H || V > SUB_V) { tick(c, ctl, air, groundY, dt / 2); tick(c, ctl, air, groundY, dt / 2); }
  else tick(c, ctl, air, groundY, dt);
  return c;
}

export const airspeed = (c) => Math.hypot(c.v.x, c.v.y, c.v.z);
export const indicated = (c) => airspeed(c) * Math.sqrt(rho(c.p.y) / RHO0);
export const energy = (c) => { const V = airspeed(c); return 0.5 * V * V + G * c.p.y; };
export const teVario = (prevE, c, dt) => (energy(c) - prevE) / (G * dt);

export function poseOf(c, out) {
  const V = airspeed(c);
  out.x = c.p.x; out.y = c.p.y; out.z = c.p.z;
  out.heading = c.heading;
  out.pitch = (V > 1e-9 ? Math.asin(clamp(c.v.y / V, -1, 1)) : 0) + c.clEff / c.polar.liftSlope;
  out.bank = c.bank; out.airspeed = V; out.climb = c.v.y + c.w.y;
  out.cl = c.clEff; out.stall = c.stall; out.flare = c.flare; out.ground = c.ground;
  return out;
}

const lerp = (a, b, t) => a + (b - a) * t;
export function lerpPose(a, b, alpha, out) {
  const t = clamp01(alpha);
  out.x = lerp(a.x, b.x, t); out.y = lerp(a.y, b.y, t); out.z = lerp(a.z, b.z, t);
  out.heading = a.heading + Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)) * t;
  out.pitch = lerp(a.pitch, b.pitch, t); out.bank = lerp(a.bank, b.bank, t);
  out.airspeed = lerp(a.airspeed, b.airspeed, t); out.climb = lerp(a.climb, b.climb, t);
  out.cl = lerp(a.cl, b.cl, t); out.stall = lerp(a.stall, b.stall, t); out.flare = lerp(a.flare, b.flare, t);
  out.ground = b.ground;
  return out;
}
