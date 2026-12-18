// The glider's game (v2/sim/glider/game.js) on its courses (courses.js): every course finished by the scripted pilot in each course's own air
// (coursePilot.js) in the one flight (glide.js) with every craft it allows, over the real ground; the medal lines are that pilot's results
// (tools/v2-glider-course-pars.mjs); the state machine on recorded poses: the gates in order, a missed gate flagged and held, a retry
// mid-run, a crash and the respawn at the last gate, the finish; each course flown on its own start's detail level; a proximity run's score, its chain and its banked crash; a landing's
// score by the distance and the softness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heightAt } from '../../src/sim/terrain.js';
import { createCover } from '../sim/glider/cover.js';
import { COURSES, courseOf, nextCourse, medalOf, goalOf, better } from '../sim/flightCourses.js';
import { createGame, newBest, GAME } from '../sim/glider/game.js';
import { flyCourse, stillWorld } from '../sim/glider/coursePilot.js';
import { createCourseAir } from '../sim/glider/courseAir.js';
import { CRAFTS } from '../ui/crafts.js';
import { chainTone } from '../audio/gliderChainSound.js';
import { birthplaceRows } from '../sim/regions.js';
import { levelKeyOfBirth } from '../terrain/region.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const W = stillWorld({ height: heightAt, cover: createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8'))) });
const fly = (course, craft) => flyCourse(course, craft, { height: heightAt, surfaceAt: W.surfaceAt, nearAt: W.nearAt, landing: W.landing() });
const PARS = JSON.parse(readFileSync(new URL('../sim/flightCoursePars.json', import.meta.url), 'utf8'));

test('three courses at Emerald Bay (a ring run, a proximity run and a spot landing) and a spot landing on South Lake Tahoe\'s runway, each finished by the pilot with every craft it allows; the pars are its results', () => {
  assert.deepEqual(COURSES.map((c) => [c.id, c.type]), [['narrows', 'ring'], ['pine-skim', 'prox'], ['tea-time', 'spot'], ['runway-18', 'spot']]);
  const ids = CRAFTS.map(([id]) => id);
  for (const c of COURSES) {
    assert.ok(c.crafts.length && c.crafts.every((k) => ids.includes(k)), `${c.id}: crafts ${c.crafts}`);
    for (const craft of c.crafts) {
      const r = fly(c, craft);
      assert.equal(r.view.ended, 'finish', `${c.id} ${craft}: ended ${r.view.ended} after ${r.s.toFixed(1)} s`);
      assert.equal(r.crashes, 0, `${c.id} ${craft}: ${r.crashes} crashes`);
      assert.ok(r.result > 0, `${c.id} ${craft}: result ${r.result}`);
      assert.equal(PARS[c.id]?.[craft], r.result, `${c.id} ${craft}: par ${PARS[c.id]?.[craft]} vs the pilot's ${r.result} (run tools/v2-glider-course-pars.mjs)`);
      assert.equal(c.pars[craft], r.result);
    }
  }
  // The Narrows takes the hang glider about two minutes and the paraglider about three (2.6 km of real glide down the bay)
  for (const craft of courseOf('narrows').crafts) assert.ok(PARS.narrows[craft] >= 90 && PARS.narrows[craft] <= 200, `narrows ${craft}: ${PARS.narrows[craft]} s`);
  assert.equal(nextCourse('tea-time').id, 'runway-18'); assert.equal(nextCourse('runway-18').id, 'narrows');
  // Tea time's par is a flared touchdown inside the middle ring with every craft (the pilot holds S in the last metres, as a player
  // does): a hard touchdown's par would hand out gold for a landing the page's flare makes easy
  for (const craft of courseOf('tea-time').crafts) assert.ok(PARS['tea-time'][craft] >= 0.5 * GAME.spotPts, `tea-time ${craft}: par ${PARS['tea-time'][craft]}`);
});

test('every course is flown in its own air: a steady wind and an hour of its own, the same air the page flies it in; the landing course calm', () => {
  const rec = {};
  for (const c of COURSES) {
    const { hour, fromDeg, ms } = c.air, to = ((fromDeg + 180) * Math.PI) / 180;
    assert.ok(hour >= 7 && hour <= 18 && ms >= 0 && ms <= 4, `${c.id}: a daylight hour and a light wind (${hour} h, ${ms} m/s)`);
    // the same everywhere and always: no gusts, no thermals, no shifts (the luck of the moment is not the flying)
    for (const [x, z, t] of [[c.start.p[0], c.start.p[2], 0], [0, 0, 90], [-1500, 300, 400]]) {
      const air = createCourseAir(c, { height: heightAt, tReal: () => t }), p = { x, y: Math.max(0, heightAt(x, z)) + 900, z };
      air.frame(p); air.at(p, rec);
      assert.ok(Math.abs(rec.wx - Math.sin(to) * ms) < 1e-9 && Math.abs(rec.wz + Math.cos(to) * ms) < 1e-9, `${c.id}: the wind at (${x}, ${z}) at ${t} s: ${rec.wx}, ${rec.wz}`);
      assert.equal(air.view().live, 0, `${c.id}: no thermals`);
    }
  }
  assert.equal(courseOf('tea-time').air.ms, 0, 'Tea time: calm, so the float onto the rock is the flying');
  // the wind counts: The Narrows flown calm is another time (the pars are its own wind's)
  const N = courseOf('narrows'), calm = fly({ ...N, air: { ...N.air, ms: 0 } }, 'hang');
  assert.equal(calm.view.ended, 'finish');
  assert.notEqual(calm.result, N.pars.hang, `The Narrows calm: ${calm.result} s, in its wind ${N.pars.hang} s`);
});

test('medals: gold at 1.1 times the pilot\'s time, silver 1.3, bronze 1.6; a score the same shares of the pilot\'s; the goal is the next medal over the best', () => {
  const ring = courseOf('narrows'), par = ring.pars.hang;
  assert.equal(medalOf(ring, 'hang', par * 1.1), 'gold');
  assert.equal(medalOf(ring, 'hang', par * 1.1 + 0.01), 'silver');
  assert.equal(medalOf(ring, 'hang', par * 1.3 + 0.01), 'bronze');
  assert.equal(medalOf(ring, 'hang', par * 1.6 + 0.01), null);
  assert.equal(medalOf(ring, 'sailplane', 10), null, 'a craft the course does not allow has no medals');
  const prox = courseOf('pine-skim'), sp = prox.pars.hang;
  assert.equal(medalOf(prox, 'hang', sp / 1.1), 'gold');
  assert.equal(medalOf(prox, 'hang', sp / 1.1 - 1), 'silver');
  assert.deepEqual(goalOf(prox, 'hang'), { medal: 'bronze', value: 25 });
  assert.equal(medalOf(prox, 'hang', 24), null);
  assert.equal(medalOf(prox, 'hang', 25), 'bronze');
  assert.deepEqual(goalOf(prox, 'hang', 25), { medal: 'silver', value: sp / 1.3 });
  assert.deepEqual(goalOf(ring, 'hang', null), { medal: 'bronze', value: par * 1.6 });
  assert.deepEqual(goalOf(ring, 'hang', par * 1.2), { medal: 'gold', value: par * 1.1 });
  assert.deepEqual(goalOf(ring, 'hang', par), { medal: 'best', value: par });
  assert.ok(better(ring, 60, 61) && !better(ring, 61, 60) && better(ring, 70, null) && better(prox, 900, 800) && !better(prox, null, 800));
});

// the pilot's Narrows in the hang glider, recorded every tick: the game replayed from those poses
function record(course, craft) {
  const r = fly(course, craft), poses = [];
  const game = createGame(course, { craft }).start();
  // the track is kept every 0.25 s; the replay steps the game at that rate (a crossing is found between any two poses)
  for (const [x, y, z] of r.track) poses.push({ x, y, z, near: Infinity, hOver: 50 });
  return { r, poses, game };
}
const play = (game, poses, dt = 0.25, from = 0, to = poses.length) => { const evs = []; for (let i = from; i < to; i++) for (const e of game.step(dt, poses[i])) evs.push({ ...e, at: i }); return evs; };

test('a ring run from recorded poses: the gates in order, then the finish; a missed gate flagged at once and held; a retry mid-run; a crash respawns at the last gate', () => {
  const C = courseOf('narrows'), { poses, game } = record(C, 'hang');
  const evs = play(game, poses);
  assert.deepEqual(evs.filter((e) => e.type === 'gate').map((e) => e.i), C.gates.map((_, i) => i));
  assert.equal(evs.at(-1).type, 'finish');
  assert.equal(evs[0].type, 'go');
  assert.equal(game.view.state, 'end');
  assert.ok(Math.abs(game.view.result - C.pars.hang) < 0.5, `the replay's clock ${game.view.result} vs the flight's ${C.pars.hang}`);
  assert.equal(game.view.medal, 'gold');
  // gate 3 passed 40 m wide: a miss there, and no gate after it counts until it is flown through
  const k = 3, g = C.gates[k], h = (g.heading * Math.PI) / 180, side = [Math.cos(h), Math.sin(h)];
  const wide = poses.map((p) => (Math.hypot(p.x - g.at[0], p.z - g.at[2]) < 150 ? { ...p, x: p.x + side[0] * 40, z: p.z + side[1] * 40 } : p));
  const missed = createGame(C, { craft: 'hang' }).start(), mev = play(missed, wide);
  assert.deepEqual(mev.filter((e) => e.type === 'gate').map((e) => e.i), [0, 1, 2]);
  assert.deepEqual(mev.filter((e) => e.type === 'miss').map((e) => e.i), [k]);
  assert.equal(missed.view.missed, k);
  assert.equal(missed.view.next, k);
  assert.equal(missed.view.state, 'run');
  // a retry mid-run: the countdown again, the clock and the gates from the top
  const mid = createGame(C, { craft: 'hang' }).start(), half = Math.floor(poses.length / 2);
  play(mid, poses, 0.25, 0, half);
  assert.ok(mid.view.next > 2 && mid.view.clock > 10);
  mid.start();
  assert.deepEqual([mid.view.state, mid.view.clock, mid.view.next], ['countdown', 0, 0]);
  // a crash after gate 4: the respawn is gate 4, on its heading; the clock runs on
  const cr = createGame(C, { craft: 'hang' }).start(), at = mev.find((e) => e.type === 'miss').at;
  play(cr, poses, 0.25, 0, poses.findIndex((p, i) => i > at && Math.hypot(p.x - C.gates[5].at[0], p.z - C.gates[5].at[2]) < 120));
  assert.equal(cr.view.next, 5);
  const clock = cr.view.clock, back = cr.crash();
  assert.deepEqual([back.p.x, back.p.y, back.p.z], C.gates[4].at);
  assert.ok(Math.abs(back.heading - (C.gates[4].heading * Math.PI) / 180) < 1e-9);
  play(cr, [{ x: back.p.x, y: back.p.y, z: back.p.z, near: Infinity, hOver: 20 }], 1.5);
  assert.equal(cr.view.clock, clock + 1.5, 'the crash costs time: the clock runs on');
  assert.equal(cr.view.state, 'run');
  // a crash before any gate: back to the start
  const early = createGame(C, { craft: 'hang' }).start();
  play(early, poses, 0.25, 0, 14);
  assert.deepEqual(Object.values(early.crash().p), C.start.p);
});

test('a ring run counts a gate only flown through the way of its heading; a respawn never counts a crossing from where it crashed', () => {
  // a U-turn: gate 0 at the start flown north, gate 1 100 m on, flown south (gate 0 lies on its far side)
  const C = { id: 'u-turn', type: 'ring', start: { p: [0, 50, 40], heading: 0 },
    gates: [{ at: [0, 50, 0], heading: 0, r: 10 }, { at: [0, 50, -100], heading: 180, r: 10 }, { at: [0, 50, -300], heading: 0, r: 10 }] };
  const p = (z, x = 0) => ({ x, y: 50, z, near: Infinity, hOver: 50 });
  const g = createGame(C, { craft: 'hang' }).start();
  play(g, [p(40)], GAME.countdownS);
  assert.equal(play(g, [p(20), p(-20)]).filter((e) => e.type === 'gate').length, 1, 'gate 0 the right way');
  // on through gate 1 the wrong way (north): no gate
  assert.deepEqual(play(g, [p(-80), p(-150)]).filter((e) => e.type === 'gate'), [], 'gate 1 the wrong way: not counted');
  assert.equal(g.view.next, 1);
  // a crash there: back at gate 0, which lies past gate 1's plane; the jump from the crash is no crossing
  const back = g.crash();
  assert.deepEqual([back.p.x, back.p.z], [0, 0]);
  assert.deepEqual(play(g, [p(0), p(-5)]).filter((e) => e.type === 'gate'), [], 'the respawn: no crossing from the crash');
  assert.equal(g.view.next, 1);
});

test('a proximity run: points only between the banners, each metre near the surface times the speed times the chain; a climb past 30 m breaks the chain; a crash banks the score', () => {
  const C = courseOf('pine-skim'), [b0, b1] = C.banners, g = createGame(C, { craft: 'hang' }).start();
  const line = (from, to, n, y, near, hOver) => Array.from({ length: n }, (_, i) => ({ x: from[0] + (to[0] - from[0]) * (i / (n - 1)), y, z: from[1] + (to[1] - from[1]) * (i / (n - 1)), near, hOver }));
  // the countdown, then a low pass up to the start banner: no points before it
  play(g, line([b0.at[0] - 300, b0.at[1] - 25], [b0.at[0] - 30, b0.at[1] - 2], 20, 300, 5, 5), 0.25);
  assert.equal(g.view.score, 0);
  // 20 m steps every 0.25 s (80 m/s... the speed is the step over the tick): near all the way; the chain grows every 2 s
  const run = line([b0.at[0] + 10, b0.at[1] + 1], [b1.at[0] - 10, b1.at[1] - 1], 40, 200, 5, 5);
  const evs0 = play(g, [{ ...run[0], x: b0.at[0] - 5 }, ...run.slice(0, 20)], 0.25);
  assert.equal(g.view.next, 1);
  assert.ok(g.view.score > 0 && g.view.mult === Math.min(GAME.multMax, 1 + Math.floor((20 * 0.25 + 0.25) / GAME.chainS)), `mult ${g.view.mult}`);
  // the chain heard: an event at each step of the multiplier, each tone higher than the last; the break a falling tone
  assert.deepEqual(evs0.filter((e) => e.type === 'chain').map((e) => e.i), Array.from({ length: g.view.mult - 1 }, (_, i) => i + 2));
  const tones = [2, 3, 4, 5].map(chainTone);
  assert.ok(tones.every((t, i) => t.to === t.f && (i === 0 || t.f > tones[i - 1].f)), 'each step a fourth up');
  assert.ok(chainTone(0).to < chainTone(0).f, 'the break falls');
  const before = g.view.score;
  assert.deepEqual(play(g, [{ ...run[20], hOver: 40 }], 0.25).map((e) => e.type), ['break']);
  assert.equal(g.view.mult, 1, 'a climb past 30 m breaks the chain');
  assert.ok(g.view.score > before, 'still near: the metre counts, at 1x');
  play(g, run.slice(21, 30), 0.25);
  const banked = g.view.score;
  g.crash();
  assert.deepEqual([g.view.state, g.view.ended, g.view.result], ['end', 'crash', banked]);
  // the banked score is a best, as the card's medal says (the plate shows it): over none, over a lower one, not over a higher
  assert.ok(newBest(C, g.view, null) && newBest(C, g.view, banked - 1) && !newBest(C, g.view, banked + 1), 'a banked score sets the best it beats');
  // flown high all the way: no points
  const hi = createGame(C, { craft: 'hang' }).start();
  play(hi, [{ ...run[0], x: b0.at[0] - 40, near: Infinity, hOver: 60 }], GAME.countdownS);
  play(hi, [{ ...run[0], x: b0.at[0] - 5, near: Infinity }, ...run.map((p) => ({ ...p, near: Infinity, hOver: 60 })), { ...run.at(-1), x: b1.at[0] + 5, near: Infinity, hOver: 60 }], 0.25);
  assert.deepEqual([hi.view.ended, hi.view.result], ['finish', 0]);
});

test('a spot landing: 1000 at the centre and soft, less with the distance to nothing at the outer ring, less when hard; a crash or a miss scores 0', () => {
  const C = courseOf('tea-time'), [x, z] = C.target.at, R = C.target.rings.at(-1);
  const land = (dx, vDown, crash = false) => { const g = createGame(C, { craft: 'hang' }).start(); play(g, [{ x: x + dx, y: 20, z, near: 5, hOver: 3 }], GAME.countdownS); g.step(0.1, { x: x + dx, y: 17, z, near: 0, hOver: 0, landed: { vDown, crash } }); return g.view; };
  assert.equal(land(0, 0.8).result, GAME.spotPts);
  assert.equal(land(R / 2, 0.8).result, GAME.spotPts / 2);
  assert.equal(land(0, GAME.soft[1]).result, GAME.spotPts * GAME.softMin);
  assert.equal(land(R + 1, 0.5).result, 0);
  assert.equal(land(0, 0.5, true).result, 0);
  const g = createGame(C, { craft: 'para' }).start();
  play(g, [{ x, y: 300, z: z - 200, near: Infinity, hOver: 280 }], 1);
  assert.equal(g.crash(), null);
  assert.deepEqual([g.view.ended, g.view.result, g.view.medal], ['crash', 0, null]);
  assert.ok(!newBest(C, g.view, null) && !newBest(C, land(R + 1, 0.5), null), 'a crash or a miss: no best');
  assert.ok(newBest(C, land(0, 0.8), null), 'a landing on the rings: a best');
});

test('the landing course\'s rings lie in the open: the forest keeps its target and its way in clear (towns/clearings.js)', async () => {
  const { inClearing, LANE } = await import('../towns/clearings.js');
  const C = courseOf('tea-time'), [x, z] = C.target.at, h = (C.target.approach * Math.PI) / 180;
  for (const d of [0, 20, LANE.inM - 5]) assert.ok(inClearing(x - Math.sin(h) * d, z + Math.cos(h) * d), `${d} m up its way in`);
  assert.ok(inClearing(x + C.target.rings.at(-1), z), 'the outer ring');
  assert.ok(!inClearing(x + 60 * Math.cos(h), z + 60 * Math.sin(h)), '60 m abeam: the island\'s trees');
});

test('each course names the start whose detail level it flies over: the start nearest its start and its target is on that level', () => {
  const births = birthplaceRows(CURRENT_WATERS), level = (id) => levelKeyOfBirth(CURRENT_WATERS, id);
  const nearest = (x, z) => births.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
  for (const c of COURSES) {
    assert.ok(births.some((b) => b.id === c.birth), `${c.id}: a start ${c.birth}`);
    const ends = [[c.start.p[0], c.start.p[2]], c.target?.at ?? [c.gates?.[0]?.at[0] ?? c.banners[0].at[0], c.gates?.[0]?.at[2] ?? c.banners[0].at[1]]];
    for (const [x, z] of ends) assert.equal(level(nearest(x, z).id), level(c.birth), `${c.id} at (${x}, ${z}): its start ${c.birth}'s level`);
  }
  assert.equal(level(courseOf('runway-18').birth), 'south-lake');
});

test('Pine skim catches a tablet pullout after the first points, but still requires the finish banner', () => {
  const run = (z) => {
    const game = createGame(courseOf('pine-skim'), { craft: 'hang' }).start();
    const pose = (x, z, y, near) => ({ x, y, z, near, hOver: near });
    play(game, Array.from({ length: 14 }, () => pose(-1450, 130, 320, 50)));
    play(game, [pose(-1395, 135, 300, 50), pose(-730, 188, 64, 12), pose(-632, 109, 79, 73), pose(-604, z, 76, 71)]);
    return game.view;
  };
  assert.equal(run(76).ended, 'finish');
  assert.equal(run(42).missed, 1);
});
