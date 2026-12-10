// The crew on a press (v2/sim/seaCrew.js) on the real lake in node: the planner's depth chart, the world's balls as the page lays them
// (the Boat Camp's bodies and the moored fleet's live empty buoys, in v2/sim/ballRegistry.js) and the live hulls (v2/sim/moorings.js worldHulls). At every start a press
// of MOOR by a free ball in sight moors her from sailing speed; from the start itself it names the nearest ball, or says none is in sight;
// a ball taken on the way makes her go for the next or give her back with a line; ANCHOR looks at the bottom (a good spot, too deep, too
// near the shore, other boats); the look costs the same with 0, 1k or 10k more balls on the lake; and while she simply sails nothing of
// it runs: no crew, no assist, and the seamanship's frame allocates nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createBoatSim, waterFor, KN } from '../sim/boat.js';
import { createSeamanship, loadCrewModule } from '../sim/seamanship.js';
import { SENSE } from '../sim/seaCrew.js';
import { MOOR_ASSIST } from '../sim/moorAssist.js';
import { createBallRegistry } from '../sim/ballRegistry.js';
import { resolveMoorings, MOOR_V2, DOCK_V2, worldHulls } from '../sim/moorings.js';
import { createMarkBodies } from '../sim/channelMarks.js';
import { rowsOf, createMooredFleet } from '../sim/mooredFleet.js';
import { createMooredBodies } from '../sim/mooredBodies.js';
import { ANCHORED_BOATS, createAnchoredBoats } from '../sim/anchoredBoats.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { decodePlanGrid, planChart } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { steadyWind } from '../../src/sim/boat.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const chart = planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(new URL('../ui/planChart.bin', import.meta.url))))), chartInputs(json('../cruise/chartWorld.json')));
const depthAt = (x, z) => chart.depthAt(x, z);
const ROWS = rowsOf(json('../assets/towns/moored.json'));
const STARTS = Object.fromEntries(listBirthplaces(CURRENT_WATERS, { all: true }).map((b) => [b.id, b]));
const DEG = Math.PI / 180;

// the lake as the page lays it: the fleet's live empty balls and the Boat Camp's bodies in one registry; the fleet's hulls and the boats
// at anchor where each lies (swung to the wind once: a fresh page's boats have lain there all day)
function lake() {
  const camp = createMarkBodies(resolveMoorings(json('../sim/moorings.json'))).bodies, MB = createMooredBodies(createMooredFleet(ROWS));
  const AB = createAnchoredBoats(ANCHORED_BOATS, { depthAt, balls: camp });
  AB.post({ x: 1e6, z: 1e6, heading: 0, u: 0, v: 0, r: 0 }, 1 / 60, 0, () => 225);
  return { balls: createBallRegistry().lay(MB.balls).lay(camp), hulls: worldHulls(() => MB, () => AB), MB, AB };
}
function boat({ x, z, heading, speed = 3, kn = 10, from = heading + 90, world = lake(), depth = depthAt } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (px, pz) => -depth(px, pz), wind: { sample: (px, pz, t) => steadyWind(kn * KN, ((from % 360) + 360) % 360)(px, pz, t) }, start: { x, z, headingDeg: heading, speed } });
  const said = [];
  const sea = createSeamanship({ B, depthAt: depth, timeScale: 1, balls: world.balls, M: MOOR_V2, D: DOCK_V2, say: (id, k, d) => said.push({ id, d }), world: { hulls: world.hulls } });
  B.sea = sea;
  const run = (secs, until = () => false) => { for (let i = 0; i < Math.round(secs * 60); i++) { B.step(1 / 60, { steer: 0, pull: 0 }); if (until()) return true; } return false; };
  run(2);
  return { B, sea, said, run, world };
}
const free = (L, x, z, r) => L.balls.near(x, z, r, []).filter((b) => !b.boat).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));

test('every start: a press of MOOR near a free ball in sight moors her from sailing speed (the crew slows her; no teleport)', async () => {
  await loadCrewModule();
  const L = lake();
  for (const id of ['fannette', 'ski-run', 'tahoe-city', 'zephyr-cove']) {
    const st = STARTS[id], near = free(L, st.x, st.z, 2000);
    assert.ok(near.length, `${id}: a free ball within 2 km`);
    // she sails toward a ball's side from 45 m off it (the nearest ball with such a spot), in water clear of the land, her way in and the
    // water she slows in clear of every hull where it lies (the boat on Boat Camp ball 2 among them)
    let spot = null;
    for (const b of near.slice(0, 12)) for (let k = 0; k < 24 && !spot; k++) {
      const a = (k * 15 + 180) * DEG, x = b.x + Math.sin(a) * 45, z = b.z - Math.cos(a) * 45;
      if (depthAt(x, z) >= 4 && L.hulls((x + b.x) / 2, (z + b.z) / 2, 30).length === 0 && L.balls.near(x, z, 10, []).length === 0) spot = { x, z, heading: (Math.atan2(b.x - x, -(b.z - z)) / DEG + 20 + 360) % 360 };
    }
    assert.ok(spot, `${id}: open water 45 m off the ball`);
    const { B, sea, said, run } = boat({ ...spot, world: L });
    const s0 = B.state, sog0 = s0.sog;
    assert.ok(sog0 > 2, `${id}: under way at ${(sog0 / KN).toFixed(1)} kn`);
    assert.equal(sea.actions.lines(), 'assist', `${id}: ${JSON.stringify(said)}`);
    assert.ok(said.some((q) => q.id === 'moorGo'), `${id}: the crew says what it does`);
    let last = { x: B.state.x, z: B.state.z }, jump = 0;
    const done = run(MOOR_ASSIST.timeoutS + MOOR_ASSIST.slowS, () => { const s = B.state; jump = Math.max(jump, Math.hypot(s.x - last.x, s.z - last.z)); last = { x: s.x, z: s.z }; return sea.tackle.mode === 'moored'; });
    assert.ok(done, `${id}: moored (${sea.moorAssist.state} ${sea.moorAssist.why}; ${said.map((q) => q.d || q.id).join(' | ')})`);
    assert.ok(jump < 0.2, `${id}: one physics, no jump (${jump.toFixed(3)} m in a frame)`);
    const on = sea.tackle.state.ball;
    assert.ok(on && L.balls.near(on.x, on.z, 1, []).includes(on), `${id}: on a ball of the world's registry`);
  }
});

test('every start: a press from the start names the nearest free ball in sight by distance and bearing, or says none is in sight', async () => {
  await loadCrewModule();
  const L = lake();
  for (const id of ['fannette', 'ski-run', 'tahoe-city', 'zephyr-cove', 'sand-harbor']) {
    const st = STARTS[id], { sea, said } = boat({ x: st.x, z: st.z, heading: 0, world: L });
    const r = sea.actions.lines(), q = said.at(-1);
    if (id === 'sand-harbor') { assert.equal(r, 'none', id); assert.equal(q.d, 'No free ball in sight'); continue; }
    assert.equal(r, 'far', `${id}: ${q?.d}`);
    assert.match(q.d, /^Nearest free ball (\d+ m|\d\.\d km) (ahead|astern|to (port|starboard)|off the (port|starboard) (bow|quarter)): (motor over to it|steer for it|steer for it and I’ll take her way off there|steer for it, she’ll want slowing early), then Moor again$/, q.d);
    assert.ok(sea.crew.lastLook.nearest > SENSE.bringM && sea.crew.lastLook.nearest <= SENSE.sightM, `${id}: ${sea.crew.lastLook.nearest.toFixed(0)} m`);
  }
});

test('a ball taken on the way: she goes for the next one in reach with a line; none left, she is the player\'s with a line', async () => {
  await loadCrewModule();
  const flat = () => 8;
  {
    const balls = createBallRegistry(), a = balls.add({ x: 0, z: -40 }), b = balls.add({ x: 25, z: -45 });
    const { sea, said, run } = boat({ x: 0, z: 0, heading: 0, speed: 0.6, world: { balls, hulls: () => [] }, depth: flat });
    assert.equal(sea.actions.lines(), 'assist'); assert.equal(sea.moorAssist.ball, a);
    run(4); a.boat = true;   // another boat picks it up
    run(1);
    assert.equal(sea.moorAssist.ball, b, 'the next ball');
    assert.match(said.find((q) => q.id === 'moorTaken').d, /^That ball’s gone\. Going for the next, \d+ m /);
    run(MOOR_ASSIST.timeoutS, () => sea.tackle.mode === 'moored');
    assert.equal(sea.tackle.state.ball, b, 'on the next ball');
  }
  {
    const balls = createBallRegistry(), a = balls.add({ x: 0, z: -40 });
    const { sea, said, run } = boat({ x: 0, z: 0, heading: 0, speed: 0.6, world: { balls, hulls: () => [] }, depth: flat });
    sea.actions.lines(); run(4); a.boat = true; run(1);
    assert.equal(sea.moorAssist.state, 'gave'); assert.equal(sea.engine.lever, 0, 'the engine in neutral');
    assert.equal(said.filter((q) => q.id === 'moorTaken').at(-1).d, 'That ball’s gone and no other is in reach. She’s yours');
  }
});

test('a press at sailing speed with a free ball in reach on any bearing (downwind and astern too) moors her; carried past the look while her way comes off, her ball is still hers', async () => {
  await loadCrewModule();
  const flat = () => 8, fails = [];
  for (const head of [0, 90]) for (let b = 0; b < 360; b += 45) {
    const a = (head + b) * DEG, balls = createBallRegistry();
    balls.add({ x: Math.sin(a) * 45, z: -Math.cos(a) * 45 });
    const { sea, said, run } = boat({ x: 0, z: 0, heading: head, speed: 3, from: 0, world: { balls, hulls: () => [] }, depth: flat });
    const r = sea.actions.lines();
    if (r !== 'assist') { fails.push(`h${head} b${b}: ${r}`); continue; }
    if (!run(400, () => sea.tackle.mode === 'moored')) fails.push(`h${head} b${b}: ${sea.moorAssist.state}/${sea.moorAssist.why} ${said.map((q) => q.d || q.id).join(' | ')}`);
  }
  assert.deepEqual(fails, [], 'every bearing moored');
  {   // 56 m off the bow's quarter at 3 m/s: she carries on past 60 m while she rounds up; no "That ball’s gone"
    const balls = createBallRegistry(); balls.add({ x: 50, z: 20 });
    const { sea, said, run } = boat({ x: 0, z: 0, heading: 0, speed: 3, from: 270, world: { balls, hulls: () => [] }, depth: flat });
    assert.equal(sea.actions.lines(), 'assist');
    assert.ok(run(400, () => sea.tackle.mode === 'moored'), said.map((q) => q.d || q.id).join(' | '));
    assert.ok(!said.some((q) => q.id === 'moorTaken'), 'her ball never counted gone');
  }
});

test('ANCHOR at speed over a bottom that deepens ahead: the crew never lets go deeper than the chain reaches at 3 to 1', async () => {
  await loadCrewModule();
  const none = { balls: createBallRegistry(), hulls: () => [] };
  const { sea, said, run } = boat({ x: 0, z: 0, heading: 0, speed: 3, from: 90, world: none, depth: (x, z) => 12.5 + Math.max(0, -z - 6) * 0.2 });
  assert.equal(sea.actions.anchor(), 'stopping');
  run(60, () => sea.tackle.mode === 'anchor' || said.some((q) => q.id === 'anchorDeep'));
  const an = sea.tackle.state.anchor;
  if (sea.tackle.mode === 'anchor') assert.ok(an.target / (an.depth + sea.A.bowY) >= 3 - 1e-6, `let go at ${(an.target / (an.depth + sea.A.bowY)).toFixed(2)} : 1 in ${an.depth.toFixed(1)} m`);
  else assert.match(said.find((q) => q.id === 'anchorDeep').d, /^Too deep to anchor here \(1[45] m\)/);
  assert.ok(sea.deepest < 14.5 && sea.deepest > 13.5, `the deepest: ${sea.deepest.toFixed(1)} m`);
});

test('ANCHOR looks at the bottom: a good spot lets go with the scope by the depth; too deep names a good depth; too near the shore or the boats says why', async () => {
  await loadCrewModule();
  const none = { balls: createBallRegistry(), hulls: () => [] };
  {
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 0, kn: 6, world: none, depth: () => 7 });
    assert.equal(sea.actions.anchor(), 'drop');
    assert.equal(said.find((q) => q.id === 'anchorGo').d, 'Letting go in 7.0 m: 24 m of chain'); assert.ok(Math.abs(sea.tackle.state.anchor.target - 3 * (7 + sea.A.bowY)) < 0.01, '3 : 1 in a light breeze');
    const fresh = boat({ x: 0, z: 0, heading: 0, speed: 0, kn: 18, world: none, depth: () => 7 });
    assert.equal(fresh.sea.actions.anchor(), 'stopping', 'blown off at 1.5 kn: the crew stops her first');
    assert.equal(fresh.sea.stopping.line, 'Rounding up to anchor in 7.0 m: 40 m of chain, 5 to 1 for the breeze');
  }
  {
    const { sea } = boat({ x: 0, z: 0, heading: 0, speed: 3, kn: 8, world: none, depth: () => 9 });
    assert.equal(sea.actions.anchor(), 'stopping'); assert.equal(sea.stopping.line, 'Rounding up to anchor in 9.0 m: 30 m of chain');
  }
  {
    const shelf = (x) => (x > 400 ? 9 : 85);   // 85 m here, a 9 m shelf 400 m east
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 0, world: none, depth: (x) => shelf(x) });
    assert.equal(sea.actions.anchor(), 'deep');
    assert.equal(said.find((q) => q.id === 'anchorDeep').d, 'Too deep to anchor here (85 m). Try nearer shore: 9.0 m 440 m to starboard');   // the first point with 30 m of good water round it
  }
  {
    const ledge = (x) => (x < -20 ? 40 : 8);   // a ledge: 40 m of water from 20 m west, downwind (the wind from the east)
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 0, from: 90, world: none, depth: (x) => ledge(x) });
    assert.equal(sea.actions.anchor(), 'steep');
    assert.match(said.find((q) => q.id === 'anchorSteep').d, /^The bottom drops away here: she would drag off into the deep\. Try: 8\.0 m \d+ m /);
  }
  {
    const shore = (x) => (x > 25 ? 0 : 7);   // the beach 25 m east
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 0, world: none, depth: (x) => shore(x) });
    assert.equal(sea.actions.anchor(), 'shore');
    assert.match(said.find((q) => q.id === 'anchorRoom').d, /^Too close to shore to swing on 32 m of chain\. Move 20 m out and try again$/);
  }
  {
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 0, world: { balls: createBallRegistry(), hulls: (x, z, r) => (Math.hypot(15, 10) < r ? [{ x: 15, z: 10, r: 4 }] : []) }, depth: () => 7 });
    assert.equal(sea.actions.anchor(), 'boats'); assert.match(said.find((q) => q.id === 'anchorRoom').d, /^No room to swing clear of the boats here/);
  }
});

test('the look scales with what is near, not with the lake: the same cells and the same time with 0, 1k and 10k more balls far off', async () => {
  const field = [];
  for (let i = 0; i < 22; i++) field.push({ x: (i % 11) * 14, z: -40 - Math.floor(i / 11) * 14 });
  const rnd = (() => { let s = 7; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296; })();
  const extra = (n) => Array.from({ length: n }, () => { const a = rnd() * 2 * Math.PI, r = 2000 + rnd() * 20000; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; });
  const rows = [];
  const median = (f) => { const v = []; for (let k = 0; k < 9; k++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 200; i++) f(); v.push(Number(process.hrtime.bigint() - t0) / 200 / 1000); } return +v.sort((p, q) => p - q)[4].toFixed(2); };
  for (const n of [0, 1000, 10000]) {
    const reg = createBallRegistry(), all = [...field, ...extra(n)];
    for (const b of all) reg.add({ ...b });
    const out = [];
    reg.near(0, 0, SENSE.sightM, out); const found = out.length, cells = reg.cellsRead;
    reg.near(0, 0, SENSE.bringM, out); const cellsNear = reg.cellsRead;
    const us = median(() => reg.near(0, 0, SENSE.sightM, out)), usNear = median(() => reg.near(0, 0, SENSE.bringM, out));
    // a list scan for comparison (every ball on the lake looked at)
    const scanUs = median(() => { let m = 0; for (const b of all) if (Math.hypot(b.x, b.z) <= SENSE.sightM) m++; return m; });
    rows.push({ n: reg.size, found, cells, cellsNear, us, usNear, scanUs });
  }
  console.log(`# the look at ${SENSE.sightM} m: ${JSON.stringify(rows)}`);
  assert.deepEqual(rows.map((r) => r.found), [22, 22, 22], 'the field alone is near');
  assert.ok(rows.every((r) => r.cells === rows[0].cells), 'the same cells read');
  assert.ok(rows.every((r) => r.cellsNear === rows[0].cellsNear), 'the same cells read by the look on the way in');
  // the time: flat (the 10k lake within 2 × the empty one's, plus a little for the clock)
  assert.ok(rows[2].us < 2 * rows[0].us + 20 && rows[2].usNear < 2 * rows[0].usNear + 5, `flat: ${rows.map((r) => `${r.us}/${r.usNear}`).join(' · ')} µs`);
});

test('while she simply sails nothing of ANCHOR or MOOR runs: no crew, no assist, and the seamanship\'s frame allocates nothing', (t) => {
  // a fresh module graph is not needed: the seamanship never makes a crew before a press (the module may be loaded by another test)
  const camp = createMarkBodies(resolveMoorings(json('../sim/moorings.json'))).bodies.map((b) => ({ ...b, x: b.x - 290, z: b.z + 520 }));
  const { B, sea, run } = boat({ x: 0, z: 0, heading: 90, speed: 3, world: { balls: createBallRegistry().lay(camp), hulls: () => [] }, depth: () => 8 });
  run(60);
  assert.equal(sea.crew, null, 'no crew made'); assert.equal(sea.moorAssist, null, 'no assist');
  assert.ok(B.state.sog > 1);
  // the allocation count is V8's running total (v8.getHeapStatistics().total_allocated_bytes: Node 26 has it, Node 24 not);
  // a runtime without it skips the count by name rather than pass on NaN
  if (typeof v8.getHeapStatistics().total_allocated_bytes !== 'number') {
    t.skip(`no v8 total_allocated_bytes on Node ${process.versions.node}: the allocation count needs a Node that reports it (26 does)`);
    return;
  }
  // V8's running total counts every byte the process allocates, not only the frame's: the runner, timers, and the frame's own code
  // before the optimizing compiler has it (a loaded machine starves the compiler threads and stretches that). That noise only adds,
  // so the frame runs in rounds of 50k calls until a round reads under the limit, or else keeps the smallest of 60 rounds (3M calls);
  // a frame that allocates on every call carries its bytes into every round and fails
  const LIMIT_B = 4;
  const round = (n) => { const a0 = v8.getHeapStatistics().total_allocated_bytes; for (let i = 0; i < n; i++) sea.pre(1 / 60); return (v8.getHeapStatistics().total_allocated_bytes - a0) / n; };
  let pre = Infinity, rounds = 0;
  while (rounds < 60 && !(pre < LIMIT_B)) { pre = Math.min(pre, round(50000)); rounds++; }
  const which = pre < LIMIT_B ? `round ${rounds}, the first under ${LIMIT_B} B` : `the smallest of ${rounds} rounds`;
  console.log(`# sea.pre while sailing past a mooring field: ${pre.toFixed(2)} B a frame (${which}, 50k calls a round)`);
  assert.ok(pre < LIMIT_B, `allocates nothing: ${pre.toFixed(2)} B a frame (${which})`);
});

test('one owner of the helm: ANCHOR mid-moor stops the moor assist and the anchor stop alone drives her; MOOR is refused while she stops for the anchor', async () => {
  await loadCrewModule();
  const none = { balls: createBallRegistry(), hulls: () => [] };
  {
    const balls = createBallRegistry(); balls.add({ x: 0, z: -58 });
    const world = { balls, hulls: () => [] };
    const { B, sea, said, run } = boat({ x: 0, z: 0, heading: 0, speed: 3, kn: 8, world, depth: () => 9 });
    assert.equal(sea.actions.lines(), 'assist', JSON.stringify(said));
    run(2);
    assert.ok(sea.moorAssist.running, 'the crew is bringing her in');
    assert.equal(sea.actions.anchor(), 'stopping');
    assert.equal(sea.moorAssist.running, false, 'the moor assist let go of the helm');
    assert.equal(sea.moorAssist.why, 'anchor');
    assert.ok(sea.stopping, 'the anchor stop has her');
    run(1);
    assert.ok(sea.stopping && sea.moorAssist.state === 'taken', 'one controller from then on');
    assert.ok(sea.engine.lever <= 0, 'the stop writes the lever (astern or neutral)');
    const x0 = B.state.x, z0 = B.state.z;
    assert.ok(run(60, () => sea.tackle.mode === 'anchor'), `anchored: ${said.map((q) => q.d || q.id).join(' | ')}`);
    assert.ok(Math.hypot(B.state.x - x0, B.state.z - z0) < 200, 'stopped within the anchor stop distance');
  }
  {
    const { sea, said } = boat({ x: 0, z: 0, heading: 0, speed: 3, kn: 8, world: none, depth: () => 9 });
    assert.equal(sea.actions.anchor(), 'stopping');
    assert.equal(sea.actions.lines(), 'busy', 'MOOR refused while the crew stops her for the anchor');
    assert.equal(sea.moorAssist?.running ?? false, false);
    assert.ok(sea.stopping, 'the anchor stop still has her');
  }
  {
    const balls = createBallRegistry(); balls.add({ x: 0, z: -58 });
    const { sea, run } = boat({ x: 0, z: 0, heading: 0, speed: 0.3, kn: 4, world: { balls, hulls: () => [] }, depth: () => 9 });
    assert.equal(sea.actions.lines(), 'assist');
    assert.ok(run(30, () => Math.abs(sea.engine.lever) > 0.05), 'the assist works the lever');
    const r = sea.actions.anchor();
    assert.equal(sea.moorAssist.running, false);
    if (r === 'drop') assert.equal(sea.engine.lever, 0, 'a drop at once leaves the lever at N, not where the assist had it');
  }
});
