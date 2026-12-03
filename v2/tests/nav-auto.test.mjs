// NAV turns itself on for a new point (the double-tap mark, a chart target, a plan route point) so she heads there at once; a hand on
// the helm (the wheel, the steering keys, the phone's ring) turns it off and its ring goes dark; trim never does (the pilot steers,
// the crew trims). Sail only: not a race, not Cruise (its own autopilot), not as Tessie. As she starts to beat up to each new point
// the skipper's line says so once ("Tacking up to point 1."). The pilot's rules with a stand-in navigator (the real one beats in
// auto-beat.test.mjs) and the mark's line (ui/sailMark.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPilot, navForPoint, beatLine, hudState } from '../ui/autopilot.js';
import { createSailMark, markLine } from '../ui/sailMark.js';

// a boat as the pilot reads it: the hands (steer, helm), the trim fields beside them, the held course
function fakeBoat() {
  const B = { holdHeading: null, assists: { pilot: false }, handInput: { steer: 0, helm: null }, trim: { main: 0, jib: 0 },
    holdCourse(h = 0.5) { B.holdHeading = h; return h; }, setPilot(v) { B.assists.pilot = v; if (!v) B.holdHeading = null; } };
  return B;
}
// a navigator stand-in: engage takes any target; beating (close-hauled toward it) is set by the test
function fakeNav() {
  const A = { on: false, dest: null, beating: false, turning: null, engaged: [],
    engage(tg) { A.on = true; A.dest = { at: [tg.x, tg.z], name: tg.name ?? null }; A.engaged.push(tg.key); return { ok: true }; },
    release() { A.on = false; A.dest = null; }, distance: () => 500 };
  return A;
}
async function pilotWith({ target, label } = {}) {
  const B = fakeBoat(), A = fakeNav(), notes = [];
  const P = createPilot({ B, target, nav: () => A, note: (t) => notes.push(t), label });
  await P.load();
  return { B, A, P, notes };
}

test('a point added in Sail turns NAV on (the ring lit) and she sails there at once', async () => {
  let tg = null;
  const { A, P } = await pilotWith({ target: () => tg });
  P.update();
  assert.equal(P.mode, 'off'); assert.equal(hudState({ mode: P.mode }).auto, false, 'no point yet: NAV off, ring dark');
  tg = { x: 300, z: -800, key: 'sail|300|-800' };
  assert.equal(navForPoint({ pilot: P }), true, 'the point added: NAV on');
  assert.equal(P.mode, 'to'); assert.ok(A.on, 'the navigator sails her there');
  assert.equal(hudState({ mode: P.mode }).auto, true, 'the pilot pad\'s ring lit');
  // NAV already on: a second point is taken up by the pilot itself (no second press)
  tg = { x: 600, z: -900, key: 'sail|600|-900' };
  assert.equal(navForPoint({ pilot: P }), true);
  P.update();
  assert.deepEqual(A.engaged, ['sail|300|-800', 'sail|600|-900'], 're-targeted live, NAV not toggled off');
});

test('the point added before its target shows (the chart\'s frame not yet read): NAV holds, then takes the point up', async () => {
  let tg = null;
  const { P } = await pilotWith({ target: () => tg });
  assert.equal(navForPoint({ pilot: P }), true);
  assert.equal(P.mode, 'hold', 'on, holding for a frame');
  tg = { x: 1, z: 2, key: 'route|1|2' };
  P.update();
  assert.equal(P.mode, 'to');
});

test('Regatta, Cruise and Tessie: a point never turns NAV on', async () => {
  const tg = { x: 300, z: -800, key: 'k' };
  const { P } = await pilotWith({ target: () => tg });
  assert.equal(navForPoint({ pilot: P, race: true }), false, 'a race is the player\'s to sail'); assert.equal(P.mode, 'off');
  assert.equal(navForPoint({ pilot: P, sailing: false }), false, 'Cruise has its own autopilot'); assert.equal(P.mode, 'off');
  assert.equal(navForPoint({ pilot: P, played: true }), false, 'as Tessie: no boat to steer'); assert.equal(P.mode, 'off');
  assert.equal(navForPoint({ pilot: null }), false, 'no pilot yet');
});

test('a hand on the helm turns NAV off (ring dark); trim does not', async () => {
  const tg = { x: 300, z: -800, key: 'k' };
  const { B, A, P } = await pilotWith({ target: () => tg });
  navForPoint({ pilot: P });
  B.trim.main = 0.4; B.trim.jib = -0.3; B.handInput.steer = 0;   // the crew trims: the hands' steer stays clear
  for (let i = 0; i < 30; i++) P.update();
  assert.equal(P.mode, 'to', 'trim: NAV stays on'); assert.equal(hudState({ mode: P.mode }).auto, true);
  B.handInput.steer = 1; P.update();   // a steering key
  assert.equal(P.mode, 'off', 'steer: NAV off'); assert.equal(A.on, false, 'the navigator lets go');
  assert.equal(hudState({ mode: P.mode }).auto, false, 'the ring dark');
  B.handInput.steer = 0;
  for (let i = 0; i < 30; i++) P.update();
  assert.equal(P.mode, 'off', 'the same point does not turn it back on by itself');
  navForPoint({ pilot: P }); B.handInput.helm = 0.2; P.update();   // the wheel (or the phone's ring) in the hand
  assert.equal(P.mode, 'off', 'the wheel: NAV off');
});

test('NAV starting to beat up to a new point says so on the skipper\'s line, once a point, every point', async () => {
  let tg = { x: 300, z: -800, key: 'route|300|-800' };
  const names = { 'route|300|-800': 'point 1', 'route|600|-900': 'point 2' };
  const { A, P, notes } = await pilotWith({ target: () => tg, label: (t) => names[t.key] ?? null });
  navForPoint({ pilot: P }); P.update();
  assert.deepEqual(notes, [], 'a reach: no line');
  A.beating = true;
  for (let i = 0; i < 60; i++) P.update();
  assert.deepEqual(notes, ['Tacking up to point 1.'], 'the beat begins: said once');
  A.turning = 'tack'; P.update(); A.turning = null; P.update();
  assert.equal(notes.length, 1, 'a tack on the same beat: no repeat');
  tg = { x: 600, z: -900, key: 'route|600|-900' };   // the next leg
  for (let i = 0; i < 10; i++) P.update();
  assert.deepEqual(notes, ['Tacking up to point 1.', 'Tacking up to point 2.'], 'a new point: said again');
  assert.equal(beatLine(null), 'Tacking up to the mark.'); assert.equal(beatLine('Emerald Bay'), 'Tacking up to Emerald Bay.');
});

test('the double-tap mark: the page turns NAV on and the line says she is sailing there; where it cannot, the old nudge', () => {
  const lines = [];
  let canNav = true;
  const M = createSailMark({ waterAt: () => ({ x: 0, z: -400 }), depthAt: () => 30, boat: () => ({ x: 0, z: 0 }), say: (t) => lines.push(t),
    nav: () => ({ on: false, touch: false }), onSet: () => canNav });
  assert.equal(M.at(10, 10), 'set');
  assert.equal(lines.at(-1), 'Mark set. NAV is sailing there.');
  canNav = false;
  assert.equal(M.place({ x: 300, z: -600 }), 'moved');
  assert.equal(lines.at(-1), 'Mark moved. Click NAV to sail there.');
});

// the marina's pilot (v2/sim/sailOut.js) as the pilot reads it: running while it motors her out; a hand on the helm stops it
function fakeHarbour() {
  const H = { on: true, get running() { return H.on; }, stop() { H.on = false; return true; }, canResume: false, resume: () => false };
  return H;
}

test('a point added while the marina\'s pilot motors her out: NAV takes it up once she is clear, and the line says so', async () => {
  let tg = null;
  const B = fakeBoat(), A = fakeNav(), H = fakeHarbour();
  const P = createPilot({ B, target: () => tg, nav: () => A, harbour: () => H });
  await P.load();
  P.update(); assert.equal(P.mode, 'harbour');
  tg = { x: 300, z: -800, key: 'sail|300|-800' };
  assert.equal(navForPoint({ pilot: P }), true, 'NAV lit (the marina\'s pilot has her)');
  assert.equal(P.mode, 'harbour'); assert.equal(P.later, true, 'the point waits');
  assert.equal(A.on, false, 'not yet: the marina\'s pilot steers');
  assert.equal(markLine(false, { on: true, later: P.later }), 'Mark set. NAV takes her there once she is clear of the marina.');
  for (let i = 0; i < 5; i++) P.update();
  assert.equal(P.mode, 'harbour');
  H.on = false; P.update();   // clear of the marina: the pilot lets her go
  assert.ok(P.mode === 'to' || P.mode === 'hold', `NAV stays on (${P.mode})`);
  assert.equal(P.mode, 'to', 'she heads for the point'); assert.deepEqual(A.engaged, ['sail|300|-800']);
  assert.equal(P.later, false);
  for (let i = 0; i < 5; i++) P.update();
  assert.equal(P.mode, 'to');
});

test('a hand on the helm while the marina\'s pilot has her drops the waiting point', async () => {
  const tg = { x: 300, z: -800, key: 'sail|300|-800' };
  const B = fakeBoat(), A = fakeNav(), H = fakeHarbour();
  const P = createPilot({ B, target: () => tg, nav: () => A, harbour: () => H });
  await P.load();
  P.update(); navForPoint({ pilot: P }); assert.equal(P.later, true);
  B.handInput.steer = 1; P.update();   // the hand on the helm, the marina's pilot not yet let go
  assert.equal(P.later, false, 'the point no longer waits');
  H.on = false; B.handInput.steer = 0; P.update();
  assert.equal(P.mode, 'off', 'the player has her'); assert.equal(A.on, false);
  // the hand stops the marina's pilot in the same frame: the point is dropped too
  const H2 = fakeHarbour(), P2 = createPilot({ B, target: () => tg, nav: () => A, harbour: () => H2 });
  await P2.load(); P2.update(); navForPoint({ pilot: P2 });
  H2.on = false; B.handInput.helm = 0.3; P2.update();
  assert.equal(P2.mode, 'off'); assert.equal(P2.later, false);
});

test('AUTO pressed while the marina\'s pilot has her lets both go: the waiting point too', async () => {
  const tg = { x: 300, z: -800, key: 'k' };
  const B = fakeBoat(), A = fakeNav(), H = fakeHarbour();
  const P = createPilot({ B, target: () => tg, nav: () => A, harbour: () => H });
  await P.load(); P.update(); navForPoint({ pilot: P });
  P.auto(); assert.equal(P.mode, 'off'); assert.equal(P.later, false);
  P.update(); assert.equal(P.mode, 'off'); assert.equal(A.on, false);
});

test('after the assist key returns NAV to hold, a later added point is taken up', async () => {
  const route = [{ x: 300, z: -800, key: 'route|300|-800' }];
  const tack = { offer: true, active: false, press: () => true };
  const B = fakeBoat(), A = fakeNav();
  const P = createPilot({ B, target: () => route[0], nav: () => A, tack });
  await P.load();
  navForPoint({ pilot: P }); assert.equal(P.mode, 'to');
  P.tack(); assert.equal(P.mode, 'hold', 'the assist key: hold');
  for (let i = 0; i < 5; i++) P.update();
  assert.equal(P.mode, 'hold', 'the same target stays declined');
  route.push({ x: 900, z: -1200, key: 'route|900|-1200' });   // a route point added behind the next one (the next point unchanged)
  navForPoint({ pilot: P }); P.update();
  assert.equal(P.mode, 'to', 'the route taken up again');
  assert.deepEqual(A.engaged, ['route|300|-800', 'route|300|-800']);
});
