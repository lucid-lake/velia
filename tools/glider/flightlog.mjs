// The glider's headless flight log: a scripted circling pilot launched over each start, on the real terrain, wind and sun,
// and over named thermal scenarios, through the real flight model (v2/sim/glider/flight.js) and air (lift.js, thermals.js).
//   node tools/glider/flightlog.mjs                print the table: every birthplace at 12:00 and 18:45, then the scenarios
//   node tools/glider/flightlog.mjs --fixture      also write v2/tests/fixtures/glider-ref.json (the reference outputs)
// The pass line (read by v2/tests/glider-log.test.mjs): from each start's Launch, the circling pilot climbs 1.5 m/s or more over
// 2 min at noon and 1 m/s or more at 18:45, and the same pilot with every vertical air term off (the no-lift mutant: no thermal, ridge, storm or turbulence;
// the wind still carries it) gains less than 60 m. A hands-off beginner is recorded, not judged: a wings-level glide crosses a core
// in seconds and glides minutes with no lift at all.
// The pilot circles where the eagle circles: the eagle marks the launch thermal's column at the wing's height (the
// motes' cue: its source plus the lean). It flies toward that point, then orbits it 30 m out, steering its heading to the
// orbit's tangent turned in or out by the radius error, which sets the bank (the base bank plus the error, within ±32°).
// The no-lift mutant flies the same circles round the same point in air that never rises or sinks.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightAt } from '../../src/sim/terrain.js';
import { WindField } from '../../src/sim/wind.js';
import { createThermals, allenW, THERMALS } from '../../v2/sim/thermals.js';
import { createAir } from '../../v2/sim/glider/lift.js';
import { createCraft, stepFrame } from '../../v2/sim/glider/flight.js';
import { POLARS } from '../../v2/sim/glider/polars.js';
import { findLaunch } from '../../v2/sim/glider/launch.js';
import { gliderSitesOf } from '../../v2/sim/regions.js';
import { createCover } from '../../v2/sim/glider/cover.js';
import { bayPlaces } from '../../v2/sim/birds.js';
import { createSun } from '../../v2/sim/sun.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURE = resolve(ROOT, 'v2/tests/fixtures/glider-ref.json');
const DT = 1 / 60, DEG = Math.PI / 180;
const waters = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
const cover = createCover(JSON.parse(readFileSync(resolve(ROOT, 'v2/sim/glider/cover.json'), 'utf8')));
const towns = waters.regions.flatMap((r) => r.names ?? []), sites = gliderSitesOf(waters);
const sun = createSun();
export const BIRTHS = waters.regions.flatMap((r) => (r.birthplaces ?? []).map((b) => ({ id: b.id, x: b.x, z: b.z })));

export const PILOT = Object.freeze({ radiusM: 30, joinM: 60, baseDeg: 30, kBank: 0.6, kRadiusM: 40 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// fly the scripted pilot (or hands off) for `seconds` through air; centre(y) → { x, z } the column at height y
export function flyPilot({ craft, air, groundY, centre, seconds = 120, pilot = 'circling', P = PILOT }) {
  const rec = { y0: craft.p.y, yMax: craft.p.y, joinedAt: null, ground: false };
  const airRec = { wx: 0, wy: 0, wz: 0, dw: 0 }, ctl = { pitch: 0, roll: 0 };
  let orbit = false, t = 0;
  for (let i = 0; i < seconds * 60; i++) {
    air.frame(craft.p);
    air.at(craft.p, airRec);
    airRec.dw = air.spanDiff(craft.p, craft.heading, craft.polar.spanM);
    if (pilot === 'circling') {
      const c = centre(craft.p.y), dx = craft.p.x - c.x, dz = craft.p.z - c.z, r = Math.hypot(dx, dz);
      if (!orbit && r < P.joinM) { orbit = true; rec.joinedAt = t; }
      const fromC = Math.atan2(dx, -dz);   // the bearing from the centre to the wing
      const want = orbit ? fromC + Math.PI / 2 + Math.atan((r - P.radiusM) / P.kRadiusM) : fromC + Math.PI;
      const e = wrap(want - craft.heading);
      const target = Math.max(-32 * DEG, Math.min(32 * DEG, (orbit ? P.baseDeg * DEG : 0) + P.kBank * e));
      ctl.roll = Math.max(-1, Math.min(1, (target - craft.bank) / 0.1));
    }
    stepFrame(craft, ctl, airRec, groundY, DT);
    t += DT;
    rec.yMax = Math.max(rec.yMax, craft.p.y);
    if (craft.ground) { rec.ground = true; break; }
  }
  rec.y1 = craft.p.y; rec.gain = rec.y1 - rec.y0; rec.t = t;
  return rec;
}

// the column's centre at height y from the air's motes cue for the launch pin, else the launch's eagle point
function columnCentre(air, eye, fallback) {
  const cues = [];
  return (y) => {
    const n = air.cues(eye(), cues, 6), k = cues.findIndex((c, i) => i < n && c.launch);
    if (k < 0) return fallback;
    const c = cues[k];
    return { x: c.x + c.leanX * (y - c.y0), z: c.z + c.leanZ * (y - c.y0) };
  };
}

// the air's at() and spanDiff(), or the no-lift mutant's: the same horizontal air with nothing rising or sinking
const still = (air, noLift) => (noLift
  ? { at: (p, o) => { air.at(p, o); o.wy = 0; return o; }, spanDiff: () => 0 }
  : { at: air.at, spanDiff: air.spanDiff });

// one start's Launch at an hour: the real terrain, the shared wind field, the sun, the Emerald Bay anchors
export function flyLaunch({ birth, hour, noLift = false, pilot = 'circling', seconds = 120, seed = 1 }) {
  const sunAt = (h) => ({ ...sun.sunAt(h) });
  const wind = new WindField({ seed, day: { hour } });
  const thermals = createThermals({ seed, height: heightAt, anchors: bayPlaces({ heightAt }, seed).thermals });
  const L = findLaunch({ from: birth, hour, height: heightAt, sunAt, cover, towns, sites, thermals, windAt: (x, z) => wind.sample(x, z, 0) });
  const h = L.hourTo ?? hour;
  let t = 0;
  const air = createAir({ windField: wind, windT: () => t, height: heightAt, thermals, sun: () => sunAt(h), hour: () => h, tReal: () => t, seed });
  air.frame(L.at.p);
  const w0 = air.at(L.at.p, {});
  const craft = createCraft('hang', { ...L.at, w: { x: w0.wx, y: w0.wy, z: w0.wz } });
  const groundY = (x, z) => Math.max(0, heightAt(x, z));
  const clocked = { frame: (p) => { air.frame(p); t += DT; }, ...still(air, noLift) };   // real seconds tick with the flight
  const centre = columnCentre(air, () => craft.p, { x: L.eagle.x, z: L.eagle.z });
  const rec = flyPilot({ craft, air: clocked, groundY, seconds, pilot, centre });
  return { birth: birth.id, hour, site: L.site.source, ...rec };
}

// the named scenarios: one fixed thermal on flat land 200 m up drifting with a uniform wind from 200° (as the launch pin
// does), the pilot 250 m above its source, 140 m short of the core: Allen's example, the pin's floor in full sun and at 3°
// of sun, and an ordinary cell at 18:45
export const SCENARIOS = Object.freeze([
  { id: 'allen', wStar: 2.56, zi: 1401 }, { id: 'pin-day', wStar: THERMALS.pin.w[1], zi: 900 },
  { id: 'pin-low-sun', wStar: THERMALS.pin.w[0], zi: 900 }, { id: 'evening-cell', wStar: 0.9, zi: 760 },
]);
export function flyScenario({ scenario, windMs, noLift = false, pilot = 'circling', seconds = 120 }) {
  const from = (200 * Math.PI) / 180, U = windMs, vx = -Math.sin(from) * U, vz = Math.cos(from) * U;
  const lean = THERMALS.lean.max * Math.min(1, U / THERMALS.lean.atMs);
  const th = { id: 1, kind: 'launch', sx: 0, sz: 0, sy: 200, cx: 0, cz: 0, wStar: scenario.wStar, zi: scenario.zi, zTop: scenario.zi, zRel: 0, amp: 1,
    leanX: U ? (vx / U) * lean : 0, leanZ: U ? (vz / U) * lean : 0 };
  let t = 0;
  const one = { T: THERMALS, near: (x, z, r, tr, h, s, e, out) => {
    Object.assign(out[0] ?? (out[0] = {}), th, { cx: vx * tr, cz: vz * tr });
    return 1;
  } };
  const air = createAir({ windField: { sample: () => ({ vx, vz, speed: U }) }, height: () => 200, thermals: one,
    sun: () => ({ x: 0, y: 1, z: 0, elevDeg: 60 }), hour: () => 13, tReal: () => t });
  const y = 450, cx = th.leanX * 250, cz = th.leanZ * 250;
  air.frame({ x: cx, y, z: cz });
  const w0 = air.at({ x: cx - 140, y, z: cz }, {});
  const craft = createCraft('hang', { p: { x: cx - 140, y, z: cz + 1.5 }, heading: Math.PI / 2, speedMs: 12.4, w: { x: w0.wx, y: w0.wy, z: w0.wz } });
  const clocked = { frame: (p) => { air.frame(p); t += DT; }, ...still(air, noLift) };
  const centre = (yy) => ({ x: vx * t + th.leanX * (yy - 200), z: vz * t + th.leanZ * (yy - 200) });
  return { scenario: scenario.id, windMs, ...flyPilot({ craft, air: clocked, groundY: () => 200, seconds, pilot, centre }) };
}

// LLD-1's A1 and A2: circle Allen's example thermal (w* 2.56, zi 1,401, its source at the lake) at a held 30° bank, 280 m
// up, centred or `offM` off centre: 30 s to settle, then the mean climb over 60 s (m/s)
export function circleClimb(offM) {
  const th = { id: 1, kind: 'launch', sx: 0, sz: 0, sy: 0, cx: 0, cz: 0, wStar: 2.56, zi: 1401, zTop: 1401, zRel: 0, amp: 1, leanX: 0, leanZ: 0 };
  const one = { T: THERMALS, near: (x, z, r, tr, h, s, e, out) => { Object.assign(out[0] ?? (out[0] = {}), th); return 1; } };
  const air = createAir({ windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, height: () => -100, thermals: one,
    sun: () => ({ x: 0, y: 1, z: 0, elevDeg: 60 }), hour: () => 13, tReal: () => 0, ceilM: 3000 });
  const polar = { ...POLARS.hang, bankMaxRad: 30 * DEG };
  const R = 29.6, craft = createCraft(polar, { p: { x: offM, y: 280, z: -R }, heading: Math.PI / 2, speedMs: 13, w: { x: 0, y: 0, z: 0 } });
  craft.bank = 30 * DEG;
  const a = { wx: 0, wy: 0, wz: 0, dw: 0 }, ctl = { pitch: 0, roll: 1 };
  let y30 = 0;
  for (let i = 0; i < 90 * 60; i++) {
    if (i === 30 * 60) y30 = craft.p.y;
    air.frame(craft.p); air.at(craft.p, a); a.dw = air.spanDiff(craft.p, craft.heading, polar.spanM);
    stepFrame(craft, ctl, a, () => -1e9, DT);
  }
  return (craft.p.y - y30) / 60;
}

export function runLog() {
  const starts = [], scen = [];
  for (const birth of BIRTHS) for (const hour of [12, 18.75]) {
    const lift = flyLaunch({ birth, hour }), none = flyLaunch({ birth, hour, noLift: true }), hands = flyLaunch({ birth, hour, pilot: 'hands' });
    starts.push({ birth: birth.id, hour, site: lift.site, gain: lift.gain, noLiftGain: none.gain, handsGain: hands.gain, joinedAt: lift.joinedAt });
  }
  for (const s of SCENARIOS) for (const w of [0, 4, 8]) {
    const lift = flyScenario({ scenario: s, windMs: w }), none = flyScenario({ scenario: s, windMs: w, noLift: true });
    scen.push({ scenario: s.id, windMs: w, gain: lift.gain, noLiftGain: none.gain });
  }
  const example = { sy: 0, wStar: 2.56, zi: 1401, zTop: 1401, zRel: 0, cx: 0, cz: 0, leanX: 0, leanZ: 0 };
  const allen = { T1: [0, 20, 40, 60, 80].map((r) => allenW(example, r, 280, 0, Infinity)), A1: circleClimb(0), A2: circleClimb(20) };
  return { starts, scenarios: scen, allen };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = runLog();
  const f = (v) => (v == null ? '–' : v.toFixed(1)).padStart(7);
  console.log('start         hour  site     gain  no-lift  hands  joined at (s)');
  for (const s of r.starts) console.log(`${s.birth.padEnd(13)} ${String(s.hour).padEnd(5)} ${s.site.padEnd(6)} ${f(s.gain)} ${f(s.noLiftGain)} ${f(s.handsGain)} ${f(s.joinedAt)}`);
  console.log('\nscenario      wind  gain  no-lift');
  for (const s of r.scenarios) console.log(`${s.scenario.padEnd(13)} ${String(s.windMs).padEnd(4)} ${f(s.gain)} ${f(s.noLiftGain)}`);
  console.log(`\nAllen's example: w at 0–80 m ${r.allen.T1.map((w) => w.toFixed(2)).join(' / ')}; circling at 30°: centred ${r.allen.A1.toFixed(2)} m/s, 20 m off ${r.allen.A2.toFixed(2)} m/s`);
  if (process.argv.includes('--fixture')) {
    const round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
    writeFileSync(FIXTURE, `${JSON.stringify(round(r), null, 1)}\n`);
    console.log(`wrote ${FIXTURE.slice(ROOT.length + 1)}`);
  }
}
