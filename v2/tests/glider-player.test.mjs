// The glider as the played thing (v2/living/gliderPlayer.js), headless on flat ground: every cut of the view under the veil (the
// camera holds until the screen is dark, at the entry and at the exit), a relaunch dropped when you leave under its veil, the veil
// lifted again when you leave before it is dark, a landing that runs out on the pilot's feet to a stand and ends, and the variometer
// on total energy (a pull-up's zoom is not lift; a thermal is).
import { test } from 'node:test';
import { heightAt } from '../../src/sim/terrain.js';
import { COURSES, courseOf, startRingOf } from '../sim/flightCourses.js';
import assert from 'node:assert/strict';
import { createGliderPlayer, TIPS, PLAY } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { POLARS } from '../sim/glider/polars.js';
import { GCAM_SAIL } from '../sim/gliderCam.js';
import { airReading, AIRCRAFT, DIAL } from '../ui/aircraftDial.js';

const DT = 1 / 60, GROUND = 50, sun = createSun();
// a page's context on flat meadow GROUND m up, a steady wind (vx, vz) m/s, a veil and spies on the eagle and the helicopter
function make({ height = () => GROUND, course = () => '', vx = 0, vz = 0, veil = true, roofAt = null, pad = null, craft = 'hang', dark = null, film = false, gates = null, services = () => null,
  traffic, loadSeconds, render = () => ({ update() {} }), glideHour = () => {} } = {}) {
  const spy = { guide: 0, pass: 0, veil: [] };
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height, course, loadSeconds, windField: { sample: () => ({ vx, vz, speed: Math.hypot(vx, vz) }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render, services, reduced: () => false,
    veil: veil ? (op, s) => spy.veil.push([op, s]) : null, dark, headless: !pad, pad: pad ? () => pad : null, roofAt, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat',
    craft: () => craft, film, gates, birds: () => ({ guide() { spy.guide++; }, setAir() {} }), skyActivity: () => traffic, heli: () => ({ fleet: [], gliderPass() { spy.pass++; return null; }, glider() {} }) });
  return { G, spy };
}
// one page frame: the camera (placeCamera runs before the step), then the step
const frame = (G, boatCam) => { const c = G.camera(DT, boatCam, null); G.step(DT); return c; };

test('a relaunch under the veil is dropped when you leave before it is dark: the glider stays off, no second eagle or pass', () => {
  for (const cut of [false, true]) {
    const { G, spy } = make();
    assert.ok(G.swap().ok);
    for (let i = 0; i < 60; i++) frame(G, {});
    const was = { ...spy };
    assert.ok(G.again(), 'the end card\'s Launch');
    for (let i = 0; i < 6; i++) frame(G, {});   // 0.1 s: the veil still falling
    assert.ok(G.back({ cut }));
    for (let i = 0; i < 60; i++) frame(G, {});
    assert.equal(G.active, false, `cut ${cut}: off`);
    assert.equal(spy.guide, was.guide, `cut ${cut}: the eagle not guided again`); assert.equal(spy.pass, was.pass, `cut ${cut}: no helicopter pass asked`);
  }
});

test('leaving while the screen is still going dark lifts the veil again and gives the boat its own camera', () => {
  const boat = { pos: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0] };
  const lifted = (spy, what) => assert.equal(spy.veil.at(-1)?.[0], 0, `${what}: the veil ends lifted (${JSON.stringify(spy.veil)})`);
  for (const cut of [false, true]) {   // the first entry, left 0.1 s in: no view of the flight drawn yet
    const { G, spy } = make();
    G.swap(); for (let i = 0; i < 6; i++) frame(G, boat);
    G.back({ cut }); for (let i = 0; i < 60; i++) assert.equal(frame(G, boat), boat, `entry, cut ${cut}: the boat's camera`);
    lifted(spy, `entry, cut ${cut}`);
  }
  {   // the end card's Launch, left with a cut while its veil falls
    const { G, spy } = make();
    G.swap(); for (let i = 0; i < 60; i++) frame(G, boat);
    G.again(); for (let i = 0; i < 6; i++) frame(G, boat);
    G.back({ cut: true }); for (let i = 0; i < 60; i++) frame(G, boat);
    lifted(spy, 'relaunch');
  }
  {   // a second entry, left 0.1 s in: the first flight's last view is not held over the boat
    const { G, spy } = make();
    G.swap(); for (let i = 0; i < 60; i++) frame(G, boat);
    G.back(); for (let i = 0; i < 60; i++) frame(G, boat);
    G.swap(); for (let i = 0; i < 6; i++) frame(G, boat);
    G.back(); for (let i = 0; i < 60; i++) assert.equal(frame(G, boat), boat, 'second entry: the boat\'s camera');
    lifted(spy, 'second entry');
  }
});
test('the entry and the exit cut under the veil: the camera holds until the screen is dark, then cuts; the launch is searched only then', () => {
  const { G, spy } = make(), boat = { pos: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0] };
  assert.ok(G.swap().ok);
  assert.deepEqual(spy.veil[0], [1, 0.22], 'the veil falls over 0.22 s');
  assert.ok(G.active, 'the keys are yours at once');
  assert.equal(G.stats().launch, null, 'no launch searched while the screen is still lit');
  let t = 0, cutAt = null;
  for (let i = 0; i < 40; i++) { const c = frame(G, boat); if (c !== boat && cutAt == null) cutAt = t; t += DT; }
  assert.ok(cutAt >= 0.22 && cutAt <= 0.3, `the camera cut at ${cutAt?.toFixed(3)} s, the screen dark at 0.22 s`);
  for (let i = 0; i < 60; i++) frame(G, boat);
  const flying = G.camera(DT, boat, null), last = flying.pos.slice();
  G.back();
  t = 0; cutAt = null;
  for (let i = 0; i < 40; i++) { const c = frame(G, boat); if (c === boat && cutAt == null) cutAt = t; else if (cutAt == null) assert.deepEqual(c.pos, last, 'held on the glider\'s last view'); t += DT; }
  assert.ok(cutAt >= 0.22 && cutAt <= 0.3, `back to the boat's camera at ${cutAt?.toFixed(3)} s`);
  const { G: G2 } = make({ veil: false });   // no veil on the page: nothing to wait for
  G2.swap(); assert.notEqual(frame(G2, boat), boat);
});

test('the veil lifts on the step after the cut, so the first frame it shows is the flight\'s own; a veil the switch already lowered cuts at once; an entry waiting on the pipelines says so', () => {
  const boat = { pos: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0] };
  for (const down of [false, true]) {
    const { G, spy } = make({ dark: () => down });
    G.swap();
    let t = 0, cutAt = null, liftAt = null;
    for (let i = 0; i < 40; i++) {
      const c = frame(G, boat);   // this frame's camera, then its step: the frame is drawn after both
      if (c !== boat && cutAt == null) cutAt = t;
      if (liftAt == null && spy.veil.some(([op]) => op === 0)) { liftAt = t; assert.notEqual(c, boat, `dark ${down}: the frame drawn as the veil lifts is the flight's`); }
      t += DT;
    }
    assert.ok(cutAt != null && liftAt >= cutAt, `dark ${down}: cut at ${cutAt?.toFixed(3)} s, lifted at ${liftAt?.toFixed(3)} s`);
    if (down) assert.ok(cutAt <= 0.1, `the switch's veil already down: cut at ${cutAt.toFixed(3)} s`);
    else assert.ok(cutAt >= 0.22, `the veil falls first: cut at ${cutAt.toFixed(3)} s`);
  }
  // a veil already down on a clock that does not land on the hold's end (2.9 s in, 10 ms frames): the flight's own view still comes
  // with its first step, never the boat's as the veil lifts
  {
    const { G, spy } = make({ dark: () => true });
    G.step(2.9); G.swap();
    let cut = false;
    for (let i = 0; i < 40; i++) {
      const c = G.camera(0.01, boat, null); G.step(0.01);   // the frame drawn after both
      if (c !== boat) cut = true;
      else assert.ok(!spy.veil.some(([op]) => op === 0), `frame ${i}: the boat's view drawn as the veil lifts`);
    }
    assert.ok(cut, 'the flight drawn');
  }
  const { G } = make({ render: () => null });
  assert.equal(G.swap().why, 'loading'); assert.equal(G.entering, true, 'entering: waiting on the pipelines');
  G.back({ cut: true }); assert.equal(G.entering, false, 'dropped by a back');
});

test('the menu\'s entry waits for the pipelines however long they take (a cold first visit); a T swap gives up after PLAY.pendingS', () => {
  for (const [entry, waits] of [['menu', true], ['swap', false]]) {
    let built = false, wall = 0;
    const { G } = make({ loadSeconds: () => wall, render: () => (built ? { update() {} } : null) });
    assert.equal(G.swap(entry).why, 'loading');
    wall = PLAY.pendingS - 1;
    for (let i = 0; i < Math.round(12 / DT); i++) G.step(DT);
    assert.ok(G.entering, 'accelerated frames cannot exhaust the wall-time budget');
    wall = 12;
    G.step(DT);
    assert.equal(G.entering, waits, `${entry}: ${waits ? 'still waiting' : 'dropped'} after 12 s`);
    built = true;
    for (let i = 0; i < 30; i++) frame(G, {});
    assert.equal(G.active, waits, `${entry}: ${waits ? 'flies once the pipelines are in (not the boat)' : 'the boat kept'}`);
  }
});

test('a landing runs out on the pilot\'s feet in a tailwind: down, a stand within a few seconds, then the end', () => {
  const { G } = make({ vx: 0, vz: 3 });   // 3 m/s from the north, behind a wing heading south
  G.swap();
  for (let i = 0; i < 30 && !G.craft; i++) G.step(DT);   // the launch's search runs once the veil is dark
  G.place({ x: 0, y: GROUND + POLARS.hang.footM + 4, z: 0, heading: Math.PI });
  const seen = [], at = {};
  let touch = null;
  for (let i = 0; i < 60 * 20 && G.stats().state !== 'ended'; i++) {
    G.step(DT);
    const s = G.stats(); if (seen.at(-1) !== s.state) { seen.push(s.state); at[s.state] = s.tReal; }
    if (s.state === 'ground' && touch == null) touch = { ...s.craft };
  }
  assert.deepEqual(seen.filter((s) => s !== 'aloft' && s !== 'flare'), ['ground', 'stand', 'ended']);
  assert.ok(at.stand - at.ground < 6, `stood ${(at.stand - at.ground).toFixed(2)} s after the touchdown`);
  const end = G.stats().craft;
  assert.ok(Math.hypot(end.x - touch.x, end.z - touch.z) < 60, `ran out ${Math.hypot(end.x - touch.x, end.z - touch.z).toFixed(1)} m`);
  assert.equal(end.airspeed, 0); assert.ok(Math.abs(end.y - GROUND - POLARS.hang.footM) < 1e-6, 'on the feet');
});

test('the craft picked flies: the paraglider\'s polar, its camera rig farther back, its swing in a turn\'s entry, the drawn pose\'s craft, brakes and swing', () => {
  let craft = 'para';
  const poses = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => GROUND, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p) { if (p) poses.push(p); } }), services: () => null, reduced: () => false,
    veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null, craft: () => craft });
  assert.ok(G.swap().ok);
  assert.equal(G.craft.polar.id, 'para', 'the paraglider\'s row');
  let cam = null; for (let i = 0; i < 30; i++) cam = frame(G, {});
  const p = G.craft.p, back = Math.hypot(cam.pos[0] - p.x, cam.pos[2] - p.z);
  assert.ok(back > 20, `the chase sits ${back.toFixed(1)} m back to frame the canopy and the pilot`);
  G.hold(['KeyD']); let lead = 0;
  for (let i = 0; i < 90; i++) { frame(G, {}); lead = Math.max(lead, G.stats().swing.roll); }
  assert.ok(lead > 1, `entering the turn the canopy leads the pilot by ${lead}°`);
  const last = poses.at(-1);
  assert.equal(last.craft, 'para'); assert.ok(last.brake[1] > 0.45 && last.brake[0] === 0, `the right brake pulled (${last.brake})`);
  // another craft picked on the card: the flight relaunches as it
  craft = 'hang'; G.hold([]); for (let i = 0; i < 3; i++) frame(G, {});
  assert.equal(G.craft.polar.id, 'hang', 'relaunched as the hang glider');
  assert.equal(poses.at(-1).craft, 'hang');
});

test('the paraglider down: the brakes on and its canopy surges over the standing pilot to the ground ahead within 2 s', () => {
  const poses = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => GROUND, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p) { if (p) poses.push(p); } }), services: () => null, reduced: () => false,
    veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null, craft: () => 'para' });
  G.swap(); frame(G, {});
  G.place({ x: 0, y: GROUND + POLARS.para.footM + 4, z: 0, heading: 0 });
  for (let i = 0; i < 60 * 12 && !['stand', 'ended'].includes(G.stats().state); i++) { G.hold(G.craft.contact.hFeet < 2.5 ? ['KeyS'] : []); frame(G, {}); }
  for (let i = 0; i < 150; i++) frame(G, {});
  const s = G.stats(), last = poses.at(-1);
  assert.ok(['stand', 'ended'].includes(s.state), `down (${s.state})`);
  assert.ok(Math.abs(s.swing.pitch - 100) < 1, `the canopy on the ground ahead (${s.swing.pitch}°)`);
  assert.deepEqual(last.brake, [1, 1]);
});

test('the sailplane: its fuselage drawn along the path at trim, nose down on a fast run; it comes to rest on a wingtip after its landing', () => {
  const poses = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => GROUND, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p) { if (p) poses.push(p); } }), services: () => null, reduced: () => false,
    veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null, craft: () => 'sailplane' });
  assert.ok(G.swap().ok); assert.equal(G.craft.polar.id, 'sailplane');
  for (let i = 0; i < 240; i++) frame(G, {});
  const DEG = Math.PI / 180, c = G.craft, gamma = Math.asin(c.v.y / Math.hypot(c.v.x, c.v.y, c.v.z));
  assert.ok(Math.abs(poses.at(-1).pitch - gamma) < 1.5 * DEG, `at trim the fuselage along the path (${((poses.at(-1).pitch - gamma) / DEG).toFixed(2)}°)`);
  G.hold(['KeyW']); for (let i = 0; i < 300; i++) frame(G, {});
  const c2 = G.craft, g2 = Math.asin(c2.v.y / Math.hypot(c2.v.x, c2.v.y, c2.v.z));
  assert.ok(poses.at(-1).pitch - g2 < -3 * DEG, `fast, the nose below the path (${((poses.at(-1).pitch - g2) / DEG).toFixed(2)}°)`);
  // from the seat the eye rides the airframe as drawn: its look down over the panel the fuselage's, not the path's (within the hold)
  G.setView('eye'); let o; for (let i = 0; i < 120; i++) o = frame(G, {});
  const look = Math.atan2(o.target[1] - o.pos[1], Math.hypot(o.target[0] - o.pos[0], o.target[2] - o.pos[2]));
  assert.ok(Math.abs(look - (poses.at(-1).pitch + GCAM_SAIL.eye.pitchDeg * DEG)) <= (GCAM_SAIL.eye.holdDeg + 0.5) * DEG,
    `the seat's look ${(look / DEG).toFixed(1)}° on the airframe's ${(poses.at(-1).pitch / DEG).toFixed(1)}°`);
  G.setView('chase');
  // a landing on the flat: held off on its wheel, run out, at rest the right wingtip down
  G.hold([]); for (let i = 0; i < 60 * 40; i++) frame(G, {});   // back to its trim speed
  G.place({ x: 0, y: GROUND + POLARS.sailplane.footM + 3, z: 0, heading: 0 });
  for (let i = 0; i < 60 * 30 && G.stats().state !== 'ended'; i++) { G.hold(G.craft.contact.hFeet < 2.5 ? ['KeyS'] : []); frame(G, {}); }
  for (let i = 0; i < 150; i++) frame(G, {});
  assert.equal(G.stats().state, 'ended');
  assert.equal(G.stats().end.grade, 'clean', 'held off onto its wheel at its landing speed: a clean landing, no balloon');
  const rest = poses.at(-1).bank - G.craft.bank;
  assert.ok(Math.abs(rest / DEG - 8) < 0.1, `at rest on its right wingtip (${(rest / DEG).toFixed(2)}°)`);
});

test('a dive into the meadow crashes: the wind cuts, the show runs (the stop, the replay, the rest); Try again puts it back aloft on the line 5 s before, within 0.6 s, its hands live', () => {
  const { G, spy } = make();
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  // 11 m over the meadow, W held: the nose down into the ground
  G.place({ x: 0, y: GROUND + POLARS.hang.footM + 11, z: 0, heading: 0 });
  G.hold(['KeyW']);
  for (let i = 0; i < 60 * 20 && G.stats().state !== 'crash'; i++) frame(G, {});
  const s = G.stats();
  assert.equal(s.state, 'crash'); assert.equal(s.end.cause, 'ground'); assert.equal(s.sound.cut, 1, 'the wind cut');
  assert.equal(s.crash.phase, 'live'); assert.equal(s.crash.word, 'Hard landing');
  const phases = new Set();
  for (let i = 0; i < 60 * 12; i++) { frame(G, {}); phases.add(G.stats().crash.phase); }
  assert.deepEqual([...phases], ['live', 'replay', 'rest']);
  // Try again: the snapshot 5 s before the end, lifted to 30 m over the meadow, aloft under the quick veil
  const before = G.stats().kept, t0 = G.stats().tReal;
  assert.ok(G.retry());
  let aloftAt = null;
  for (let i = 0; i < 60 && aloftAt == null; i++) { frame(G, {}); if (G.stats().state === 'aloft') aloftAt = G.stats().tReal; }
  assert.ok(aloftAt != null && aloftAt - t0 <= 0.6, `aloft after ${(aloftAt - t0).toFixed(2)} s`);
  assert.ok(spy.veil.some(([op, sec]) => op === 1 && sec === 0.2), 'dark in 0.2 s');
  const c = G.craft;
  assert.ok(c.p.y - POLARS.hang.footM - GROUND >= 30 - 1e-6, `${(c.p.y - POLARS.hang.footM - GROUND).toFixed(1)} m up`);
  assert.equal(G.stats().sound.cut, 0); assert.equal(G.stats().crash.phase, 'off'); assert.equal(G.stats().retries, 1);
  assert.equal(G.stats().upright, c.p.y - POLARS.hang.footM - GROUND < 40 ? 1 : 0, 'the pilot as the line had them (prone over 40 m)');
  assert.ok(G.stats().kept < before, 'the failed seconds dropped from the ring');
  G.hold(['KeyD']); const b0 = c.bank;
  for (let i = 0; i < 60; i++) frame(G, {});
  assert.ok(c.bank > b0 + 0.05, `the hands live at once: bank ${b0} → ${c.bank}, state ${G.stats().state}, hands ${JSON.stringify(G.hands)}`);
});

test('a crash seen from the pilot\'s eye dips to dark and holds that view until it is, then shows the stop from behind', () => {
  const { G, spy } = make();
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  G.setView('eye'); for (let i = 0; i < 40; i++) frame(G, {});
  assert.equal(G.stats().view, 'eye');
  G.place({ x: 0, y: GROUND + POLARS.hang.footM + 11, z: 0, heading: 0 }); G.hold(['KeyW']);
  let last = null;
  for (let i = 0; i < 60 * 20 && G.stats().state !== 'crash'; i++) last = frame(G, {});
  const seen = [...last.pos], n = spy.veil.length;
  const held = frame(G, {});
  assert.ok(spy.veil.slice(n - 1).some(([op, s]) => op === 1 && s === 0.15), `the dip (${JSON.stringify(spy.veil.slice(-3))})`);
  assert.deepEqual([...held.pos], seen, 'the eye held while it darkens');
  for (let i = 0; i < 30; i++) last = frame(G, {});
  const c = G.craft;
  assert.ok(Math.hypot(last.pos[0] - c.p.x, last.pos[2] - c.p.z) > 5, 'then from behind, off the wing');
});

// a dive into the meadow at (x, 0): W held from 9 m up, flown to the crash
function diveCrash(G, x = 0) {
  G.place({ x, y: GROUND + POLARS.hang.footM + 9, z: 0, heading: 0 }); G.hold(['KeyW']);
  for (let i = 0; i < 60 * 20 && G.stats().state !== 'crash'; i++) frame(G, {});
  G.hold([]);
  return G.stats();
}

test('a second crash 8 s after a retry, its whole replay watched before R: 10 s back and 50 m up, not the same doomed line', () => {
  const { G } = make();
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  assert.equal(diveCrash(G).state, 'crash');
  for (let i = 0; i < 60 * 12; i++) frame(G, {});
  assert.ok(G.retry());
  for (let i = 0; i < 30; i++) frame(G, {});
  const tRetry = G.stats().tReal;
  const s = diveCrash(G, 500), since = s.tReal - tRetry;
  assert.equal(s.state, 'crash'); assert.ok(since < 10, `the second crash ${since.toFixed(1)} s after the retry`);
  for (let i = 0; i < 60 * 12; i++) frame(G, {});   // the stop, the replay, the rest, the card: well past 10 s since the retry
  assert.ok(G.stats().tReal - tRetry > 10, 'R pressed over 10 s after the retry');
  assert.ok(G.retry());
  for (let i = 0; i < 30; i++) frame(G, {});
  const agl = G.craft.p.y - POLARS.hang.footM - GROUND;
  assert.ok(agl >= 50 - 1e-6, `lifted to ${agl.toFixed(1)} m`);
});

test('the pad: A does nothing for 0.4 s after the contact, then tries again; B skips the replay', () => {
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const press = (G, i) => { pad.buttons[i].pressed = true; frame(G, {}); pad.buttons[i].pressed = false; frame(G, {}); };
  const { G } = make({ pad });
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  assert.equal(diveCrash(G).state, 'crash');
  press(G, 0);   // 2 frames after the contact
  for (let i = 0; i < 30; i++) frame(G, {});
  assert.equal(G.stats().state, 'crash', 'A in the first 0.4 s: still the crash'); assert.equal(G.stats().retries, 0);
  for (let i = 0; i < 60 && G.stats().crash.phase !== 'replay'; i++) frame(G, {});
  assert.equal(G.stats().crash.phase, 'replay');
  press(G, 1);
  assert.equal(G.stats().crash.phase, 'rest', 'B skipped the replay');
  press(G, 0);
  for (let i = 0; i < 40; i++) frame(G, {});
  assert.equal(G.stats().state, 'aloft', 'then A tries again'); assert.equal(G.stats().retries, 1);
});

test('a roof is a town\'s: the settle guard fades the wing before it, over a meadow\'s cover', () => {
  const roofAt = (x, z) => (Math.abs(x) < 40 && z < -10 && z > -80 ? GROUND + 9 : -Infinity);
  const { G } = make({ roofAt });
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  G.place({ x: 0, y: GROUND + POLARS.hang.footM + 3, z: 0, heading: 0, climb: -2 });   // heading north (−z), sinking onto the roofs
  const states = new Set();
  for (let i = 0; i < 60 * 6 && G.stats().state === 'aloft'; i++) { frame(G, {}); states.add(G.stats().state); }
  assert.equal(G.stats().end?.kind, 'town', `${JSON.stringify(G.stats().end)}`); assert.equal(G.stats().end.grade, 'settle');
});

test('a crash on the first tick after a cut shows the craft where it is now, not where it was drawn before the cut', () => {
  const { G } = make();
  assert.ok(G.swap().ok);
  G.hold(['KeyW']); for (let i = 0; i < 180; i++) frame(G, {});   // fast, high over the meadow
  G.hold([]);
  G.place({ x: 800, y: GROUND + POLARS.hang.footM + 0.05, z: 300, heading: 0, climb: -12 });
  for (let i = 0; i < 3 && G.stats().state !== 'crash'; i++) frame(G, {});
  const s = G.stats();
  assert.equal(s.state, 'crash', JSON.stringify(s.end));
  assert.ok(Math.hypot(s.crash.rest.x - 800, s.crash.rest.z - 300) < 10 && Math.abs(s.crash.rest.y - GROUND) < 3, `the rest at ${JSON.stringify(s.crash.rest)}`);
});

test('the variometer reads total energy: a pull-up from a dive in still air never reads as lift, for every craft', () => {
  for (const craft of ['hang', 'para', 'sailplane']) {
    const { G } = make({ craft, veil: false });
    G.swap();
    G.place({ x: 40000, y: 2500, z: 40000, heading: 0 });   // far from every thermal and high over the meadow: still air
    for (let i = 0; i < 240; i++) G.step(DT);   // settled at trim
    let raw = -Infinity, read = -Infinity, lit = false;
    const watch = () => {
      G.step(DT);
      const s = G.stats(), v = G.chart().varioMs;
      assert.equal(s.air.terms.thermal, 0, `${craft}: still air`);
      raw = Math.max(raw, s.craft.climb); read = Math.max(read, v); lit ||= airReading(AIRCRAFT[craft], { climbMs: v }).lift;
    };
    G.hold(['KeyW']); for (let i = 0; i < 300; i++) watch();   // a dive to speed
    G.hold(['KeyS']); for (let i = 0; i < 180; i++) watch();   // the pull: the speed traded for height
    G.hold([]); for (let i = 0; i < 120; i++) watch();
    assert.ok(raw > (craft === 'para' ? 2.5 : 5), `${craft}: the zoom climbs ${raw.toFixed(2)} m/s`);   // the paraglider dives only to its bar's speed
    assert.ok(read <= DIAL.liftMs, `${craft}: the vario's highest ${read.toFixed(2)} m/s, no false lift`);
    assert.equal(lit, false, `${craft}: the dial never lights for lift`);
  }
});

test('the variometer in a thermal reads the lift: the climb the circle makes, without the speed\'s swing a raw climb lagged as long shows', () => {
  // the pad's left stick held right: a steady bank, half the hang glider's 50° (let go, the wing levels)
  const pad = { connected: true, mapping: 'standard', axes: [0.757, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const { G } = make({ veil: false, pad });
  G.swap();
  const y = G.craft.p.y + 60, col = G.column(y), V = Math.hypot(G.craft.v.x, G.craft.v.y, G.craft.v.z), bank = 25 * Math.PI / 180;
  G.place({ x: col.x - (V * V) / (9.81 * Math.tan(bank)), y, z: col.z, heading: 0, bank });   // a right-hand circle round the launch column
  let lag = 0;   // the raw climb through the vario's own 1 s lag
  const step = () => { G.step(DT); lag += (G.stats().craft.climb - lag) * (1 - Math.exp(-DT)); };
  for (let i = 0; i < 240; i++) step();
  const raw = [], lagged = [], read = [];
  for (let i = 0; i < 600; i++) { step(); raw.push(G.stats().craft.climb); lagged.push(lag); read.push(G.chart().varioMs); }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, spread = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(G.stats().air.terms.thermal > 2, 'in the core');
  assert.ok(Math.min(...read) > 1.5, `the vario reads lift throughout (lowest ${Math.min(...read).toFixed(2)} m/s)`);
  assert.ok(Math.abs(mean(read) - mean(raw)) <= 0.3, `the vario's mean ${mean(read).toFixed(2)} vs the climb's ${mean(raw).toFixed(2)} m/s`);
  assert.ok(spread(read) < Math.max(0.15, 0.7 * spread(lagged)), `the vario swings ${spread(read).toFixed(2)} m/s, the raw climb lagged 1 s ${spread(lagged).toFixed(2)}`);
});

test('the sailplane\'s wheels: up in flight over 30 m (in 1.5 s), down for the last 15 m of a landing over land and on the ground, up over water at any height', () => {
  const poses = [];
  const ctx = (h) => {
    const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
    return createGliderPlayer({ B, height: h, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
      hour: () => 15, glideHour() {}, sunAt: (t) => sun.sunAt(t), towns: [], seed: 1, render: () => ({ update(p) { if (p) poses.push(p); } }), services: () => null, reduced: () => false,
      veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null, craft: () => 'sailplane' });
  };
  const G = ctx(() => GROUND), foot = POLARS.sailplane.footM;
  assert.ok(G.swap().ok);
  G.place({ x: 0, y: GROUND + foot + 120, z: 0, heading: 0 });
  for (let i = 0; i < 60; i++) frame(G, {});
  assert.ok(G.stats().gear < 0.5 && G.stats().gear > 0, `retracting over 1.5 s: ${G.stats().gear} after 1 s`);
  for (let i = 0; i < 60; i++) frame(G, {});
  assert.equal(G.stats().gear, 0, 'up in flight'); assert.equal(poses.at(-1).gear, 0, 'the drawing told');
  // the approach: down under 15 m over the meadow, and on through the landing to the rest
  G.place({ x: 0, y: GROUND + foot + 14, z: 0, heading: 0 });
  for (let i = 0; i < 100; i++) frame(G, {});
  assert.equal(G.stats().gear, 1, 'down for the landing\'s last metres');
  for (let i = 0; i < 60 * 30 && G.stats().state !== 'ended'; i++) { G.hold(G.craft.contact.hFeet < 2.5 ? ['KeyS'] : []); frame(G, {}); }
  assert.equal(G.stats().state, 'ended'); assert.equal(G.stats().gear, 1, 'on its wheel on the ground');
  // over the lake a pass at 10 m keeps them up
  const W = ctx(() => -20);
  assert.ok(W.swap().ok);
  W.place({ x: 0, y: foot + 10, z: 0, heading: 0 });
  for (let i = 0; i < 120; i++) frame(W, {});
  assert.equal(W.stats().gear, 0, 'up over water');
});

test('the crash shows its own particles only: the thermals\' pollen, drawn aloft, is gone from the frame while the crash runs', () => {
  const seen = { aloft: new Set(), crash: new Set() }; let G = null;
  const { G: g } = make({ render: () => ({ update(p, motes, n) { if (!G) return; const k = G.stats().state === 'crash' ? 'crash' : G.stats().state === 'aloft' ? 'aloft' : null;
    if (k) for (let i = 0; i < n; i++) seen[k].add(Math.floor(motes[i * 4 + 3] / 2)); } }) });
  G = g;
  assert.ok(G.swap().ok);
  for (let i = 0; i < 30; i++) frame(G, {});
  // the dive into the meadow (the day's thermals' pollen drawn on the way)
  G.place({ x: 0, y: GROUND + POLARS.hang.footM + 11, z: 0, heading: 0 });
  G.hold(['KeyW']);
  for (let i = 0; i < 60 * 20 && G.stats().state !== 'crash'; i++) frame(G, {});
  for (let i = 0; i < 60 * 3; i++) frame(G, {});
  assert.equal(G.stats().state, 'crash');
  assert.ok(seen.aloft.has(0), 'the pollen drawn aloft');
  assert.ok(![...seen.crash].includes(0), `kinds drawn in the crash: ${[...seen.crash]}`);
  assert.ok(seen.crash.size > 0, 'the crash\'s own dust');
});

test('a film take\'s camera (?filmcam=1): the pose given is the frame\'s eye until null hands the view back; a page without the flag keeps its view', () => {
  const pose = { pos: [40, GROUND + 2, -30], target: [0, GROUND + 5, 0], fov: 18 };
  const fly = (film) => { const { G } = make({ film }); G.swap(); for (let i = 0; i < 90; i++) frame(G, {}); return G; };
  const G = fly(true), view = frame(G, {});
  assert.notDeepEqual(view.pos, pose.pos);
  const at = G.film(pose), c = G.craft;
  assert.ok(Math.hypot(at.x - c.p.x, at.y - c.p.y, at.z - c.p.z) < 1 && Math.hypot(at.vx, at.vy, at.vz) > 5, `where the wing is drawn and how it moves (${JSON.stringify(at)})`);
  const out = frame(G, {});
  assert.deepEqual([out.pos, out.target, out.fov, out.up], [pose.pos, pose.target, 18, [0, 1, 0]]);
  assert.deepEqual(G.stats().eye.pos, pose.pos, 'the frame\'s eye (the motes, the wing\'s detail) is the film\'s');
  G.film(null);
  assert.notDeepEqual(frame(G, {}).pos, pose.pos, 'the view back');
  const P = fly(false);
  P.film(pose);
  assert.notDeepEqual(frame(P, {}).pos, pose.pos, 'no flag: the view stays');
});

test('a film take hides a course\'s world marks and shows them again while the course flies on; a page without the flag keeps them', () => {
  const fly = (film) => {
    const set = [], { G } = make({ film, gates: () => ({ setCourse: (c) => set.push(c?.id ?? null), setNext() {}, setStarts() {}, stats: null }) });
    G.swap(); for (let i = 0; i < 90; i++) frame(G, {});
    G.startCourse('narrows'); for (let i = 0; i < 90 && !set.length; i++) frame(G, {});   // under the veil, then its countdown
    return { G, set };
  };
  const { G, set } = fly(true);
  assert.equal(set.at(-1), 'narrows', 'the course\'s marks drawn');
  G.marks(false);
  assert.equal(set.at(-1), null, 'hidden');
  frame(G, {});
  assert.deepEqual([G.stats().course?.id, G.stats().course?.state], ['narrows', 'countdown'], 'the course flies on');
  G.marks(true);
  assert.equal(set.at(-1), 'narrows', 'shown again');
  const P = fly(false), n = P.set.length;
  P.G.marks(false);
  assert.equal(P.set.length, n, 'no flag: the marks stay');
});

test('free flight flown through a course\'s start ring begins that course where the craft is: no cut, the countdown from the ring\'s gate, the rings gone until it is over; a film take with the marks off begins none', () => {
  const ring = startRingOf(courseOf('narrows')), h = (ring.heading * Math.PI) / 180;
  const fly = (film, marks) => {
    const calls = [], dropped = [], hint = { note() {}, away() {}, drop: (k) => dropped.push(k) }, { G, spy } = make({ film, services: () => ({ get: (k) => (k === 'hint' ? hint : null) }), gates: () => ({ setCourse: (c, next) => calls.push(['course', c?.id ?? null, next]), setNext() {}, setStarts: (r) => { if (calls.at(-1)?.[0] !== 'starts' || calls.at(-1)[1] !== r.length) calls.push(['starts', r.length]); }, stats: null }) });
    G.swap(); for (let i = 0; i < 90; i++) frame(G, {});
    if (!marks) G.marks(false);
    G.place({ x: ring.at[0] - Math.sin(h) * 12, y: ring.at[1], z: ring.at[2] + Math.cos(h) * 12, heading: h });
    const veils = spy.veil.length;
    for (let i = 0; i < 90 && !G.stats().course; i++) frame(G, {});
    return { G, calls, dropped, cut: spy.veil.length - veils };
  };
  const { G, calls, dropped, cut } = fly(false, true), s = G.stats();
  assert.deepEqual(dropped.sort(), Object.values(TIPS).map((t) => t.kind).sort(), 'every flight tip up or waiting goes: the HUD has the top centre');
  assert.deepEqual([s.course?.id, s.course?.state, s.course?.next, s.course?.joined], ['narrows', 'countdown', ring.join, true]);
  assert.equal(cut, 0, 'no veil: flown on from where the craft is');
  assert.ok(Math.hypot(s.craft.x - ring.at[0], s.craft.z - ring.at[2]) < 40, 'the craft where it flew through');
  assert.deepEqual(s.starts, [], 'no start rings during a course');
  assert.ok(calls.some((c) => c[0] === 'starts' && c[1] === 4), 'free flight: the four courses\' rings (no level named: all)');
  assert.deepEqual(calls.filter((c) => c[0] === 'course').at(-1), ['course', 'narrows', ring.join], 'the gates from the one it joins at');
  assert.deepEqual(calls.at(-1), ['starts', 0]);
  const off = fly(true, false);
  assert.equal(off.G.stats().course, null, 'the marks off: through the ring\'s place, no course');
  assert.deepEqual(off.G.stats().starts, []);
});

test('a ring course left by a fresh launch or for the boat: the clock goes back to the hour it was joined at, at once and once (the launch search reads that hour\'s wind for its ramp)', () => {
  const ring = startRingOf(courseOf('narrows')), h = (ring.heading * Math.PI) / 180;
  const joined = () => {
    const hours = [], { G } = make({ glideHour: (to, s) => hours.push([to, s]) });
    G.swap(); for (let i = 0; i < 90; i++) frame(G, {});
    G.place({ x: ring.at[0] - Math.sin(h) * 12, y: ring.at[1], z: ring.at[2] + Math.cos(h) * 12, heading: h });
    for (let i = 0; i < 90 && !G.stats().course; i++) frame(G, {});
    assert.equal(G.stats().course?.id, 'narrows');
    assert.deepEqual(hours, [[courseOf('narrows').air.hour, PLAY.course.easeS]], 'joined: the clock eases to the course\'s hour');
    return { G, hours };
  };
  const a = joined();
  a.G.again();
  assert.deepEqual(a.hours.at(-1), [15, 0], 'a fresh launch: the hour it was joined at, before the search under the veil');
  for (let i = 0; i < 90; i++) frame(a.G, {});
  assert.equal(a.G.stats().course, null);
  a.G.again();
  assert.equal(a.hours.length, 2, 'the next launch of that free flight turns no clock');
  const b = joined();
  b.G.back();
  assert.deepEqual([b.hours.length, b.hours.at(-1)], [2, [15, 0]], 'back to the boat: the day where it was');
});

test('Pine skim scores and finishes on keyboard from the countdown or half a second after Go', () => {
  // The scripted pilot has analog pitch and sees the terrain ahead. A player can use the score itself
  // as the cue to let go of W, allowing half a second to notice the first points.
  for (const delay of [0, 3.5]) {
    const { G } = make({ height: heightAt, course: () => 'pine-skim', veil: false });
    assert.ok(G.swap().ok);
    let release = Infinity;
    for (let i = 0; i < 60 * 75; i++) {
      G.hold(i * DT >= delay && i < release ? ['KeyW'] : []);
      G.step(DT);
      const view = G.stats().course;
      if (view.score > 0 && release === Infinity) release = i + 30;
      if (view.state === 'end') break;
    }
    const { ended, result, medal } = G.stats().course;
    assert.equal(ended, 'finish', 'both banners after ' + delay + ' s');
    assert.ok(result > 0 && medal, 'earned a medal after ' + delay + ' s');
  }
});

function clubFlight(craft, course, enabled = true) {
  const traffic = {
    enabled, peers: [],
    clear() { this.peers = []; },
    wings(id, mesh, peers) { assert.equal(id, craft); this.peers = peers; },
  };
  const render = () => ({ meshFor: () => ({}), update() {} });
  const { G } = make({ craft, course: () => course, traffic, render, veil: false });
  assert.ok(G.swap().ok);
  return { G, traffic };
}

test('club wings fly every compatible course without changing the player, clock or score', () => {
  for (const course of COURSES) for (const craft of course.crafts) {
    const { G, traffic } = clubFlight(craft, course.id), control = clubFlight(craft, course.id, false).G;
    for (let i = 0; i < 360; i++) { frame(G, {}); frame(control, {}); }
    const s = G.stats(), ref = control.stats();
    assert.equal(s.course.id, course.id);
    assert.deepEqual(s.craft, ref.craft);
    assert.deepEqual(s.course, ref.course);
    assert.equal(traffic.peers.length, 2);
    const [lead, other] = traffic.peers;
    assert.notEqual(lead.air, other.air);
    assert.ok(lead.on && lead.c.t > 5);
    const range = Math.hypot(lead.pose.x - s.craft.x, lead.pose.y - s.craft.y, lead.pose.z - s.craft.z);
    assert.ok(range >= 20 && range <= 50, craft + ' ' + course.id + ' range ' + range);
    G.retry();
    for (let i = 0; i < 90; i++) frame(G, {});
    assert.notEqual(traffic.peers[0], lead);
    assert.equal(traffic.peers.length, 2);
    G.back({ cut: true });
    assert.equal(traffic.peers.length, 0);
  }
});

test('a start ring keeps the same pilots airborne across the wind transition', () => {
  const { G, traffic } = clubFlight('hang', '');
  for (let i = 0; i < 90; i++) frame(G, {});
  const [lead] = traffic.peers, oldAir = lead.air;
  const ring = startRingOf(courseOf('narrows')), h = ring.heading * Math.PI / 180;
  G.place({ x: ring.at[0] - Math.sin(h) * 12, y: ring.at[1], z: ring.at[2] + Math.cos(h) * 12, heading: h });
  for (let i = 0; i < 300; i++) frame(G, {});
  assert.equal(G.stats().course?.joined, true);
  assert.equal(traffic.peers[0], lead);
  assert.ok(lead.on && lead.c.t > 5);
  assert.notEqual(lead.air, oldAir);
});
