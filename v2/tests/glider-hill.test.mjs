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
import * as ARCADE from '../sim/glider/arcade.js';
import { POLARS } from '../sim/glider/polars.js';

const SITES = gliderSitesOf(CURRENT_WATERS), DEG = Math.PI / 180, TREE_M = 35, CLEAR_M = 15;
const hill = SITES.hills.find((h) => h.id === 'emerald-launch');
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0, near: Infinity });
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
    const lip = releaseOf(r, heightAt), c = ARCADE.createCraft(id, { p: { ...lip.feet, y: lip.feet.y + ARCADE.createCraft(id, { p: { x: 0, y: 0, z: 0 }, heading: 0, speedMs: 10 }).polar.footM }, heading: lip.heading, speedMs: ARCADE.arcadeSpeeds(id).cruiseMs, w: { x: 0, y: 0, z: 0 } });
    const slot = clearingOf(r);
    let worst = Infinity;
    for (let i = 0; i < 60 * 30 && heightAt(c.p.x, c.p.z) >= 0; i++) {
      ARCADE.stepFrame(c, { pitch: 0, roll: 0 }, STILL, ground, 1 / 60);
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

test('each ramp in the landmarks (tools/launchSite.mjs): its planked deck, posts, car park and cars, and a windsock beside its top, clear of a '
  + 'hang glider\'s wing, that streams downwind', async () => {
  const { readFileSync } = await import('node:fs');
  const { createShoreFlagsSim } = await import('../sim/shoreFlags.js');
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  const launch = J.parts.filter((p) => p.who === 'launch'), near = (p, x, z, m) => { for (let i = 0; i < p.pos.length; i += 3) if (Math.hypot(p.pos[i] - x, p.pos[i + 2] - z) < m) return true; return false; };
  for (const r of hill.ramps) {
    for (const k of [0x8c6c4c, 0x5e4630]) assert.ok(launch.some((p) => p.a === k && near(p, r.at[0], r.at[1], HILL.rampM + 2)), `${r.id}: the deck and its posts`);
    const deck = launch.find((p) => p.a === 0x8c6c4c), tops = new Set();
    for (let i = 0; i < deck.pos.length; i += 3) if (Math.hypot(deck.pos[i] - r.at[0], deck.pos[i + 2] - r.at[1]) < HILL.rampM + 1) tops.add(`${deck.pos[i]},${deck.pos[i + 2]}`);
    assert.ok(tops.size >= 15 * 4, `${r.id}: the deck in planks (${tops.size / 4} plank corners' sets)`);
    assert.ok(launch.some((p) => p.a === 0x5a5244 && near(p, r.road[0], r.road[1], 25)), `${r.id}: the car park by the road`);
    const s = J.flags.sites.find((q) => q.name === `windsock-${hill.id}-${r.id}`), off = s ? Math.hypot(s.x - r.at[0], s.z - r.at[1]) : Infinity;
    assert.ok(off >= POLARS.hang.spanM / 2 + 2 && off < 10, `${r.id}: the windsock ${off.toFixed(1)} m beside the deck's top, past half the hang glider's ${POLARS.hang.spanM} m span`);
    for (const dir of [0.4, 2.2, 4.0]) {
      const F = createShoreFlagsSim({ sites: [s], wind: { sample: () => ({ vx: 6 * Math.sin(dir), vz: 6 * Math.cos(dir), speed: 6 }) }, seed: 1 });
      for (let k = 0; k <= 120; k++) F.update(k / 60);
      const f = F.flight(0);
      assert.ok(Math.abs(f.fx - Math.sin(dir)) < 1e-3 && Math.abs(f.fz - Math.cos(dir)) < 1e-3, `${r.id}: the sock streams downwind`);
    }
  }
});

test('the ground behind each ramp\'s top stays clear: no gravel, no car and no waiting wing within 6 m of the line 14 m back (the run\'s camera stands there)', async () => {
  const { readFileSync } = await import('node:fs');
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  const built = J.parts.filter((p) => p.who === 'launch' && [0x5a5244, 0xd9dad6, 0x2e3b4c, 0x8f8a80, 0x1b2026, 0x2a2a2c, 0x18181a, 0x141416, 0x1c2340, 0xbcb4a2, 0x6b6e72].includes(p.a));
  for (const r of hill.ramps) {
    const f = [Math.sin(r.facingDeg * DEG), -Math.cos(r.facingDeg * DEG)], back = [r.at[0] - f[0] * HILL.backM, r.at[1] - f[1] * HILL.backM];
    let least = Infinity;
    for (const p of built) for (let i = 0; i < p.pos.length; i += 3) least = Math.min(least, segDist([p.pos[i], p.pos[i + 2]], r.at, back));
    assert.ok(least >= 6 - 0.5, `${r.id}: the car park ${least.toFixed(1)} m off the line behind the ramp`);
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

test('each launch has a hang glider set up and waiting beside the deck\'s top, away from the windsock and clear of the flown wing, and three cars on their wheels in the car park', async () => {
  const { readFileSync } = await import('node:fs');
  const J = JSON.parse(readFileSync(new URL('../assets/towns/landmarks.json', import.meta.url), 'utf8'));
  const launch = J.parts.filter((p) => p.who === 'launch'), pts = (a) => launch.filter((p) => p.a === a).flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => p.pos.slice(i * 3, i * 3 + 3)));
  const sail = [...pts(0x1c2340), ...pts(0xbcb4a2)], tyres = pts(0x141416);
  for (const r of hill.ramps) {
    const s = [Math.cos(r.facingDeg * DEG), Math.sin(r.facingDeg * DEG)], sock = J.flags.sites.find((q) => q.name === `windsock-${hill.id}-${r.id}`);
    const mine = sail.filter((p) => Math.hypot(p[0] - r.at[0], p[2] - r.at[1]) < 30);
    assert.ok(mine.length > 100, `${r.id}: a waiting wing's sail (${mine.length} points)`);
    const abeam = (p) => (p[0] - r.at[0]) * s[0] + (p[2] - r.at[1]) * s[1], sockSide = Math.sign(abeam([sock.x, 0, sock.z]));
    const least = Math.min(...mine.map((p) => abeam(p) * -sockSide)), span = Math.max(...mine.map(abeam)) - Math.min(...mine.map(abeam));
    assert.ok(least >= POLARS.hang.spanM / 2 + 1, `${r.id}: the waiting wing ${least.toFixed(1)} m abeam on the side away from the windsock, past the flown wing's tip`);
    assert.ok(Math.abs(span - POLARS.hang.spanM) < 0.5, `${r.id}: a hang glider's span (${span.toFixed(1)} m)`);
    for (const p of mine) assert.ok(p[1] > Math.max(0, heightAt(p[0], p[2])) - 0.05, `${r.id}: the sail over the ground`);
    const wheels = tyres.filter((p) => Math.hypot(p[0] - r.road[0], p[2] - r.road[1]) < 30);
    assert.equal(wheels.length, 3 * 4 * 20, `${r.id}: three cars on four wheels each`);
    const low = Math.min(...wheels.map((p) => p[1] - Math.max(0, heightAt(p[0], p[2]))));
    assert.ok(low < 0.05 && low > -0.6, `${r.id}: the wheels on the gravel, never floating (${low.toFixed(2)} m)`);
  }
});
