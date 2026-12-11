// The ridge line at Launch (v2/sim/glider/ridgeLine.js, launch.js): the rule on a path (60 m or more over the crowns, 100 m or
// less over them for 8 s, the column's edge met at 4–6 s), the start a heading's glide asks for, the launch pin's floor (as wide and
// strong low down as at a fifth of its depth), every craft from every start at 12:00 and 18:45 hands off for 2 min never within
// 15 m of the crowns, the ground or the lake, and the dive's line on the skipper's line once after the first 100 m climbed from a
// ridge line, never from the plain pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightAt } from '../../src/sim/terrain.js';
import { WindField } from '../../src/sim/wind.js';
import { RIDGE, ridgeOf, clearOf, climbOf, ridgeTrack, crownsOf, circleRoll } from '../sim/glider/ridgeLine.js';
import { allenW, THERMALS } from '../sim/thermals.js';
import { createCover } from '../sim/glider/cover.js';
import { flyLaunch, BIRTHS } from '../../tools/glider/flightlog.mjs';
import { createGliderPlayer, TIPS } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { readFileSync } from 'node:fs';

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

test('the crowns from the cover table: 16 m x the forest share where it is 0.5 or more; the ground elsewhere; the lake at 0', () => {
  const cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8'))), c = {};
  const at = crownsOf(cover, heightAt), x = 15323, z = -27946;   // the forest over Sand Harbor
  cover.coverOf(x, z, c);
  assert.ok(Math.abs(at(x, z) - (heightAt(x, z) + 16 * c.forest)) < 1e-9);
  assert.equal(crownsOf(cover, () => -20)(x, z), 0);
  assert.equal(crownsOf({ coverOf: (_x, _z, o) => Object.assign(o, { known: true, forest: 0.49 }) }, () => 100)(0, 0), 100);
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

// (the hang glider's runs are the flight log's: glider-log.test.mjs; the sailplane's circle, 90 m round at its speed, is wider than a
// launch column low over the trees, so it keeps the tow's release where the circling pilot would not climb from the ridge line)
test('every craft from every start at 12:00 and 18:45: hands off for 2 min never within 15 m of the crowns, the ground or the lake; the paraglider mostly on the ridge line', () => {
  for (const [craft, most] of [['para', 10], ['sailplane', 0]]) {
    let ridged = 0;
    for (const birth of BIRTHS) for (const hour of [12, 18.75]) {
      const r = flyLaunch({ birth, hour, pilot: 'hands', craft });
      assert.ok(r.clear >= RIDGE.clearM, `${craft} ${birth.id} ${hour}: ${r.clear.toFixed(1)} m`);
      assert.equal(r.ground, false);
      if (r.ridge) ridged++;
    }
    assert.ok(ridged >= most, `${craft}: ${ridged} of 14 on the ridge line`);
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
