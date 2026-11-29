// The marina's way out in every wind (v2/sim/sailOut.js; the slow lane: 36 whole exits, about 2 min on 10 cores): 12 directions at 4, 7
// and 9 m/s, each from the berth with no input to open water, the sails up and the engine off; never the hull on a pier (its nearest gap
// over 0.02 m) and no contact at 0.5 m/s or more (a kiss on the tackle's contact spacing under it is allowed). And in the marina's shelter (v2/sim/shelter.js: the
// one wind field, about 40 % of the lake's wind inside the breakwater) the winds that pinned her or kept her backing for ever: 195-205
// degrees at 9-12 m/s (the afternoon breeze), 270 and 330 degrees at 12 m/s; every one ends on open water, never harder than a bump.
// In every one the hoist comes right outside the mouth: within 18 s of her stern passing the freestanding wall's head (a wind from
// astern takes the longest turn to head up; 10 s in the take's wind), under 45 m from the entrance, her hull at least SAIL_OUT.hoistClearM off every wall and pier, never inside the basin;
// and a boat lying off the mouth holds it until she is boatM clear of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

const DIRS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], SPEEDS = [4, 7, 9];

const WALL_HEAD = [12887.4, -579.6];   // the freestanding wall's kinked head (v2/assets/towns/piers.json)

async function exitIn(windFrom, windMs, shelter = false, boat = null) {
  const { createBoatSim, waterFor } = await import('../../sim/boat.js');
  const { createSeamanship, piersOf } = await import('../../sim/seamanship.js');
  const { steadyWind } = await import('../../../src/sim/boat.js');
  const { createTackle } = await import('../../../src/sim/boat/tackle.js');
  const { listBirthplaces, birthPose } = await import('../../sim/birthplace.js');
  const { CURRENT_WATERS } = await import('../../../src/sim/waters/current.js');
  const { createSailOut, MARINA_ROUTE, insidePoly } = await import('../../sim/sailOut.js');
  const PIERS = piersOf(JSON.parse(readFileSync(new URL('../../assets/towns/piers.json', import.meta.url), 'utf8')));
  const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), TK = createTackle({ piers: PIERS });
  const pose = birthPose(ROW, { windDeg: windFrom });
  const { shelteredWind } = await import('../helpers/sail-home-run.mjs');
  const wind = shelter ? shelteredWind(windFrom, windMs) : { sample: (x, z, t) => steadyWind(windMs, windFrom)(x, z, t) };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind, start: pose });
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
  B.sea = sea; sea.berth(pose.berth);
  const P = createSailOut({ B, sea, windDeg: () => windFrom, depthAt: () => 7, boats: boat ? () => [boat] : null });
  let t = 0, minGap = Infinity, maxV = 0, pastHead = null, hoist = null, upInBasin = 0;
  for (let i = 0; i < 60 * 320 && !(P.state === 'done' && t - P.doneT > 10); i++) {
    P.tick(1 / 60, { ready: true }); B.step(1 / 60, { steer: 0, pull: 0 }); t += 1 / 60;
    for (const c of sea.tackle.drainContacts()) if (P.running) maxV = Math.max(maxV, c.v);
    if (P.running && P.state !== 'astern') minGap = Math.min(minGap, TK.hullGap(B.state));
    const s = B.state, inB = insidePoly(MARINA_ROUTE.basin, s.x, s.z);
    if (pastHead == null && P.running && s.z < WALL_HEAD[1] - B.dims.HULL.loa / 2 && !inB) pastHead = t;
    if (hoist == null && P.hoistT != null) hoist = { t, gap: TK.hullGap(s), far: Math.hypot(s.x - MARINA_ROUTE.entrance[0], s.z - MARINA_ROUTE.entrance[1]), inB, boatM: boat ? Math.hypot(boat.x - s.x, boat.z - s.z) : Infinity };
    if (sea.furlWant < 0.5 && inB) upInBasin++;
    if (!P.running && P.state !== 'armed' && P.state !== 'done') break;
  }
  return { windFrom, windMs, shelter, state: P.state, why: P.why, doneT: P.doneT, minGap, maxV, engine: sea.engine.on, furl: B.state.furl ?? 1, pastHead, hoist, upInBasin, boat: !!boat };
}
// the hoist right outside the mouth (every exit): soon after her stern passes the wall's head, near the entrance, clear of the walls
function hoistOk(r, at, maxS = 18) {
  const { SAIL_OUT } = HOIST;
  assert.ok(r.pastHead != null && r.hoist, `${at}: past the wall's head (${r.pastHead?.toFixed(1)} s), then the hoist`);
  assert.ok(r.hoist.t - r.pastHead <= maxS && r.hoist.t >= r.pastHead - 1, `${at}: the hoist ${(r.hoist.t - r.pastHead).toFixed(1)} s after the wall's head`);
  assert.ok(!r.hoist.inB && r.upInBasin === 0, `${at}: never inside the basin`);
  assert.ok(r.hoist.gap >= SAIL_OUT.hoistClearM, `${at}: her hull ${r.hoist.gap.toFixed(1)} m off the nearest wall or pier`);
  assert.ok(r.hoist.far < 45, `${at}: ${r.hoist.far.toFixed(0)} m from the entrance`);
}

const HOIST = isMainThread ? await import('../../sim/sailOut.js') : null;

if (!isMainThread) {
  (async () => { for (const [d, m, sh, bt] of workerData) parentPort.postMessage(await exitIn(d, m, !!sh, bt ?? null)); })();
} else {
  const runAll = async (cases) => {
    const n = Math.max(1, Math.min(12, availableParallelism() - 1)), chunks = Array.from({ length: n }, (_, i) => cases.filter((_, k) => k % n === i));
    return (await Promise.all(chunks.map((c) => new Promise((res, rej) => {
      const out = [], w = new Worker(new URL(import.meta.url), { workerData: c });
      w.on('message', (m) => out.push(m)); w.on('error', rej); w.on('exit', () => res(out));
    })))).flat();
  };
  test('the shelter: the afternoon breeze (195-205 degrees, 9-12 m/s) and a fresh westerly or north-westerly (12 m/s): every one out to open water, never harder than a bump', async () => {
    const cases = [...[195, 200, 205].flatMap((d) => [9, 10, 11, 12].map((m) => [d, m, 1])), [270, 12, 1], [330, 12, 1]];
    const results = await runAll(cases);
    assert.equal(results.length, cases.length);
    for (const r of results) {
      const at = `${r.windFrom}° ${r.windMs} m/s sheltered`;
      assert.equal(r.state, 'done', `${at}: ${r.state}${r.why ? ` (${r.why})` : ''}`);
      assert.ok(r.doneT < 260, `${at}: on open water at ${r.doneT?.toFixed(0)} s`);
      assert.ok(r.maxV < 1.5, `${at}: the hardest contact ${r.maxV.toFixed(2)} m/s`);
      hoistOk(r, at);
    }
  });
  test('the hoist waits for traffic: a boat lying just off the mouth, on her way out, holds it until she is boatM clear of it; the take\'s wind (225 degrees, 5 m/s) hoists within 10 s of the wall\'s head', async () => {
    const out = await runAll([[225, 5, 0, { x: 12912, z: -604 }], [225, 5, 0]]), held = out.find((r) => r.boat), take = out.find((r) => !r.boat);
    const at = '225° 5 m/s, a boat off the mouth';
    assert.equal(held.state, 'done', `${at}: ${held.state}`);
    assert.ok(held.hoist && held.hoist.boatM >= HOIST.SAIL_OUT.boatM, `${at}: the hoist ${held.hoist?.boatM.toFixed(0)} m from the boat`);
    assert.ok(held.hoist.t - held.pastHead > 10, `${at}: held ${(held.hoist.t - held.pastHead).toFixed(1)} s past the wall's head`);
    hoistOk(take, '225° 5 m/s', 10);
  });
  test('the way out in 12 directions at 4, 7 and 9 m/s: every one ends on open water, sails up, engine off; no hull contact, no contact at 0.5 m/s or more', async () => {
    const cases = DIRS.flatMap((d) => SPEEDS.map((m) => [d, m]));
    const n = Math.max(1, Math.min(12, availableParallelism() - 1)), chunks = Array.from({ length: n }, (_, i) => cases.filter((_, k) => k % n === i));
    const results = (await Promise.all(chunks.map((c) => new Promise((res, rej) => {
      const out = [], w = new Worker(new URL(import.meta.url), { workerData: c });
      w.on('message', (m) => out.push(m)); w.on('error', rej); w.on('exit', () => res(out));
    })))).flat();
    assert.equal(results.length, cases.length);
    for (const r of results) {
      const at = `${r.windFrom}° ${r.windMs} m/s`;
      assert.equal(r.state, 'done', `${at}: ${r.state}${r.why ? ` (${r.why})` : ''}`);
      assert.ok(r.doneT < 260, `${at}: on open water at ${r.doneT?.toFixed(0)} s`);
      assert.ok(r.minGap > 0.02, `${at}: the hull's nearest gap ${r.minGap.toFixed(3)} m`);
      assert.ok(r.maxV < 0.5, `${at}: the hardest contact ${r.maxV.toFixed(2)} m/s`);
      assert.ok(!r.engine && r.furl < 0.05, `${at}: sails up, engine off`);
      hoistOk(r, at);
    }
  });
}
