// Sail's three cameras (v2/ui/views.js: Chase, Helm, Action; C steps them), the Action camera's pole (v2/sim/actionCam.js: the
// leeward stern quarter, low, riding her heel, round her transom on a tack), its lens (render/shaders.js fisheyeAt), Cruise's Auto
// taking the Action shot only in a good breeze (v2/cruise/cameras.js), and the status line's words for a camera change
import test from 'node:test';
import assert from 'node:assert/strict';
import { createViews, VIEWS, VIEW_WORDS, ACTION_ICON } from '../ui/views.js';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGlb, sceneNodes, meshPrimitives } from '../engine/gltf.js';
import { rotX, rotY, rotZ } from '../../src/sim/boat/helmCamera.js';
import { createActionCam, ACTION_CAM, actionLens, actionShare, lensSpray } from '../sim/actionCam.js';
import { createLensWater, LENS as LENS_WATER } from '../sim/weatherLook.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { fisheyeAt, TONEMAP } from '../render/shaders.js';
import { createAutoCams, actionOk, AUTO, sailViewOf, cruiseChoiceOf } from '../cruise/cameras.js';
import { keyAction } from '../ui/keys.js';
import { keyClass } from '../../src/modes/chill/intent.js';
import { createPhotoShot } from '../ui/photoShot.js';
import { ICONS } from '../../src/ui/toolDock.js';
import { VIEW_ICONS } from '../../src/ui/viewSwitch.js';
import { StatusWatch } from '../../src/ui/statusLine.js';
import { CURRENT_VESSEL } from '../../src/sim/vessels/current.js';
import { KEY_ROWS } from '../ui/keyMap.js';

const DEG = Math.PI / 180;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const boatAt = (o = {}) => ({ x: 100, z: 200, heading: 0.4, heel: 0, pitch: 0, heave: 0, ...o });
const followOf = (b) => ({ pos: [b.x - 10 * Math.sin(b.heading), 3, b.z + 10 * Math.cos(b.heading)], target: [b.x, 1.5, b.z], fov: 50 });
// her starboard and aft in the world for a heading (the hull frame: x starboard, z aft)
const stbd = (h) => [Math.cos(h), 0, Math.sin(h)], aft = (h) => [-Math.sin(h), 0, Math.cos(h)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('the three cameras: Chase, Helm, Action; C steps Chase → Helm → Action → Chase, each with a move', () => {
  assert.deepEqual(VIEWS, ['follow', 'helm', 'action']);
  assert.deepEqual(VIEWS.map((v) => VIEW_WORDS[v]), ['Chase', 'Helm', 'Action']);
  const V = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0 });
  const b = boatAt(), f = followOf(b);
  const seen = [V.view];
  for (let i = 0; i < 3; i++) { V.next(); for (let t = 0; t < 1.5; t += 1 / 60) V.pose(1 / 60, f, b, { twa: 40 * DEG }); seen.push(V.view); }
  assert.deepEqual(seen, ['follow', 'helm', 'action', 'follow']);
  assert.equal(V.k, 0, 'back on Chase: no helm share'); assert.equal(V.actionK, 0, 'and no Action share');
  const p = V.pose(1 / 60, f, b);
  assert.deepEqual(p.pos, f.pos, 'Chase is the follow pose exactly');
  const row = KEY_ROWS.find((r) => r.id === 'view');
  assert.ok(row.codes.includes('KeyC') && /next, last camera/.test(row.v), `the Keys page: C next camera, Shift+C last (${row.v})`);
  assert.deepEqual(row.cams.sail, ['Chase', 'Helm', 'Action'], 'the row\'s title names the cameras C steps through');
});

test('a move into Action eases from the pose on screen (no cut), then Action is the pole; a move out lands on Chase or Helm', () => {
  const V = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0 });
  const b = boatAt({ heel: -15 * DEG }), f = followOf(b);
  let last = V.pose(1 / 60, f, b, { twa: 40 * DEG }).pos, worst = 0, t = 0;
  V.set('action');
  for (; t < 2; t += 1 / 60) { const p = V.pose(1 / 60, f, b, { twa: 40 * DEG }).pos; worst = Math.max(worst, Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])); last = p; }
  assert.ok(worst < 0.5, `the move never jumps (its biggest frame step ${worst.toFixed(3)} m)`);
  assert.equal(V.actionK, 1); assert.equal(V.k, 0, 'Action is no helm view (the cockpit UI stays as on Chase)');
  V.set('helm');
  for (t = 0; t < 2; t += 1 / 60) V.pose(1 / 60, f, b, { twa: 40 * DEG });
  assert.equal(V.view, 'helm'); assert.equal(V.k, 1); assert.equal(V.actionK, 0);
  V.cut('action'); assert.equal(V.actionK, 1, 'a cut: no move'); V.cut('follow'); assert.equal(V.k + V.actionK, 0);
});

test('old picks and links: ?view=helm and ?view=action open there; any other view (an old "boat") is Chase', () => {
  for (const [v, want] of [['helm', 'helm'], ['action', 'action'], ['boat', 'follow'], ['follow', 'follow'], [undefined, 'follow']]) {
    assert.equal(createViews({ vessel: CURRENT_VESSEL, view: v }).view, want, `view ${v}`);
  }
});

// the boat's own geometry, in the hull frame (x starboard, y up, z aft): hull.glb, hardware.glb (placed at the freeboard) and cockpit.glb
// vertices, the boom's sweep, the mainsheet, the backstay and the crew's stands
const GLB = (n) => parseGlb(readFileSync(resolve(ROOT, 'models/boat', `${n}.glb`)));
function glbPoints(n, dy = 0) {
  const g = GLB(n), out = [];
  for (const nd of sceneNodes(g)) {
    if (nd.mesh == null) continue;
    for (const pr of meshPrimitives(g, nd.mesh)) {
      const P = pr.attributes.POSITION.array, M = nd.world;
      for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; out.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13] + dy, M[2] * x + M[6] * y + M[10] * z + M[14]]); }
    }
  }
  return out;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const segDist = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = Math.max(0, Math.min(1, dot(ap, ab) / dot(ab, ab))); return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]); };
const boxDist = (p, lo, hi) => Math.hypot(...p.map((v, i) => Math.max(lo[i] - v, 0, v - hi[i])));

test('the mount: ONE camera on a rigid arm off the port stern quarter, 1.2-1.5 m outboard of the rail and about 1 m above the deck, looking forward along the hull', () => {
  const A = createActionCam({ vessel: CURRENT_VESSEL }), { eye, dir } = A.mount;
  const pulpit = JSON.parse(readFileSync(resolve(ROOT, 'models/boat/hull.json'), 'utf8')).fittings_hull_frame.fit_stern_pulpit_P;
  assert.deepEqual([...ACTION_CAM.pulpit], pulpit, 'the pulpit is the hull model\'s own port stern pulpit');
  const out = pulpit[0] - eye[0];
  assert.ok(out >= 1.2 && out <= 1.5 && Math.abs(eye[1] - (pulpit[1] + 1.0)) < 0.05 && Math.abs(eye[2] - pulpit[2]) < 0.01, `1.2-1.5 m outboard, 1 m up (${eye})`);
  assert.ok(eye[0] < 0 && A.side === -1, 'port (left)');
  assert.ok(dir[2] < -0.9 && Math.abs(dir[0]) < 0.25 && dir[1] > 0 && dir[1] < 0.3, `forward along the hull, a little up (${dir.map((v) => v.toFixed(2))})`);
});

test('it is rigid: exactly her heel, pitch, roll and heave (no smoothing), the same side on every tack, never a swing', () => {
  const A = createActionCam({ vessel: CURRENT_VESSEL }), h = 0.4;
  // a step in heel and heave shows in the very next frame: nothing eases it
  const p0 = A.update(1 / 60, boatAt({ heading: h })), p1 = A.update(1 / 60, boatAt({ heading: h, heel: -20 * DEG, heave: 0.3, pitch: 4 * DEG }));
  const lean = Math.asin(dot(p1.up, stbd(h)) / Math.hypot(...p1.up));
  assert.ok(Math.abs(lean - -20 * DEG) < 1e-6, `the up vector is her heel at once (${(lean / DEG).toFixed(2)} deg)`);
  const B = createActionCam({ vessel: CURRENT_VESSEL });
  for (const pose of [boatAt({ heading: h, heel: -18 * DEG, pitch: 2 * DEG, heave: 0.2 }), boatAt({ heading: h, heel: 15 * DEG, pitch: -3 * DEG, heave: -0.1 })]) {
    const q = B.update(1 / 60, pose), o = [q.pos[0] - pose.x, q.pos[1] - pose.heave, q.pos[2] - pose.z];
    const back = toHull(o, pose);   // the world offset in her own frame: the mount, exactly
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i] - B.mount.eye[i]) < 1e-6, `the eye is fixed in her frame (${back.map((v) => v.toFixed(4))} vs ${B.mount.eye})`);
  }
  // a whole tack: her heading and heel go through the turn; the camera stays port (the same hull-frame eye), no side switch, no jump the boat itself did not make
  let worstSide = 0, last = null, worstJump = 0;
  for (let i = 0; i <= 240; i++) {
    const k = i / 240, heading = 0.8 - 1.6 * k, heel = (-16 + 32 * k) * DEG;   // starboard tack heeling to port, through head to wind, onto port tack
    const pose = boatAt({ heading, heel }), q = A.update(1 / 60, pose), o = [q.pos[0] - pose.x, q.pos[1], q.pos[2] - pose.z];
    worstSide = Math.max(worstSide, Math.abs(toHull(o, pose)[0] - A.mount.eye[0]));
    if (last) worstJump = Math.max(worstJump, dist(q.pos, last) / (1 / 60)); last = q.pos;
    assert.equal(A.side, -1);
  }
  assert.ok(worstSide < 1e-9, `port the whole turn (${worstSide})`);
  assert.ok(worstJump < 6, `it rides the turn: the speed of a point 4.5 m from her axis (${worstJump.toFixed(2)} m/s)`);
  void p0;
  // starboard tack (heeling to port): the camera is the low side, water close below; port tack: the high side, well above the water
  const lo = createActionCam({ vessel: CURRENT_VESSEL }).update(1 / 60, boatAt({ heel: -22 * DEG })), hi = createActionCam({ vessel: CURRENT_VESSEL }).update(1 / 60, boatAt({ heel: 22 * DEG }));
  assert.ok(lo.pos[1] < 1.3 && lo.pos[1] > 0.4, `heeled to port: the low side, water close below (${lo.pos[1].toFixed(2)} m over the waterline)`);
  assert.ok(hi.pos[1] > 2.0, `heeled to starboard: the high side (${hi.pos[1].toFixed(2)} m)`);
});
// the world offset of a point, in her hull frame (the inverse of toWorldDir)
const toHull = (o, p) => rotZ(rotX(rotY(o, p.heading ?? 0), -(p.pitch ?? 0)), p.heel ?? 0);

test('it never clips the hull, the rail, the pulpit or the cockpit: outboard of every hull vertex at its station, 0.3 m or more clear of every vertex', () => {
  const eye = createActionCam({ vessel: CURRENT_VESSEL }).mount.eye, fb = CURRENT_VESSEL.hull.freeboard;
  for (const [n, dy] of [['hull', 0], ['hardware', 0], ['hardware', fb], ['cockpit', 0]]) {   // hardware.glb sits at the freeboard: both readings
    const pts = glbPoints(n, dy);
    const slab = pts.filter((q) => Math.abs(q[2] - eye[2]) < 0.4);
    assert.ok(slab.length > 50, `${n}: geometry at her station`);
    assert.ok(Math.min(...slab.map((q) => q[0])) > eye[0] + 0.2, `${n}: the camera is outboard (port) of all of it at her station`);
    const near = Math.min(...pts.map((q) => dist(q, eye)));
    assert.ok(near > 0.3, `${n}: nearest vertex ${near.toFixed(2)} m (near plane ${ACTION_CAM.near} m)`);
  }
});

test('it never clips the boom (its whole sweep on a tack and a gybe), the mainsheet, the backstay, or the crew', () => {
  const A = createActionCam({ vessel: CURRENT_VESSEL }), eye = A.mount.eye, H = DEFAULT_DIMS.HULL, R = DEFAULT_DIMS.RIG;
  const pin = [0, 2.513, -0.619], len = 3.277, bagR = 0.2;   // v2/render/boat/crew.js HALCYON.boom (the gooseneck pin and the boom's length)
  let worst = Infinity;
  for (let a = -100 * DEG; a <= 100 * DEG; a += 1 * DEG) {   // every boom angle either side, through the gybe and the tack
    const end = [pin[0] + Math.sin(a) * len, pin[1], pin[2] + Math.cos(a) * len];
    worst = Math.min(worst, segDist(eye, pin, end) - bagR);
    // the mainsheet: the boom's end block (a bit inboard of it) down to the traveller car (the traveller across at fit_traveller z 0.7, y 1.47)
    const blk = [pin[0] + Math.sin(a) * len * 0.92, pin[1] - 0.12, pin[2] + Math.cos(a) * len * 0.92], car = [Math.sin(a) * 0.6, 1.471, 0.7];
    worst = Math.min(worst, segDist(eye, blk, car) - 0.05);
    // the main's roach past the boom's end (R.roach: m aft) at the boom's height up to the leech
    const roachEnd = [end[0] + Math.sin(a) * (R.roach ?? 0.4), pin[1] + 1.0, end[2] + Math.cos(a) * (R.roach ?? 0.4)];
    worst = Math.min(worst, segDist(eye, end, roachEnd));
  }
  assert.ok(worst > 0.8, `the boom, its bag, the mainsheet and the leech stay 0.8 m or more away through the whole sweep (${worst.toFixed(2)} m)`);
  // the backstay: the split legs from the stern corner plates up to the masthead
  const top = [0, H.mastStepY + R.mastTop, H.mastStepZ];
  for (const x of [-0.7, 0.7]) assert.ok(segDist(eye, [x, H.sternDeckY, H.transomZ], top) > 0.8, `the backstay's leg at x ${x}`);
  // the crew: the helmsman's stand and the crew's seat and hike, each as a generous box (v2/render/boat/crew.js CREW, HALCYON)
  for (const [name, lo, hi] of [['the helmsman', [-0.7, 0.4, 2.3], [0.7, 2.2, 3.5]], ['the crew (port seat and hike)', [-2.0, 0.4, 1.4], [-0.3, 2.2, 2.7]], ['the crew (starboard)', [0.3, 0.4, 1.4], [2.0, 2.2, 2.7]]]) {
    assert.ok(boxDist(eye, lo, hi) > 0.8, `${name}: clear of the camera (${boxDist(eye, lo, hi).toFixed(2)} m)`);
  }
});

test('the lens: a GoPro-style fisheye (stronger than before, still comfortable), a slight vignette, a faint fringe, a punchy lifted grade; none under the binoculars', () => {
  const [w, h, k] = [1280, 720, ACTION_CAM.lens];
  assert.ok(k >= 0.6 && k <= 0.9, `a moderate action-cam barrel (${k})`);
  assert.ok(ACTION_CAM.fov >= 95 && ACTION_CAM.fov <= 100, 'a wide field');
  const mid = fisheyeAt(w / 2 + 10, h / 2, w, h, k)[0] - w / 2;   // the middle stays natural: no more than 1.8x magnified
  assert.ok(mid > 10 / 1.8 && mid < 10, `a natural middle (${(10 / mid).toFixed(2)}x)`);
  const bow = fisheyeAt(1180, 100, w, h, k)[1] - fisheyeAt(640, 100, w, h, k)[1];   // a straight line high in the frame: its edge against its middle
  assert.ok(Math.abs(bow) > 8 && Math.abs(bow) < 100, `a straight line bows gently near the edge (${bow.toFixed(1)} px of 720)`);
  const F = ACTION_CAM.fx;
  assert.ok(F.vignette > 0 && F.vignette <= 0.4, `slight vignette (${F.vignette})`);
  assert.ok(F.fringe > 0 && F.fringe * 0.5 * w <= 1.5, `faint fringe: at most ${(F.fringe * 0.5 * w).toFixed(2)} px per colour at the corner of a 1280 px frame`);
  assert.ok(F.contrast > 0 && F.contrast <= 0.4 && F.sat > 0 && F.sat <= 0.3 && F.lift > 0 && F.lift <= 0.03, 'a mild grade: some contrast, some colour, the shadows lifted a little');
  assert.deepEqual(fisheyeAt(0, 0, w, h, k).map((v) => +v.toFixed(6)), [0, 0], 'the corners stay');
  assert.deepEqual(fisheyeAt(640, 360, w, h, k), [640, 360]);
  const [x] = fisheyeAt(740, 360, w, h, k);
  assert.ok(x < 740 && x > 640, `near the middle a pixel shows the scene nearer the centre: magnified (${x.toFixed(1)})`);
  assert.deepEqual(fisheyeAt(100, 100, w, h, 0), [100, 100]);
  assert.equal(actionLens({ views: { actionK: 0 } }, null), 0);
  assert.equal(actionLens({ views: { actionK: 1 } }, null), k);
  assert.equal(actionLens({ views: { actionK: 1 }, captain: { binoUp: true } }, null), 0);
  assert.equal(actionLens({ views: { actionK: 0 } }, { on: true, actionK: 0.5 }), k * 0.5, 'Cruise: its Auto shot');
  assert.equal(actionShare({ views: { actionK: 1 } }, null), 1); assert.equal(actionShare({ views: { actionK: 1 }, captain: { binoUp: true } }, null), 0);
  // the composite carries them behind one uniform branch (PO.c.y); no spray code in the plain composite unless the policy asks
  const plain = TONEMAP(4, 'plain'), plainSpray = TONEMAP(4, 'plain', { spray: true });
  assert.match(plain, /ks > 0\.0/); assert.ok(!/fn lensRain/.test(plain), 'plain: no lens water by default');
  assert.match(plainSpray, /fn lensRain/);
});

test('spray on the lens only when it reaches it: droplets near and ahead of the eye wet it, far or behind ones do not; the glass dries', () => {
  const eye = [0, 1.5, 0], fwd = [0, 0, -1], N = 8;
  const core = (pts) => ({ count: N, pos: Float32Array.from(pts.flat().concat(new Array((N - pts.length) * 3).fill(99))), alpha: Float32Array.from({ length: N }, (_, i) => (i < pts.length ? 0.8 : 0)) });
  assert.equal(lensSpray(core([]), eye, fwd), 0, 'no spray: dry');
  assert.equal(lensSpray(core([[0, 1.5, -6], [0.5, 1.5, -8]]), eye, fwd), 0, 'spray out at the bow does not touch it');
  assert.equal(lensSpray(core([[0, 1.5, 0.8], [0.2, 1.4, 0.6]]), eye, fwd), 0, 'spray behind the lens does not touch it');
  assert.ok(lensSpray(core([[0, 1.5, -0.5], [0.2, 1.4, -0.7], [-0.2, 1.6, -0.4], [0.1, 1.5, -1.0], [0, 1.2, -0.9]]), eye, fwd) >= 1, 'a cloud in front of the glass wets it fully');
  assert.equal(lensSpray({ count: 1, pos: Float32Array.of(0, 1.5, -0.5), alpha: Float32Array.of(0) }, eye, fwd), 0, 'a spent droplet (alpha 0) counts for nothing');
  const W = createLensWater({ ...LENS_WATER, wetS: ACTION_CAM.spray.wetS, dryS: ACTION_CAM.spray.dryS });
  let t = 0; const step = (rain, n) => { let r; for (let i = 0; i < n; i++) { t += 1 / 60; r = W.update({ rain, on: true, air: { x: 0, z: 6 }, t, cut: 0 }); } return r.amount; };
  assert.equal(step(0, 30), 0, 'dry without spray');
  assert.ok(step(1, 60) > 0.35, 'wet in a second of spray (the air running aft over a lens that looks forward)');
  assert.ok(step(0, 600) < 0.01, 'dry again in ten seconds');
});

// Cruise's Auto with a breeze: steps the sequencer 60 Hz for s seconds, returns the switches with their times
function run(a, s, breeze, opts = {}) {
  const out = []; let t = 0;
  for (; t < s; t += 1 / 60) { const w = a.step(1 / 60, { swingIdle: true, shotAge: 5, shotLeft: 20, breeze: typeof breeze === 'function' ? breeze(t) : breeze, ...opts }); if (w) out.push([+t.toFixed(2), w]); }
  return out;
}
test('Cruise: Auto takes the Action shot only when she is fast and heeled in a good breeze, 6–10 s, then back to the Boat view', () => {
  const good = { tws: 8, sog: 3.2, heelDeg: 18 };
  assert.ok(actionOk(good));
  for (const [why, b] of [['light air', { tws: 3, sog: 3.2, heelDeg: 18 }], ['slow', { tws: 8, sog: 1.5, heelDeg: 18 }], ['upright', { tws: 8, sog: 3.2, heelDeg: 4 }]]) {
    assert.ok(!actionOk(b), why);
    const sw = run(createAutoCams({ seed: 3 }), 200, b);
    assert.ok(!sw.some(([, w]) => w === 'action'), `${why}: never Action (${JSON.stringify(sw)})`);
  }
  for (const seed of [1, 2, 3, 7]) {
    const a = createAutoCams({ seed });
    const sw = run(a, 120, good);
    const i = sw.findIndex(([, w]) => w === 'action');
    assert.ok(i >= 0, `seed ${seed}: an Action shot in a Boat turn (${JSON.stringify(sw)})`);
    const len = sw[i + 1][0] - sw[i][0];
    assert.equal(sw[i + 1][1], 'astern', 'then back to the Boat view');
    assert.ok(len >= AUTO.action.dwellS[0] - 0.05 && len <= AUTO.action.dwellS[1] + 0.05, `6 to 10 s (${len.toFixed(2)} s)`);
    assert.ok(sw[i][0] >= AUTO.afterBackS - 0.05, `not in the first ${AUTO.afterBackS} s of a turn (${sw[i][0]} s)`);
    assert.ok(sw.some(([, w]) => w === 'cinematic'), 'Cinematic still comes in its turn');
  }
  const busy = run(createAutoCams({ seed: 1 }), 60, good, { busy: true });
  assert.ok(!busy.some(([, w]) => w === 'action'), 'never just after a tack or while she recovers');
  // the Boat and Cinematic pacing is unchanged by it: the same switch to Cinematic with and without the breeze
  const calm = run(createAutoCams({ seed: 5 }), 120, null).find(([, w]) => w === 'cinematic'), windy = run(createAutoCams({ seed: 5 }), 120, good).find(([, w]) => w === 'cinematic');
  assert.deepEqual(windy, calm, 'Cinematic on the same second');
});

test('the status line names the camera: Chase view, Helm view, Action view', () => {
  const sw = new StatusWatch(), base = { furl: 0, furlWant: 0, engine: 'off', lever: 0, anchor: {}, tackle: 'free', reef: 0, reefing: 0 };
  sw.step({ ...base, view: 'follow', viewWord: 'Chase view' }, 0);
  assert.equal(sw.step({ ...base, view: 'action', viewWord: 'Action view' }, 1), 'Action view');
  assert.equal(sw.step({ ...base, view: 'follow', viewWord: 'Chase view' }, 2), 'Chase view');
  const v1 = new StatusWatch(); v1.step({ ...base, view: 'follow' }, 0);
  assert.equal(v1.step({ ...base, view: 'helm' }, 1), 'Helm view', 'v1 (no word passed): its own lines');
});

test('Action carries over between Cruise and Sail, both ways (the hand-over keeps the camera)', () => {
  assert.equal(sailViewOf({ acting: true, rigView: 'astern' }), 'action', 'Cruise Action -> Sail Action');
  assert.equal(sailViewOf({ acting: false, rigView: 'helm' }), 'helm'); assert.equal(sailViewOf({ acting: false, rigView: 'astern' }), 'follow'); assert.equal(sailViewOf({ acting: false, rigView: 'cinematic' }), 'follow');
  assert.equal(cruiseChoiceOf('action'), 'action', 'Sail Action -> Cruise Action'); assert.equal(cruiseChoiceOf('helm'), 'helm'); assert.equal(cruiseChoiceOf('follow'), 'auto');
  const src = readFileSync(resolve(ROOT, 'v2/cruise/index.js'), 'utf8');
  assert.match(src, /sailViewOf\(/); assert.match(src, /cruiseChoiceOf\(/, 'index.js hands over through them');
});

test('P fires Photo in Cruise and in Sail; a phone has no Photo function and no P', async () => {
  assert.equal(keyClass({ code: 'KeyP', key: 'p' }, true), 'passenger', 'Cruise: P is a passenger key (it never takes the helm)');
  assert.deepEqual(keyAction({ code: 'KeyP' }), { photo: true }, 'Sail: P is Photo');
  assert.equal(keyAction({ code: 'KeyP', ctrlKey: true }), null); assert.equal(keyAction({ code: 'KeyP', repeat: true }), null);
  let asked = 0;
  const on = createPhotoShot({ afterFrame: () => { asked++; }, canvas: null, name: () => 'velia-x.png', on: () => true }), off = createPhotoShot({ afterFrame: () => { asked++; }, name: () => 'x.png', on: () => false });
  assert.equal(on.on, true); assert.equal(off.on, false);
  assert.equal(await off.go(), null); assert.equal(asked, 0, 'off (a phone): the function does nothing at all');
  assert.equal(createPhotoShot({ afterFrame: null, on: () => true }).on, false, 'no frame to copy: off');
});

test('the Photo icon is its own shape (a viewfinder), not the camera menu\'s camera body or any view icon', () => {
  assert.ok(ICONS.photo && !/<rect[^>]*rx="2\.2"/.test(ICONS.photo), 'no camera body');
  for (const [k, v] of Object.entries({ ...VIEW_ICONS, action: ACTION_ICON })) assert.notEqual(v, ICONS.photo, `not the ${k} icon`);
});
