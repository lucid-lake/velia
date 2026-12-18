// The paraglider's flight (v2/sim/glider/polars.js POLARS.para) on the hang glider's one flight model (sim/glider/flight.js): its
// XCSoar points, its figures at the lake (trim 40.6 km/h, best glide 8.5, minimum sink 1.20 m/s), a hands-off glide that settles at
// trim, a tighter circle than the hang glider's, the brakes' slow end and the bar's fast end, its dial speeds; its pendulum
// (sim/glider/swing.js: 5.5 s, damped, drawn only), its launch band (sim/glider/launch.js) and its sound (audio/gliderMix.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLARS, steadyGlide, checkPolar, speedsOf, RHO0 } from '../sim/glider/polars.js';
import { createCraft, stepFrame, rho, airspeed } from '../sim/glider/flight.js';
import { createSwing, SWING } from '../sim/glider/swing.js';
import { findLaunch, LAUNCH } from '../sim/glider/launch.js';
import { gliderWind, VOICES } from '../audio/gliderMix.js';
import { createSettings, GLIDERS } from '../../src/ui/settings.js';

const P = POLARS.para, H = POLARS.hang, DT = 1 / 60, DEG = Math.PI / 180, KMH = 3.6;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0 });
const NO_GROUND = () => -1e9;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const trim = (polar, y = 0) => steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
const craft = (polar, speedMs = trim(polar)) => createCraft(polar, { p: { x: 0, y: 0, z: 0 }, heading: 0, speedMs, w: { x: 0, y: 0, z: 0 } });
const fly = (c, s, ctl) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) stepFrame(c, typeof ctl === 'function' ? ctl(c) : ctl, STILL, NO_GROUND, DT); return c; };

test('the paraglider\'s polar: XCSoar\'s EN-B points at sea level, its load check, its figures at the lake within 2 %', () => {
  checkPolar(P);
  for (const [kmh, sink] of P.points) {
    let lo = 0.2, hi = 1.6;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (steadyGlide(P, m, RHO0).speedMs > kmh / KMH) lo = m; else hi = m; }
    near(steadyGlide(P, lo, RHO0).sinkMs, sink, sink * 0.005, `sink at ${kmh} km/h`);
  }
  const r = rho(0);
  let best = { g: 0 }, ms = { s: Infinity };
  for (let cl = P.clFast; cl <= P.clMax; cl += 0.0005) { const g = steadyGlide(P, cl, r); if (g.glide > best.g) best = { g: g.glide, v: g.speedMs }; if (g.sinkMs < ms.s) ms = { s: g.sinkMs, v: g.speedMs }; }
  near(trim(P) * KMH, 40.6, 40.6 * 0.02, 'trim km/h');
  near(best.g, 8.5, 8.5 * 0.02, 'best glide'); near(best.v * KMH, 39.6, 39.6 * 0.02, 'best glide km/h');
  near(ms.s, 1.20, 1.20 * 0.02, 'min sink m/s'); near(ms.v * KMH, 34.3, 34.3 * 0.02, 'min sink km/h');
  near(steadyGlide(P, P.clMax, r).speedMs * KMH, 26.4, 0.6, 'full brakes km/h'); near(steadyGlide(P, P.clFast, r).speedMs * KMH, 54.9, 1.1, 'full bar km/h');
  assert.ok(steadyGlide(P, P.clFast, r).speedMs < P.vneMs, 'the full bar stays under the true Vne: the bar never meets its drag');
});

test('the paraglider flies the one flight model: hands off it settles at its trim glide; it is slower than the hang glider', () => {
  const c = fly(craft(P, trim(P) * 1.3), 60, { pitch: 0, roll: 0 });
  near(airspeed(c), trim(P), 0.05 * trim(P), 'settled airspeed');
  near(-c.v.y, steadyGlide(P, P.clTrim, rho(c.p.y)).sinkMs, 0.08, 'settled sink');
  assert.ok(trim(P) < 0.96 * trim(H), `trim ${trim(P).toFixed(2)} vs the hang glider's ${trim(H).toFixed(2)} m/s`);
  // the brakes (S) slow it toward the brakes' stall, the bar (W) speeds it
  const slow = fly(craft(P), 30, { pitch: -0.9, roll: 0 }), fast = fly(craft(P), 30, { pitch: 1, roll: 0 });
  assert.ok(airspeed(slow) < 0.85 * trim(P) && airspeed(fast) > 1.25 * trim(P), `brakes ${airspeed(slow).toFixed(2)}, bar ${airspeed(fast).toFixed(2)} m/s`);
});

test('the paraglider circles tighter than the hang glider: a held 30° turn, its radius from the track, and its slower roll', () => {
  const circle = (polar) => {
    const c = craft(polar); let t = 0;
    fly(c, 12, (k) => ({ pitch: 0, roll: k.bank < 30 * DEG ? 1 : 0 }));
    const xs = [], zs = [];
    for (; t < 40; t += DT) { stepFrame(c, { pitch: 0, roll: Math.max(-1, Math.min(1, (30 * DEG - c.bank) * 10)) }, STILL, NO_GROUND, DT); xs.push(c.p.x); zs.push(c.p.z); }
    return { r: (Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs)) / 4, bank: c.bank, V: Math.hypot(c.v.x, c.v.z) };
  };
  const p = circle(P), h = circle(H);
  assert.ok(p.r < 0.92 * h.r, `paraglider ${p.r.toFixed(1)} m vs hang glider ${h.r.toFixed(1)} m`);
  near(p.r, p.V ** 2 / (9.81 * Math.tan(p.bank)), 0.05 * p.r, 'its radius is V² / (g tan φ)');
  // the roll: the brake's lag (τ 0.9 s against 0.6 s) makes the paraglider slower to answer: less bank in the first quarter second
  const after = (polar, sec) => fly(craft(polar), sec, { pitch: 0, roll: 1 }).bank;
  assert.ok(after(P, 0.25) < 0.9 * after(H, 0.25), `at 0.25 s: paraglider ${(after(P, 0.25) / DEG).toFixed(2)}°, hang glider ${(after(H, 0.25) / DEG).toFixed(2)}°`);
  assert.ok(P.bankMaxRad > H.bankMaxRad, 'a steeper bank cap (35°)');
});

test('the paraglider\'s dial speeds, indicated: the brakes\' stall 24.3 km/h, normal to trim 37 km/h, Vne at the bar\'s end 50 km/h', () => {
  const s = speedsOf(P);
  near(s.stallMs * KMH, 24.3, 0.2, 'stall'); near(s.smoothMs * KMH, 37.0, 0.3, 'smooth'); near(s.vneMs * KMH, 50.0, 0.3, 'Vne');
  near(steadyGlide(P, P.clFast, RHO0).speedMs, s.vneMs, 0.05, 'Vne is the full bar at sea level');
});

test('the swing: a 5.5 s pendulum, damped; a turn\'s entry rolls the canopy ahead of the pilot, the bar surges it forward', () => {
  const sw = createSwing();
  // a roll-in: the bank's rate steps up then holds; the canopy leads (positive), then rings down
  let peak = 0;
  for (let i = 0; i < 60; i++) { sw.step(DT, 0.3 * Math.min(1, i / 30), 0); peak = Math.max(peak, sw.roll); }
  assert.ok(peak > 2 * DEG && peak <= SWING.maxDeg * DEG, `canopy ahead in the roll by ${(peak / DEG).toFixed(1)}°`);
  // free swing: the period between upward zero crossings
  const free = createSwing(); free.pitch = 10 * DEG;
  const ups = []; let prev = free.pitch;
  for (let i = 0; i < 60 * 30; i++) { free.step(DT, 0, 0); if (prev < 0 && free.pitch >= 0) ups.push(i * DT); prev = free.pitch; }
  const T0 = 2 * Math.PI * Math.sqrt(SWING.lengthM / 9.81);
  near(T0, 5.5, 0.05, 'the 7.5 m pendulum\'s own period s');
  near(ups[1] - ups[0], T0 / Math.sqrt(1 - SWING.zeta ** 2), 0.15, 'its damped period s');
  assert.ok(Math.abs(free.pitch) < 0.5 * DEG, `damped out in 30 s (${(free.pitch / DEG).toFixed(2)}°)`);
  const bar = createSwing(); for (let i = 0; i < 30; i++) bar.step(DT, 0, 1.0);
  const brakes = createSwing(); for (let i = 0; i < 30; i++) brakes.step(DT, 0, -1.0);
  assert.ok(bar.pitch > 0 && brakes.pitch < 0, `the bar surges it on (${(bar.pitch / DEG).toFixed(2)}°), the brakes drop it back (${(brakes.pitch / DEG).toFixed(2)}°)`);
});

test('its launch flies lower: 200–300 m over the slope, the hang glider\'s 300–450 m; the craft\'s own trim speed', () => {
  const height = (x, z) => Math.max(-30, 260 - 0.18 * Math.hypot(x - 1500, z));   // one lake-facing cone
  const cover = { cellM: 1000, coverOf: (x, z, o) => Object.assign(o, { known: true, rock: 0.2, forest: 0.5, urban: 0 }), inLevel: () => true };
  const sunAt = () => ({ x: -0.5, y: 0.7, z: 0.3, elevDeg: 45 });
  const args = { from: { x: 0, z: 0 }, hour: 14, height, sunAt, cover };
  const a = findLaunch({ ...args, polar: P }), b = findLaunch({ ...args, polar: H });
  assert.deepEqual(LAUNCH.bands.para, [200, 300]);
  const up = (L) => L.at.p.y - Math.max(0, height(L.site.slope.x, L.site.slope.z));
  assert.ok(up(a) < up(b), `over the slope: paraglider ${up(a).toFixed(0)} m, hang glider ${up(b).toFixed(0)} m`);
  near(a.at.speedMs, trim(P, a.at.p.y), 1e-9, 'the paraglider\'s trim'); near(b.at.speedMs, trim(H, b.at.p.y), 1e-9, 'the hang glider\'s trim');
});

test('its sound: the rush sits lower; the brakes flutter the canopy; the hang glider\'s mix unchanged', () => {
  const o = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0.1 }, pan: { wind: 0, rig: 0 } });
  const s = { airspeed: 11, vTrim: 11, vs: 7, edge: 0, core: 0, hAgl: 300, overWater: false };
  const hang = gliderWind(o(), s), para = gliderWind(o(), { ...s, craft: 'para' }), braked = gliderWind(o(), { ...s, craft: 'para', brake: 1 });
  near(para.hz.wind / hang.hz.wind, VOICES.para.rush, 1e-9, 'rush');
  near(braked.rate.buffetDepth - para.rate.buffetDepth, VOICES.para.flutter, 1e-9, 'brake flutter');
  assert.deepEqual(gliderWind(o(), { ...s, craft: 'hang', brake: 1 }), hang, 'the hang glider has no brakes to flutter');
});

test('the craft is a setting: hang or para, kept across a reload, a bad value refused, a broken store falls back to the hang glider', () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  assert.deepEqual(GLIDERS, Object.keys(POLARS));
  const s = createSettings({ storage });
  assert.equal(s.get('glider'), 'hang');
  s.set('glider', 'para'); s.set('glider', 'wingsuit');
  assert.equal(createSettings({ storage }).get('glider'), 'para');
  box.set('lakeshore.settings.v1', JSON.stringify({ _v: 2, glider: 'speed' }));
  assert.equal(createSettings({ storage }).get('glider'), 'hang');
  assert.equal(createSettings({ storage: { getItem: () => { throw new Error('blocked'); } } }).get('glider'), 'hang');
});
