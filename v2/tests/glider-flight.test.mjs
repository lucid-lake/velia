// The glider's flight model (v2/sim/glider/flight.js, polars.js): the polar against its sources and an independent
// oracle, the steady glide and turn at the lake's density, the roll feel, the phugoid damper, the soft stall, the guards,
// energy, frame-rate independence, the air's carry and the ground contact. Every case runs through stepFrame at 1/60 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLARS, steadyGlide, quadPolar, checkPolar, speedsOf, RHO0 } from '../sim/glider/polars.js';
import { createCraft, stepFrame, tick, rho, clTarget, airspeed, indicated, energy, teVario, poseOf, lerpPose } from '../sim/glider/flight.js';
import { createStepper, clampFrame } from '../../src/sim/sail/stepper.js';
import { mulberry32 } from '../../src/sim/core/rng.js';

const P = POLARS.hang, DT = 1 / 60, DEG = Math.PI / 180, KMH = 3.6;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0 });
const NO_GROUND = () => -1e9;
const FLAT = () => 0;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const trimV = (y = 0, polar = P) => steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
const craft = (o = {}) => createCraft(o.polar ?? P, { p: { x: 0, y: o.y ?? 0, z: 0 }, heading: o.heading ?? 0, speedMs: o.speedMs ?? trimV(o.y ?? 0, o.polar ?? P), w: o.w ?? { x: 0, y: 0, z: 0 } });
const fly = (c, s, ctl, air = STILL, ground = NO_GROUND) => {
  for (let i = 0, n = Math.round(s / DT); i < n; i++) stepFrame(c, typeof ctl === 'function' ? ctl(c.t) : ctl, air, ground, DT);
  return c;
};
const HANDS = Object.freeze({ pitch: 0, roll: 0 });

test('P1 P3 P6: the polar passes its three XCSoar points, ISA density, the pitch map', () => {
  for (const [kmh, sink] of P.points) {
    let lo = 0.2, hi = 1.4;   // the CL that flies this speed at sea level (speed falls as CL rises)
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (steadyGlide(P, m, RHO0).speedMs > kmh / KMH) lo = m; else hi = m; }
    near(steadyGlide(P, lo, RHO0).sinkMs, sink, sink * 0.005, `sink at ${kmh} km/h`);
  }
  near(rho(0), 1.0169, 0.0005, 'rho(0)'); near(rho(1000), 0.9187, 0.0005, 'rho(1000)');
  const want = [1.512, 1.256, 1.0, 0.665, 0.33];
  [-1, -0.5, 0, 0.5, 1].forEach((p, i) => near(clTarget(P, p), want[i], 1e-9, `clTarget(${p})`));
});

test('P4 P5 P7: minimum sink and best glide (sea level) against the closed-form quadratic oracle', () => {
  let ms = { s: Infinity }, bg = { g: 0 };
  for (let cl = 0.33; cl <= 1.4; cl += 0.0005) {
    const g = steadyGlide(P, cl, RHO0);
    if (g.sinkMs < ms.s) ms = { s: g.sinkMs, cl, v: g.speedMs };
    if (g.glide > bg.g) bg = { g: g.glide, v: g.speedMs };
  }
  near(ms.s, 0.882, 0.003, 'min sink'); near(ms.cl, 1.006, 0.01, 'min-sink CL'); near(ms.v * KMH, 39.2, 0.3, 'min-sink speed');
  assert.ok(ms.cl < P.clMax);
  near(bg.g, 13.29, 0.05, 'best glide'); near(bg.v * KMH, 45.5, 0.3, 'best-glide speed');
  const { a, b, c } = quadPolar(P.points);
  near(ms.s, c - (b * b) / (4 * a), 0.003 * ms.s, 'min sink vs the quadratic');
  near(bg.g, 1 / (2 * Math.sqrt(a * c) + b), 0.006 * bg.g, 'best glide vs the quadratic');   // 13.29 against 13.36: 0.54 %
  for (let kmh = 34; kmh <= 68; kmh += 1) {
    let lo = 0.2, hi = 1.6;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (steadyGlide(P, m, RHO0).speedMs > kmh / KMH) lo = m; else hi = m; }
    const V = kmh / KMH, oracle = a * V * V + b * V + c;
    near(steadyGlide(P, lo, RHO0).sinkMs, oracle, 0.015 * oracle, `sink at ${kmh} km/h vs the quadratic`);
  }
});

test('P8 and the load-time check: mass scales speed and sink by √(m ratio); a bad polar throws', () => {
  for (const cl of [0.5, 1.0, 1.3]) {
    const a = steadyGlide(P, cl, RHO0, 100), b = steadyGlide(P, cl, RHO0, 120);
    near(b.speedMs / a.speedMs, Math.sqrt(1.2), 1e-9, 'speed ratio'); near(b.sinkMs / a.sinkMs, Math.sqrt(1.2), 1e-9, 'sink ratio');
  }
  assert.throws(() => checkPolar({ ...P, id: 'bad', cd: [0.0380, 0, 0.0404] }), /bad: minimum sink/);
  assert.throws(() => checkPolar({ ...P, id: 'neg', cd: [-0.01, 0, 0.05] }), /neg: CD not positive/);
  assert.throws(() => checkPolar({ ...P, id: 'pts', points: [[37, 0.89], [48.3, 1.5], [76.5, 1.6]] }), /pts: the source points/);
});

test('D1 D2: hands off, the wing settles at its trim glide at the lake and at 1,000 m', () => {
  for (const [y, kmh, sink] of [[0, 43.0, 0.965], [1000, 45.2, 1.014]]) {
    const c = fly(craft({ y }), 60, HANDS);
    const y0 = c.p.y, z0 = c.p.z, yRef = c.p.y;
    fly(c, 10, HANDS);
    near(airspeed(c) * KMH, kmh, 0.3, `speed at ${y}`);
    near((y0 - c.p.y) / 10, sink, 0.01, `sink at ${y}`);
    const g = steadyGlide(P, P.clTrim, rho(yRef - 5));
    near((z0 - c.p.z) / (y0 - c.p.y), g.glide, g.glide * 0.01, `glide at ${y}`);
  }
});

// the speed's swings after a 20 % fast start: their period and the share left by the 4th
function phugoid(polar) {
  const c = craft({ polar, speedMs: trimV(0, polar) * 1.2 }), vt = trimV(0, polar), sp = [];
  fly(c, 30, (t) => (sp.push(airspeed(c)), HANDS));
  const peaks = [];   // the speed's maxima past the start: one per cycle
  for (let i = 1; i < sp.length - 1; i++) if (sp[i] > sp[i - 1] && sp[i] >= sp[i + 1]) peaks.push({ i, a: sp[i] - vt });
  let inside = 0;
  for (let i = 0; i < sp.length; i++) if (Math.abs(sp[i] - vt) > 0.05 * vt) inside = (i + 1) * DT;
  return { period: (peaks[1].i - peaks[0].i) * DT, ratio: peaks[3].a / peaks[0].a, inside };
}

test('D3 D4: the phugoid has its 5.5 s period and the damper does the settling', () => {
  const d = phugoid(P);
  near(d.period, 5.5, 0.2, 'period');
  assert.ok(d.ratio <= 0.10, `4th swing ${d.ratio}`);
  assert.ok(d.inside <= 8.5, `inside 5 % by ${d.inside}`);
  const u = phugoid({ ...P, kV: 0 });
  assert.ok(u.ratio >= 0.15, `undamped 4th swing ${u.ratio}`);
});

function circle(c, s) {
  const xs = [], zs = [], y0 = c.p.y, h0 = c.heading;
  let turned = 0, prev = c.heading;
  fly(c, s, (t) => { xs.push(c.p.x); zs.push(c.p.z); turned += Math.atan2(Math.sin(c.heading - prev), Math.cos(c.heading - prev)); prev = c.heading; return { pitch: 0, roll: 1 }; });
  const cx = xs.reduce((a, b) => a + b) / xs.length, cz = zs.reduce((a, b) => a + b) / zs.length;
  const R = xs.reduce((a, x, i) => a + Math.hypot(x - cx, zs[i] - cz), 0) / xs.length;
  return { R, sink: (y0 - c.p.y) / s, rate: turned / s, h0 };
}

test('D5 D6: a 30° level turn flies its real radius, sink and circle; the 32° cap stays under 27°/s', () => {
  const P30 = { ...P, bankMaxRad: 30 * DEG };
  const c = fly(craft({ polar: P30, y: 90 }), 60, { pitch: 0, roll: 1 });   // the measured circles straddle the lake's height
  const m = circle(c, 2 * 14.4);
  const Vh = Math.hypot(c.v.x, c.v.z), pred = (Vh * Vh) / (9.81 * Math.tan(c.bank));
  near(m.R, pred, pred * 0.02, 'radius vs V²/(g tan φ)');
  near(m.R, 29.6, 29.6 * 0.03, 'radius');
  near(m.sink, 1.21, 0.03, 'sink');
  near((2 * Math.PI) / m.rate, 14.4, 0.3, 'one circle (s)');
  const cap = circle(fly(craft({ y: 90 }), 60, { pitch: 0, roll: 1 }), 20);
  assert.ok(cap.rate / DEG <= 27, `turn rate ${cap.rate / DEG}°/s`);
});

test('D7 D8: the roll reaches 90 % of 32° in 2.48 s; let go holds above 10° and levels below 8°', () => {
  let t90 = null, peak = 0;
  const c = craft();
  fly(c, 10, (t) => { const b = c.bank / DEG; peak = Math.max(peak, b); if (t90 == null && b >= 0.9 * 32) t90 = t; return { pitch: 0, roll: 1 }; });
  near(t90, 2.48, 0.1, 't90'); assert.ok(peak <= 32 * 1.05, `overshoot ${peak}`);
  const hold = craft(); hold.bank = 25 * DEG; fly(hold, 30, HANDS);
  near(hold.bank / DEG, 25, 0.5, 'held bank after 30 s');
  const lvl = craft(); lvl.bank = 8 * DEG; let t2 = null;
  fly(lvl, 5, (t) => { if (t2 == null && Math.abs(lvl.bank / DEG) < 2) t2 = t; return HANDS; });
  near(t2, 1.83, 0.15, 'from 8° to within 2°');
  const tap = craft();
  fly(tap, 0.5, { pitch: 0, roll: 1 }); fly(tap, 4.5, HANDS);
  assert.ok(Math.abs(tap.bank / DEG) < 0.5, `a 0.5 s press levels again: ${tap.bank / DEG}`);
});

test('D8b: let go at 20° beside a thermal core the turn holds: the bar is held against the core\'s push on the inner tip', () => {
  const c = craft({ y: 500 }); c.bank = 20 * DEG;
  fly(c, 20, HANDS, { wx: 0, wy: 0, wz: 0, dw: -2.5 });   // the right (inner) tip in stronger lift: the edge roll's full 6°/s to roll out
  near(c.bank / DEG, 20, 2.5, 'the bank 20 s later');
});

test('D9: a steady start in a 6 m/s wind; a missing wind throws', () => {
  const c = craft({ y: 500, w: { x: 6, y: 0, z: 0 } }), v0 = airspeed(c);
  let dv = 0, db = 0;
  const air = { wx: 6, wy: 0, wz: 0, dw: 0 };
  fly(c, 2, () => { dv = Math.max(dv, Math.abs(airspeed(c) - v0)); db = Math.max(db, Math.abs(c.bank)); return HANDS; }, air);
  assert.ok(dv < 0.01, `airspeed moved ${dv}`); assert.ok(db / DEG < 0.01, `bank moved ${db}`);
  assert.throws(() => createCraft('hang', { p: { x: 0, y: 0, z: 0 }, heading: 0, speedMs: 12 }), /finite p, w/);
});

test('S1 S2: one break near Vs on a ramped S, no second break while S stays held (the latch holds the CL under the stall)', () => {
  const c = craft({ y: 500 });
  let brk = null;
  fly(c, 10, (t) => { if (brk == null && c.stall > 0.5) brk = airspeed(c); return { pitch: -Math.min(1, t / 10), roll: 0 }; });
  assert.ok(brk != null, 'the wing broke');
  const vs = Math.sqrt((2 * P.massKg * 9.81) / (rho(c.p.y) * P.areaM2 * P.clMax));
  near(brk, vs, vs * 0.03, 'airspeed at the break');
  const held = structuredClone(c); held.polar = P;
  let maxStall = 1;
  fly(held, 3, { pitch: -1, roll: 0 }); maxStall = 0;
  fly(held, 7, () => { maxStall = Math.max(maxStall, held.stall); return { pitch: -1, roll: 0 }; });
  assert.ok(maxStall <= 0.05, `second break ${maxStall}`); near(held.cl, 1.33, 0.03, 'held CL');
});

// S3: the break with S still held (the latch keeps the CL under the stall): the nose falls about 20°, the low wing about 15°, and the
// wing flies again (the stall gone, the path back within 2° of the steady glide at its CL), having lost 10–14 m; the sailplane, heavier
// and faster, dives longer (20–32 m, 5 s)
function breakAt(polar, y0 = 200) {
  const c = craft({ polar, y: y0 }), pose = {};
  let t0 = null, y = 0, minPitch = 0, bank0 = 0, bankD = 0, back = null;
  fly(c, 20, (t) => {
    if (t0 == null && c.brkT < 1) { t0 = t; y = c.p.y; bank0 = c.bank; }
    if (t0 != null && back == null) {
      poseOf(c, pose); minPitch = Math.min(minPitch, pose.pitch); bankD = Math.max(bankD, Math.abs(c.bank - bank0));
      const g = Math.asin(c.v.y / airspeed(c)), sg = steadyGlide(polar, Math.max(0.2, c.cl), rho(c.p.y));
      if (t - t0 > 1 && c.stall < 0.1 && g >= -Math.atan2(sg.sinkMs, sg.speedMs) - 2 * DEG) back = { s: t - t0, lost: y - c.p.y };
    }
    return { pitch: -Math.min(1, t / 10), roll: 0 };
  });
  return { minPitch: minPitch / DEG, bankD: bankD / DEG, back, t0 };
}
test('S3: the break drops the nose about 20° and the low wing about 15°; it flies again by 3 s, 10–14 m lower (each craft)', () => {
  for (const [polar, lost, s] of [[P, [10, 14], 3.0], [POLARS.para, [10, 14], 3.0], [POLARS.sailplane, [20, 32], 5.0]]) {
    const b = breakAt(polar);
    assert.ok(b.t0 != null && b.back, `${polar.id}: broke and flew again`);
    assert.ok(b.minPitch <= -16 && b.minPitch >= -30, `${polar.id}: nose ${b.minPitch.toFixed(1)}°`);
    assert.ok(b.bankD >= 11 && b.bankD <= 18, `${polar.id}: the low wing ${b.bankD.toFixed(1)}°`);
    assert.ok(b.back.s <= s, `${polar.id}: flying again after ${b.back.s.toFixed(2)} s`);
    assert.ok(b.back.lost >= lost[0] && b.back.lost <= lost[1], `${polar.id}: ${b.back.lost.toFixed(1)} m lost`);
  }
});

test('S4: one break per pull: a second pull past the stall breaks again only after S was let go', () => {
  const c = craft({ y: 500 });
  let breaks = 0, last = Infinity;
  fly(c, 30, (t) => { if (c.brkT < last) breaks++; last = c.brkT; return { pitch: t < 15 ? -Math.min(1, t / 8) : t < 18 ? 0 : -1, roll: 0 }; });
  assert.equal(breaks, 2, `${breaks} breaks over two pulls`);
});

test('G1 G2: the load factor stays ≤ 2.0; a pump at the phugoid never loops and never floors', () => {
  const c = craft({ y: 800 });
  let nMax = 0;
  fly(c, 25, (t) => { nMax = Math.max(nMax, loadFactor(c)); return { pitch: t < 20 ? 1 : -1, roll: 0 }; });
  assert.ok(nMax <= 2.01, `n ${nMax}`);
  for (const polar of [P, { ...P, cd: [0, 0, 0], stall: { ...P.stall, dCd: 0 }, dCdFlare: 0 }]) {
    const p = craft({ polar, y: 800 });
    let gMax = -1, vMin = Infinity;
    fly(p, 60, (t) => { gMax = Math.max(gMax, Math.asin(p.v.y / airspeed(p))); vMin = Math.min(vMin, airspeed(p)); return { pitch: 0.3 * Math.sin((2 * Math.PI * t) / 5.5), roll: 0 }; });
    assert.ok(gMax / DEG <= 41, `climb angle ${gMax / DEG}`); assert.ok(vMin * KMH >= 20, `speed ${vMin * KMH}`); assert.equal(p.guards.floor, 0);
  }
});
const loadFactor = (c) => { const V = airspeed(c); return (0.5 * rho(c.p.y) * V * V * P.areaM2 * c.clEff) / (P.massKg * 9.81); };

test('G3 G4 G5: straight down, a 10,000-tick fuzz and a NaN air sample stay finite and bounded', () => {
  const d = craft(); d.v.x = 0; d.v.y = -12; d.v.z = 0;
  fly(d, 1, HANDS);
  for (const k of ['x', 'y', 'z']) assert.ok(Number.isFinite(d.p[k]) && Number.isFinite(d.v[k]));
  const rnd = mulberry32(1), f = craft({ y: 2000 });
  const u = (a) => (rnd() * 2 - 1) * a;
  for (let i = 0; i < 10000; i++) {
    const ctl = { pitch: rnd() < 0.01 ? NaN : u(1.5), roll: rnd() < 0.01 ? Infinity : u(1.5) };
    stepFrame(f, ctl, { wx: u(15), wy: u(5), wz: u(15), dw: u(3) }, NO_GROUND, DT);
    assert.ok([f.p.x, f.p.y, f.p.z, f.v.x, f.v.y, f.v.z, f.bank, f.cl].every(Number.isFinite), `tick ${i}`);
    assert.ok(Math.abs(f.bank) <= 70 * DEG + 1e-12 && f.cl >= 0 && f.cl <= P.clFlare + 1e-9, `tick ${i} bounds`);
  }
  assert.equal(f.guards.floor, 0);
  const n = fly(craft({ y: 500 }), 1, HANDS), before = structuredClone({ p: n.p, v: n.v, bank: n.bank });
  tick(n, HANDS, { wx: NaN, wy: 0, wz: 0, dw: 0 }, NO_GROUND, DT);
  assert.deepEqual({ p: n.p, v: n.v, bank: n.bank }, before); assert.equal(n.guards.nan, 1);
});

test('G6 G7: the same glide on every heading; mirror turns match', () => {
  const ref = fly(craft({ heading: 0 }), 20, HANDS);
  for (const h of [90, 180, 270]) {
    const c = fly(craft({ heading: h * DEG }), 20, HANDS);
    near(airspeed(c), airspeed(ref), 1e-9, `speed at ${h}°`); near(c.p.y, ref.p.y, 1e-9, `height at ${h}°`);
  }
  const R0 = craft(), L0 = craft();
  fly(R0, 30, { pitch: 0, roll: 1 }); fly(L0, 30, { pitch: 0, roll: -1 });
  near(R0.p.y, L0.p.y, 1e-9, 'sink'); near(R0.p.z, L0.p.z, 1e-9, 'along track'); near(R0.p.x, -L0.p.x, 1e-9, 'mirror x');
  near(R0.bank, -L0.bank, 1e-12, 'bank');
});

test('E1 E2 E3: energy holds with drag off; TE reads 0 in a pull-up with drag off and the own sink with drag on', () => {
  const off = { ...P, cd: [0, 0, 0], stall: { ...P.stall, dCd: 0 }, dCdFlare: 0, vneMs: Infinity };
  const c = craft({ polar: off, y: 500 }), E0 = energy(c);
  fly(c, 60, (t) => { const k = Math.floor(t / 5) % 4; return { pitch: [0, 0.5, -0.5, 0.3][k], roll: [0, 1, -1, 0][k] }; });
  assert.ok(Math.abs(energy(c) - E0) / E0 <= 1e-9, `energy drift ${Math.abs(energy(c) - E0) / E0}`);
  const p = craft({ polar: off, y: 500 });
  fly(p, 5, { pitch: 1, roll: 0 });
  let peak = 0, te = 0, prevE = energy(p);
  fly(p, 4, () => { te = Math.max(te, Math.abs(teVario(prevE, p, DT))); prevE = energy(p); peak = Math.max(peak, p.v.y); return HANDS; });
  assert.ok(peak > 10, `climb ${peak}`); assert.ok(te <= 1e-6, `TE ${te}`);
  const n = fly(craft({ y: 500 }), 30, HANDS), e0 = energy(n);
  fly(n, 1, HANDS);
  near(teVario(e0, n, 1), -0.990, 0.01, 'TE in a trim glide at 500 m');
});

test('F1 F2 F3: 30, 60, 90 and 120 Hz give bit-identical ticks; 144 Hz is within a tick; a long frame runs 6 ticks', () => {
  const script = (t) => { const k = Math.floor(t * 10 + 1e-9); return { pitch: Math.sin(k * 0.7) * 0.6, roll: Math.cos(k * 0.3) }; };
  const held = () => ({ pitch: 0.2, roll: 1 });
  const run = (hz, ctlAt) => {
    const c = craft({ y: 500 }), st = createStepper({ dt: DT }), fdt = 1 / hz, a = {}, b = {}, out = {};
    let tf = 0;
    for (let f = 0; f < 60 * hz; f++) {
      const ctl = ctlAt(tf);   // inputs read once a frame, as the page reads its keys
      st.advance(fdt, () => { poseOf(c, a); stepFrame(c, ctl, STILL, NO_GROUND, DT); });
      tf += fdt;
    }
    poseOf(c, b); lerpPose(a, b, st.alpha, out);
    return { c, out };
  };
  const ref = run(60, script);
  for (const hz of [30, 90, 120]) { const r = run(hz, script).c; assert.deepEqual([r.p, r.v, r.bank], [ref.c.p, ref.c.v, ref.c.bank], `${hz} Hz`); }
  // 144 Hz frames never meet the 0.1 s input edges, so an edge can land a tick late; with held inputs the float sum keeps
  // one tick back (3,599 ticks): the state is within a tick of motion and the drawn pose recovers it by interpolation
  const h60 = run(60, held), h144 = run(144, held);
  const d = (u, v) => Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z);
  assert.ok(d(h144.c.p, h60.c.p) <= 0.25, `144 Hz tick ${d(h144.c.p, h60.c.p)} m`);
  assert.ok(d(h144.out, h60.out) <= 0.05, `144 Hz drawn pose ${d(h144.out, h60.out)} m`);
  const st = createStepper({ dt: DT });
  assert.equal(st.advance(clampFrame(0.5), () => {}), 6);
});

test('A3 A4: a lift difference across the span rolls the wing away from the core; a headwind carries it backwards', () => {
  const left = fly(craft({ y: 500 }), 3, HANDS, { wx: 0, wy: 0, wz: 0, dw: 0.5 });
  const right = fly(craft({ y: 500 }), 3, HANDS, { wx: 0, wy: 0, wz: 0, dw: -0.5 });
  assert.ok(left.bank > 0 && right.bank < 0); near(left.bank, -right.bank, 1e-12, 'mirror');
  const edge = craft({ y: 500 }); let rate = 0, prev = 0;
  fly(edge, 1, () => { rate = Math.max(rate, (edge.bank - prev) / DT); prev = edge.bank; return HANDS; }, { wx: 0, wy: 0, wz: 0, dw: 50 });
  assert.ok(rate <= 6 * DEG + 1e-9, `edge roll capped: ${rate / DEG}°/s`);
  const hw = craft({ y: 400, w: { x: 0, y: 0, z: 14 } });   // heading north into 14 m/s from the north
  fly(hw, 30, HANDS, { wx: 0, wy: 0, wz: 14, dw: 0 });
  near(airspeed(hw), trimV(hw.p.y), 0.1, 'airspeed');
  near(-(hw.v.z + hw.w.z), Math.hypot(hw.v.x, hw.v.z) - 14, 1e-9, 'ground speed north');
  assert.ok(hw.v.z + hw.w.z > 1.5, 'carried backwards');
});

test('A5: a gust: its rise at the wing bumps the CL up and the CL eases back; its pitch across the craft turns the nose; never a stall', () => {
  const bump = craft({ y: 500 }), calm = craft({ y: 500 }), cl0 = bump.cl;
  let peak = 0;
  // the air at the wing rises 0.8 m/s over 0.5 s (the gust's own vertical air, gw, inside wy)
  fly(bump, 3, () => { peak = Math.max(peak, bump.cl); return HANDS; }, { wx: 0, wy: 0.8, wz: 0, dw: 0, gw: 0.8 });
  fly(calm, 3, HANDS, { wx: 0, wy: 0.8, wz: 0, dw: 0 });
  assert.ok(peak > cl0 + 0.5 * P.liftSlope * 0.8 / trimV(500), `the bump: CL ${cl0.toFixed(3)} → ${peak.toFixed(3)}`);
  near(bump.cl, calm.cl, 0.02, 'eased back to the demand');
  assert.ok(peak > calm.cl + 0.1, 'only the gust bumps it (the same rise as a thermal\'s does not)');
  const nose = fly(craft({ y: 500 }), 0.5, HANDS, { wx: 0, wy: 0, wz: 0, dw: 0, dq: 0.5 });
  assert.ok(nose.cl > cl0 + 0.02, `the nose up: CL ${nose.cl.toFixed(3)}`);
  // slow, near the stall, a strong rising gust holds the CL under 0.95 clMax: no break
  const slow = craft({ y: 500, speedMs: trimV(500) * 0.92 });
  fly(slow, 2, { pitch: -0.5, roll: 0 });
  const before = slow.cl;
  let top = 0, stall = 0;
  fly(slow, 2, () => { top = Math.max(top, slow.cl); stall = Math.max(stall, slow.stall); return { pitch: -0.5, roll: 0 }; }, { wx: 0, wy: 3, wz: 0, dw: 0, gw: 3, dq: 2 });
  assert.ok(before < 0.95 * P.clMax && top <= 0.95 * P.clMax + 1e-9 && stall < 0.5, `CL ${before.toFixed(3)} → ${top.toFixed(3)}, stall ${stall.toFixed(2)}`);
});

test('A6: the gusts\' tip difference rolls the wing at the air\'s own rate; their horizontal air changes the airspeed but never drifts the wing off its air', () => {
  const g = fly(craft({ y: 500 }), 1, HANDS, { wx: 0, wy: 0, wz: 0, dw: 0, dg: 0.3 }), t = fly(craft({ y: 500 }), 1, HANDS, { wx: 0, wy: 0, wz: 0, dw: 0.3 });
  assert.ok(g.bank > 1.5 * t.bank && t.bank > 0, `a gust's ${(g.bank / DEG).toFixed(2)}° vs a thermal's ${(t.bank / DEG).toFixed(2)}°`);
  // a 2 m/s gust from the north for 10 s: the airspeed changes; the wing keeps to the mean air (it carries the thermals too)
  const a = craft({ y: 500 }), b = craft({ y: 500 }), v0 = airspeed(a);
  fly(a, 10, HANDS, { wx: 0, wy: 0, wz: 2, dw: 0, gx: 0, gz: 2 });
  fly(b, 10, HANDS, { wx: 0, wy: 0, wz: 2, dw: 0 });
  assert.ok(Math.abs(airspeed(craft({ y: 500 })) - v0) < 1e-9);
  assert.ok(b.p.z - a.p.z > 15, `the wind carries b ${(b.p.z - a.p.z).toFixed(1)} m further south than the gust carries a`);
  let vMax = 0;
  const c = craft({ y: 500 }); fly(c, 2, () => { vMax = Math.max(vMax, airspeed(c)); return HANDS; }, { wx: 0, wy: 0, wz: 2, dw: 0, gx: 0, gz: 2 });
  assert.ok(vMax > v0 + 1, `the gust on the nose: airspeed ${v0.toFixed(1)} → ${vMax.toFixed(1)} m/s`);
});

test('L1 L3 L4 L6: a trim touchdown, a hard early flare, a banked tip strike, no speed gain on the ground', () => {
  const land = (ctlAt, o = {}) => {
    const c = craft({ y: o.y ?? 8 });
    if (o.bank != null) c.bank = o.bank;
    let td = null, stop = null, rise = false, last = Infinity, tipFirst = null;
    fly(c, o.s ?? 20, (t) => {
      if (tipFirst == null && c.contact.tip) tipFirst = !c.ground;
      if (td == null && c.ground) td = { vDown: c.contact.vDown || td?.vDown, gs: c.contact.groundSpeed, t };
      if (c.ground) { const g = c.contact.groundSpeed; if (g > last + 1e-9) rise = true; last = g; if (stop == null && g < 0.05) stop = t - td.t; }
      return typeof ctlAt === 'function' ? ctlAt(c) : ctlAt;
    }, o.air ?? STILL, FLAT);
    return { c, td, stop, rise, tipFirst };
  };
  const vDownOf = (r) => r.td.vDown;
  const L1 = land(HANDS, { y: 3 });
  near(vDownOf(L1), 0.92, 0.05, 'touchdown sink'); near(L1.td.gs * KMH, 43.1, 0.5, 'touchdown speed');
  near(L1.stop, 3.5, 0.3, 'run-out (s)'); assert.ok(!L1.rise, 'speed never rises on the ground');
  const L3 = land((c) => ({ pitch: 0, roll: 0, flare: c.p.y - P.footM <= 3 ? 1 : 0 }), { y: 6 });
  assert.ok(vDownOf(L3) >= 3.5, `early flare lands hard: ${vDownOf(L3)}`);
  const L4 = land({ pitch: 0, roll: 0 }, { y: 6, bank: 30 * DEG, s: 8 });
  assert.equal(L4.tipFirst, true);
});

test('L2: the height-ramped flare lands soft, slower into wind', () => {
  const ramp = (c) => { const h = c.p.y - P.footM; const t = Math.min(1, Math.max(0, (1.5 - h) / 1.2)); return { pitch: 0, roll: 0, flare: t * t * (3 - 2 * t) }; };
  const go = (wind) => {
    const c = craft({ y: 6, w: { x: 0, y: 0, z: wind } }), air = { wx: 0, wy: 0, wz: wind, dw: 0 };
    let td = null;
    fly(c, 10, (t) => { if (td == null && c.ground) td = { vDown: c.contact.vDown, gs: c.contact.groundSpeed }; return c.p.y - P.footM > 3 ? HANDS : ramp(c); }, air, FLAT);
    return td;
  };
  const still = go(0), head = go(4);
  near(still.vDown, 1.69, 0.1, 'sink at touchdown'); near(still.gs * KMH, 28.5, 1, 'ground speed');
  near(head.gs * KMH, 14.3, 1, 'ground speed into 4 m/s');
});

test('L5: a glide onto the lake meets the water plane with its feet', () => {
  const c = craft({ y: 4 });
  let at = null;
  fly(c, 10, () => { if (at == null && c.ground) at = { y: c.p.y, vDown: c.contact.vDown }; return HANDS; }, STILL, () => 0);
  near(at.y, P.footM, 1e-9, 'contact height'); assert.ok(at.vDown > 0);
});

test('indicated airspeed: what a pitot reads (true x sqrt(rho / RHO0)), so the stall is one figure at the lake and 600 m over it', () => {
  const stall = speedsOf(P).stallMs;
  for (const y of [0, 600]) {
    const c = craft({ y, speedMs: stall * Math.sqrt(RHO0 / rho(y)) });
    near(indicated(c), stall, 1e-9, `the stall at ${y} m, indicated`);
    assert.ok(airspeed(c) > indicated(c) * 1.08, `${y} m: the true ${airspeed(c).toFixed(2)} m/s is over 8 % above the indicated (the lake sits at 1897 m)`);
  }
});
