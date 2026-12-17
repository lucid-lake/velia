// The air scenes (v2/living/airScene.js): nine fixed views from the air by URL, each a level scripted path; the played glider flies it
// once the card is down, its camera the path's eye. Behaviour only: the path is read at times, a stub glider is stepped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR_SCENES, airQuery, airPose, flyScene, AIR_CRAFT } from '../living/airScene.js';
import { parseV2Flags } from '../engine/flags.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const ground = () => 120;

test('the nine scenes, each a start of the lake, its URL naming the scene, the start, the hour and the pinned weather', () => {
  assert.deepEqual(Object.keys(AIR_SCENES), ['forest', 'lake', 'emerald', 'cumulus', 'town', 'meadow', 'sunset', 'alpenglow', 'deck']);
  const births = new Set(CURRENT_WATERS.regions.flatMap((r) => (r.birthplaces ?? []).map((b) => b.id)));
  for (const [id, s] of Object.entries(AIR_SCENES)) {
    assert.ok(births.has(s.birth), `${id}: ${s.birth} is a start (its region's detail loads)`);
    const f = parseV2Flags(`?${airQuery(id)}`);
    assert.equal(f.airscene, id); assert.equal(f.birth, s.birth); assert.equal(+f.hour, s.hour);
  }
  assert.deepEqual([100, 800, 300, 600, 150], Object.values(AIR_SCENES).filter((s) => s.at).map((s) => s.aglM), 'the heights the design names');
  assert.equal(airQuery('nope'), null);
});

test('the path: the eye at its height over the view\'s ground, looking down at its pitch onto that ground, flying level along the heading', () => {
  for (const s of Object.values(AIR_SCENES).filter((x) => x.at)) {
    const P0 = airPose(s, 0, ground), P1 = airPose(s, 10, ground);
    assert.equal(P0.eye[1], 120 + s.aglM);
    const d = [P0.target[0] - P0.eye[0], P0.target[1] - P0.eye[1], P0.target[2] - P0.eye[2]], L = Math.hypot(...d);
    assert.ok(Math.abs(Math.asin(-d[1] / L) * 180 / Math.PI - s.pitchDeg) < 1e-6, 'the view\'s pitch');
    // the view's axis meets the ground at the scene's spot at t = 0
    const k = s.aglM / -d[1], hit = [P0.eye[0] + d[0] * k, P0.eye[2] + d[2] * k];
    assert.ok(Math.hypot(hit[0] - s.at[0], hit[1] - s.at[1]) < 1e-6, 'centred on its spot');
    assert.ok(Math.abs(Math.hypot(P1.eye[0] - P0.eye[0], P1.eye[2] - P0.eye[2]) - 10 * s.speedMs) < 1e-6 && P1.eye[1] === P0.eye[1], 'level, at its speed');
    const h = s.headingDeg * Math.PI / 180;
    assert.ok(Math.abs((P1.eye[0] - P0.eye[0]) - Math.sin(h) * 10 * s.speedMs) < 1e-6, 'along the heading');
    const c = P0.craft, under = Math.atan2(P0.eye[1] - c.y, Math.hypot(c.x - P0.eye[0], c.z - P0.eye[2])) * 180 / Math.PI;
    assert.ok(Math.abs(under - (s.pitchDeg + AIR_CRAFT.underDeg)) < 1e-6, 'the craft just under the view\'s axis'); assert.equal(c.heading, h);
  }
});

test('a path from a start (the cumulus): the eye climbs and flies along the heading from its start, the view level, the craft just under the axis', () => {
  const s = AIR_SCENES.cumulus, P0 = airPose(s, 0, ground), P1 = airPose(s, 20, ground);
  assert.deepEqual(P0.eye, s.from);
  assert.ok(Math.abs(P1.eye[1] - (s.from[1] + 20 * s.climbMs)) < 1e-9, 'climbing');
  assert.ok(Math.abs(Math.hypot(P1.eye[0] - P0.eye[0], P1.eye[2] - P0.eye[2]) - 20 * s.speedMs) < 1e-9, 'at its speed');
  assert.ok(P1.eye[2] < P0.eye[2], 'north (−z) at heading 0');
  assert.equal(P0.target[1], P0.eye[1], 'a level view');
  assert.ok(P0.craft.y < P0.eye[1], 'the craft under the axis');
});

test('the played glider: asked in once the card is down, then placed on the path each step with the path\'s eye as its camera', async () => {
  const placed = [], seen = [], card = { up: true };
  const wing = { active: false, entering: false, craft: null, step() {}, camera: (dt, c) => c, place: (p) => placed.push(p), seeFrom: (e) => seen.push(e) };
  let asks = 0;
  const enter = async () => { asks++; await null; wing.active = true; wing.craft = {}; return { ok: true }; };
  const T = flyScene(wing, AIR_SCENES.emerald, { id: 'emerald', groundAt: ground, card: () => card.up, enter });
  T.step(1 / 60); assert.equal(asks, 0, 'not under the card');
  card.up = false; T.step(1 / 60); assert.equal(T.air.flying, false, 'asked: not in yet'); await new Promise((r) => setTimeout(r, 0));
  assert.equal(asks, 1);
  T.step(1 / 60); assert.equal(T.air.flying, true); assert.equal(placed.length, 1);
  T.step(0.5); assert.equal(T.air.t, 0.5); assert.deepEqual(placed.at(-1), airPose(AIR_SCENES.emerald, 0.5, ground).craft);
  const cam = T.camera(1 / 60, { pos: [0, 0, 0], fov: 50 });
  assert.deepEqual(cam.pos, airPose(AIR_SCENES.emerald, 0.5, ground).eye); assert.equal(cam.fov, AIR_SCENES.emerald.fovDeg);
  assert.equal(seen.at(-1), cam, 'the glider\'s frame eye (its motes, its gusts) is the path\'s, not its hidden view\'s');
  assert.equal(T.active, true, 'the rest is the glider\'s own');
});

test('each scene is an air golden frame on its own URL, but the sunset\'s three (page tests hold their colours: sunsetSky, sunsetFilm)', async () => {
  const { readFileSync } = await import('node:fs');
  const frames = JSON.parse(readFileSync(new URL('../golden/frames.json', import.meta.url), 'utf8'));
  for (const id of Object.keys(AIR_SCENES).filter((x) => !['sunset', 'alpenglow', 'deck'].includes(x))) {
    const f = frames.frames.find((x) => x.name === `v2-air-${id}`);
    assert.ok(f, `v2-air-${id} is a golden frame`);
    const want = new URLSearchParams(airQuery(id)), got = new URLSearchParams(`${f.query}&${f.pin ?? frames.pin}`);
    for (const [k, v] of want) assert.equal(got.get(k), v, `v2-air-${id}: ${k}`);
  }
});
