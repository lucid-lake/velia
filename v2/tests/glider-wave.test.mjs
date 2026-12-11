// The wave day: lee waves and rotor from the terrain along the wind line (v2/sim/glider/wave.js), the glider's air's fifth term
// (v2/sim/glider/lift.js), the Weather menu's Wave row (src/sim/weather/weatherMenu.js), the one wind's wave flow aloft
// (v2/sim/weatherWind.js), the tow into it (v2/sim/glider/launch.js) and the height tape's top (v2/ui/aircraftDial.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { createWave, WAVE } from '../sim/glider/wave.js';
import { createAir } from '../sim/glider/lift.js';
import { createThermals } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';
import { createCover } from '../sim/glider/cover.js';
import { findLaunch, LAUNCH } from '../sim/glider/launch.js';
import { createCraft, stepFrame } from '../sim/glider/flight.js';
import { POLARS } from '../sim/glider/polars.js';
import { createWeatherWind, towardOf, WEATHER_WIND } from '../sim/weatherWind.js';
import { weatherMenu } from '../../src/sim/weather/weatherMenu.js';
import { V2_WEATHER, startSky } from '../sim/clouds.js';
import { DIAL, craftRow, airReading } from '../ui/aircraftDial.js';

// a cosine ridge across a west wind, `h` m high and `width` m foot to foot, its crest at x = 0 (FableFlight's test terrain)
const ridge = (h, width) => (x) => (Math.abs(x) < width / 2 ? 0.5 * h * (1 + Math.cos((2 * Math.PI * x) / width)) : 0);
const west = (U) => ({ vx: U, vz: 0 });
function scan(g, U, y, from, to) {
  const wv = createWave({ height: (x) => g(x) }), o = {}, out = [];
  let t = 0;
  for (let x = from; x <= to; x += 250) { wv.update({ x, z: 0 }, west(U), (t += 2)); wv.at(x, Math.max(y, g(x) + 5), 0, o); out.push([x, o.w, o.rotor]); }
  return out;
}

test('a ridge in a stable west wind stands lee waves downwind, at λ = 2πU/N, none upwind; rotor low under them, none high', () => {
  const g = ridge(800, 8000), s = scan(g, 14, 4000, 2000, 45000);
  const lift = Math.max(...s.map((r) => r[1])), sink = Math.min(...s.map((r) => r[1]));
  assert.ok(lift > 1.5 && lift <= WAVE.capMs + 1e-9 && sink < -1.5 && sink >= -WAVE.capMs - 1e-9, `lift ${lift.toFixed(2)}, sink ${sink.toFixed(2)}`);
  const crests = s.filter((r, i) => i > 0 && i < s.length - 1 && r[1] > s[i - 1][1] && r[1] >= s[i + 1][1] && r[1] > 0.5).map((r) => r[0]);
  const lambda = (2 * Math.PI * 14) / (0.007 + 0.009 * WAVE.stab);
  assert.ok(crests.length >= 2 && Math.abs(crests[1] - crests[0] - lambda) < 750, `crests ${crests} against λ ${lambda.toFixed(0)}`);
  assert.ok(scan(g, 14, 4000, -20000, -6000).every((r) => Math.abs(r[1]) < 0.05), 'no wave upwind');
  const low = Math.max(...scan(g, 14, 300, 3000, 15000).map((r) => r[2])), high = Math.max(...s.map((r) => r[2]));
  assert.ok(low > 0.5 && low <= WAVE.rotorMaxMs && high < 0.05, `rotor low ${low.toFixed(2)}, at 4 km ${high.toFixed(2)}`);
  assert.ok(scan(g, 4, 4000, 2000, 45000).every((r) => Math.abs(r[1]) < 0.3), 'a light wind: next to nothing');
  assert.ok(scan(() => 120, 16, 2000, 0, 10000).every((r) => r[1] === 0 && r[2] === 0), 'flat ground: nothing');
});

// the real lake: a sailplane towed into the wave over Emerald Bay, a pilot who flies down the wind until the vario reads lift, then
// crabs along the band into the wind (one way, then back) at a slow speed, keeping where the climb was best
const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
const cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8')));
const towns = waters.regions.flatMap((r) => r.names ?? []);
const births = waters.regions.flatMap((r) => r.birthplaces ?? []);
const sun = createSun(), sunAt = (h) => ({ ...sun.sunAt(h) });
const DEG = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function flyWave({ birth = 'fannette', wave = 1, seconds = 360, every = 1 } = {}) {
  const [tx, tz] = towardOf(WEATHER_WIND.wave.fromDeg), U = WEATHER_WIND.wave.speedMs, surf = { vx: tx * 5, vz: tz * 5 };
  const thermals = createThermals({ seed: 1, height: heightAt });
  const L = findLaunch({ from: births.find((b) => b.id === birth), hour: 13, height: heightAt, sunAt, cover, towns, thermals, polar: POLARS.sailplane, windAt: () => surf, wave: wave > 0.5 });
  let t = 0;
  const air = createAir({ windField: { sample: () => ({ ...surf, speed: 5 }) }, aloft: () => ({ vx: tx * U, vz: tz * U }), height: heightAt, thermals,
    sun: () => sunAt(13), hour: () => 13, tReal: () => t, wave: () => wave });
  const c = createCraft(POLARS.sailplane, { ...L.at, w: { x: 0, y: 0, z: 0 } });
  const gY = (x, z) => Math.max(0, heightAt(x, z)), rec = {}, ctl = { pitch: 0, roll: 0 }, down = Math.atan2(tx, -tz), trace = [];
  let found = null, climb = 0, best = { c: -Infinity, s: 0 }, maxBank = 0;
  for (let f = 0; f < seconds * 60; f++) {
    t += 1 / 60;
    air.frame(c.p); air.at(c.p, rec); rec.dw = air.spanDiff(c.p, c.heading, POLARS.sailplane.spanM);
    climb += (c.v.y + c.w.y - climb) * (1 - Math.exp(-1 / 240));   // a 4 s vario
    const s = c.p.x * tx + c.p.z * tz;
    if (found == null && t > 20 && climb > 0.8) found = { t, y: c.p.y, x: c.p.x, z: c.p.z };
    let hd = down;
    if (found) {
      if (climb > best.c) { best.c = climb; best.s = s; }
      best.c -= 0.002;
      const Vh = Math.hypot(c.v.x, c.v.z), want = Math.max(-4, Math.min(4, 0.01 * (best.s - s)));
      hd = down + Math.PI + (Math.floor(t / 40) % 2 ? 1 : -1) * Math.acos(Math.max(-1, Math.min(1, (U - want) / Math.max(1, Vh))));
    }
    ctl.pitch = found ? -0.6 : 0;
    const bankW = Math.max(-25, Math.min(25, (wrap(hd - c.heading) / DEG) * 1.2)) * DEG;
    ctl.roll = Math.max(-1, Math.min(1, (bankW - c.bank) * 4));
    stepFrame(c, ctl, rec, gY, 1 / 60);
    maxBank = Math.max(maxBank, Math.abs(c.bank));
    if (f % (60 * every) === 0) trace.push({ t: +t.toFixed(1), x: +c.p.x.toFixed(0), z: +c.p.z.toFixed(0), y: +c.p.y.toFixed(1), climb: +climb.toFixed(2), wave: +air.view().terms.wave.toFixed(2), rotor: +air.view().terms.rotor.toFixed(2) });
  }
  return { launch: L, found, end: { ...c.p }, trace, maxBank, view: air.view() };
}

test('a wave day: towed over the ridge tops at Emerald Bay, flown east into the band, the sailplane climbs steadily; the July day has no wave', () => {
  const F = flyWave({ seconds: 360 });
  assert.equal(F.launch.at.p.y, LAUNCH.tow.waveUpM, 'the tow releases into the wave');
  assert.ok(F.found && F.found.t < 120 && F.found.x - F.launch.at.p.x < 6000, `the band found ${JSON.stringify(F.found)}`);
  const gain = F.end.y - F.found.y, rate = gain / (360 - F.found.t);
  assert.ok(gain > 350 && rate > 1.0, `${gain.toFixed(0)} m in ${(360 - F.found.t).toFixed(0)} s (${rate.toFixed(2)} m/s)`);
  assert.ok(F.view.wave && F.view.wave.weight === 1 && F.view.wave.lambdaM > 4000, JSON.stringify(F.view.wave));
  assert.ok(F.maxBank < 30 * DEG && Number.isFinite(F.end.y), 'a calm flight');
  const J = flyWave({ wave: 0, seconds: 120 });
  assert.equal(J.launch.at.p.y, LAUNCH.tow.upM, 'the July tow');
  assert.ok(J.trace.every((r) => r.wave === 0 && r.rotor === 0) && J.view.wave === null, 'no wave term, nothing read');
});

test('the rotor under the wave: rough below the ridge tops east of the crest, smooth well above them', () => {
  const air = createAir({ windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, aloft: () => { const [x, z] = towardOf(WEATHER_WIND.wave.fromDeg); return { vx: x * 16, vz: z * 16 }; },
    height: heightAt, thermals: createThermals({ seed: 1, height: heightAt }), sun: () => sunAt(13), hour: () => 13, tReal: () => t, wave: () => 1 });
  let t = 0;
  // over Emerald Bay's west wall, in the Sierra crest's lee: 250 m over the ground, and 3 km over the lake
  const rms = (agl) => {
    let s = 0;
    for (let i = 0; i < 600; i++) {
      t += 0.5;
      const x = -2000 + (i % 30) * 40, p = { x, y: agl == null ? 3000 : Math.max(0, heightAt(x, 0)) + agl, z: 0 };
      air.frame(p); air.at(p, {}); s += air.view().terms.rotor ** 2;
    }
    return Math.sqrt(s / 600);
  };
  const low = rms(250), high = rms(null);
  assert.ok(low > 0.3 && low < 1.2 && high === 0, `rotor RMS ${low.toFixed(2)} at 250 m over the ground, ${high.toFixed(2)} at 3 km`);
});

test('the one wind: Wave turns the flow aloft to the wave day\'s over 20 s and back, its weight with it; a time cut sets it at once', () => {
  const ww = createWeatherWind({ field: { sample: () => ({ vx: 2, vz: -3, speed: Math.hypot(2, 3), dirDeg: 0 }) } });
  const base = { speedMs: 4, dirDeg: 200 }, E = WEATHER_WIND.wave;
  let t = 0;
  const step = (wave, s, cut = 0) => { for (let i = 0; i < s * 10; i++) ww.update({ eye: [0, 0, 0], t: (t += 0.1), base, wave, cut }); };
  step(false, 1);
  const july = { ...ww.aloft };
  step(true, 10);
  assert.ok(ww.waveDay, 'the day is a wave day at once');
  assert.ok(ww.wave > 0.45 && ww.wave < 0.55, `half way at 10 s: ${ww.wave}`);
  step(true, 11);
  assert.equal(ww.wave, 1);
  assert.ok(Math.abs(ww.aloft.fromDeg - E.fromDeg) < 0.01 && Math.abs(ww.aloft.speedMs - E.speedMs) < 0.01, JSON.stringify(ww.aloft));
  step(false, 21);
  assert.equal(ww.wave, 0);
  assert.ok(!ww.waveDay);
  assert.ok(Math.abs(ww.aloft.fromDeg - july.fromDeg) < 0.01 && Math.abs(ww.aloft.speedMs - july.speedMs) < 0.01);
  step(true, 0.1, 1);
  assert.equal(ww.wave, 1, 'a cut lands it');
});

test('the Weather menu offers Wave where the glider flies: Clear\'s sky, a pick like any other; a page may open on it', () => {
  const deck = { value: 0.6 }, m = weatherMenu({ deck, W: V2_WEATHER, wave: true });
  assert.deepEqual(m.rows.map((r) => r.id), ['clear', 'fair', 'wave']);
  assert.equal(m.pick('wave'), 'wave');
  assert.equal(m.current(), 'wave');
  for (let t = 0; t <= 30; t += 0.1) m.update(t);
  assert.equal(deck.value, V2_WEATHER.clear);
  assert.ok(!weatherMenu({ deck: { value: 0.6 } }).rows.some((r) => r.id === 'wave'), 'no Wave where the glider does not fly');
  assert.equal(weatherMenu({ deck: { value: 0.6 } }).pick('wave'), null);
  assert.equal(startSky({ flag: 'wave' }), 'wave');
  assert.equal(weatherMenu({ deck: { value: 0.6 }, W: V2_WEATHER, wave: true, start: 'wave' }).current(), 'wave');
});

test('the height tape reaches the wave\'s heights on a wave day', () => {
  const row = craftRow('sailplane', { stallMs: 18, smoothMs: 40, vneMs: 60 }), T = DIAL.tape;
  assert.equal(airReading(row, { heightM: 2000 }).tapeX, T.x1);
  assert.equal(airReading(row, { heightM: 2000, wave: true }).tapeX, +(T.x0 + (T.x1 - T.x0) * (2000 / T.waveM)).toFixed(2));
  assert.equal(airReading(row, { heightM: 900, bestM: 3000, wave: true }).bestX, +(T.x0 + (T.x1 - T.x0) * (3000 / T.waveM)).toFixed(2));
});
