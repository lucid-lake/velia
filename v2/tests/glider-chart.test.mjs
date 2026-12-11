// The chart follows the activity, the glider's part (sim/glider/chartAir.js, sim/trail.js, ui/chart/flightLayer.js, the chartplotter's
// drawMap with sea false, chartActions' Back to the boat): the reach from the polar, honest about the wind; a ridge works only with
// the wind onto its face; the beaches the touchdown grades sand; the track; the drawing (a ring at the reach, a band only on a working
// ridge, a ring a thermal); the status in metres, never knots; the dials' map without the sailor's marks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POLARS, steadyGlide, RHO0 } from '../sim/glider/polars.js';
import { bestGlide, reachRing, ridgeInto, beachCells, RIDGE_WORKS_MS } from '../sim/glider/chartAir.js';
import { beachAt } from '../sim/glider/cover.js';
import { createTrail, TRAIL } from '../sim/trail.js';
import { drawFlight, drawPlayerMark, flightStatus, flightState, flightTag, tagAt, tagBox, craftBox, CRAFT_LOOK } from '../ui/chart/flightLayer.js';
import { chartActions } from '../ui/chart/chartActions.js';
import { CRAFTS, CRAFT_MARKS } from '../ui/crafts.js';
import { MARKS } from '../ui/activityMarks.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

test('bestGlide: the most distance per height any steady glide of the craft gives (a scan of the polar agrees)', () => {
  for (const P of Object.values(POLARS)) {
    const b = bestGlide(P, RHO0);
    let scan = 0;
    for (let cl = P.clFast; cl <= P.clMax; cl += 0.001) scan = Math.max(scan, steadyGlide(P, cl, RHO0).glide);
    assert.ok(Math.abs(b.glide - scan) < 0.01 * scan, `${P.id}: ${b.glide.toFixed(2)} vs the scan's ${scan.toFixed(2)}`);
    assert.ok(Math.abs(b.sinkMs - steadyGlide(P, b.cl, RHO0).sinkMs) < 1e-9, `${P.id}: its sink is the polar's at that CL`);
  }
  assert.ok(bestGlide(POLARS.sailplane, RHO0).glide > 30 && bestGlide(POLARS.para, RHO0).glide < 10, 'the sailplane goes far, the paraglider stays local');
});

test('reachRing: the height × the best glide, carried downwind over the glide\'s time; none at the lake', () => {
  const best = bestGlide(POLARS.hang, RHO0), still = reachRing({ x: 100, z: -50, heightM: 500, best });
  assert.deepEqual([still.x, still.z], [100, -50]); assert.ok(Math.abs(still.r - 500 * best.glide) < 1e-9);
  const t = 500 / best.sinkMs, w = reachRing({ x: 100, z: -50, heightM: 500, best, wind: { vx: 4, vz: -2 } });
  assert.ok(Math.abs(w.x - (100 + 4 * t)) < 1e-9 && Math.abs(w.z - (-50 - 2 * t)) < 1e-9 && w.r === still.r, 'the same ring moved with the air mass');
  assert.equal(reachRing({ x: 0, z: 0, heightM: 0, best }), null);
});

test('ridgeInto: the wind onto the face (side 1: the right of the path\'s way), negative off it; the band works from RIDGE_WORKS_MS', () => {
  const wall = { path: [[0, 0], [1000, 0], [2000, 0]], side: 1 };   // the way east: the right of it is south (+z), the face looks south
  assert.equal(ridgeInto(wall, { vx: 0, vz: -6 }), 6, 'a south wind (blowing north) onto the south face');
  assert.equal(ridgeInto(wall, { vx: 0, vz: 6 }), -6, 'a north wind is off it');
  assert.equal(ridgeInto({ ...wall, side: -1 }, { vx: 0, vz: 6 }), 6, 'the other side');
  assert.equal(Math.abs(ridgeInto(wall, { vx: 5, vz: 0 })), 0, 'along it: no lift');
  assert.ok(RIDGE_WORKS_MS > 0);
});

test('beachCells: the cells the touchdown grades sand (gentle, 0 to 2.5 m, at the water), none inland or under the lake', () => {
  const height = (x) => (x < 0 ? -5 : x * 0.02);   // a gentle shore at x = 0, rising 2 m per 100 m
  const cells = beachCells({ height, beachAt, x: 0, z: 0, radiusM: 400, stepM: 40 });
  assert.ok(cells.length > 0 && cells.every(([x]) => x >= 0 && x < 125), `the beach strip only (${cells.length} cells, x ${Math.min(...cells.map((c) => c[0]))} to ${Math.max(...cells.map((c) => c[0]))})`);
  assert.equal(beachCells({ height: () => 300, beachAt, x: 0, z: 0, radiusM: 400 }).length, 0, 'a hillside: none');
  assert.equal(beachCells({ height, beachAt, urbanAt: () => 1, x: 0, z: 0, radiusM: 400 }).length, 0, 'a town\'s shore: none');
});

test('the trail: a point every 1.5 s once it is 20 m on, the oldest dropped past its length; cleared for a new flight', () => {
  const tr = createTrail();
  tr.step(0.016, 0, 0);
  for (let i = 1; i <= 90; i++) tr.step(1 / 60, i * 0.1, 0);   // 1.5 s at 6 m/s: 9 m, under minM
  assert.equal(tr.points.length, 1, 'a hover adds nothing');
  for (let i = 1; i <= 600; i++) tr.step(1 / 60, 9 + i * 0.5, 0);   // 10 s at 30 m/s
  assert.ok(tr.points.length >= 6 && tr.points.length <= 8, `${tr.points.length} points over 10 s at 30 m/s`);
  // each step a due check (2 s apart): a point kept only from 20 m on
  const gap = createTrail();
  gap.step(2, 0, 0); gap.step(2, 19.9, 0); gap.step(2, 20.1, 0);
  assert.deepEqual(gap.points.map((p) => p.x), [0, 20.1], '19.9 m on: dropped; 20.1 m on: kept');
  const small = createTrail({ ...TRAIL, max: 3 });
  for (let i = 0; i < 10; i++) small.step(2, i * 100, 0);
  assert.deepEqual(small.points.map((p) => p.x), [700, 800, 900]);
  small.clear(); assert.equal(small.points.length, 0);
});

// a 2D context that records what is drawn
function recorder(own = {}) {
  const calls = [];
  const g = new Proxy({ calls, ...own }, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]); }), set: (t, k, v) => { calls.push([`=${String(k)}`, v]); return true; } });
  return g;
}
const F0 = { craft: 'hang', x: 0, z: 0, heading: 0, heightM: 640.4, aglM: 420.2, varioMs: 1.24, track: [{ x: -500, z: 0 }, { x: -200, z: 0 }],
  thermals: [{ x: 100, z: 100, strength: 0.8, launch: true }, { x: -300, z: 50, strength: 0.3, launch: false }],
  ridges: [{ id: 'w', path: [[0, 0], [1000, 0]], side: 1, intoMs: 6, works: true }], fields: [{ id: 'f', centre: [500, 500], into: 90, lengthM: 200, widthM: 40 }],
  beaches: [[10, 10], [50, 10]], launch: { x: -100, z: -100, facingDeg: 180 }, reach: { x: 20, z: 0, r: 4000 } };
const opt = (o = {}) => ({ toPx: (x, z) => [x / 10, z / 10], mpp: 10, I: (a) => `i${a}`, E: (a) => `e${a}`, ...o });

test('drawFlight: the reach a ring at its radius, a thermal a ring each, the launch\'s word on the full chart; boxes kept clear', () => {
  const g = recorder(), boxes = drawFlight(g, F0, opt({ label: true }));
  const arcs = g.calls.filter((c) => c[0] === 'arc');
  assert.ok(arcs.some((c) => c[1] === 2 && c[2] === 0 && c[3] === 400), 'the reach: 4 km at 10 m a px, about its centre');
  assert.equal(arcs.filter((c) => c[3] === 7).length, 4, 'two thermals, each its 70 m core: its glow and its outer ring');
  assert.equal(arcs.filter((c) => Math.abs(c[3] - 7 * 0.58) < 1e-9).length, 2, 'and an inner ring each');
  assert.equal(arcs.filter((c) => c[3] === 1.5).length, 2, 'two beach dots');
  assert.equal(arcs.filter((c) => c[3] === 2.5).length, 2, 'each on its navy edge');
  assert.ok(g.calls.some((c) => c[0] === 'fillText' && c[1] === 'Launch'), 'the launch named');
  assert.ok(boxes.length >= 4, 'the field, the thermals and the launch keep their room');
  const dials = recorder(); drawFlight(dials, F0, opt({ track: true }));
  assert.ok(!dials.calls.some((c) => c[0] === 'fillText'), 'the dials\' map: no words');
  assert.equal(drawFlight(recorder(), null, opt()).length, 0, 'no flight: nothing');
});

test('drawFlight: the beaches thin to a dot a 5 px gap; the thermal\'s glow fades to its edge', () => {
  const g = recorder(); drawFlight(g, { ...F0, thermals: [], fields: [], launch: null, reach: null, ridges: [], beaches: [[0, 0], [10, 0], [20, 0], [100, 0]] }, opt());
  assert.equal(g.calls.filter((c) => c[0] === 'arc' && c[3] === 1.5).length, 2, 'cells 1 px apart: one dot; 10 px off: its own');
  const stops = [], grad = { addColorStop: (o, c) => stops.push([o, c]) };
  const h = recorder({ createRadialGradient: (...a) => (a[5] === 7 ? grad : null) });
  drawFlight(h, { ...F0, thermals: [F0.thermals[0]], fields: [], launch: null, reach: null, ridges: [], beaches: [] }, opt());
  assert.deepEqual(stops.map((s) => s[0]), [0, 1]); assert.equal(stops[1][1], 'i0', 'clear at the core\'s edge');
  assert.ok(h.calls.some((c) => c[0] === '=fillStyle' && c[1] === grad), 'the glow fills the core');
});

test('drawFlight: the launch\'s word right of its ramp, left where the mark sits there, gone where both would touch it', () => {
  const words = (avoid) => { const g = recorder(); drawFlight(g, { ...F0, thermals: [], fields: [], beaches: [], ridges: [], reach: null }, opt({ label: true, avoid })); return g.calls; };
  const said = (c) => c.filter((k) => k[0] === 'fillText' && k[1] === 'Launch').map((k) => k[2]);
  assert.deepEqual(said(words([])), [-10 + 6 + 5], 'free: right of the ramp');
  assert.deepEqual(said(words([[0, -14, 30, -6]])), [-10 - 6 - 5], 'the mark on its right: left of it');
  assert.deepEqual(said(words([[-60, -14, 30, -6]])), [], 'the mark on both sides: the word yields');
});

test('the craft\'s mark: the hero, about twice the sloop\'s length, on a soft navy halo; its box holds it', () => {
  globalThis.Path2D ??= class { constructor(d) { this.d = d; } };   // node has none: the marks' paths as their d
  const g = recorder({ createRadialGradient: () => null });
  drawPlayerMark(g, 'craft', { craft: 'hang' }, [100, 100], 0, 1.3, (a) => `e${a}`, (a) => `a${a}`);
  assert.ok(g.calls.some((c) => c[0] === 'arc' && c[3] === CRAFT_LOOK.haloR * 1.3), 'the halo');
  assert.ok(g.calls.some((c) => c[0] === 'scale' && Math.abs(c[1] - 1.3 * CRAFT_LOOK.scale) < 1e-9), 'the mark at its scale');
  assert.ok(24 * CRAFT_LOOK.scale * 1.3 >= 2 * 13 * 1.3, 'as long as two sloops');
  const fills = (craft) => { const r = recorder({ createRadialGradient: () => null }); drawPlayerMark(r, 'craft', { craft }, [0, 0], 0, 1.3, (a) => `e${a}`, (a) => `a${a}`); return r.calls.filter((c) => c[0] === 'fill' && c[1]).map((c) => c[1].d); };
  assert.equal(fills('hang').length, 1, 'the hang glider\'s closed delta: its faint fill');
  assert.ok(fills('hang').every((d) => /z/i.test(d)));
  assert.deepEqual(fills('para'), [], 'the canopy\'s open arc: no fill');
  const b = craftBox([100, 100], 1.3);
  assert.ok(b[2] - b[0] >= 21 * CRAFT_LOOK.scale * 1.3 && b[0] < 100 && b[2] > 100, `its box ${b}`);
});

test('drawFlight: a ridge with the wind onto it gets its lift band; off the wind only a dashed crest', () => {
  const fills = (into) => { const g = recorder(); drawFlight(g, { ...F0, thermals: [], fields: [], beaches: [], launch: null, reach: null, ridges: [{ ...F0.ridges[0], intoMs: into, works: into >= RIDGE_WORKS_MS }] }, opt()); return g.calls; };
  assert.equal(fills(RIDGE_WORKS_MS + 1).filter((c) => c[0] === 'fill').length, 1, 'working: the band');
  const off = fills(RIDGE_WORKS_MS - 1);
  assert.equal(off.filter((c) => c[0] === 'fill').length, 0, 'off: no band');
  assert.ok(off.some((c) => c[0] === 'setLineDash' && c[1].length), 'off: a dashed crest');
});

test('the status under the craft: its height over the lake and the ground and its climb, in metres; never knots', () => {
  assert.equal(flightStatus(F0), '640 m · 420 m AGL · +1.2 m/s');
  assert.equal(flightStatus({ ...F0, varioMs: -0.86 }), '640 m · 420 m AGL · −0.9 m/s');
  assert.ok(!/kn/.test(flightStatus(F0)));
  assert.deepEqual(flightState(F0), { craft: 'hang', status: flightStatus(F0), thermals: 2, ridges: [{ id: 'w', intoMs: 6, works: true }], fields: 1, beaches: 2, launch: true, reach: 4000, track: 2 });
  assert.equal(flightState(null), null);
});

test('each craft has its own top-view mark for the chart', () => {
  for (const [id] of CRAFTS) assert.ok(MARKS[CRAFT_MARKS[id]], `${id}: ${CRAFT_MARKS[id]}`);
  assert.equal(new Set(Object.values(CRAFT_MARKS)).size, CRAFTS.length, 'three different marks');
});

test('Back to the boat: Tessie\'s own way while she is played; the activity switch\'s for another (the glider)', () => {
  const log = [], svc = (m) => ({ get: (n) => m[n] ?? null });
  const tessie = { active: true, back: () => log.push('tessie') }, acts = { leave: () => log.push('switch') };
  assert.ok(chartActions(svc({ tessiePlay: tessie, activities: acts, played: { played: true } })).backToBoat().ok);
  assert.ok(chartActions(svc({ tessiePlay: { ...tessie, active: false }, activities: acts, played: { played: true } })).backToBoat().ok);
  assert.deepEqual(log, ['tessie', 'switch']);
  assert.equal(chartActions(svc({})).backToBoat().ok, false);
});

test('the dials\' map for the glider: drawMap with sea false reads no anchorage, mark or area', async () => {
  installDom();
  const { createChartplotter } = await import('../../src/ui/chartplotter.js');
  const reads = { anc: 0, areas: 0 };
  const cp = createChartplotter({ terrain: { heightAt: () => -20 }, boat: () => ({ x: 0, z: 0, heading: 0, sog: 0 }),
    anchorages: () => { reads.anc++; return [{ x: 0, z: 0, name: 'A cove' }]; }, areas: () => { reads.areas++; return []; },
    glance: () => ({ rimM: 3200, up: 'north', place: 'Sail' }) });
  const cv = document.createElement('canvas');
  cp.drawMap(cv, { x: 0, z: 0, size: 160, rimM: 3000, up: 'head', at: 0.5, sea: false });
  assert.deepEqual(reads, { anc: 0, areas: 0 }, 'the glider\'s map: the ground and the landmarks only');
  cp.drawMap(cv, { x: 0, z: 0, size: 160, rimM: 3000, up: 'head', at: 0.5 });
  assert.ok(reads.anc === 1 && reads.areas >= 1, `Tessie's sonar map as before (${JSON.stringify(reads)})`);
  cp.dispose();
});

test('the status sits under the mark, over it near the foot, and stays clear of the panel and the edges', () => {
  const t = flightStatus(F0), ins = { left: 300, right: 0, bottom: 0 };
  assert.deepEqual(tagAt([700, 300], t, 1280, 720, ins), [700, 328]);
  assert.deepEqual(tagAt([700, 690], t, 1280, 720, ins), [700, 662], 'near the foot: above');
  const [x] = tagAt([310, 300], t, 390, 844, ins);
  assert.ok(x - (t.length * 6.6) / 2 >= 300, `beside the panel: the words start past it (${x})`);
  assert.ok(tagAt([1275, 300], t, 1280, 720, ins)[0] + (t.length * 6.6) / 2 <= 1280, 'at the right edge: inside');
});

test('the status keeps clear of every box: under, over, right, left; where all touch, the least', () => {
  const t = flightStatus(F0), ins = { left: 300, right: 0, bottom: 0, top: 0 }, w = 160, at = [700, 300];
  const clear = (q, boxes) => { const b = tagBox(q, t, w); return boxes.every((k) => b[2] <= k[0] || b[0] >= k[2] || b[3] <= k[1] || b[1] >= k[3]); };
  const under = [690, 320, 710, 340], over = [690, 260, 710, 280], right = [800, 295, 810, 305];
  assert.deepEqual(tagAt(at, t, 1280, 720, ins, { w, boxes: [under] }), [700, 272], 'a thermal under: over the mark');
  const side = tagAt(at, t, 1280, 720, ins, { w, boxes: [under, over] });
  assert.ok(side[1] === 300 && side[0] > 700 && clear(side, [under, over]), `under and over taken: right (${side})`);
  const left = tagAt(at, t, 1280, 720, ins, { w, boxes: [under, over, right] });
  assert.ok(left[1] === 300 && left[0] < 700 && clear(left, [under, over, right]), `and the right: left (${left})`);
  const r = 30, far = tagAt(at, t, 1280, 720, ins, { w, r });
  assert.equal(far[1], 300 + r + 10, 'r: past the mark\'s own room');
  const band = [0, 290, 1280, 345], small = [690, 260, 710, 285];
  assert.deepEqual(tagAt(at, t, 1280, 720, ins, { w, boxes: [band, small] }), [700, 272], 'every one touches: the one touching least (over)');
  const b = tagBox([700, 300], t, w);
  assert.deepEqual(b, [617, 291, 783, 309]);
});

test('flightTag: the full chart\'s status clear of the room, the mark and the boat\'s quiet mark; none without a flight', () => {
  const at = [700, 300], mark = craftBox(at, 1.3), o = { at, mark, W: 1280, H: 720, ins: { left: 300 }, measure: (t) => t.length * 6 };
  const free = flightTag(F0, { ...o, room: [], points: [] });
  assert.equal(free.text, flightStatus(F0)); assert.equal(free.w, free.text.length * 6);
  assert.ok(free.at[1] > mark[3] && free.room.some((b) => b[0] === Math.round(mark[0] * 10) / 10), `under the mark (${free.at}), the mark in its room`);
  const boat = flightTag(F0, { ...o, room: [], points: [{ kind: 'second', px: 700, py: free.at[1] }, { kind: 'place', px: 700, py: 270 }] });
  assert.ok(boat.at[1] < at[1], `the boat under it: over the mark (${boat.at})`);
  assert.equal(flightTag(null, { ...o }), null);
  assert.deepEqual(free.lines, [free.text], 'room for it: one line');
  const narrow = flightTag(F0, { ...o, at: [345, 400], mark: craftBox([345, 400], 1.3), W: 390, H: 844, room: [], points: [] });
  assert.deepEqual(narrow.lines, ['640 m', '420 m AGL', '+1.2 m/s'], 'a narrow window past the panel: a reading a line');
  assert.ok(narrow.box[0] >= 300 && narrow.box[2] <= 390 && narrow.box[3] - narrow.box[1] === 18 + 2 * 15, `inside the free chart, three lines tall (${narrow.box})`);
});
