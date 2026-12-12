// A start picked in flight (v2/living/gliderPlayer.js fromStart, the chart's "Launch here": ui/chart/chartLenses.js, chartActions.js):
// nothing moves while the menu card is up; once it closes, under one veil, the boat is placed at that start, the skipper's reach is
// made again from there and a fresh Launch is searched near her, in the craft picked (hang, para, sailplane); a start on another level
// (the birthplace service reloads the page: its current start does not change) launches nothing; leaving first drops the pick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { chartActions } from '../ui/chart/chartActions.js';
import { createSun } from '../sim/sun.js';

const DT = 1 / 60, sun = createSun();
const STARTS = Object.freeze([{ id: 'home', x: 0, z: 0 }, { id: 'far-cove', x: 9000, z: -4000 }, { id: 'other-level', x: -15000, z: 20000 }]);
// open water everywhere (50 m deep): the launch over the lake beside the boat, the skipper's reach clear
function make({ craft = 'hang' } = {}) {
  let driver = null, card = false;
  const ps = { x: 0, z: 0, heading: 0, trueWind: { angle: 0 } };
  const B = { get state() { return { x: ps.x, z: ps.z }; }, phys: { state: ps, P: { rudder: { maxDeg: 30 } } },
    get driven() { return !!driver; }, drive(fn) { driver = fn ?? null; }, drivenBy: (fn) => !!fn && driver === fn };
  const moves = [];
  // the birthplace service: a move on this page places the boat at once (instant); another level's start only reloads (current kept)
  const bp = { current: 'home', list: () => STARTS.map((r) => ({ ...r })),
    moveTo(id, opts) {
      moves.push([id, opts]);
      if (id === 'other-level') return Promise.resolve({ ok: true, reload: true });
      const r = STARTS.find((s) => s.id === id); Object.assign(ps, { x: r.x, z: r.z }); bp.current = id;
      return Promise.resolve({ ok: true, id });
    } };
  const services = { get: (n) => (n === 'birthplace' ? bp : null) };
  const veils = [];
  const G = createGliderPlayer({ B, height: () => -50, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update() {} }), services: () => services, reduced: () => false,
    veil: (op, s) => veils.push([op, s]), headless: true, aspect: () => 16 / 9, card: () => card, wheelOpen: () => false, played: () => 'boat',
    craft: () => craft, birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass() { return null; }, glider() {} }) });
  return { G, B, bp, moves, veils, setCard: (on) => { card = on; } };
}
const run = (G, n) => { for (let i = 0; i < n; i++) { G.camera(DT, {}, null); G.step(DT); } };
const near = (p, s, m) => Math.hypot(p.x - s.x, p.z - s.z) < m;

test('Launch here in flight: once the card closes, under one veil, the boat at that start and a fresh Launch near it, in each craft', () => {
  for (const craft of ['hang', 'para', 'sailplane']) {
    const { G, B, bp, moves, veils, setCard } = make({ craft });
    assert.ok(G.swap().ok); run(G, 60);
    assert.ok(near(G.stats().launch.at, STARTS[0], 2000), `${craft}: the first launch near the boat's start`);
    const loop0 = G.stats().loop;
    setCard(true);
    assert.deepEqual(G.fromStart('far-cove'), { ok: true });
    run(G, 60);
    assert.equal(moves.length, 0, `${craft}: nothing moves while the menu card is up`);
    const v0 = veils.length;
    setCard(false); run(G, 1);
    assert.deepEqual(veils[v0], [1, 0.22], `${craft}: the veil falls as the card goes`);
    assert.equal(moves.length, 0, `${craft}: the move waits for the dark`);
    run(G, 30);
    assert.deepEqual(moves, [['far-cove', { instant: true }]], `${craft}: the boat placed at the start under the glider's own veil (no second veil)`);
    assert.equal(bp.current, 'far-cove');
    const s = G.stats();
    assert.equal(s.craftId, craft, `${craft}: the craft picked flies`);
    assert.ok(near(s.launch.at, STARTS[1], 2000) && near(s.craft, STARTS[1], 2000), `${craft}: launched near the new start (${JSON.stringify(s.launch.at)})`);
    assert.ok(s.loop && s.loop !== loop0 && B.driven, `${craft}: the skipper's reach made again, and he has her`);
    assert.ok(s.loop.target && near(s.loop.target, STARTS[1], 800), `${craft}: the skipper sails her from the new start (${JSON.stringify(s.loop.target)})`);
    assert.equal(veils.at(-1)[0], 0, `${craft}: the veil lifts`);
  }
});

test('a start on another level launches nothing here (the page reloads into it); an unknown start is refused; leaving drops the pick', () => {
  {
    const { G, setCard } = make();
    G.swap(); run(G, 60);
    const at = G.stats().launch.at;
    setCard(true); assert.ok(G.fromStart('other-level').ok); setCard(false); run(G, 60);
    assert.deepEqual(G.stats().launch.at, at, 'no relaunch: the reload carries the glider to that start');
  }
  {
    const { G } = make();
    assert.equal(G.fromStart('home').ok, false, 'not flying: refused');
    G.swap(); run(G, 60);
    assert.deepEqual(G.fromStart('nowhere'), { ok: false, why: 'unknown' });
  }
  {
    const { G, moves, setCard } = make();
    G.swap(); run(G, 60);
    setCard(true); G.fromStart('far-cove'); G.back({ cut: true }); setCard(false); run(G, 60);
    assert.equal(moves.length, 0, 'back to the boat first: no move, no launch');
  }
});

test('the chart\'s Launch here goes to the played thing\'s own start move', async () => {
  const calls = [];
  const thing = { fromStart: (id) => { calls.push(id); return { ok: true }; } };
  const played = { played: true, as: 'glider', get: (id) => (id === 'glider' ? thing : null) };
  const act = chartActions({ get: (n) => (n === 'played' ? played : null) });
  assert.deepEqual(await act.launchHere({ ref: 'far-cove' }), { ok: true });
  assert.deepEqual(calls, ['far-cove']);
  const idle = chartActions({ get: (n) => (n === 'played' ? { played: false, as: 'boat', get: () => null } : null) });
  assert.equal((await idle.launchHere({ ref: 'far-cove' })).ok, false, 'on the boat: nothing to launch');
});
