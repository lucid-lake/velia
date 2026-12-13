// The glider's arcade flight (v2/sim/glider/arcade.js) against the fun bars, by a scripted pilot (tests/helpers/gliderPilot.mjs) per
// craft: 300 m lost in 12 s with the brake, a mark 2 km off and 300 m lower reached inside a minute without flying past it, the 180°
// turn inside the craft's time; a dive and its pull-up giving back 80 to 90 % of the height; the brake that never speeds the craft up;
// flow from flying low; no stall; never stuck hands off for 3 minutes from any start; the arcade's air (lift columns, the stronger
// ridge); the same inputs giving the same flight. PRO's flight (flight.js) keeps its own tests (glider-flight, para-flight,
// sailplane-flight).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ARCADE from '../sim/glider/arcade.js';
import { ARC, arcadeSpeeds, createCraft, stepFrame, airspeed } from '../sim/glider/arcade.js';
import { POLARS } from '../sim/glider/polars.js';
import { createAir, LIFT, ARCADE_LIFT } from '../sim/glider/lift.js';
import { createThermals } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';
import { findLaunch } from '../sim/glider/launch.js';
import { createCover } from '../sim/glider/cover.js';
import { gliderSitesOf } from '../sim/regions.js';
import { heightAt } from '../../src/sim/terrain.js';
import { drop, turn180, reach, dipReturn } from './helpers/gliderPilot.mjs';

const M = { kind: 'arcade', ...ARCADE }, CRAFTS = ['para', 'hang', 'sailplane'], DT = 1 / 60, DEG = Math.PI / 180;
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0 });
const SKY = () => -1e9;
const craftAt = (id, o = {}) => createCraft(id, { p: { x: 0, y: o.y ?? 1000, z: 0 }, heading: 0, speedMs: o.speedMs ?? arcadeSpeeds(id).cruiseMs, w: { x: 0, y: 0, z: 0 } });

test('the fun bars: 300 m lost in 12 s with the brake; a mark 2 km off and 300 m lower reached inside 60 s, never flown past by more than 50 m; the 180° turn inside the craft\'s time', () => {
  for (const id of CRAFTS) {
    const d = drop(M, id, { brake: 1 });
    assert.ok(d.s <= 12, `${id}: 300 m in ${d.s.toFixed(1)} s with the brake`);
    assert.ok(d.vEndKmh <= ARCADE.ARCADE[id].cruise + 1, `${id}: no speed gained on the drop (${d.vEndKmh.toFixed(0)} km/h)`);
    const r = reach(M, id, { start: { x: 0, y: 330, z: 0 }, target: { x: 0, y: 30, z: -2000 }, groundY: () => 0, nearAt: (x, y) => y });
    assert.ok(r.s != null && r.s < 60, `${id}: the mark in ${r.s?.toFixed(1)} s`);
    assert.ok(r.overM <= 50 && !r.landed, `${id}: ${r.overM.toFixed(0)} m past it, landed ${r.landed}`);
    const t = turn180(M, id);
    assert.ok(t <= ARCADE.ARCADE[id].turnS, `${id}: 180° in ${t.toFixed(2)} s, its row ${ARCADE.ARCADE[id].turnS} s`);
  }
});

test('Emerald Bay: from its launch to Fannette Island, 924 m off and 636 m lower over real ground, inside 40 s in every craft', () => {
  const g = (x, z) => Math.max(0, heightAt(x, z));
  for (const id of CRAFTS) {
    const r = reach(M, id, { start: { x: -650, y: 714, z: -657 }, target: { x: 0, y: 78, z: 0 }, groundY: g, nearAt: (x, y, z) => y - g(x, z) });
    assert.ok(r.s != null && r.s < 40 && r.overM <= 50 && !r.landed, `${id}: ${r.s?.toFixed(1)} s, ${r.overM.toFixed(0)} m past, landed ${r.landed}`);
  }
});

test('energy: a dive and its full pull-up give back 80 to 90 % of the height lost', () => {
  for (const id of CRAFTS) { const k = dipReturn(M, id); assert.ok(k >= 0.8 && k <= 0.9, `${id}: ${(k * 100).toFixed(1)} %`); }
});

test('the brake: the speed never grows while it is held, the drop is 10 m/s on its own and the craft sinks at up to 28 m/s with the nose down too', () => {
  for (const id of CRAFTS) {
    for (const pitch of [0, 0.5, 1]) {
      const c = craftAt(id); let V = airspeed(c), sink = 0;
      for (let i = 0; i < 600; i++) {
        stepFrame(c, { pitch, roll: 0, brake: 1 }, STILL, SKY, DT);
        if (i > 30) assert.ok(airspeed(c) <= V + 1e-9, `${id} pitch ${pitch}: ${airspeed(c)} after ${V} at tick ${i}`);
        V = airspeed(c); sink = -c.v.y;
      }
      if (pitch === 0) assert.ok(sink > 10 && sink < 12, `${id}: the brake alone sinks ${sink.toFixed(2)} m/s`);
      if (pitch === 1) assert.ok(Math.abs(sink - ARC.dropMs) < 0.5, `${id}: brake and full dive sink ${sink.toFixed(2)} m/s`);
    }
  }
});

test('flow: low over the water it fills and holds the top speed level; away from the surface it empties and the speed eases back to cruise', () => {
  for (const id of CRAFTS) {
    const S = arcadeSpeeds(id), c = craftAt(id, { y: 11 });
    for (let i = 0; i < 60 * 30; i++) stepFrame(c, { pitch: 0, roll: 0 }, { ...STILL, near: c.p.y - 1 }, () => 0, DT);
    assert.ok(c.flow > 0.99 && Math.abs(airspeed(c) - S.topMs) < 0.5, `${id}: flow ${c.flow.toFixed(2)}, ${(airspeed(c) * 3.6).toFixed(0)} km/h`);
    assert.ok(c.p.y > 8 && c.p.y < 16, `${id}: level low over the lake at ${c.p.y.toFixed(1)} m`);
    const hi = craftAt(id, { y: 11 }); hi.flow = 1;
    for (let i = 0; i < 60 * 60; i++) stepFrame(hi, { pitch: 0, roll: 0 }, STILL, SKY, DT);
    assert.ok(hi.flow === 0 && Math.abs(airspeed(hi) - S.cruiseMs) < 0.3, `${id}: high, flow ${hi.flow}, ${(airspeed(hi) * 3.6).toFixed(0)} km/h`);
  }
});

test('no stall: a full pull held for a minute climbs, then never takes the speed under 0.7 of the floor: the nose eases down by itself to a glide', () => {
  for (const id of CRAFTS) {
    const S = arcadeSpeeds(id), c = craftAt(id);
    let low = Infinity, up = false;
    for (let i = 0; i < 3600; i++) { stepFrame(c, { pitch: -1, roll: 0 }, STILL, SKY, DT); low = Math.min(low, airspeed(c)); up ||= c.gamma > 15 * DEG; }
    assert.ok(low >= 0.7 * S.floorMs - 1e-9 && up && c.gamma < 0 && c.stall === 0, `${id}: lowest ${(low * 3.6).toFixed(1)} km/h, climbed ${up}, the path at the end ${(c.gamma / DEG).toFixed(2)}°`);
  }
});

test('the floor of lift: under 60 m, slow and with no flow, the sink is held to 0.3 m/s; the brake or a dive takes it away', () => {
  for (const id of CRAFTS) {
    const S = arcadeSpeeds(id), c = craftAt(id, { y: 30, speedMs: S.floorMs * 1.1 });
    for (let i = 0; i < 120; i++) stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => 0, DT);
    assert.ok(-(c.v.y + c.w.y) <= ARC.floorSinkMs + 0.05, `${id}: sink ${(-c.v.y).toFixed(2)} m/s`);
    const b = craftAt(id, { y: 30, speedMs: S.floorMs * 1.1 });
    for (let i = 0; i < 60; i++) stepFrame(b, { pitch: 0, roll: 0, brake: 1 }, STILL, () => 0, DT);
    assert.ok(-b.v.y > 5, `${id}: the brake still drops it (${(-b.v.y).toFixed(1)} m/s)`);
  }
});

test('the arcade\'s air: a working thermal is a lift column of 8 to 12 m/s where PRO\'s air gives under 5; the ridge lifts 2.5 times as hard', () => {
  const sun = createSun(), thermals = createThermals({ seed: 1, height: heightAt });
  let tR = 0;
  const wind = { sample: () => ({ vx: 0, vz: 0, speed: 0 }) };
  const air = (L) => createAir({ windField: wind, height: heightAt, thermals, sun: () => sun.sunAt(14), hour: () => 14, tReal: () => tR, seed: 1, L, gusts: false });
  const arc = air(ARCADE_LIFT), pro = air(LIFT), out = {}, cues = [];
  let found = 0;
  for (const p of [{ x: -650, y: 700, z: -657 }, { x: 210, y: 700, z: 50 }]) {
    arc.frame(p); pro.frame(p);
    for (let i = 0, n = arc.cues(p, cues, 8, 1000); i < n; i++) {
      const q = cues[i], at = { x: q.x + q.leanX * 150, y: q.y0 + 150, z: q.z + q.leanZ * 150 };
      const a = arc.at(at, out).wy, b = pro.at(at, out).wy;
      if (!(b > 0.5)) continue;
      found++;
      assert.ok(a >= 8 && a <= 12 && b < 5, `column ${q.id}: arcade ${a.toFixed(2)} m/s, PRO ${b.toFixed(2)} m/s`);
    }
  }
  assert.ok(found >= 3, `${found} working cores sampled`);
  // the ridge: a wind-facing slope (the Carson Range's west face over Sand Harbor in a 6 m/s westerly) lifts 2.5 times as hard
  const west = { sample: () => ({ vx: 6, vz: 0, speed: 6 }) }, none = { near: () => 0, T: thermals.T };
  const rid = (L) => createAir({ windField: west, height: heightAt, thermals: none, sun: () => sun.sunAt(14), hour: () => 14, tReal: () => 0, seed: 1, L, gusts: false });
  const ra = rid(ARCADE_LIFT), rp = rid(LIFT), face = { x: 15323, y: Math.max(0, heightAt(15323, -27946)) + 400, z: -27946 };
  ra.frame(face); rp.frame(face); ra.at(face, out); const ridA = ra.ridge; rp.at(face, out); const ridP = rp.ridge;
  assert.ok(ridP > 0.3 && Math.abs(ridA - Math.min(ARCADE_LIFT.ridge.max, 2.5 * ridP)) < 1e-6, `ridge: arcade ${ridA.toFixed(2)}, PRO ${ridP.toFixed(2)} m/s`);
});

test('never stuck: hands off for 3 minutes from every start\'s launch and from 25 m over the water there on four headings at the floor speed, the craft is still flying', () => {
  const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
  const cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8')));
  const towns = waters.regions.flatMap((r) => r.names ?? []), sites = gliderSitesOf(waters), sun = createSun();
  const births = waters.regions.flatMap((r) => r.birthplaces ?? []), g = (x, z) => Math.max(0, heightAt(x, z));
  const calm = { sample: () => ({ vx: 0, vz: 0, speed: 0 }) };
  for (const id of CRAFTS) for (const b of births) for (const start of ['launch', 0, 1, 2, 3]) {
    const thermals = createThermals({ seed: 1, height: heightAt });
    let tR = 0;
    const air = createAir({ windField: calm, height: heightAt, thermals, sun: () => sun.sunAt(12), hour: () => 12, tReal: () => tR, seed: 1, L: ARCADE_LIFT });
    const L = start === 'launch' ? findLaunch({ from: b, hour: 12, height: heightAt, sunAt: (h) => ({ ...sun.sunAt(h) }), cover, towns, sites, thermals, polar: POLARS[id] }) : null;
    const at = L ? L.at : { p: { x: b.x, y: g(b.x, b.z) + 25, z: b.z }, heading: (start * Math.PI) / 2, speedMs: arcadeSpeeds(id).floorMs };
    const c = createCraft(id, { p: at.p, heading: at.heading, speedMs: at.speedMs, w: { x: 0, y: 0, z: 0 } }), rec = {}, hands = { pitch: 0, roll: 0 };
    for (let t = 0; t < 180; t += DT) {
      air.frame(c.p, POLARS[id]); air.feel(c.p, c.heading, c.bank, POLARS[id], rec);
      const over = c.p.y - c.polar.footM - g(c.p.x, c.p.z);
      rec.near = over < ARC.flowM ? over : Infinity;
      stepFrame(c, hands, rec, g, DT); tR += DT;
      assert.ok(!c.contact.touched && !c.ground, `${id} from ${b.id} ${start}: touched the ground at ${t.toFixed(1)} s`);
    }
  }
});

test('the landing: only the brake held near the surface arms it; let go above 3 m it stands down, let go under it the craft glides in unless fast', () => {
  const Z = ARC.settle;
  for (const id of CRAFTS) {
    const S = arcadeSpeeds(id), foot = POLARS[id].footM, at = (h, o) => craftAt(id, { y: h + foot, ...o });
    const c = at(40);
    for (let i = 0; i < 30; i++) stepFrame(c, { pitch: 0, roll: 0, brake: 1 }, STILL, () => 0, DT);
    assert.equal(c.settle, false, `${id}: the brake at 40 m does not arm it`);
    const lo = at(Z.topM - 2);
    for (let i = 0; i < 10; i++) stepFrame(lo, { pitch: 0, roll: 0, brake: 1 }, STILL, () => 0, DT);
    assert.equal(lo.settle, true, `${id}: armed by the brake under ${Z.topM} m`);
    for (let i = 0; i < 30; i++) stepFrame(lo, { pitch: 0, roll: 0 }, STILL, () => 0, DT);
    assert.equal(lo.settle, false, `${id}: let go over ${Z.fullM} m, stood down`);
    const slow = at(Z.fullM - 1, { speedMs: S.cruiseMs }), fast = at(Z.fullM - 1, { speedMs: S.topMs });
    for (const k of [slow, fast]) for (let i = 0; i < 15; i++) stepFrame(k, { pitch: 0, roll: 0, brake: i < 10 ? 1 : 0 }, STILL, () => 0, DT);
    assert.ok(slow.settle && !fast.settle, `${id}: let go under ${Z.fullM} m: at cruise armed ${slow.settle}, at the top ${fast.settle}`);
  }
});

test('the guard never banks a low tip into the ground: hands off at the floor speed 5 m over a flat meadow, every craft comes down on its feet', () => {
  for (const id of CRAFTS) {
    const S = arcadeSpeeds(id), P = POLARS[id], c = craftAt(id, { y: 5 + P.footM, speedMs: S.floorMs * 1.05 });
    let low = Infinity;
    for (let t = 0; t < 60 && !c.contact.touched && !c.contact.tip; t += DT) {
      stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => 0, DT);
      low = Math.min(low, c.p.y + P.wingUpM - (P.spanM / 2) * Math.sin(Math.abs(c.bank)));
    }
    assert.ok(!c.contact.tip && low > ARC.guard.tipM / 2, `${id}: the low tip ${low.toFixed(2)} m over the meadow${c.contact.tip ? ', struck' : ''}`);
  }
});

test('drop, then run: the brake held from 300 m down to 25 or 15 m over the lake, then let go (hands off or weaving), flies on low and flow takes it well past cruise', () => {
  for (const id of CRAFTS) for (const rel of [25, 15]) for (const weave of [false, true]) {
    const S = arcadeSpeeds(id), c = craftAt(id, { y: 300 + POLARS[id].footM }), hOf = () => c.p.y - POLARS[id].footM;
    const air = () => ({ ...STILL, near: hOf() < ARC.flowM ? Math.max(0, hOf()) : Infinity });
    while (hOf() > rel) stepFrame(c, { pitch: 0, roll: 0, brake: 1 }, air(), () => 0, DT);
    let top = 0;
    for (let i = 0; i < 60 * 30 && !c.contact.touched; i++) {
      stepFrame(c, { pitch: 0, roll: weave ? (i % 360 < 180 ? 0.5 : -0.5) : 0 }, air(), () => 0, DT);
      top = Math.max(top, airspeed(c));
    }
    const what = `${id}, let go at ${rel} m${weave ? ', weaving' : ''}`;
    assert.ok(!c.contact.touched && hOf() > 5, `${what}: still flying, ${hOf().toFixed(1)} m up`);
    assert.ok(top > 1.4 * S.cruiseMs && c.flow > 0.8, `${what}: ${(top * 3.6).toFixed(0)} km/h at best (cruise ${(S.cruiseMs * 3.6).toFixed(0)}), flow ${c.flow.toFixed(2)}`);
  }
});

test('determinism: the same inputs give the same flight, bit for bit', () => {
  const fly = () => {
    const c = craftAt('hang', { y: 400 });
    for (let i = 0; i < 3000; i++) {
      stepFrame(c, { pitch: Math.sin(i / 90), roll: Math.cos(i / 70), brake: i % 500 < 120 ? 1 : 0 }, { ...STILL, wy: (i % 300) / 100, near: (i % 400) / 20 }, () => 0, DT);
    }
    return [c.p.x, c.p.y, c.p.z, c.v.x, c.v.y, c.v.z, c.bank, c.flow, c.drop];
  };
  assert.deepEqual(fly(), fly());
});

test('hands off, the guard reads the crowns: a tall stand on low ground ahead (an island\'s pines) is cleared by 15 m or turned away from, never flown into', () => {
  // the island 600 m north: 5 m of ground, its pines' tops 43 m over the lake, 120 m round
  const isle = (x, z) => Math.hypot(x, z + 600), ground = (x, z) => (isle(x, z) < 130 ? 5 : 0), crowns = (x, z) => (isle(x, z) < 120 ? 43 : ground(x, z));
  const over = (id, y, read) => {
    const c = craftAt(id, { y });
    let min = Infinity;
    for (let i = 0; i < 60 / DT; i++) {
      if (read) stepFrame(c, { pitch: 0, roll: 0 }, STILL, ground, DT, crowns); else stepFrame(c, { pitch: 0, roll: 0 }, STILL, ground, DT);
      if (isle(c.p.x, c.p.z) < 120) min = Math.min(min, c.p.y - c.polar.footM - crowns(c.p.x, c.p.z));
    }
    return min;
  };
  for (const id of ['hang', 'para']) for (const y of [50, 60, 70, 80, 100]) {
    const m = over(id, y, true);
    assert.ok(m >= 15, `${id} from ${y} m: ${m === Infinity ? 'turned away' : `${m.toFixed(1)} m over the pines`}`);
  }
  assert.ok(over('hang', 70, false) < 0, 'the ground alone: into the pines');
});

test('hands off over a level forest at the height the guard keeps over its crowns, the craft flies straight on: no turn away from the crowns it is over', () => {
  // 30 m pines on 5 m ground everywhere: turning cannot find lower crowns, and the guard's 25 m over them is already kept
  for (const id of ['hang', 'para']) for (const speed of ['floorMs', 'cruiseMs']) {
    const c = craftAt(id, { y: 56, speedMs: arcadeSpeeds(id)[speed] });
    let turn = 0;
    for (let i = 0; i < 10 / DT; i++) { stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => 5, DT, () => 35); turn = Math.max(turn, Math.abs(c.heading) / DEG); }
    assert.ok(turn < 5, `${id} at its ${speed}: turned ${turn.toFixed(1)} deg`);
  }
});
