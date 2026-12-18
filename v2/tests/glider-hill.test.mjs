// The glider's hill launch above Emerald Bay by Highway 89 (v2/sim/hillLaunch.js; the region row's hills): a ramp for each of the
// bay's winds, the one the wind blows up picked at every hour of the day, so a launch always runs into the wind; the run three
// seconds down the deck; from its lip each craft it serves (the hang glider, the paraglider) flies away hands off and clears the
// trees by 15 m past the cleared slot (the tallest pines, 35 m, on every metre of ground); the ramps are by the road; the slot the
// forest keeps clear runs from the car park through the ramp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightAt } from '../../src/sim/terrain.js';
import { WindField } from '../../src/sim/wind.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { gliderSitesOf } from '../sim/regions.js';
import { HILL, hillNear, rampFor, runAt, releaseOf, clearingOf } from '../sim/hillLaunch.js';
import * as GLIDE from '../sim/glider/glide.js';
import { POLARS } from '../sim/glider/polars.js';

const SITES = gliderSitesOf(CURRENT_WATERS), DEG = Math.PI / 180, TREE_M = 35, CLEAR_M = 15;
const hill = SITES.hills.find((h) => h.id === 'emerald-launch');
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0 });
const ground = (x, z) => Math.max(0, heightAt(x, z));
const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u); };

test('Emerald Bay\'s hill: two ramps, each near the starts and by the road', () => {
  assert.ok(hill && hill.ramps.length === 2, 'the hill above Emerald Bay');
  assert.equal(hillNear(SITES.hills, 210, 50, 2500), hill, 'Off Fannette reaches it');
  assert.equal(hillNear(SITES.hills, 12897, -553, 2500), null, 'South Lake does not');
  for (const r of hill.ramps) {
    assert.ok(Math.hypot(r.at[0] - r.road[0], r.at[1] - r.road[1]) < 80, `${r.id}: the car park within 80 m`);
    assert.ok(heightAt(...r.road) > heightAt(...r.at), `${r.id}: the road above the ramp`);
  }
});

test('the launch runs into the wind: at every half hour of the day the ramp picked faces within 30° of the wind at it', () => {
  let windy = 0;
  for (let hour = 0; hour < 24; hour += 0.5) {
    const w = new WindField({ seed: 1, day: { hour, rate: 1 } }); w.setTerrain(heightAt);
    for (const r0 of hill.ramps) {
      const s = w.sample(r0.at[0], r0.at[1], 0), r = rampFor(hill, s);
      if (Math.hypot(s.vx, s.vz) < HILL.calmMs) continue;
      const at = w.sample(r.at[0], r.at[1], 0), into = Math.atan2(-at.vx, at.vz), off = Math.abs(Math.atan2(Math.sin(r.facingDeg * DEG - into), Math.cos(r.facingDeg * DEG - into))) / DEG;
      assert.ok(off <= 30, `${hour} h: the ${r.id} ramp faces ${r.facingDeg}°, the wind from ${at.dirDeg.toFixed(0)}° (${off.toFixed(0)}° off)`);
      windy++;
    }
  }
  assert.ok(windy > 40, `${windy} windy samples`);
  assert.equal(rampFor(hill, { vx: 0, vz: 0 }), hill.ramps[0], 'a calm: the first ramp');
});

test('the run: three seconds down the deck from a stand, faster all the way, to its lip; the deck over the falling slope', () => {
  for (const r of hill.ramps) {
    const a = runAt(r, 0, heightAt), m = runAt(r, HILL.runS / 2, heightAt), b = runAt(r, HILL.runS, heightAt), past = runAt(r, 9, heightAt);
    assert.deepEqual([a.speed, a.k], [0, 0]);
    assert.ok(m.speed > 0 && b.speed > m.speed && b.k === 1 && past.k === 1);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - HILL.rampM) < 1e-6);
    const lip = releaseOf(r, heightAt);
    assert.ok(Math.abs(lip.feet.y - b.y - HILL.liftM) < 1e-9 && lip.feet.y - ground(lip.feet.x, lip.feet.z) > 2, `${r.id}: the lip ${(lip.feet.y - ground(lip.feet.x, lip.feet.z)).toFixed(1)} m over the slope`);
  }
});

test('from each ramp\'s lip each craft flies away hands off, never touching, and clears the trees by 15 m past the cleared slot', () => {
  for (const r of hill.ramps) for (const id of ['hang', 'para']) {
    const lip = releaseOf(r, heightAt), c = GLIDE.createCraft(id, { p: { ...lip.feet, y: lip.feet.y + POLARS[id].footM }, heading: lip.heading, speedMs: GLIDE.trimMs(id, lip.feet.y), w: { x: 0, y: 0, z: 0 } });
    const slot = clearingOf(r);
    let worst = Infinity;
    for (let i = 0; i < 60 * 30 && heightAt(c.p.x, c.p.z) >= 0; i++) {
      GLIDE.stepFrame(c, { pitch: 0, roll: 0 }, STILL, ground, 1 / 60);
      assert.ok(!c.contact.touched && !c.ground, `${r.id} ${id}: touched at ${i / 60} s`);
      const feet = c.p.y - c.polar.footM;
      if (segDist([c.p.x, c.p.z], slot.a, slot.b) > slot.r) worst = Math.min(worst, feet - (ground(c.p.x, c.p.z) + TREE_M));
    }
    assert.ok(worst >= CLEAR_M, `${r.id} ${id}: ${worst.toFixed(1)} m over the tallest pines past the slot`);
  }
});

test('the forest keeps each ramp\'s slot clear: from the car park on the road, down the deck and past its lip; not the slope beside it', async () => {
  const { keepOut } = await import('../towns/format.js');
  const none = { rasters: [] };   // no road, cut or run marked: the clearings alone
  for (const r of hill.ramps) {
    const lip = releaseOf(r, heightAt).feet, run = runAt(r, HILL.runS / 2, heightAt), h = (r.facingDeg + 90) * DEG;
    for (const [x, z] of [r.road, r.at, [run.x, run.z], [lip.x, lip.z]]) assert.ok(keepOut(none, x, z), `${r.id}: ${x.toFixed(0)}, ${z.toFixed(0)} clear`);
    assert.ok(!keepOut(none, lip.x + Math.sin(h) * 150, lip.z - Math.cos(h) * 150), `${r.id}: 150 m abeam of the lip, trees`);
  }
});

test('the pilot strides down the ramp: the feet fore and aft in turn, the swinging one lifted; none at a stand', async () => {
  const { runTargets, pilotTargets, RUN_STRIDE } = await import('../render/gliderPilot.js');
  const stand = pilotTargets(1), still = runTargets(pilotTargets(1), 0, 1.3);
  assert.deepEqual(still.feet, stand.feet);
  const a = runTargets(pilotTargets(1), 1, Math.PI / 2).feet, b = runTargets(pilotTargets(1), 1, 0).feet;
  assert.ok(Math.abs(a[0][2] - (stand.feet[0][2] - RUN_STRIDE.reach)) < 1e-9 && Math.abs(a[1][2] - (stand.feet[1][2] + RUN_STRIDE.reach)) < 1e-9, 'one foot ahead, the other behind');
  assert.ok(Math.abs(b[0][1] - (stand.feet[0][1] + RUN_STRIDE.lift)) < 1e-9 && Math.abs(b[1][1] - stand.feet[1][1]) < 1e-9, 'the swinging foot lifted');
});

test('the pilot loads the wing over the last stride and the chase follows continuously off the lip', async () => {
  const { createGliderPlayer } = await import('../living/gliderPlayer.js');
  const { createSun } = await import('../sim/sun.js');
  const sun = createSun();
  for (const craft of ['hang', 'para']) for (const [fps, reduced, aspect] of [[60, false, 16 / 9], [30, false, 9 / 16], [60, true, 9 / 16]]) {
    const dt = 1 / fps;
    const B = { state: { x: 210, z: 50 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
    let pose;
    const G = createGliderPlayer({ B, sites: SITES, height: heightAt, windField: { sample: () => ({ vx: 0, vz: -3, speed: 3 }) },
      windT: () => 0, aloft: () => null, hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1,
      render: () => ({ update(p) { pose = p; } }), services: () => null, reduced: () => reduced, veil: null, headless: true,
      aspect: () => aspect, card: () => false, wheelOpen: () => false, played: () => 'boat',
      craft: () => craft, birds: () => null, heli: () => null });
    assert.ok(G.swap().ok);
    G.step(dt);
    assert.equal(G.stats().state, 'stand');
    G.runNow();
    let prev, maxStep = 0, maxLift = 0, maxZoom = 0;
    for (let i = 0; i < (HILL.runS + 2) / dt; ++i) {
      const eye = G.camera(dt, {}, null);
      if (prev) {
        maxStep = Math.max(maxStep, Math.hypot(...eye.pos.map((v, j) => v - prev.pos[j])));
        maxLift = Math.max(maxLift, Math.abs(pose.y - prev.y));
        maxZoom = Math.max(maxZoom, Math.abs(eye.fov - prev.fov));
      }
      prev = { pos: [...eye.pos], y: pose.y, fov: eye.fov };
      G.step(dt);
    }
    assert.equal(G.stats().state, 'aloft');
    assert.ok(maxStep < 42 * dt && maxLift < 9 * dt && maxZoom < 24 * dt, JSON.stringify({ craft, fps, reduced, maxStep, maxLift, maxZoom }));
  }
});

test('the ramp footfall fades before the next step and a closed audio door stays silent', async () => {
  const { deckStep, createDeckSteps } = await import('../audio/gliderLaunchSound.js');
  const samples = new Float32Array(6720);
  deckStep(samples, 48000);
  const peak = Math.max(...samples.map(Math.abs));
  assert.ok(peak > 0.05 && peak < 0.25);
  assert.ok(Math.abs(samples.at(-1)) < 0.0001);
  assert.doesNotThrow(() => createDeckSteps(null)(1, true));
});
