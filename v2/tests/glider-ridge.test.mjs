// The ridge line at Launch (v2/sim/glider/ridgeLine.js, launch.js): the rule on a path (60 m or more over the crowns, 100 m or
// less over them for 8 s, the column's edge met at 4–6 s), the start a heading's glide asks for, the launch pin's floor (as wide and
// strong low down as at a fifth of its depth), the sweep's nearest starts hands off for 2 min never within 15 m of the crowns the page
// draws, the ground or the lake, and the dive's line on the skipper's line once after the first 100 m climbed from a
// ridge line, never from the plain pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightAt } from '../../src/sim/terrain.js';
import { WindField } from '../../src/sim/wind.js';
import { RIDGE, ridgeOf, clearOf, climbOf, ridgeTrack, canopyOf, circleRoll } from '../sim/glider/ridgeLine.js';
import { createCanopyTop } from '../sim/glider/canopyTop.js';
import { decodeForest } from '../forest/format.js';
import { drawnTrees } from '../../tools/glider/drawnTrees.mjs';
import { gunzipSync } from 'node:zlib';
import { allenW, THERMALS } from '../sim/thermals.js';
import { flyLaunch, BIRTHS } from '../../tools/glider/flightlog.mjs';
import { createGliderPlayer, TIPS } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { readFileSync } from 'node:fs';

const FOREST = decodeForest(gunzipSync(readFileSync(new URL('../forest/data/trees.vft', import.meta.url))));

// a 20 s path every RIDGE.everyS at 12 m/s over the ground: over(t) m over the surface, wood everywhere, the column dCore(t) m away
const pathOf = (over, dCore, wood = () => true) => Array.from({ length: RIDGE.lookS / RIDGE.everyS + 1 }, (_, i) => { const t = i * RIDGE.everyS; return { t, x: 12 * t, y: 300 - t, z: 0, over: over(t), wood: wood(t), dCore: dCore(t) }; });
const edgeAt = (s) => (t) => 300 - (300 - RIDGE.edgeM + 1) * Math.min(1, t / s);   // the column's edge reached just before s

test('the rule: 60 m or more everywhere, 100 m or less over the crowns for 8 s, the edge met at 4–6 s; each side of each line', () => {
  assert.equal(ridgeOf(pathOf(() => 80, edgeAt(5))).ok, true);
  assert.equal(ridgeOf(pathOf((t) => (t > 15 ? 59 : 80), edgeAt(5))).ok, false, 'under 60 m once');
  assert.equal(ridgeOf(pathOf((t) => (t < 8 ? 90 : 120), edgeAt(5))).ok, true, '8 s within 100 m');
  assert.equal(ridgeOf(pathOf((t) => (t < 7.75 ? 90 : 120), edgeAt(5))).ok, false, '7.75 s within 100 m');
  assert.equal(ridgeOf(pathOf(() => 80, edgeAt(5), (t) => t < 5)).ok, false, 'low over bare ground does not count');
  assert.equal(ridgeOf(pathOf(() => 80, edgeAt(3.5))).ok, false, 'the edge at 3.5 s');
  assert.equal(ridgeOf(pathOf(() => 80, edgeAt(6.5))).ok, false, 'the edge at 6.5 s');
  assert.equal(ridgeOf(pathOf(() => 80, () => Infinity)).ok, false, 'no column');
  const hang = pathOf(() => 80, edgeAt(5)).map((s) => ({ ...s, x: s.t * 7 }));
  assert.equal(ridgeOf(hang).ok, false, '140 m over the ground in 20 s: hanging in the wind');
  assert.equal(ridgeOf(hang.map((s) => ({ ...s, x: s.t * 8.5 }))).ok, true, '170 m');
  assert.equal(clearOf(pathOf((t) => 80 - t, edgeAt(5))), 60);
  assert.equal(climbOf([{ y: 300 }, { y: 372 }]), 72);
});

test('the start a heading asks for: over a wooded 0.25 slope along its contour it starts minM + padM over the crowns; bare ground gives none', () => {
  const surface = (x, z) => 200 + 0.25 * z + 16, wood = () => true, core = { x: 0, z: 0 };
  const tr = ridgeTrack({ core, heading: Math.PI / 2, side: 1, V: 12, sink: 1, footM: 1, surface, wood });
  assert.ok(tr, 'a contour line');
  assert.ok(Math.abs(tr.lowS - (RIDGE.lookS + RIDGE.everyS)) < 1e-9, `low the whole way: ${tr.lowS}`);
  assert.ok(Math.abs(tr.p.y - 1 - (surface(tr.p.x, tr.p.z) + RIDGE.minM + RIDGE.padM + 1 * RIDGE.lookS)) < 1e-6, 'its height: clear at the end of its sink');
  // the core passed circleM on her right, its edge met at metS's middle
  const along = Math.sqrt(RIDGE.edgeM ** 2 - RIDGE.circleM ** 2) + 12 * 5;
  assert.ok(Math.abs(tr.p.x - (core.x - along)) < 1e-6 && Math.abs(tr.p.z - (core.z - RIDGE.circleM)) < 1e-6, JSON.stringify(tr.p));
  assert.equal(ridgeTrack({ core, heading: Math.PI / 2, side: 1, V: 12, sink: 1, surface, wood: () => false }), null);
  assert.equal(ridgeTrack({ core, heading: 0, side: 1, V: 12, sink: 1, surface: (x, z) => 200 - 0.6 * z, wood }), null, 'straight up a steep slope');
  assert.equal(ridgeTrack({ core, heading: Math.PI / 2, side: 1, V: 12, sink: 1, wind: { vx: -5, vz: 0 }, surface, wood }), null, 'into a 5 m/s wind');
});

test('the canopy a wing flies over: the highest crown at the point or 10 m to a side; a gap in a stand is under its canopy', () => {
  const pine = (x, z) => (Math.hypot(x - 8, z) < 4 ? 140 : 100);   // one 40 m crown 8 m east of the point, ground 100 m up
  const at = canopyOf(pine);
  assert.equal(pine(0, 0), 100, 'the point itself: the ground between crowns');
  assert.equal(at(0, 0), 140, 'the crown beside it');
  assert.equal(at(-30, 0), 100, 'open ground 30 m off');
  assert.equal(RIDGE.nearM, 10);
});

test('the drawn trees for the node runs (tools/glider/drawnTrees.mjs) are the page\'s crowns: over the lidar stand round Emerald Bay the canopy\'s own surface from the same records; the rules\' trees outside it', () => {
  const T = drawnTrees({ birth: 'fannette', height: heightAt });
  // the lidar's records in a box on the bay's west slope, on the ground under each (the place pass), through canopyTop
  const f = new Float32Array(FOREST.inst.buffer), keep = [];
  for (let q = 0; q < FOREST.n; q++) if (f[4 * q] >= -1300 && f[4 * q] < -900 && f[4 * q + 1] >= -200 && f[4 * q + 1] < 200) keep.push(q);
  const recs = new Uint32Array(keep.length * 4), rf = new Float32Array(recs.buffer);
  keep.forEach((q, k) => { rf[4 * k] = f[4 * q]; rf[4 * k + 1] = f[4 * q + 1]; rf[4 * k + 2] = heightAt(f[4 * q], f[4 * q + 1]); recs[4 * k + 3] = (FOREST.inst[4 * q + 3] | (1 << 23)) >>> 0; });
  const top = createCanopyTop({ height: heightAt, cover: { coverOf: (x, z, o) => Object.assign(o, { forest: 0 }) } });
  top.setTrees(recs);
  let n = 0, tall = 0, best = 0;
  for (let x = -1250; x < -950; x += 7.3) for (let z = -150; z < 150; z += 7.9) {
    if (heightAt(x, z) < 1) continue;
    n++;
    assert.ok(Math.abs(T.at(x, z) - top.at(x, z)) < 0.05, `${x}, ${z}: ${T.at(x, z)} vs ${top.at(x, z)}`);
    const over = T.at(x, z) - heightAt(x, z);
    if (over > 16) tall++;
    best = Math.max(best, over);
  }
  assert.ok(n > 500 && tall > 0.05 * n && best > 30, `${tall} of ${n} points under crowns over 16 m (the cover's stand-in's height), the tallest ${best.toFixed(1)} m`);
  // Tahoe City's rules (lod.js REGIONS: 9 + 30 u^1.25 m, its tall pines over the town): crowns well past the stand-in's 16 m on its wooded slope
  const tc = drawnTrees({ birth: 'tahoe-city', height: heightAt });
  best = 0;
  for (let x = -3000; x < -2000; x += 6) best = Math.max(best, tc.crown(x, -24900) - heightAt(x, -24900));
  assert.ok(best > 24, `Tahoe City's tallest crown on the line (the stand-in's 16 m): ${best.toFixed(1)} m`);
});

test('the launch pin keeps a fifth of its depth\'s width and strength low down; a house thermal does not', () => {
  const pin = { sy: 0, cx: 0, cz: 0, leanX: 0, leanZ: 0, wStar: 4, zi: 900, zTop: 900, zRel: 0, floorQ: THERMALS.pin.floorQ };
  const house = { ...pin, floorQ: 0 }, y = THERMALS.pin.floorQ * 900;
  for (const r of [0, 20, 40]) assert.ok(Math.abs(allenW(pin, r, 50, 0, Infinity) - allenW(pin, r, y, 0, Infinity)) < 1e-9, `${r} m out`);
  assert.ok(allenW(house, 30, 50, 0, Infinity) < 0.5 * allenW(pin, 30, 50, 0, Infinity), 'the house thermal is narrow at 50 m');
  assert.equal(allenW(pin, 0, -1, 0, Infinity), 0, 'nothing under its source');
});

test('the circling pilot turns toward the column, then round it on its turning side', () => {
  const st = { orbit: false }, craft = { p: { x: 100, z: 0 }, heading: 0, bank: 0 };
  assert.ok(circleRoll(craft, { x: 0, z: 0 }, st) < 0 && !st.orbit, 'far, heading north east of it: turn left toward it');
  craft.p.x = 30; craft.heading = Math.PI;
  assert.ok(circleRoll(craft, { x: 0, z: 0 }, st) > 0 && st.orbit, 'near: joined, banked right');
  const fast = { orbit: false }, sail = { p: { x: 70, z: 0 }, heading: Math.PI, bank: 30 * Math.PI / 180, v: { x: 0, y: 0, z: 23 } };
  circleRoll(sail, { x: 0, z: 0 }, fast);
  assert.ok(fast.orbit, 'a sailplane at 23 m/s joins at twice its own circle (93 m), not at 60 m');
});

// the sweep's sample (the whole sweep: slow/glider-ridge.slow.mjs; the hang glider's runs are the flight log's, glider-log.test.mjs): the
// starts nearest the 15 m line over the drawn crowns (the paraglider at Tahoe City and the Narrows at 18:45, at Zephyr Cove at 15:00), and
// the sailplane's ridge-line start (Sand Harbor at 18:45: its 90 m circle is wider than a young column low over the trees, so it mostly
// keeps the tow's release); each hands off for 2 min never within 15 m of the crowns, the ground or the lake, never down
test('the sweep\'s nearest starts: hands off for 2 min never within 15 m of the crowns, the ground or the lake; the sailplane\'s ridge-line start too', () => {
  for (const [craft, id, hour, ridge] of [['para', 'tahoe-city', 18.75, true], ['para', 'narrows', 18.75, true], ['para', 'zephyr-cove', 15, true],
    ['para', 'zephyr-cove', 12, true], ['sailplane', 'sand-harbor', 18.75, true]]) {
    const r = flyLaunch({ birth: BIRTHS.find((b) => b.id === id), hour, pilot: 'hands', craft });
    assert.ok(r.clear >= RIDGE.clearM, `${craft} ${id} ${hour}: ${r.clear.toFixed(1)} m`);
    assert.equal(r.ground, false, `${craft} ${id} ${hour}: down`);
    assert.equal(r.ridge, ridge, `${craft} ${id} ${hour}: on the ridge line`);
  }
});

test('the dive\'s line once after the first 100 m climbed from a ridge-line launch; never from the plain pose', () => {
  const sun = createSun(), notes = [];
  const run = (birth, hour) => {
    const wind = new WindField({ seed: 1, day: { hour } }), B = { state: { x: birth.x, z: birth.z }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
    const G = createGliderPlayer({ B, height: heightAt, windField: wind, windT: () => 0, aloft: () => null, hour: () => hour, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1,
      render: () => ({ update() {} }), services: () => ({ get: (k) => (k === 'hint' ? { note: (t, a, b, o) => notes.push(o.kind), away() {} } : null) }), reduced: () => false, veil: null, headless: true,
      aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null });
    notes.length = 0;
    G.swap();
    const L = G.stats().launch, c = G.craft;
    G.step(1 / 60);
    G.place({ x: c.p.x, y: L.at.y + TIPS.dive.climbM - 2, z: c.p.z, heading: c.heading });
    for (let i = 0; i < 30; i++) G.step(1 / 60);
    const before = notes.filter((k) => k === TIPS.dive.kind).length;
    G.place({ x: c.p.x, y: L.at.y + TIPS.dive.climbM + 2, z: c.p.z, heading: c.heading });
    for (let i = 0; i < 120; i++) G.step(1 / 60);
    return { ridge: L.ridge, before, after: notes.filter((k) => k === TIPS.dive.kind).length };
  };
  const sh = run(BIRTHS.find((b) => b.id === 'sand-harbor'), 12);
  assert.deepEqual(sh, { ridge: true, before: 0, after: 1 });
  const fn = run(BIRTHS.find((b) => b.id === 'fannette'), 12);
  assert.deepEqual(fn, { ridge: false, before: 0, after: 0 });
});

test('afternoon sailplane approaches join lift above the local slope and gain height in a turn', () => {
  for (const id of ['fannette', 'zephyr-cove', 'sand-harbor']) {
    const r = flyLaunch({ birth: BIRTHS.find(b => b.id === id), hour: 16.5, craft: 'sailplane' });
    assert.ok(r.ridge && r.y0 >= 850 && r.y0 <= THERMALS.ceilM - THERMALS.ceilFadeM, id);
    assert.ok(r.joinedAt != null && r.joinedAt <= RIDGE.lookS, id);
    assert.ok(r.gain >= RIDGE.climbM && !r.ground && r.clear >= 150, id);
  }
});
