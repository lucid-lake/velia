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

test('with the glider on the wall the pair ride with it: ahead of the wing at the chase camera\'s distance (16 px or more at 1x), in its frame beside the wing, banking in S-turns, against the water behind them', () => {
  const B = bay(), len = pathLen(wall.path), wing = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  // the wing along the wall at 15 m/s, about 90 m over the ground, 60 m out from the line toward the lake; the hang glider's chase camera 13.5 m behind and 7.5 m up, looking 15° down (sim/gliderCam.js GCAM.chase)
  const at = (s) => { let d = s; for (let i = 1; i < wall.path.length; i++) { const [ax, az] = wall.path[i - 1], [bx, bz] = wall.path[i], l = Math.hypot(bx - ax, bz - az); if (d <= l) return { x: ax + (bx - ax) * d / l, z: az + (bz - az) * d / l, ux: (bx - ax) / l, uz: (bz - az) / l }; d -= l; } return null; };
  // (a smooth flight: it steers for the line's point 150 m ahead, 60 m out, turning at 12°/s at most, as a wing turns)
  const DEG = Math.PI / 180, off = (d) => { const q = at(d); return [q.x - q.uz * wall.side * 60, q.z + q.ux * wall.side * 60]; };
  let s = 100, t = 0, hd = null;
  const place = () => {
    if (hd == null) { const [x, z] = off(s), [x1, z1] = off(s + 10); Object.assign(wing, { x, z }); hd = Math.atan2(x1 - x, z1 - z); }
    const [ax, az] = off(Math.min(len - 1, s + 150)), want = Math.atan2(ax - wing.x, az - wing.z), e = Math.atan2(Math.sin(want - hd), Math.cos(want - hd));
    hd += Math.max(-1.2 * DEG, Math.min(1.2 * DEG, e));   // 12°/s at most, in 0.1 s steps
    Object.assign(wing, { vx: Math.sin(hd) * 15, vz: Math.cos(hd) * 15 }); wing.x += wing.vx * 0.1; wing.z += wing.vz * 0.1;
    const want_y = Math.max(0, heightAt(wing.x, wing.z)) + 90; wing.y = wing.y ? wing.y + Math.max(-1.5, Math.min(1.5, want_y - wing.y)) * 0.1 : want_y;   // a glide's 1.5 m/s at most up or down
    return [wing.x - Math.sin(hd) * 13.5, wing.y + 7.5, wing.z - Math.cos(hd) * 13.5];
  };
  B.ridgeBeat({ path: wall.path, side: wall.side, wing: () => wing });
  const px = [], lake = [], roll = [0, 0];
  for (let k = 0; k < 400 && s < len - 150; k++) {
    s += 1.5; const cam = place(); B.update((t += 0.1), cam);
    if (k < 150) continue;   // 15 s to take their places
    for (const [i, h] of B.ridge.entries()) {
      roll[i] = Math.max(roll[i], Math.abs(h.roll));
      const [x, y, z] = h.pos, d = Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
      assert.ok(d >= 40 && d <= 60, `a hawk ${d.toFixed(0)} m from the camera`);
      assert.ok(y < cam[1] - 4, `a hawk ${(cam[1] - y).toFixed(0)} m under the camera`);
      assert.ok((x - wing.x) * wing.vx + (z - wing.z) * wing.vz > 0, 'ahead of the wing');
      // in the frame (50° lens, 16:9: 39.7° across each side, 25° up and down round the 15° look down), 35° or less across, clear of the wing at its centre
      const along = ((x - cam[0]) * wing.vx + (z - cam[2]) * wing.vz) / 15, across = ((x - cam[0]) * wing.vz - (z - cam[2]) * wing.vx) / 15;
      const az = Math.atan2(Math.abs(across), along) / (Math.PI / 180), el = Math.atan2(y - cam[1], Math.hypot(along, across)) / (Math.PI / 180) + 15;
      assert.ok(az < 35 && az > 8 && Math.abs(el) < 20, `a hawk ${az.toFixed(1)}° across, ${el.toFixed(1)}° up from the frame's centre`);
      px.push((1.24 / (2 * d * Math.tan(25 * Math.PI / 180))) * 720);
      const k0 = cam[1] / (cam[1] - y);   // the line from the camera through the hawk, on down to the lake's level
      lake.push(heightAt(cam[0] + (x - cam[0]) * k0, cam[2] + (z - cam[2]) * k0) < 0);
    }
  }
  assert.ok(px.length > 200 && Math.min(...px) >= 16, `the hawks ${Math.min(...px).toFixed(1)} px across at the least (50° lens, 720 px)`);
  assert.ok(roll.every((r) => r > 15 * Math.PI / 180), `their banks in the S-turns: ${roll.map((r) => (r * 180 / Math.PI).toFixed(0)).join('°, ')}° (their wings seen, not their edge)`);
  assert.ok(lake.filter(Boolean).length / lake.length > 0.9, `${lake.filter(Boolean).length} of ${lake.length}: the water behind them`);
  // a cut of the wing's (a relaunch further along the wall): they meet it ahead again within 10 s, not a long chase
  wing.x += 600 * wing.vx / 15; wing.z += 600 * wing.vz / 15;
  for (let k = 0; k < 100; k++) { const cam = [wing.x - wing.vx / 15 * 13.5, wing.y + 7.5, wing.z - wing.vz / 15 * 13.5]; B.update((t += 0.1), cam); wing.x += wing.vx * 0.1; wing.z += wing.vz * 0.1; }
  for (const h of B.ridge) assert.ok(Math.hypot(h.pos[0] - wing.x, h.pos[2] - wing.z) < 80, `a hawk ${Math.hypot(h.pos[0] - wing.x, h.pos[2] - wing.z).toFixed(0)} m from the wing after its cut`);
  // the glider gone from the wall: they beat along it again
  B.update((t += 0.1), [3000, 50, 3000]); wing.x = 6000; wing.z = 6000;
  for (let k = 0; k < 300; k++) B.update((t += 0.1), [3000, 50, 3000]);
  assert.ok(B.ridge.every((h) => h.mode === 'ridge'), 'on the wall again');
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

test('the goals: Fannette within 30 m over its top and 120 m of it, not 35 m over; the wall\'s run at 1.5 km within 60 m of the crowns, not at 70 m, broken or circling in one place; the line holds two; nothing stored', () => {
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
  // circling by the wall for 10 min (a 100 m circle on the line's middle): it covers 200 m of the wall, never a run
  const c = createGoals({ island, ridges: [wall] }); c.begin();
  const mid = wall.path[Math.floor(wall.path.length / 2)], circ = [];
  for (let i = 0; i < 600; i++) { const a = i * 0.25; circ.push(...c.step(1, { x: mid[0] + 100 * Math.cos(a), z: mid[1] + 100 * Math.sin(a), feetM: 300, overM: 40 })); }
  assert.deepEqual(ids(circ), [], 'circling in one place by the wall');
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
  assert.ok(Math.abs(R.tapeX - (DIAL.tape.x0 + DIAL.tape.x1) / 2) < 0.01 && Math.abs(R.bestX - DIAL.tape.x1) < 1e-9);
  assert.equal(airReading(row, { heightM: 550 }).bestX, null, 'no best before a flight');
  assert.equal(airReading(row, { heightM: 600, bestM: 500 }).bestX, airReading(row, { heightM: 600 }).tapeX, 'a climb past it carries it');
  const attrs = {}, el = { querySelector: (q) => (attrs[q] ??= { a: {}, t: '', getAttribute(k) { return this.a[k] ?? null; }, setAttribute(k, v) { this.a[k] = v; }, set textContent(v) { this.t = v; }, get textContent() { return this.t; } }) };
  paintAircraft(el, R);
  assert.ok(attrs['.tb'].a.d.startsWith(`M${DIAL.tape.x1} `), attrs['.tb'].a.d); assert.ok(attrs['.tn'].a.d.startsWith(`M${R.tapeX} `), attrs['.tn'].a.d);
  assert.match(aircraftSvg(row), /class="tp"/);
  // the tick reads at 1x as a height, not a speed: 4 units or more long (5 px on the 170 px dial), between the height's window and the
  // tape, down to the height's mark under it, and 10 units (13 px) or more from every number of the speed scale
  const svg = aircraftSvg(row), [, bx, y0, y1] = attrs['.tb'].a.d.match(/^M([\d.]+) ([\d.]+)V([\d.]+)$/).map(Number), mark = +attrs['.tn'].a.d.match(/^M[\d.]+ ([\d.]+)/)[1];
  const win = svg.match(/<rect class="win" x="[\d.]+" y="([\d.]+)"[^>]*height="([\d.]+)"/).slice(1).map(Number), foot = win[0] + win[1];
  const nums = [...svg.matchAll(/<text class="sl" x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [+m[1], +m[2] - 2.9]);
  const near = Math.min(...nums.map(([x, y]) => Math.hypot(x - bx, y - (y0 + y1) / 2)));
  assert.ok(y1 - y0 >= 4 && y0 >= foot + 0.8 && y1 <= mark && near >= 10,
    `the tick ${y0} to ${y1} at x ${bx}, the window's foot ${foot}, the mark at ${mark}, the nearest number ${near.toFixed(1)}`);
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
