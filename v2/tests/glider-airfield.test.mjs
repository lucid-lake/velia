// Lake Tahoe Airport as the sailplane's marina (v2/sim/glider/airfield.js, render/airfieldParts.js, render/launchSite.js's windsocks):
// a launch always runs into the wind; the winch takes the sailplane to 400 m over the ground within 25 s of the cable going tight and
// releases it flying; its windsocks stand by the thresholds and fly downwind; the club's sailplanes rest on the ground; the forest keeps
// off the field; and from the south shore's start, the player lines up on the runway, launches and flies on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIRFIELD, lineup, createWinch, winchFlight, onRunway, airfieldNear } from '../sim/glider/airfield.js';
import { airfieldParts, AIRFIELD_LOOK } from '../render/airfieldParts.js';
import { CONTACT } from '../render/landmarks.js';
import { SOCK, fieldSocks, launchModels, launchParts, createLaunchProps } from '../render/launchSite.js';
import { inClearing } from '../towns/clearings.js';
import { RUNWAY } from '../sim/runway.js';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { craftFile, loadCraftsFromDisk } from './helpers/crafts.mjs';
import { heightAt } from './helpers/ground.mjs';

const DEG = Math.PI / 180, DT = 1 / 60;
await loadCraftsFromDisk();   // the air pack's own load: the windsock's model among the crafts'
const wind = (fromDeg, ms = 5) => ({ vx: -Math.sin(fromDeg * DEG) * ms, vz: Math.cos(fromDeg * DEG) * ms });   // the air's travel, from a compass bearing
const ground = (x, z) => Math.max(0, heightAt(x, z));

test('a launch runs into the wind: for every wind the runway in use heads within 90° of where it comes from; a calm takes 18', () => {
  for (let from = 0; from < 360; from += 10) {
    const L = lineup(wind(from)), off = Math.abs(Math.atan2(Math.sin(L.heading - from * DEG), Math.cos(L.heading - from * DEG))) / DEG;
    assert.ok(off <= 90, `wind from ${from}°: runway ${L.id} heads ${(L.heading / DEG).toFixed(0)}° (${off.toFixed(0)}° off the wind)`);
  }
  assert.equal(lineup(wind(200)).id, '18'); assert.equal(lineup(wind(20)).id, '36'); assert.equal(lineup({ vx: 0, vz: 0 }).id, '18');
  // lined up on the centre line lineInM in from its threshold, the winch at the far end
  const L = lineup(wind(200)), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  assert.ok(d(L.at, RUNWAY.b) < AIRFIELD.lineInM + 1 && d(L.winch, RUNWAY.a) < AIRFIELD.winchInM + 1 && L.cableM > 2000, JSON.stringify(L));
});

test('the winch: the cable goes tight, the ground run, the nose up into a steep climb; released at 400 m within 25 s, flying on into the wind', () => {
  for (const from of [200, 20]) {
    const L = lineup(wind(from)), W = createWinch(L, ground), pts = [];
    for (let i = 0; i < 0.5 / DT; i++) W.step(DT);
    assert.equal(W.state, 'wait', 'lined up before the cable is taken up');
    const lying = W.cable(pts, 12);
    assert.ok(lying.slice(1, -1).every((p) => p[1] - ground(p[0], p[2]) < 0.1), 'the slack cable lies on the runway');
    W.go();
    let maxG = 0, t = 0;
    while (W.state !== 'free' && t < 40) { W.step(DT); t += DT; maxG = Math.max(maxG, W.pose.gamma); if (W.state === 'roll') assert.ok(W.pose.aglM < 0.01, 'on its wheels in the ground run'); }
    assert.ok(W.releasedAt <= 25 && W.pose.aglM >= AIRFIELD.topM, `wind from ${from}°: released ${W.pose.aglM.toFixed(0)} m up after ${W.releasedAt?.toFixed(1)} s`);
    assert.ok(maxG > 40 * DEG && maxG <= AIRFIELD.climbDeg * DEG + 1e-6, `a steep climb (${(maxG / DEG).toFixed(0)}°)`);
    assert.equal(W.cable(pts, 12), null, 'the cable gone at the release');
    const end = winchFlight(L, ground).end, along = (end.x - L.at[0]) * Math.sin(L.heading) - (end.z - L.at[1]) * Math.cos(L.heading);
    assert.ok(Math.abs(end.gamma - AIRFIELD.glideDeg * DEG) < 1e-3 && along > 0 && along < L.cableM, `pushed over to the glide over the runway, ${along.toFixed(0)} m on`);
  }
});

test('the windsocks: the hill launch\'s sock on its mast by each threshold on the open side, flown downwind with the launches\' (render/launchSite.js)', () => {
  const sites = fieldSocks(), { socks } = launchParts(launchModels(), heightAt, [], sites);
  assert.equal(socks.length, 2);
  socks.forEach((s, k) => {
    const [x, z] = onRunway(...AIRFIELD.socks[k]);
    assert.ok(Math.hypot(s.x - x, s.z - z) < 0.01 && Math.abs(s.y - SOCK.poleH - ground(x, z)) < 1e-6, `the sock ${k} on its spot, its mast on the ground`);
  });
  const sets = {}, landmarks = { addParts: (p, o) => { sets[o.key] = p; return o.live ? { write: (fn) => fn(new Float32Array(p.reduce((n, q) => n + q.pos.length / 3, 0) * 16), 16) } : {}; } };
  for (const from of [200, 290, 20]) {
    const w = wind(from), L = createLaunchProps({ landmarks, height: heightAt, ramps: [], wind: { sample: () => w } });
    for (let t = 0; t < 3; t += 0.05) L.update(t);
    for (let k = 0; k < 2; k++) { const f = L.flight(k); assert.ok((f.fx * w.vx + f.fz * w.vz) / 5 > 0.99, `the sock ${k} flies downwind in a wind from ${from}°`); }
  }
});

test('the club: its sailplanes rest on the ground, each on its soft contact shadow; the truck at the winch end; the forest keeps off', () => {
  const L = lineup(wind(200)), { parts, stats } = airfieldParts({ line: L, height: ground, glb: craftFile('sailplane') });
  assert.ok(stats.triangles > 40000 && stats.verts < 60000, JSON.stringify(stats));
  for (const p of parts) assert.ok(p.idx.length % 3 === 0 && p.idx.every((i) => i < p.pos.length / 3) && p.pos.every(Number.isFinite), `${p.a.toString(16)}: whole triangles`);
  const gel = parts.find((p) => p.a === AIRFIELD_LOOK.gelcoat.a), contact = parts.filter((p) => p.kind === CONTACT.kind);
  for (const [along, across] of AIRFIELD.tied) {
    const [x, z] = onRunway(along, across), g = ground(x, z);
    let low = Infinity, n = 0;
    for (let i = 0; i < gel.pos.length; i += 3) if (Math.hypot(gel.pos[i] - x, gel.pos[i + 2] - z) < 8) { low = Math.min(low, gel.pos[i + 1] - ground(gel.pos[i], gel.pos[i + 2])); n++; }
    assert.ok(n > 1000 && Math.abs(low) < 0.08, `the sailplane at ${along} m rests on the ground (lowest ${low.toFixed(3)} m)`);
    assert.ok(inClearing(x, z), 'no tree on the tied-down sailplanes');
    // its contact shadow: patches laid on the grass under it, darkest at their middle (uv 0), gone at their rim
    const under = contact.flatMap((p) => p.uv.flatMap((_, k) => (k % 2 ? [] : [[p.pos[3 * (k / 2)], p.pos[3 * (k / 2) + 1], p.pos[3 * (k / 2) + 2], Math.hypot(p.uv[k], p.uv[k + 1]), p.rough]])))
      .filter(([px, , pz]) => Math.hypot(px - x, pz - z) < 9);
    assert.ok(under.length > 50 && under.every(([px, py, pz]) => Math.abs(py - ground(px, pz) - 0.05) < 1e-6) && under.some(([, , , r]) => r < 0.2) && under.some(([, , , r]) => r >= 1),
      `the sailplane at ${along} m on its contact shadow (${under.length} points)`);
  }
  const cab = parts.find((p) => p.a === 0x5d6048), cx = cab.pos.filter((_, i) => i % 3 === 0), cz = cab.pos.filter((_, i) => i % 3 === 2);
  assert.ok(Math.hypot(cx.reduce((a, b) => a + b) / cx.length - L.winch[0], cz.reduce((a, b) => a + b) / cz.length - L.winch[1]) < 8, 'the winch truck at the runway\'s far end');
  // with no winch launch (a landing course, a hang glider's flight) the truck is parked in the club's yard: nothing of it within 60 m
  // of the runway's centre line or on the taxiway's
  const parked = airfieldParts({ line: L, winch: false, height: ground, glb: craftFile('sailplane') }).parts.find((p) => p.a === 0x5d6048);
  const a0 = onRunway(0), a1 = onRunway(AIRFIELD.lengthM), ux = (a1[0] - a0[0]) / AIRFIELD.lengthM, uz = (a1[1] - a0[1]) / AIRFIELD.lengthM;
  let near = Infinity;
  for (let i = 0; i < parked.pos.length; i += 3) { const across = (parked.pos[i] - a0[0]) * -uz + (parked.pos[i + 2] - a0[1]) * ux; near = Math.min(near, Math.abs(across), Math.abs(across + 95)); assert.ok(inClearing(parked.pos[i], parked.pos[i + 2]), 'the parked truck stands in the yard\'s clearing'); }
  assert.ok(near > 60, `the parked truck keeps off the runway and the taxiway (${near.toFixed(0)} m from the nearer line)`);
  for (const k of [0, 0.5, 1]) assert.ok(inClearing(...onRunway(k * AIRFIELD.lengthM, 0)) && inClearing(...onRunway(k * AIRFIELD.lengthM, -95)), 'the runway and the taxiway clear');
  assert.ok(inClearing(...onRunway(AIRFIELD.hangar.along, AIRFIELD.hangar.across)) && !inClearing(...onRunway(1300, 400)), 'the club\'s yard clear; the woods 400 m off stand');
});

test('the sailplane from the south shore lines up on the runway, launches by winch, flies on; the next Launch lines up again', () => {
  const sun = createSun(), seen = { v: false }, fields = [];
  let pose;
  const B = { state: { x: 11800, z: -875 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  assert.ok(airfieldNear(B.state.x, B.state.z) && !airfieldNear(210, 50), 'the south shore\'s start is near the airfield; Fannette is not');
  const w = wind(200);
  const G = createGliderPlayer({ B, height: heightAt, windField: { sample: () => ({ ...w, speed: 5 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p) { pose = p; } }), services: () => null, reduced: () => false,
    veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => 'sailplane',
    winchedOnce: () => seen.v, setWinched: (v) => { seen.v = v; }, airfield: (l, winch) => fields.push(winch ? l.id : 'parked'), birds: () => null, heli: () => null });
  assert.ok(G.swap().ok);
  const step = () => { G.camera(DT, {}, null); G.step(DT); };
  step();
  let s = G.stats();
  assert.equal(s.state, 'winch'); assert.equal(s.launch.runway, '18'); assert.deepEqual(fields, ['18']);
  let release = false;
  for (let i = 0; i < 30 / DT && G.stats().state === 'winch'; i++) {
    const pitch = pose.pitch, cable = !!pose.cable;
    step();
    if (cable && !pose.cable) {
      assert.equal(G.stats().winch.state, 'free');
      assert.ok(Math.abs(pose.pitch - pitch) < DEG, 'the nose unloads smoothly through cable release');
      release = true;
    }
  }
  assert.ok(release, 'the cable was visible and cleared at release');
  s = G.stats();
  assert.ok(s.state === 'aloft' && s.craft.y - ground(s.craft.x, s.craft.z) > AIRFIELD.topM && seen.v, `flying on its own, saved as seen (${JSON.stringify(s.craft)})`);
  for (let i = 0; i < 2 / DT; i++) step();
  assert.equal(G.stats().state, 'aloft', 'still flying 2 s on');
  // the next Launch: lined up again, waiting for the cable (R's skip: the page test, gliderWinch)
  G.again(); step();
  assert.equal(G.stats().state, 'winch'); assert.equal(G.stats().winch.state, 'wait');
});

test('the club apron and taxiway connector stay clear, with four singles on separate stands', () => {
  for (let a = 2272; a <= 2432; a += 8) {
    for (const d of [-232, -189, -146]) assert.ok(inClearing(...onRunway(a, d)), `apron at ${a}, ${d}`);
  }
  for (let d = -150; d <= -95; d += 5) {
    for (const a of [2342, 2352, 2362]) assert.ok(inClearing(...onRunway(a, d)), `connector at ${a}, ${d}`);
  }
  assert.ok(!inClearing(...onRunway(2250, -380)), 'the adjacent woods remain');
  const built = airfieldParts({ line: lineup(wind(200)), winch: false, height: ground, glb: craftFile('sailplane') });
  assert.ok(built.stats.verts < 60000);
  const { pos } = built.parts.find((p) => p.a === AIRFIELD_LOOK.enamel.a);
  for (const slot of [-2, -1, 1, 2]) {
    const [x, z] = onRunway(2352 + 24 * slot, -213.5);
    let count = 0;
    for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i] - x, pos[i + 2] - z) < 6) ++count;
    assert.ok(count > 50, `occupied stand ${slot}`);
  }
});

test('north and south approaches are clear of procedural trees along the runway centreline', () => {
  for (let d = 0; d <= 330; d += 15) {
    for (const a of [-d, AIRFIELD.lengthM + d]) {
      for (const b of [-35, 0, 35]) assert.ok(inClearing(...onRunway(a, b)), `aircraft corridor ${a}, ${b}`);
    }
  }
  for (const a of [-250, AIRFIELD.lengthM + 250]) {
    for (const b of [-180, 180]) assert.ok(!inClearing(...onRunway(a, b)), 'side woods preserved');
  }
});
