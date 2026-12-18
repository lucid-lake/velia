// The sailplane's flight (v2/sim/glider/polars.js POLARS.sailplane) on the one flight model (sim/glider/flight.js): XCSoar's club two-seater
// points at the single-seater's wing loading, its figures at the lake (trim 80.7 km/h, best glide 32.6, minimum sink 0.72 m/s), the
// energy game (a pull at 150 km/h zooms it about 60 m back to 80), a heavier roll than the hang glider's, its 45° circle, its dial
// speeds; its start at the tow's release over the lake (sim/glider/launch.js), its hiss (audio/gliderMix.js), its camera rig.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLARS, steadyGlide, checkPolar, speedsOf, RHO0 } from '../sim/glider/polars.js';
import { createCraft, stepFrame, rho, airspeed, energy } from '../sim/glider/flight.js';
import { findLaunch, LAUNCH } from '../sim/glider/launch.js';
import { gliderWind, VOICES } from '../audio/gliderMix.js';
import { createGliderCam, GCAM_SAIL } from '../sim/gliderCam.js';
import { AIRCRAFT } from '../ui/aircraftDial.js';
import { createSettings } from '../../src/ui/settings.js';

const P = POLARS.sailplane, H = POLARS.hang, DT = 1 / 60, DEG = Math.PI / 180, KMH = 3.6;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0 });
const NO_GROUND = () => -1e9;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const trim = (polar, y = 0) => steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
const craft = (polar, speedMs = trim(polar), y = 0) => createCraft(polar, { p: { x: 0, y, z: 0 }, heading: 0, speedMs, w: { x: 0, y: 0, z: 0 } });
const fly = (c, s, ctl) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) stepFrame(c, typeof ctl === 'function' ? ctl(c) : ctl, STILL, NO_GROUND, DT); return c; };

test('the sailplane\'s polar: XCSoar\'s points at the same wing loading, its load check, its figures at the lake within 2 %', () => {
  checkPolar(P);
  // the points were measured at 468 kg on 17.95 m²; flown at the single-seater's loading they keep their speeds and sinks
  near(P.massKg / P.areaM2, 468 / 17.95, 0.05, 'wing loading kg/m²');
  for (const [kmh, sink] of P.points) {
    let lo = 0.1, hi = 1.6;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (steadyGlide(P, m, RHO0).speedMs > kmh / KMH) lo = m; else hi = m; }
    near(steadyGlide(P, lo, RHO0).sinkMs, sink, sink * 0.01, `sink at ${kmh} km/h`);
  }
  const r = rho(0);
  let best = { g: 0 }, ms = { s: Infinity };
  for (let cl = P.clFast; cl <= P.clMax; cl += 0.0005) { const g = steadyGlide(P, cl, r); if (g.glide > best.g) best = { g: g.glide, v: g.speedMs }; if (g.sinkMs < ms.s) ms = { s: g.sinkMs, v: g.speedMs }; }
  near(trim(P) * KMH, 80.7, 80.7 * 0.02, 'trim km/h');
  near(best.g, 32.6, 32.6 * 0.02, 'best glide'); near(best.v * KMH, 97, 97 * 0.05, 'best glide km/h');
  near(ms.s, 0.72, 0.72 * 0.02, 'min sink m/s'); near(ms.v * KMH, 73.3, 73.3 * 0.02, 'min sink km/h');
  near(steadyGlide(P, P.clFast, r).speedMs * KMH, 161.3, 2, 'W full km/h');
  assert.ok(steadyGlide(P, P.clFast, r).speedMs < P.vneMs, 'the elevator\'s fast end stays under the true Vne');
});

test('the energy game: hands off it settles at trim; a pull at 150 km/h zooms it 55 to 70 m back to 80 km/h', () => {
  const c = fly(craft(P, trim(P) * 1.3, 500), 90, { pitch: 0, roll: 0 });
  near(airspeed(c), trim(P, c.p.y), 0.05 * trim(P), 'settled airspeed');
  const z = craft(P, 150 / KMH, 500), y0 = z.p.y, e0 = energy(z);
  let t = 0;
  while (airspeed(z) > 80 / KMH && t < 20) { stepFrame(z, { pitch: -1, roll: 0 }, STILL, NO_GROUND, DT); t += DT; }
  assert.ok(z.p.y - y0 >= 55 && z.p.y - y0 <= 70, `zoomed ${(z.p.y - y0).toFixed(1)} m in ${t.toFixed(1)} s`);
  assert.ok(energy(z) < e0 && energy(z) > 0.97 * e0, 'the zoom trades speed for height, losing only a little to drag');
});

test('it rolls heavier than the hang glider (the long wing): less bank after a quarter second; a 45° cap; its circle is V² / (g tan φ)', () => {
  const after = (polar, sec) => fly(craft(polar), sec, { pitch: 0, roll: 1 }).bank;
  assert.ok(after(P, 0.25) < 0.9 * after(H, 0.25), `at 0.25 s: sailplane ${(after(P, 0.25) / DEG).toFixed(2)}°, hang glider ${(after(H, 0.25) / DEG).toFixed(2)}°`);
  near(P.bankMaxRad / DEG, 45, 0.01, 'bank cap °');
  const c = craft(P); fly(c, 6, (k) => ({ pitch: 0, roll: k.bank < 30 * DEG ? 1 : 0 }));
  const xs = [], zs = [];
  for (let t = 0; t < 40; t += DT) { stepFrame(c, { pitch: 0, roll: Math.max(-1, Math.min(1, (30 * DEG - c.bank) * 10)) }, STILL, NO_GROUND, DT); xs.push(c.p.x); zs.push(c.p.z); }
  const r = (Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs)) / 4, V = Math.hypot(c.v.x, c.v.z);
  near(r, V * V / (9.81 * Math.tan(c.bank)), 0.05 * r, 'its radius');
  assert.ok(r > 60, `a wide circle: ${r.toFixed(0)} m`);
});

test('its dial: indicated stall 58 km/h, normal to 147 km/h, Vne 220 km/h; a face to 140 kn and 260 km/h with the sailplane\'s mark', () => {
  const s = speedsOf(P);
  near(s.stallMs * KMH, 58.1, 0.5, 'stall'); near(s.smoothMs * KMH, 147, 1.5, 'smooth'); near(s.vneMs * KMH, 220, 0.5, 'Vne');
  near(P.vneMs * Math.sqrt(rho(0) / RHO0), P.vneIasMs, 0.1, 'the flight\'s true Vne is the dial\'s at the lake');
  assert.equal(AIRCRAFT.sailplane.scale.kn.max, 140); assert.equal(AIRCRAFT.sailplane.scale.kmh.max, 260); assert.equal(AIRCRAFT.sailplane.mark, 'sailplane');
  assert.ok(s.vneMs / (1.852 / 3.6) < AIRCRAFT.sailplane.scale.kn.max, 'Vne on the face');
});

test('its start: the tow releases it over the lake at 700 m, off the shore below the chosen slope, heading with the lake in view', () => {
  // one lake-facing cone to the east; the lake everywhere else
  const height = (x, z) => Math.max(-30, 400 - 0.2 * Math.hypot(x - 3000, z));
  const cover = { cellM: 1000, coverOf: (x, z, o) => Object.assign(o, { known: true, rock: 0.2, forest: 0.5, urban: 0 }), inLevel: () => true };
  const sunAt = () => ({ x: -0.5, y: 0.7, z: 0.3, elevDeg: 45 });
  const L = findLaunch({ from: { x: 0, z: 0 }, hour: 14, height, sunAt, cover, polar: P });
  assert.equal(L.at.p.y, LAUNCH.tow.upM);
  assert.ok(height(L.at.p.x, L.at.p.z) < 0, 'over the water');
  // offM off the last water on the line from the boat toward the slope (the shore at 1 km from the cone)
  const shoreD = Math.hypot(L.site.slope.x, L.site.slope.z);
  assert.ok(Math.hypot(L.at.p.x, L.at.p.z) < shoreD, 'between the boat and the slope');
  near(L.at.speedMs, trim(P, L.at.p.y), 1e-9, 'at its trim');
  const fx = Math.sin(L.at.heading), fz = -Math.cos(L.at.heading);
  assert.ok(height(L.at.p.x + 3000 * fx, L.at.p.z + 3000 * fz) < 0, 'the lake ahead');
  // the hang glider from the same place still launches beside its slope's thermal, 300–450 m over it
  const h = findLaunch({ from: { x: 0, z: 0 }, hour: 14, height, sunAt, cover, polar: H });
  assert.ok(h.at.p.y < LAUNCH.tow.upM && height(h.at.p.x, h.at.p.z) > 0, 'the hang glider\'s launch unchanged: over its slope');
});

test('its sound: the hiss over the canopy, brighter and quieter than the hang glider\'s rush, smooth (a third of the buffet)', () => {
  const o = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0.1 }, pan: { wind: 0, rig: 0 } });
  const s = { airspeed: 23, vTrim: 23, vs: 17, edge: 0.5, core: 0, hAgl: 500, overWater: true };
  const hang = gliderWind(o(), s), sail = gliderWind(o(), { ...s, craft: 'sailplane' });
  near(sail.hz.wind / hang.hz.wind, VOICES.sailplane.rush, 1e-9, 'brighter'); near(sail.gains.wind / hang.gains.wind, VOICES.sailplane.gain, 1e-9, 'quieter');
  near(sail.rate.buffetDepth / hang.rate.buffetDepth, VOICES.sailplane.buffet, 1e-9, 'smoother');
  const fast = gliderWind(o(), { ...s, craft: 'sailplane', airspeed: 41.7 });
  assert.ok(fast.gains.wind > 1.5 * sail.gains.wind, 'a 150 km/h run sounds faster than trim');
});

test('its camera: the chase farther back for the 15 m wing; the pilot\'s eye ahead of the face under the canopy', () => {
  const cam = createGliderCam(GCAM_SAIL), pose = { x: 0, y: 700, z: 0, vx: 0, vy: 0, vz: -22, heading: 0, turn: 0, bank: 0, gamma: 0 };
  const chase = cam.step(1 / 60, pose, null, { aspect: 16 / 9 });
  assert.ok(chase.pos[2] - pose.z >= 20, `the chase ${(chase.pos[2] - pose.z).toFixed(1)} m behind`);
  cam.view('eye'); const eye = cam.step(1 / 60, pose, null, { aspect: 16 / 9 });
  near(eye.pos[2], pose.z + pose.vz / 60 + GCAM_SAIL.eye.at[2], 1e-9, 'the eye forward of the CG (the pose carried on by the frame)'); assert.ok(eye.near <= 0.05, 'a near plane that keeps the canopy');
  // a steady climb, a sink and a gust's quick heave: the eye rides the head strapped to the seat (no bob taken out), so the cockpit holds
  // still in the frame and the eye never drops into the pilot's chest
  for (const [vy, bob] of [[4, 0], [-4, 0], [0, 0.3]]) {
    const c2 = createGliderCam(GCAM_SAIL), q = { ...pose, vy }; c2.view('eye'); let worst = 0;
    for (let i = 0; i < 600; i++) {
      const dy = bob * 2 * Math.PI * 1.5 * Math.cos(2 * Math.PI * 1.5 * i / 60); q.vy = vy + dy; q.y += q.vy / 60;
      const e = c2.step(1 / 60, q, null, { aspect: 16 / 9 }); worst = Math.max(worst, Math.abs(e.pos[1] - (q.y + q.vy / 60 + GCAM_SAIL.eye.at[1])));
    }
    assert.ok(worst <= 1e-6, `${vy} m/s, a ${bob} m heave: the eye ${worst.toFixed(3)} m off the head`);
  }
});

test('the craft setting takes the sailplane, kept across a reload', () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  createSettings({ storage }).set('glider', 'sailplane');
  assert.equal(createSettings({ storage }).get('glider'), 'sailplane');
});

test('seated load response keeps the eye fixed and respects reduced motion and cuts', () => {
  const pose = { x: 0, y: 700, z: 0, heading: 0, bank: 0, gamma: 0 };
  const view = (fps, load, reduced = false) => {
    const cam = createGliderCam(GCAM_SAIL);
    cam.view('eye');
    let e;
    for (let i = 0; i < fps; i++) e = cam.step(1 / fps, { ...pose, ...load }, null, { reduced });
    const dy = e.target[1] - e.pos[1];
    assert.equal(e.pos[1], pose.y + GCAM_SAIL.eye.at[1]);
    cam.reset();
    const reset = cam.step(1 / fps, pose, null, { reduced });
    return [dy, reset.target[1] - reset.pos[1]];
  };
  const hard = { load: 2, gust: 1, spoiler: 1 };
  const [dy, zero] = view(30, hard);
  assert.ok(dy < zero && zero - dy < 0.07);
  assert.equal(view(60, {})[0], zero);
  assert.ok(Math.abs(view(120, hard)[0] - dy) < 1e-7);
  assert.equal(view(60, hard, true)[0], view(60, {}, true)[0]);
});
