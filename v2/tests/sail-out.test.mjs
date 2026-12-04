// The marina's way out (v2/sim/sailOut.js) on the real pier file: the harbour pilot casts off after the arrival and motors her out with
// the throttle and the helm only, through the gap; clear of the wall's head she heads up near the wind under engine and the crew hoists
// at once, then she bears away onto a reach, the engine stops and she is the player's; a steer at any point stops it (the engine running in the basin); a throttle touch in the slip casts off with no pilot; AUTO
// hands her back; only the pilot's one line is said while it runs; every form takes it (a phone too), never a capture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createSeamanship, piersOf } from '../sim/seamanship.js';
import { steadyWind } from '../../src/sim/boat.js';
import { createTackle } from '../../src/sim/boat/tackle.js';
import { listBirthplaces, birthPose, BIRTH } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createSailOut, MARINA_ROUTE, SAIL_OUT, pursue, insidePoly } from '../sim/sailOut.js';
import { createPilot } from '../ui/autopilot.js';
import { createFirstSail } from '../../src/ui/firstSailGuide.js';
import { classOf } from '../ui/leanSkipper.js';
import { keeps } from '../../src/ui/phoneQuiet.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { CAM_GUARD, BOAT_MARINA, basinOff, wallRise, WALL_CAM, lineClear, marinaPoints } from '../sim/camTilt.js';
import { crewShown } from '../render/boat/crew.js';
import { AUTO_STOP } from '../../src/stations/sloop/throttleLever.js';

const DEG = Math.PI / 180;
const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour');
const TK = createTackle({ piers: PIERS });
const WALL_HEAD = [12887.4, -579.6];   // the freestanding wall's kinked head (v2/assets/towns/piers.json): the mouth's outer corner
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// her hull's width on screen (px at 1280 x 720): the box loa x beam x 1.2 m projected through the camera pose c
function hullPx(c, s, hv, dims, W = 1280, H = 720) {
  const f = [c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]], fl = Math.hypot(...f); for (let i = 0; i < 3; i++) f[i] /= fl;
  const rl = Math.hypot(f[2], f[0]), r = [-f[2] / rl, 0, f[0] / rl], foc = (H / 2) / Math.tan((c.fov ?? 40) * Math.PI / 360);
  const fx = Math.sin(s.heading), fz = -Math.cos(s.heading), L = dims.HULL.loa / 2, B = dims.HULL.beam / 2;
  let x0 = Infinity, x1 = -Infinity;
  for (const a of [-L, L]) for (const b of [-B, B]) for (const y of [0, 1.2]) {
    const p = [s.x + fx * a - fz * b - c.pos[0], hv + y - c.pos[1], s.z + fz * a + fx * b - c.pos[2]], zc = p[0] * f[0] + p[1] * f[1] + p[2] * f[2];
    if (zc < 0.1) return 0;   // behind the lens
    const xs = (p[0] * r[0] + p[2] * r[2]) / zc * foc; x0 = Math.min(x0, xs); x1 = Math.max(x1, xs);
  }
  return Math.min(W / 2, x1) - Math.max(-W / 2, x0);
}
// does the segment from her middle to the eye (seen from above) cross a breakwater?
const acrossWall = (s, e) => PIERS.some((p) => { if (p.kind !== 'breakwater') return false; const side = (x, z) => (p.b[0] - p.a[0]) * (z - p.a[1]) - (p.b[1] - p.a[1]) * (x - p.a[0]), side2 = (ax, az) => (e[0] - s.x) * (az - s.z) - (e[2] - s.z) * (ax - s.x); return side(s.x, s.z) * side(e[0], e[2]) < 0 && side2(p.a[0], p.a[1]) * side2(p.b[0], p.b[1]) < 0; });

function marina({ windFrom = 200, windMs = 4 } = {}) {
  const pose = birthPose(ROW, { windDeg: windFrom });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(windMs, windFrom)(x, z, t) }, start: pose });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: (id) => said.push(id), timeScale: 1 });
  B.sea = sea; sea.berth(pose.berth);
  const P = createSailOut({ B, sea, windDeg: () => windFrom, depthAt: () => 7, say: (id) => said.push(id) });
  let t = 0, minGap = Infinity;
  const frame = (inp = { steer: 0, pull: 0 }, ready = true) => { P.tick(1 / 60, { ready }); B.step(1 / 60, inp); t += 1 / 60; if (P.running && P.state !== 'astern') minGap = Math.min(minGap, TK.hullGap(B.state)); };
  const until = (fn, maxS) => { for (let i = 0; i < maxS * 60 && !fn(); i++) frame(); return fn(); };
  return { B, sea, P, said, frame, until, get t() { return t; }, get minGap() { return minGap; } };
}

// one whole exit with no input, shared by the assertions below (about 2.5 min of sim)
const RUN = (() => {
  const h = marina();
  const trace = [], cam = [];
  let outAt = null, prev = null, pastHead = null, hoist = null, inBasinWhileUp = 0;
  for (let i = 0; i < 300 * 60 && !(h.P.state === 'done' && h.t - h.P.doneT > 8); i++) {
    h.frame();
    const s = h.B.state;
    // the Boat view's eye each frame (the default close chase): its distance from her middle, inside her hull's box, the crew drawn
    { const c = h.B.camera(1 / 60), hv = h.B.pose?.heave ?? 0, dx = c.pos[0] - s.x, dy = c.pos[1] - hv, dz = c.pos[2] - s.z, fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
      const step = prev ? Math.hypot(c.pos[0] - prev[0], c.pos[1] - prev[1], c.pos[2] - prev[2]) - (s.sog ?? 0) / 60 : 0; prev = c.pos.slice();
      cam.push({ t: h.t, d: Math.hypot(dx, dy, dz), flat: Math.hypot(dx, dz), inHull: Math.abs(dx * fx + dz * fz) < h.B.dims.HULL.loa / 2 + 0.2 && Math.abs(dx * fz - dz * fx) < h.B.dims.HULL.beam / 2 + 0.2 && dy < 3.5, crew: crewShown({ distM: Math.hypot(dx, dy, dz) }), k: h.B.marinaK, off: basinOff(h.sea.basin, s.x, s.z), step,
        px: hullPx(c, s, hv, h.B.dims), los: marinaPoints([s.x, hv, s.z], s.heading).every((q) => lineClear(c.pos, q, PIERS)), across: acrossWall(s, c.pos), eyeIn: basinOff(h.sea.basin, c.pos[0], c.pos[2]) === 0 }); }
    if (outAt == null && h.P.running && Math.hypot(s.x - MARINA_ROUTE.entrance[0], s.z - MARINA_ROUTE.entrance[1]) > 25) outAt = h.t;
    // her stern past the freestanding wall's head (her middle half a hull length north of it, out of the basin)
    if (pastHead == null && h.P.running && s.z < WALL_HEAD[1] - h.B.dims.HULL.loa / 2 && !h.sea.inBasin) pastHead = h.t;
    if (hoist == null && h.P.hoistT != null) hoist = { t: h.t, gap: TK.hullGap(s), far: Math.hypot(s.x - MARINA_ROUTE.entrance[0], s.z - MARINA_ROUTE.entrance[1]), twa: Math.abs(wrap(s.trueWind?.angle ?? 0)) / DEG, engine: h.sea.engine.on, inBasin: insidePoly(MARINA_ROUTE.basin, s.x, s.z) };
    if (h.sea.furlWant < 0.5 && insidePoly(MARINA_ROUTE.basin, s.x, s.z)) inBasinWhileUp++;
    if (i % 30 === 0) trace.push({ t: h.t, state: h.P.state, x: s.x, z: s.z, sog: s.sog, lever: h.sea.engine.lever });
  }
  return { h, trace, cam, outAt, pastHead, hoist, inBasinWhileUp };
})();

test('no input: after the arrival she casts off by herself and the pilot motors her out, through the gap, to open water within 4 minutes; then sails up, engine off, under way on a reach, the player\'s', () => {
  const { h, outAt } = RUN, s = h.B.state;
  assert.equal(h.P.state, 'done', `the pilot finished (${h.P.state})`);
  assert.ok(h.P.startT <= SAIL_OUT.waitS + 0.1, `cast off ${h.P.startT.toFixed(1)} s after she was ready`);
  assert.ok(h.P.doneT < 240, `on open water at ${h.P.doneT.toFixed(0)} s`);
  assert.ok(outAt != null && outAt < 120, `out through the gap at ${outAt?.toFixed(0)} s`);
  const far = Math.hypot(s.x - MARINA_ROUTE.entrance[0], s.z - MARINA_ROUTE.entrance[1]);
  assert.ok(far >= SAIL_OUT.hoistFromM, `${far.toFixed(0)} m from the entrance`);
  assert.equal(h.sea.engine.on, false, 'the engine off');
  assert.ok((s.furl ?? 1) < 0.05 && h.sea.furlWant === 0, `the sails up (furl ${(s.furl ?? 1).toFixed(2)})`);
  assert.ok(s.sog > 1, `under way, ${s.sog.toFixed(2)} m/s on the wind alone`);
  // the normal condition: a reach, the wind on her side (birthplace.js BIRTH.offDeg off the wind, within the pilot's 15 degrees and
  // the hand-back's settling), never held by the tackle
  const off = Math.abs(wrap((s.trueWind?.angle ?? 0))) / DEG;
  assert.ok(Math.abs(off - BIRTH.offDeg) < 25, `${off.toFixed(0)} degrees off the wind`);
  assert.equal(h.sea.tackle.mode, 'free');
  // real motion: never inside a pier on the way out (the tackle's 0.14 m contact spacing may touch: a kiss, never the hull), never faster than the
  // harbour's speed in the basin
  assert.ok(h.minGap > 0, `the hull's nearest gap to a pier on the way out ${h.minGap.toFixed(2)} m`);
  for (const r of RUN.trace) if (r.state !== 'done' && Math.hypot(r.x - 12897, r.z + 530) < 30) assert.ok(r.sog < 1.5, `${r.sog.toFixed(2)} m/s in the basin at ${r.t.toFixed(0)} s`);
  // the skipper's row carried the pilot's one line only while it ran
  assert.deepEqual(h.said, ['pilotOut']);
});

test('the hoist right outside the mouth: clear of the wall\'s head she heads up near the wind under engine and the crew hoists within 10 s, never in the basin or near the wall; the sails up, she bears away, the engine stops, the gennaker follows on the reach', () => {
  const { h, pastHead, hoist, inBasinWhileUp } = RUN;
  assert.ok(pastHead != null && hoist != null, 'past the wall\'s head, then the hoist');
  assert.ok(hoist.t - pastHead <= 10, `the hoist ${(hoist.t - pastHead).toFixed(1)} s after her stern passed the wall's head`);
  assert.ok(hoist.t >= pastHead - 1, 'never before she is past it');
  assert.equal(hoist.inBasin, false, 'outside the basin');
  assert.equal(inBasinWhileUp, 0, 'the sails never asked up inside the basin');
  assert.ok(hoist.gap >= SAIL_OUT.hoistClearM, `her hull ${hoist.gap.toFixed(1)} m off the nearest wall or pier`);
  assert.ok(hoist.far >= SAIL_OUT.hoistFromM && hoist.far < 45, `${hoist.far.toFixed(0)} m from the entrance`);
  assert.ok(hoist.engine, 'under engine while the sails go up');
  assert.ok(hoist.twa <= SAIL_OUT.upDeg + SAIL_OUT.upTolDeg + 1, `the wind ${hoist.twa.toFixed(0)} degrees off her bow: headed up, the main luffing`);
  // the motion is the boat's own: the sails take furlS to rise, then she bears away and the engine stops
  assert.ok(h.P.doneT - h.P.hoistT >= h.B.phys.P.furlS, `the engine stopped ${(h.P.doneT - h.P.hoistT).toFixed(1)} s after the hoist began`);
  assert.ok(h.P.doneT - pastHead < 30, `the player's ${(h.P.doneT - pastHead).toFixed(0)} s after the wall's head`);
});

test('a new player\'s first line waits for the pilot: never shown in the 2 s before the cast-off (the pilot\'s line would cut it at once), shown once she is the player\'s', () => {
  const h = marina();
  const store = { welcomed: true, profile: 'new', introShown: false };
  const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; } };
  const notes = [];
  let showing = false;
  const fs = createFirstSail({ settings, island: { x: 0, z: 0 }, effects: { note: (text) => { notes.push({ text, state: h.P.state }); showing = true; }, noteShown: () => showing, goal() {}, reached() {}, proOffer() {}, cruiseOffer() {} } });
  // the page's frame: the pilot, the boat, the first sail's guide with the page's own hold (v2/ui/sail.js introHold)
  for (let i = 0; i < 300 * 60 && !(h.P.state === 'done' && notes.length); i++) {
    h.frame();
    fs.update(1 / 60, { firstSail: 'goal', ready: true, quiet: true, boat: null, holdIntro: !!h.P.holding, noGoal: true });
  }
  assert.ok(notes.length >= 1, 'the intro was said');
  assert.equal(notes[0].state, 'done', `the intro first said with the pilot ${notes[0].state} (armed: it shows for a moment, then the cast-off's line replaces it)`);
  assert.equal(store.introShown, true);
});

test('pinned in the basin (a fresh south-south-westerly holds her bow on the dock\'s head): the pilot lets go and says so at once, with the way out', () => {
  const h = marina({ windFrom: 200, windMs: 9 });
  assert.ok(h.until(() => !h.P.running && h.P.state !== 'armed', 200), `the pilot let go (${h.P.state})`);
  assert.equal(h.P.why, 'stuck');
  assert.deepEqual(h.said, ['pilotOut', 'pilotStuck'], 'the pinned line after the pilot\'s own');
  assert.equal(h.sea.hush?.('pilotStuck'), false, 'not hushed: the pilot has let go');
  assert.equal(classOf('sea.pilotStuck'), 'must', 'shown at once, over any line');
  assert.equal(keeps('sea.pilotStuck', true), true, 'a phone keeps it too');
});

test('a steer at any point stops the pilot: the player has her as she is, the engine running in the basin', () => {
  for (const at of ['astern', 'turn', 'out', 'hoist']) {
    const h = marina();
    assert.ok(h.until(() => h.P.state === at, 120), `reached ${at}`);
    h.frame({ steer: 1, pull: 0 });   // the player's hand on the helm
    h.frame();
    assert.equal(h.P.state, 'taken', `${at}: the pilot let go`);
    assert.equal(h.P.why, 'hand');
    assert.equal(h.sea.engine.on, true, `${at}: the engine still running`);
    assert.equal(h.sea.hush?.('slow'), false, `${at}: the skipper's lines are the player's again`);
    // and stays off: no more lever or course from it
    const lever = h.sea.engine.lever;
    for (let i = 0; i < 120; i++) h.frame();
    assert.equal(h.sea.engine.lever, lever, `${at}: the lever left where it was`);
  }
  // a sheet or the throttle the same
  const h = marina();
  h.until(() => h.P.state === 'out', 120);
  h.sea.actions.step(1); h.frame();
  assert.equal(h.P.state, 'taken', 'a throttle step');
});

test('a throttle touch in the slip casts off with no pilot; a hand on the helm while tied up keeps her for the player too', () => {
  const h = marina();
  for (let i = 0; i < 30; i++) h.frame(undefined, false);   // the card still up: the pilot waits
  assert.equal(h.P.state, 'armed');
  h.sea.actions.lever(-0.5);   // the player's first throttle touch
  h.frame();
  assert.equal(h.P.state, 'off'); assert.equal(h.sea.tackle.mode, 'free'); assert.equal(h.sea.berthed, false);
  for (let i = 0; i < 300; i++) h.frame();
  assert.equal(h.P.running, false, 'never runs');
  const g = marina();
  for (let i = 0; i < 30; i++) g.frame(undefined, false);
  g.frame({ steer: -1, pull: 0 }, false);
  g.frame(undefined, true);
  assert.equal(g.P.state, 'off', 'a steer while tied up');
  for (let i = 0; i < 300; i++) g.frame();
  assert.equal(g.sea.tackle.mode, 'docked', 'still on her lines: the first throttle touch casts off, as before');
});

test('AUTO: lit while the pilot runs and lets it go; after a take-over on the way out it hands her back and the pilot finishes the exit', () => {
  const h = marina();
  const pilot = createPilot({ B: h.B, harbour: () => h.P });
  h.until(() => h.P.state === 'turn', 120);
  assert.equal(pilot.update(), 'harbour', 'AUTO lit while the pilot has her');
  pilot.auto();
  assert.equal(h.P.state, 'taken'); assert.equal(h.P.why, 'auto');
  assert.equal(pilot.update(), 'off');
  assert.ok(h.P.canResume);
  assert.equal(pilot.auto(), 'harbour', 'AUTO again: back to the pilot');
  assert.ok(h.P.running);
  assert.ok(h.until(() => h.P.state === 'done', 300), `the exit finished (${h.P.state})`);
});

test('pursuit: the look-ahead point along the route, the leg advanced once she is past its end', () => {
  const R = [[0, 0], [0, -10], [10, -10]];
  const a = pursue(R, 0, 0, -2, 3);
  assert.deepEqual(a.p.map((v) => +v.toFixed(6)), [0, -5]); assert.equal(a.k, 0);
  const b = pursue(R, 0, 0.5, -9, 3);
  assert.deepEqual(b.p.map((v) => +v.toFixed(6)), [2, -10]);
  const c = pursue(R, 0, 2, -10.5, 3);
  assert.equal(c.k, 1); assert.deepEqual(c.p.map((v) => +v.toFixed(6)), [5, -10]);
  assert.equal(pursue(R, 0, 12, -10, 3).end, true);
});

test('device policy: every form takes the pilot (a phone too); a capture and an automated browser never unless ?sailout=1; ?sailout=0 off', () => {
  const make = (dev, ctx = {}) => {
    const win = { ...DEVICES[dev], location: { search: '' } };
    const profile = { get: () => profileOf(readFacts(win), forcedOf(''), { gpu: 0 }), on: () => () => {}, setGpu() {} };
    return createFeatures({ profile, doc: null }).configure({ headless: false, flags: {}, ...ctx });
  };
  for (const dev of ['desktop', 'iphoneTurned', 'androidSideways', 'ipadTrackpad']) assert.equal(make(dev).feature('sailOut').on, true, dev);
  assert.equal(make('desktop', { headless: true }).feature('sailOut').on, false, 'a capture: she stays in the slip (the goldens)');
  assert.equal(make('desktop', { headless: true, flags: { sailout: '1' } }).feature('sailOut').on, true);
  assert.equal(make('iphoneTurned', { flags: { sailout: '0' } }).feature('sailOut').on, false);
});

test('the Boat view along the whole exit (the default close chase): never nearer her middle than the guard, never inside her hull, the crew drawn every frame; in the basin and its gap the marina view: on her side of the walls with a clear line to her deck and cockpit, within 16 m, her hull 250 px or wider; handed to the close chase outside over a few seconds, no jump', () => {
  const { cam } = RUN;
  const near = cam.reduce((a, b) => (b.d < a.d ? b : a));
  assert.ok(near.d >= CAM_GUARD.minM - 1e-6, `the eye's nearest to her middle ${near.d.toFixed(2)} m at ${near.t.toFixed(0)} s (the guard ${CAM_GUARD.minM} m)`);
  assert.equal(cam.filter((r) => r.inHull).length, 0, 'never inside her hull');
  const hid = cam.filter((r) => r.crew);
  assert.equal(hid.length, 0, `the crew drawn every frame (${hid.length} frames hidden, first at ${hid[0]?.t.toFixed(1)} s: ${hid[0]?.crew})`);
  const mar = cam.filter((r) => r.t > 0.5 && r.k === 1), inB = mar.filter((r) => r.off === 0);
  assert.ok(inB.length > 60 * 20, `the marina view through the basin (${inB.length} frames)`);
  const blocked = mar.filter((r) => !r.los || r.across);
  assert.equal(blocked.length, 0, `nothing between the eye and her: ${blocked.length} frames blocked (first at ${blocked[0]?.t.toFixed(1)} s, ${blocked[0] && (blocked[0].across ? 'across a wall' : 'a pier in the line')})`);
  assert.ok(inB.every((r) => r.eyeIn), `in the basin the eye over the basin's water or a dock (${inB.filter((r) => !r.eyeIn).length} frames outside it)`);
  const far = Math.max(...mar.map((r) => r.d)), small = Math.min(...mar.map((r) => r.px));
  assert.ok(far < 16, `within 16 m of her (farthest ${far.toFixed(1)} m)`);
  assert.ok(small >= 250, `her hull ${small.toFixed(0)} px wide or more at 1280 x 720`);
  const first = cam.find((r) => r.k < 1 && r.t > 0.5), last = cam.find((r) => r.t > (first?.t ?? 0) && r.k === 0);
  assert.ok(first && first.off >= BOAT_MARINA.clearM - 0.5, `the hand-off begins outside the gap (${first?.off.toFixed(1)} m clear of the basin)`);
  assert.ok(last && Math.abs(last.t - first.t - BOAT_MARINA.easeS) < 0.2, `over ${(last.t - first.t).toFixed(2)} s`);
  const maxStep = Math.max(...cam.slice(1).map((r) => r.step));
  assert.ok(maxStep < 0.25, `no jump: the eye's largest move ${maxStep.toFixed(3)} m a frame beyond her own`);
  const end = cam.at(-1);
  assert.ok(end.k === 0 && end.flat < 13, `out on the lake: the close chase (${end.flat.toFixed(1)} m off)`);
});

test('the wall rule: the Boat view\'s eye rises so her sheer shows over a breakwater behind her (eased), never comes in toward her; untouched when clear or past the wall\'s end', () => {
  const wall = [{ a: [-20, 10], b: [20, 10], half: 0.4 }];   // a wall 10 m south of her, east-west
  assert.equal(wallRise([0, 0, 0], [0, 3, 8], wall), 0, 'the eye 8 m south, short of the wall: untouched');
  const r = wallRise([0, 0, 0], [0, 1.5, 14], wall), t = (10 - 0.4) / 14;
  assert.ok(Math.abs(r - (WALL_CAM.sheerM + (WALL_CAM.crestM + WALL_CAM.clearM - WALL_CAM.sheerM) / t - 1.5)) < 1e-9 && r > 0, `the eye 14 m south, low behind the wall: up ${r.toFixed(2)} m`);
  assert.equal(wallRise([0, 0, 0], [0, 9, 14], wall), 0, 'high enough already: untouched');
  assert.equal(wallRise([0, 0, 0], [36, 1.5, 14], wall), 0, 'the line passes the wall\'s end');
  assert.ok(wallRise([0, 0, 0], [0, 2, 40], [{ a: [-20, 0.5], b: [20, 0.5], half: 0.1 }]) <= WALL_CAM.riseMaxM, 'a wall at her side: at most riseMaxM');
  // on the boat: a breakwater close astern of her, the eye eased up (no snap), never in toward her, back down when she leaves it
  const wind = { sample: (x, z, t) => steadyWind(3, 0)(x, z, t) };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, start: { x: 0, z: 0, headingDeg: 0, speed: 0 } });
  B.viewOf = () => 'follow';
  B.sea = { tackle: { piers: [] } };
  let c0; for (let i = 0; i < 120; i++) c0 = B.camera(1 / 60);   // the view settled
  B.sea = { tackle: { piers: [{ a: [-30, 2.5], b: [30, 2.5], half: 0.4, kind: 'breakwater' }] } };   // a wall appears just astern (south) of her: 2.1 m from her middle to its face
  let prev = B.camera(1 / 60), maxStep = 0, nearest = Infinity;
  for (let i = 0; i < 90; i++) { const c = B.camera(1 / 60); maxStep = Math.max(maxStep, Math.hypot(c.pos[0] - prev.pos[0], c.pos[1] - prev.pos[1], c.pos[2] - prev.pos[2])); nearest = Math.min(nearest, Math.hypot(c.pos[0] - B.state.x, c.pos[2] - B.state.z)); prev = c; }
  assert.ok(B.wallUp > 0.3 && prev.pos[1] > c0.pos[1] + 0.3, `the eye up ${B.wallUp.toFixed(2)} m (${c0.pos[1].toFixed(1)} to ${prev.pos[1].toFixed(1)} m)`);
  assert.ok(nearest > Math.hypot(c0.pos[0] - B.state.x, c0.pos[2] - B.state.z) - 0.05, `never in toward her (${nearest.toFixed(2)} m across the water)`);
  assert.ok(Math.hypot(prev.pos[0] - B.state.x, prev.pos[1], prev.pos[2] - B.state.z) >= CAM_GUARD.minM - 1e-6 && !crewShown({ distM: CAM_GUARD.minM }), 'past the guard: the crew drawn');
  assert.ok(maxStep < 0.2, `eased (the largest step ${maxStep.toFixed(3)} m a frame)`);
  B.sea = { tackle: { piers: [] } };
  for (let i = 0; i < 600; i++) B.camera(1 / 60);
  assert.equal(B.wallUp, 0, 'no wall: back to the plain view');
});

test('the engine is the pilot\'s while it runs: the neutral stop never stops it in any phase (a fresh easterly holds the lever at N in the back-out past the settle time)', () => {
  const h = marina({ windFrom: 90, windMs: 8 });
  const phases = new Set(); let atN = 0, longest = 0, offIn = null;
  for (let i = 0; i < 300 * 60 && h.P.state !== 'done'; i++) {
    const on = h.sea.engine.on; h.frame();
    if (!h.P.running) continue;
    phases.add(h.P.state);
    atN = Math.abs(h.sea.engine.lever) < h.sea.engine.P.detent ? atN + 1 / 60 : 0; longest = Math.max(longest, atN);
    if (on && !h.sea.engine.on && offIn == null) offIn = h.P.state;
  }
  assert.equal(h.P.state, 'done', `the pilot finished (${h.P.state}, ${h.P.why})`);
  assert.deepEqual([...phases].sort(), ['astern', 'hoist', 'out', 'reach', 'turn'], 'every running phase seen');
  assert.ok(longest > AUTO_STOP.settleS, `the lever at N for ${longest.toFixed(1)} s in one stretch (the rule would stop it after ${AUTO_STOP.settleS} s)`);
  assert.equal(offIn, null, `the engine stopped while the pilot ran (${offIn})`);
  assert.equal(h.sea.engine.on, false, 'stopped by the pilot at the hand-over');
});
