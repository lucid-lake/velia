// Free flight's start rings (sim/glider/startRings.js, sim/flightCourses.js startRingOf): every course flown on the level loaded
// that allows the craft has one; the craft flown through one, from either side, begins its course; a course begun there is the same
// course (the pilot's result from the ring is its par, a crash before a gate respawns at the ring); the air eases from the lake's to
// the course's; the rings are the gates' own slim ring, a little larger, drawn only outside a course; their names fade in with the
// distance; the sailplane cannot fly The Narrows, so it has no ring for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { createCover } from '../sim/glider/cover.js';
import { COURSES, courseOf, startRingOf, START_RING } from '../sim/flightCourses.js';
import { startsFor, createRingWatch } from '../sim/glider/startRings.js';
import { createGame, GAME } from '../sim/glider/game.js';
import { flyCourse, stillWorld } from '../sim/glider/coursePilot.js';
import { easedAir } from '../sim/glider/courseAir.js';
import { POLARS, steadyGlide } from '../sim/glider/polars.js';
import { startSegments, createGates, GATES, MAX_GATE_SEGMENTS } from '../render/gates.js';
import { SEG_FLOATS, LINE_METRIC } from '../render/raceLines.js';
import { nameAt, RING_NAMES } from '../ui/startRings.js';
import { courseEndModel } from '../ui/gliderGame.js';
import { gliderSitesOf } from '../sim/regions.js';
import { releaseOf } from '../sim/hillLaunch.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const W = stillWorld({ height: heightAt, cover: createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8'))) });
const fly = (course, craft, o = {}) => flyCourse(course, craft, { height: heightAt, surfaceAt: W.surfaceAt, nearAt: W.nearAt, landing: W.landing(), ...o });
const DEG = Math.PI / 180;

test('a start ring per course for the craft flown, on the level loaded only: the hang glider at Emerald Bay has three, the paraglider two, the sailplane none', () => {
  const here = (c) => c.birth === 'fannette';
  assert.deepEqual(startsFor('hang', here).map((g) => g.id), ['narrows', 'pine-skim', 'tea-time']);
  assert.deepEqual(startsFor('para', here).map((g) => g.id), ['narrows', 'tea-time']);
  assert.deepEqual(startsFor('sailplane', here).map((g) => g.id), [], 'no ring for a course the craft is not allowed');
  assert.deepEqual(startsFor('hang', (c) => c.birth === 'ski-run').map((g) => g.id), ['runway-18']);
  for (const c of COURSES) {
    const g = startRingOf(c);
    assert.equal(g.r, START_RING.r); assert.ok(g.r > Math.max(...(c.gates ?? [{ r: 0 }]).map((q) => q.r)), `${c.id}: larger than its gates`);
    assert.ok(g.at[1] - g.r - W.surfaceAt(g.at[0], g.at[2]) > 15, `${c.id}: the ring's foot clear of the crowns and the lake`);
    if (!c.ring) assert.deepEqual([g.at, g.heading, g.join], [c.start.p, c.start.heading, 0], `${c.id}: at the course's own start`);
  }
});

test('The Narrows and Pine skim stay off the sailplane, Pine skim off the paraglider (its wall falls steeper than a paraglider flies straight)', () => {
  assert.deepEqual([courseOf('narrows').crafts, courseOf('pine-skim').crafts], [['hang', 'para'], ['hang']]);
});

test('Tea time\'s ring is the hill launch\'s hero: within a glide of its lip and within 25° of its ramp\'s line; The Narrows\' is a climb above it, on its line between its second and third gates', () => {
  const ramp = gliderSitesOf(CURRENT_WATERS).hills.find((h) => h.region === 'emerald-bay').ramps.find((r) => r.id === 'north'), lip = releaseOf(ramp, heightAt);
  for (const [id, craft] of [['tea-time', 'hang'], ['tea-time', 'para']]) {
    const g = startRingOf(courseOf(id)), d = Math.hypot(g.at[0] - lip.feet.x, g.at[2] - lip.feet.z), need = d / (lip.feet.y - (g.at[1] - g.r)), has = steadyGlide(POLARS[craft], POLARS[craft].clTrim, 1.0).glide;   // the hands-off glide (at Tahoe's density)
    assert.ok(need > 0 && need < has, `${id} ${craft}: ${d.toFixed(0)} m off at ${need.toFixed(1)} : 1 to the ring's foot, the craft glides ${has.toFixed(1)} : 1`);
  }
  const tg = startRingOf(courseOf('tea-time')), off = ((Math.atan2(tg.at[0] - lip.feet.x, -(tg.at[2] - lip.feet.z)) / DEG - ramp.facingDeg + 540) % 360) - 180;
  assert.ok(Math.abs(off) < 25, `Tea time's ring ${off.toFixed(0)}° off the ramp's line`);
  const N = courseOf('narrows'), g = startRingOf(N), [a, b] = [N.gates[1].at, N.gates[2].at];
  assert.ok(g.at[1] - g.r > lip.feet.y + 150, `The Narrows' ring ${g.at[1]} m, the lip ${lip.feet.y.toFixed(0)} m`);
  assert.ok(g.at[1] < a[1] && g.at[1] > b[1], 'between the gates\' heights');
});

test('the scripted pilot reaches Tea time\'s ring from the Emerald Bay launch\'s lip, straight at it, in both crafts, with no crash', () => {
  const ramp = gliderSitesOf(CURRENT_WATERS).hills.find((h) => h.region === 'emerald-bay').ramps.find((r) => r.id === 'north'), lip = releaseOf(ramp, heightAt);
  for (const id of ['tea-time']) for (const craft of ['hang', 'para']) {
    const g = startRingOf(courseOf(id)), foot = POLARS[craft].footM;
    const to = { id: `to-${id}`, type: 'ring', crafts: [craft], joins: {}, air: { hour: 12, fromDeg: 0, ms: 0 },
      start: { p: [lip.feet.x, lip.feet.y + foot, lip.feet.z], heading: ramp.facingDeg }, gates: [{ at: g.at, r: g.r, heading: g.heading }] };
    const r = fly(to, craft, { maxS: 60 });
    assert.deepEqual([r.view.ended, r.crashes], ['finish', 0], `${id} ${craft}: ${r.view.ended ?? 'not there'} after ${r.s.toFixed(0)} s, ${r.crashes} crashes, last at ${r.track.at(-1)}`);
    assert.ok(r.s < 55, `${id} ${craft}: ${r.s.toFixed(0)} s from the lip`);   // 0.5 km at the paraglider's 11 m/s
  }
});

test('a course begun at its start ring is the same course: the pilot\'s result from the ring is its par (a joined ring run\'s clock starts at the course\'s joins)', () => {
  const N = courseOf('narrows'), g = startRingOf(N);
  assert.equal(g.join, 2, 'joined at its third gate, the ring on the line from the second');
  const to = N.gates[g.join].at, off = Math.atan2(to[0] - g.at[0], -(to[2] - g.at[2])) / DEG - g.heading;
  assert.ok(Math.abs(off) < 15, `the gate it joins at is ahead through the ring (${off.toFixed(0)}° off its heading)`);
  for (const c of COURSES) for (const craft of c.crafts) {
    if (c.type === 'spot' && c.ring) continue;   // a landing's score has no clock and no line: below
    const r = fly(c, craft, { ring: true });
    assert.equal(r.view.ended, 'finish', `${c.id} ${craft} from its ring`); assert.equal(r.crashes, 0);
    assert.ok(Math.abs(r.result - c.pars[craft]) <= 0.011, `${c.id} ${craft}: ${r.result} from the ring, par ${c.pars[craft]}`);
  }
  for (const craft of N.crafts) {
    const raw = fly(N, craft, { ring: true, clock: 0 });
    assert.ok(Math.abs(N.pars[craft] - raw.result - N.joins[craft]) < 0.011 && N.joins[craft] > 0, `narrows ${craft}: the clock at the go ${N.joins[craft]} s (run tools/v2-glider-course-pars.mjs)`);
    assert.deepEqual(raw.view.next, N.gates.length, 'every gate from the join on flown');
  }
  // Tea time from its ring, low ahead of the hill launch: the pilot lands inside the bronze line (a shorter approach from there)
  const T = courseOf('tea-time');
  for (const craft of T.crafts) { const r = fly(T, craft, { ring: true }); assert.ok(r.result >= T.pars[craft] / 1.6, `tea-time ${craft}: ${r.result} from the ring, bronze from ${(T.pars[craft] / 1.6).toFixed(0)}`); }
});

test('the game joined at a ring: the countdown, the gate it joins at next, the clock from its go; a crash before any gate respawns at the ring, after one at that gate', () => {
  const N = courseOf('narrows'), ring = { ...startRingOf(N), join: 1 }, g = createGame(N, { craft: 'hang' }).start({ next: ring.join, clock: 5, from: ring });
  assert.deepEqual([g.view.state, g.view.next, g.view.clock], ['countdown', 1, 5]);
  const p = (at) => ({ x: at[0], y: at[1], z: at[2], near: Infinity, hOver: 50 });
  g.step(GAME.countdownS, p(ring.at));
  assert.equal(g.view.state, 'run');
  g.step(1, p(ring.at));
  assert.equal(g.view.clock, 6);
  const back = g.crash();
  assert.deepEqual([back.p.x, back.p.y, back.p.z], ring.at); assert.ok(Math.abs(back.heading - ring.heading * DEG) < 1e-9);
  const G1 = N.gates[1], h = G1.heading * DEG, u = [Math.sin(h), -Math.cos(h)];
  g.step(0.1, p([G1.at[0] - u[0] * 5, G1.at[1], G1.at[2] - u[1] * 5])); g.step(0.1, p([G1.at[0] + u[0] * 5, G1.at[1], G1.at[2] + u[1] * 5]));
  assert.equal(g.view.next, 2);
  assert.deepEqual(Object.values(g.crash().p), G1.at);
  g.start();
  assert.deepEqual([g.view.next, g.view.clock], [0, 0], 'a retry: the course from its own start');
});

test('the ring watch: a pass through the disc from either side begins the course; a pass outside it, a step short of it or a cut does not', () => {
  const ring = { id: 'a', at: [0, 100, 0], heading: 90, r: 20 }, at = (x, y = 100, z = 0) => ({ x, y, z });
  const pass = (a, b, reset = false) => { const w = createRingWatch(); w.step([ring], a); if (reset) w.reset(); return w.step([ring], b); };
  assert.equal(pass(at(-3), at(3)), ring); assert.equal(pass(at(3), at(-3)), ring, 'from the far side too');
  assert.equal(pass(at(-3, 119, 0), at(3, 119, 0)), ring); assert.equal(pass(at(-3, 121), at(3, 121)), null, 'over the ring');
  assert.equal(pass(at(-3, 100, 21), at(3, 100, 21)), null, 'beside it');
  assert.equal(pass(at(-9), at(-3)), null, 'short of it');
  assert.equal(pass(at(-3), at(3), true), null, 'a cut between the two places');
  assert.equal(createRingWatch().step([ring], at(3)), null, 'the first place: nothing to cross from');
});

test('the eased air: the lake\'s air at 0, the course\'s at 1, a mix between, every other reading the course\'s', () => {
  const air = (w) => ({ framed: 0, frame() { this.framed++; }, feel(p, h, b, c, out) { out.wx = w; out.wy = w / 2; out.wz = -w; out.gw = 0; return out; }, get ridge() { return w; }, view: () => ({ live: w }) });
  const lake = air(6), course = air(2), k = { v: 0 }, E = easedAir(lake, course, () => k.v), out = {};
  E.frame({}, {});
  assert.deepEqual([lake.framed, course.framed], [1, 1], 'both framed');
  assert.deepEqual({ ...E.feel({}, 0, 0, {}, out) }, { wx: 6, wy: 3, wz: -6, gw: 0 });
  k.v = 0.5; assert.equal(E.feel({}, 0, 0, {}, out).wx, 4);
  k.v = 1; assert.deepEqual({ ...E.feel({}, 0, 0, {}, out) }, { wx: 2, wy: 1, wz: -2, gw: 0 });
  assert.equal(E.ridge, 2); assert.equal(E.view().live, 2);
});

test('the rings drawn: each the gate\'s own slim metric ring, a little larger, nothing else; only outside a course, and no buffer held with neither', () => {
  const rings = startsFor('hang', (c) => c.birth === 'fannette'), out = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS), n = startSegments(rings, out), u32 = new Uint32Array(out.buffer);
  assert.equal(n, rings.length * GATES.ringSegs, 'one ring each, no chevrons, no posts');
  for (let i = 0; i < n; i++) {
    const o = i * SEG_FLOATS, g = rings[Math.floor(i / GATES.ringSegs)];
    assert.ok(Math.abs(Math.hypot(out[o] - g.at[0], out[o + 1] - g.at[1], out[o + 2] - g.at[2]) - START_RING.r) < 0.01, 'on its ring');
    assert.deepEqual([out[o + 3], out[o + 7], out[o + 11], u32[o + 8] >>> 24], [Math.fround(GATES.w.ring), 0, LINE_METRIC, Math.round(GATES.ink.next[3] * 255)], 'the next gate\'s width and ink, no glow, no pulse');
  }
  const live = new Set(), device = { createBuffer: (d) => { const b = { ...d, destroy: () => live.delete(b) }; live.add(b); return b; }, createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d, queue: { writeBuffer() {} } };
  const G = createGates({ device, reg: { shader: () => ({}), add() {}, get() {} }, frameBGL: {}, frameStruct: 'struct Frame { cam: vec4f }', hdrTarget: { format: 'rgba16float' }, height: () => 0 });
  const drawn = () => { let k = 0; G.draw({ setPipeline() {}, setBindGroup() {}, draw: (v, inst) => { k = inst; } }, { calls: 0, triangles: 0 }); return k; };
  G.setStarts(rings);
  assert.deepEqual([G.stats.starts, drawn(), live.size], [3, n, 1], 'free flight: the three rings');
  const up = G.stats.uploads; G.setStarts(rings); assert.equal(G.stats.uploads, up, 'the same rings again: nothing written');
  G.setCourse(courseOf('narrows'), 1);
  assert.deepEqual([G.stats.starts, G.stats.next, G.stats.passed, drawn()], [0, 1, null, 2 * GATES.ringSegs + 2 * GATES.chevrons], 'a course joined at a later gate: that gate and the one after, no start ring, no earlier gate fading');
  G.setCourse(null);
  assert.deepEqual([G.stats.starts, drawn()], [3, n], 'the course over: the rings back');
  G.setStarts([]); assert.deepEqual([drawn(), live.size], [0, 0], 'no rings and no course: nothing drawn, the buffer given back');
});

test('a ring\'s name: under the ring in the view, unseen past 1.5 km, whole by 700 m, gone again as the craft flies through; none behind the eye', () => {
  const ring = { id: 'narrows', at: [0, 100, 0], heading: 0, r: 20 }, cam = (d) => ({ pos: [0, 100, d], target: [0, 100, 0], up: [0, 1, 0], fov: 55 });
  assert.equal(nameAt(cam(1600), 16 / 9, ring), null);
  const far = nameAt(cam(1200), 16 / 9, ring), mid = nameAt(cam(600), 16 / 9, ring), near = nameAt(cam(200), 16 / 9, ring);
  assert.ok(far.a > 0 && far.a < 0.5 && mid.a === 1 && near.a === 1, `alpha ${far.a.toFixed(2)} at 1.2 km, ${mid.a} at 600 m, ${near.a} at 200 m`);
  assert.ok(Math.abs(mid.x - 0.5) < 1e-9 && mid.y > 0.5, 'centred under the ring');
  const foot = 0.5 + (ring.r + RING_NAMES.underM) / (200 * Math.tan((55 * DEG) / 2)) / 2;
  assert.ok(Math.abs(near.y - foot) < 1e-9, `${RING_NAMES.underM} m under the ring's foot`);
  assert.equal(nameAt(cam(25), 16 / 9, ring), null, 'in the last metres');
  assert.equal(nameAt({ ...cam(200), target: [0, 100, 400] }, 16 / 9, ring), null, 'behind the eye');
});

test('the end card of a course begun in free flight: Next is free flight again', () => {
  const N = courseOf('narrows'), view = { ended: 'finish', result: 70, medal: 'gold' };
  assert.equal(courseEndModel({ course: N, view, free: true }).others[0].label, 'Free flight');
  assert.equal(courseEndModel({ course: N, view }).others[0].label, 'Next course');
});
