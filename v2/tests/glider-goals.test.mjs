// Emerald Bay's north wall and the light goals: the wall lifts 1.2 m/s or more at 40 m in the afternoon wind (so the glider's air
// keeps Sail's wind there: no veer); two hawks beat along it and peel off; a low pass flushes 6–10 jays from the crowns; the goals
// (Fannette, the wall's run, the day's best, a beach) each meet on a scripted path and not on a near miss, the end card's one line
// holds at most two, nothing is stored; the dial's tape and its best tick, the chart's ticks; the player answers with the eagle's
// call, the hawks and the jays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { WindField } from '../../src/sim/wind.js';
import { createAir } from '../sim/glider/lift.js';
import { THERMALS } from '../sim/thermals.js';
import { gliderSitesOf } from '../sim/regions.js';
import { createBirdSim, RIDGE_HAWKS, FLUSH } from '../sim/birds.js';
import { createGoals, GOALS } from '../sim/glider/goals.js';
import { airReading, aircraftSvg, paintAircraft, craftRow, tickPx, DIAL } from '../ui/aircraftDial.js';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';

const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
const sites = gliderSitesOf(waters), wall = sites.ridges.find((r) => r.id === 'emerald-north');
const pathLen = (p) => p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

test('the north wall lifts 1.2 m/s or more at 40 m along its run in the afternoon wind, so the glider\'s air there is Sail\'s wind', () => {
  assert.ok(wall && wall.side === 1 && pathLen(wall.path) >= GOALS.ridge.runM, `the wall ${pathLen(wall.path).toFixed(0)} m long`);
  for (const hour of [15, 16.5]) {
    const wind = new WindField({ seed: 1, day: { hour } });
    const air = createAir({ windField: wind, height: heightAt, thermals: { T: THERMALS, near: () => 0 }, sun: () => ({ x: 0, y: 1, z: 0, elevDeg: 50 }), hour: () => hour, tReal: () => 0 });
    const lift = wall.path.map(([x, z]) => { const p = { x, y: Math.max(0, heightAt(x, z)) + 40, z }; air.frame(p); air.at(p, {}); return air.view().terms.ridge; });
    const mean = lift.reduce((a, b) => a + b, 0) / lift.length;
    assert.ok(mean >= 1.2, `${hour}: ${mean.toFixed(2)} m/s mean (${lift.map((w) => w.toFixed(2)).join(' ')})`);
    assert.ok(lift.filter((w) => w >= 1.2).length >= 5, `${hour}: lift along most of it`);
  }
});

const bay = () => createBirdSim({ terrain: { heightAt }, seed: 1, boat: () => ({ x: 0, z: 0, heading: 0, sog: 0 }) });
const clock = new WeakMap();
const run = (B, s, cam = [3000, 50, 3000]) => { let t = clock.get(B) ?? 0; for (let k = 0; k < Math.round(s * 10); k++) B.update((t += 0.1), cam); clock.set(B, t); };

test('two hawks beat along the wall in its band, back and forth, after v1\'s cast; peeled off they climb away; null takes them off', () => {
  const A = bay(), B = bay();
  const n0 = B.birds.length;
  B.ridgeBeat({ path: wall.path, side: wall.side });
  assert.equal(B.birds.length, n0 + RIDGE_HAWKS.n, 'made after the cast');
  run(A, 1); run(B, 1);
  assert.deepEqual(B.draw.near.eagle.data.slice(0, 24 * B.draw.near.eagle.n), A.draw.near.eagle.data.slice(0, 24 * A.draw.near.eagle.n), 'v1\'s eagles as they were');
  const seen = [];
  for (let k = 0; k < 150; k++) { run(B, 1); seen.push(B.ridge.map((h) => [...h.pos])); }
  for (const frame of seen.slice(20)) for (const [x, y, z] of frame) {
    let d = Infinity;
    for (let i = 1; i < wall.path.length; i++) { const [ax, az] = wall.path[i - 1], [bx, bz] = wall.path[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); }
    assert.ok(d < 180, `a hawk ${d.toFixed(0)} m off the wall`);
    const over = y - Math.max(0, heightAt(x, z));
    assert.ok(over > 10 && over < 110, `a hawk ${over.toFixed(0)} m over the ground`);
  }
  for (const h of [0, 1]) {
    const xs = seen.map((f) => f[h][0]), turns = xs.filter((x, i) => i > 1 && (x - xs[i - 1]) * (xs[i - 1] - xs[i - 2]) < 0).length;
    assert.ok(Math.max(...xs) - Math.min(...xs) > 600, `hawk ${h} runs the wall`);
    assert.ok(turns >= 1, `hawk ${h} turns back at its end`);
  }
  assert.ok(B.draw.near.hawk.n + B.draw.far.hawk.n >= 0 && B.counts.hawk === RIDGE_HAWKS.n);
  const y0 = B.ridge.map((h) => h.pos[1]);
  assert.equal(B.peelOff(), true);
  run(B, 30);
  assert.ok(B.ridge.every((h, i) => h.mode === 'soar' && h.pos[1] > y0[i]), 'off the wall, climbing away');
  B.ridgeBeat({ path: wall.path, side: 1 }); B.ridgeBeat(null); run(B, 5);
  assert.ok(B.ridge.every((h) => h.mode === 'soar'), 'null: they leave it');
});

test('a low pass flushes 6–10 jays up out of the crowns and away from the track; they settle out of sight after their time', () => {
  const B = bay();
  const n = B.flush({ x: 500, y: 150, z: -900, ux: 0, uz: -1 });
  assert.ok(n >= FLUSH.n[0] && n <= FLUSH.n[1], `${n} jays`);
  const at0 = B.birds.filter((b) => b.name === 'jay' && b.mode === 'flush').map((b) => [...b.pos]);
  run(B, 1.5, [500, 160, -870]);
  const jays = B.birds.filter((b) => b.name === 'jay' && b.mode === 'flush');
  assert.equal(jays.length, n);
  jays.forEach((b, i) => { assert.ok(b.pos[1] > at0[i][1] + 1, 'up'); assert.ok(Math.hypot(b.pos[0] - 500, b.pos[1] - 160, b.pos[2] + 870) >= FLUSH.keepM - 1e-6, 'its floor from the eye'); });
  assert.ok(B.draw.near.jay.n + B.draw.far.jay.n > 0, 'drawn');
  run(B, FLUSH.lifeS + 8);
  assert.equal(B.flushed, 0, 'gone');
  assert.ok(B.flush({ x: 0, y: 100, z: 0 }) >= FLUSH.n[0], 'and again (the same birds)');
  assert.equal(B.birds.filter((b) => b.name === 'jay').length, FLUSH.max);
});

test('the goals: Fannette within 30 m over its top and 120 m of it, not 35 m over; the wall\'s run at 1.5 km within 60 m of the crowns, not at 70 m or broken; the line holds two; nothing stored', () => {
  const island = { x: 0, z: 0, topM: 28, name: 'Fannette Island' };
  const g = createGoals({ island, ridges: [wall] }), ids = (ev) => ev.map((e) => e.id);
  g.begin();
  assert.deepEqual(ids(g.step(0.1, { x: 0, z: 200, feetM: 50, overM: 50 })), [], 'far');
  assert.deepEqual(ids(g.step(0.1, { x: 0, z: 100, feetM: 28 + 35, overM: 35 })), [], '35 m over');
  assert.deepEqual(ids(g.step(0.1, { x: 0, z: 100, feetM: 28 + 25, overM: 25 })), ['island']);
  assert.deepEqual(ids(g.step(0.1, { x: 0, z: 90, feetM: 40, overM: 12 })), [], 'once a flight');
  // the wall's run: along the path 40 m over the crowns, out and back once (1.6 km), then a near miss at 70 m
  const fly = (gg, over, gapS = 0) => {
    const ev = [], pts = [];
    for (let i = 1; i < wall.path.length; i++) for (let t = 0; t < 1; t += 0.05) pts.push([wall.path[i - 1][0] + (wall.path[i][0] - wall.path[i - 1][0]) * t, wall.path[i - 1][1] + (wall.path[i][1] - wall.path[i - 1][1]) * t]);
    const route = gapS ? pts : [...pts, ...pts.slice().reverse()];
    const gapAt = Math.floor(pts.length / 2);   // a break in the middle of the first leg: neither part is 1.5 km
    route.forEach(([x, z], k) => { const gap = gapS && k === gapAt; ev.push(...gg.step(gap ? gapS : 1, { x: x + 50, z: z + 50, feetM: 300, overM: gap ? 999 : over })); });
    return ids(ev);
  };
  assert.deepEqual(fly(g, 40), ['ridge']);
  assert.equal(g.line(), 'Over Fannette Island. Ran the north wall of Emerald Bay.');
  const h = createGoals({ island, ridges: [wall] }); h.begin();
  assert.deepEqual(fly(h, 70), [], '70 m over the crowns');
  const k = createGoals({ island, ridges: [wall] }); k.begin();
  assert.deepEqual(fly(k, 40, GOALS.ridge.breakS + 1), [], 'broken at the far end');
  assert.equal(k.line(), null);
  // the best height: the highest of the session, kept across flights, never stored; a beach reached marks the chart
  assert.equal(createGoals({ island }).best, null);
  const b = createGoals({ island }); b.begin(); b.step(0.1, { x: 5000, z: 0, feetM: 400, overM: 300 }); b.step(0.1, { x: 5000, z: 0, feetM: 520, overM: 300 }); b.begin(); b.step(0.1, { x: 5000, z: 0, feetM: 300, overM: 200 });
  assert.equal(b.best, 520);
  b.land({ id: 'zephyr-beach-pier', name: 'Zephyr Cove\'s beach', centre: [13160, -6000] }); b.land(null);
  assert.deepEqual(b.reached, [{ id: 'zephyr-beach-pier', x: 13160, z: -6000 }]);
  assert.equal(b.line(), null, 'the beach is the card\'s own line');
});

test('the dial: a slim height tape with the height\'s mark and the day\'s best as an amber tick; the map\'s ticks heading up', () => {
  const row = craftRow('hang', { stallMs: 10, smoothMs: 15, vneMs: 23 });
  const R = airReading(row, { heightM: 550, bestM: 1100 });
  assert.ok(Math.abs(R.tapeY - (DIAL.tape.y0 + DIAL.tape.y1) / 2) < 0.01 && Math.abs(R.bestY - DIAL.tape.y1) < 1e-9);
  assert.equal(airReading(row, { heightM: 550 }).bestY, null, 'no best before a flight');
  assert.equal(airReading(row, { heightM: 600, bestM: 500 }).bestY, airReading(row, { heightM: 600 }).tapeY, 'a climb past it carries it');
  const attrs = {}, el = { querySelector: (q) => (attrs[q] ??= { a: {}, t: '', getAttribute(k) { return this.a[k] ?? null; }, setAttribute(k, v) { this.a[k] = v; }, set textContent(v) { this.t = v; }, get textContent() { return this.t; } }) };
  paintAircraft(el, R);
  assert.ok(attrs['.tb'].a.d.includes(` ${DIAL.tape.y1}H`), attrs['.tb'].a.d); assert.ok(attrs['.tn'].a.d.includes(` ${R.tapeY}l`), attrs['.tn'].a.d);
  assert.match(aircraftSvg(row), /class="tp"/);
  const view = { ox: 60, oy: 60, size: 120, rimM: 3000 };
  assert.deepEqual(tickPx(view, { x: 0, z: 0, heading: 0 }, { x: 0, z: -1000 }).map(Math.round), [60, 40], 'north, heading north: up');
  assert.deepEqual(tickPx(view, { x: 0, z: 0, heading: Math.PI / 2 }, { x: 0, z: -1000 }).map(Math.round), [40, 60], 'north, heading east: left');
  assert.equal(tickPx(view, { x: 0, z: 0, heading: 0 }, { x: 0, z: -3500 }), null, 'past the rim');
});

test('the player answers: the hawks on the wall at a launch, the eagle\'s call over Fannette, the jays on a low pass over the trees', () => {
  const sun = createSun(), spy = { ridge: [], call: [], flush: [] };
  const B = { state: { x: 210, z: 50 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: heightAt, windField: new WindField({ seed: 1, day: { hour: 15 } }), windT: () => 0, aloft: () => null, hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h),
    towns: [], seed: 1, sites, render: () => ({ update() {} }), services: () => null, reduced: () => false, veil: null, headless: true, aspect: () => 16 / 9, card: () => false,
    wheelOpen: () => false, played: () => 'boat', heli: () => null,
    birds: () => ({ ridgeBeat: (l) => spy.ridge.push(l), call: (w) => spy.call.push(w), flush: (f) => spy.flush.push(f), peelOff() {} }) });
  G.swap();
  assert.ok(spy.ridge.length === 1 && spy.ridge[0].path === wall.path, 'the hawks onto the wall');
  G.place({ x: 0, y: Math.max(0, heightAt(0, 0)) + 1 + 20, z: 100, heading: 0 });
  for (let i = 0; i < 60; i++) G.step(1 / 60);
  assert.deepEqual(spy.call, ['eagle'], 'the eagle calls once');
  // 12 m over the north wall's pines (the cover's 16 m stand)
  const x = -182, z = -1403;
  G.place({ x, y: heightAt(x, z) + 16 + 1 + 12, z, heading: Math.PI / 2 });
  for (let i = 0; i < 30; i++) G.step(1 / 60);
  assert.equal(spy.flush.length, 1, 'the jays once');
  assert.ok(spy.flush[0].ux > 0.6, 'away along the track (east, the wind on it)');
  G.back({ cut: true });
  assert.equal(spy.ridge.at(-1), null, 'off the wall when you leave');
});
