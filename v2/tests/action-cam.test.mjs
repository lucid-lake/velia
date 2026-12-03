// Sail's three cameras (v2/ui/views.js: Chase, Helm, Action; C steps them), the Action camera's pole (v2/sim/actionCam.js: the
// leeward stern quarter, low, riding her heel, round her transom on a tack), its lens (render/shaders.js fisheyeAt), Cruise's Auto
// taking the Action shot only in a good breeze (v2/cruise/cameras.js), and the status line's words for a camera change
import test from 'node:test';
import assert from 'node:assert/strict';
import { createViews, VIEWS, VIEW_WORDS } from '../ui/views.js';
import { createActionCam, ACTION_CAM, leewardOf, actionLens } from '../sim/actionCam.js';
import { fisheyeAt } from '../render/shaders.js';
import { createAutoCams, actionOk, AUTO } from '../cruise/cameras.js';
import { StatusWatch } from '../../src/ui/statusLine.js';
import { CURRENT_VESSEL } from '../../src/sim/vessels/current.js';
import { KEY_ROWS } from '../ui/keyMap.js';

const DEG = Math.PI / 180;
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
  assert.ok(row.codes.includes('KeyC') && /next camera/.test(row.v), `the Keys page: C, next camera (${row.v})`);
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

test('the pole: on the leeward stern quarter, about 1 m over the water, looking forward; it rides her heel (a rigid pole)', () => {
  const A = createActionCam({ vessel: CURRENT_VESSEL });
  const h = 0.4, twa = 40 * DEG;   // the wind from starboard: the leeward is port
  assert.equal(leewardOf(twa), -1); assert.equal(leewardOf(-twa), 1);
  let p = null; for (let i = 0; i < 120; i++) p = A.update(1 / 60, boatAt({ heading: h, heel: -14 * DEG }), { twa });
  const o = [p.pos[0] - 100, p.pos[1], p.pos[2] - 200];
  assert.equal(A.side, -1);
  assert.ok(dot(o, stbd(h)) < -2 && dot(o, stbd(h)) > -3.6, `to port, 2 to 3.6 m off the centreline (${dot(o, stbd(h)).toFixed(2)})`);
  assert.ok(dot(o, aft(h)) > 4.5 && dot(o, aft(h)) < 7, `off her stern quarter (${dot(o, aft(h)).toFixed(2)} m aft of her middle)`);
  assert.ok(p.pos[1] >= ACTION_CAM.floorM - 1e-9 && p.pos[1] < 2, `low over the water (${p.pos[1].toFixed(2)} m)`);
  const d = [p.target[0] - p.pos[0], p.target[1] - p.pos[1], p.target[2] - p.pos[2]];
  assert.ok(dot(d, aft(h)) < 0 && d[1] > 0, 'it looks forward along her and up at the sail');
  // her heel tilts the up vector by the same angle (no steadying), on the side she leans
  for (const heel of [-20 * DEG, 0, 12 * DEG]) {
    const B = createActionCam({ vessel: CURRENT_VESSEL });
    let q = null; for (let i = 0; i < 120; i++) q = B.update(1 / 60, boatAt({ heading: h, heel }), { twa });
    const lean = Math.asin(Math.max(-1, Math.min(1, dot(q.up, stbd(h)))))   // + heel: starboard down, the up leans to starboard;
    assert.ok(Math.abs(lean - heel) < 0.01, `the up vector leans ${(lean / DEG).toFixed(1)}° with her heel ${(heel / DEG).toFixed(1)}°`);
  }
  const s0 = createActionCam({ vessel: CURRENT_VESSEL }); let q0 = null; for (let i = 0; i < 60; i++) q0 = s0.update(1 / 60, boatAt({ heel: 40 * DEG }), { twa: -50 * DEG });
  assert.ok(q0.pos[1] >= ACTION_CAM.floorM - 1e-9, `a big heel toward the pole never puts it under the floor (${q0.pos[1].toFixed(2)} m)`);
});

test('a tack: the pole swings round her transom to the new leeward quarter, smoothly, only once the wind is across', () => {
  const A = createActionCam({ vessel: CURRENT_VESSEL });
  const h = 0.4;
  for (let i = 0; i < 60; i++) A.update(1 / 60, boatAt({ heading: h }), { twa: 40 * DEG });
  assert.equal(A.side, -1);
  A.update(1 / 60, boatAt({ heading: h }), { twa: -5 * DEG });
  assert.equal(A.side, -1, 'head to wind (5° across): the pole waits');
  let last = A.update(1 / 60, boatAt({ heading: h }), { twa: -40 * DEG }).pos, worst = 0, t = 0, behind = Infinity;
  assert.equal(A.side, 1, 'the wind across: the new leeward is starboard');
  for (; t < 3; t += 1 / 60) {
    const p = A.update(1 / 60, boatAt({ heading: h }), { twa: -40 * DEG }).pos;
    worst = Math.max(worst, Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])); last = p;
    const o = [p[0] - 100, 0, p[2] - 200]; if (Math.abs(dot(o, stbd(h))) < 0.5) behind = Math.min(behind, dot(o, aft(h)));
  }
  assert.ok(worst < 0.15, `no jump (the biggest frame step ${worst.toFixed(3)} m)`);
  assert.ok(behind > 5.5, `past her transom it stays clear astern (${behind.toFixed(2)} m aft of her middle)`);
  const o = [last[0] - 100, 0, last[2] - 200];
  assert.ok(dot(o, stbd(h)) > 2, `on the starboard quarter now (${dot(o, stbd(h)).toFixed(2)} m)`);
  assert.ok(!A.sideMoving && ACTION_CAM.sideS <= 2, 'in under 2 s');
});

test('the lens: a mild fisheye (the corners stay, the middle a little larger), only in Action, none under the binoculars', () => {
  const [w, h, k] = [1280, 720, ACTION_CAM.lens];
  assert.ok(k > 0.05 && k <= 0.2, `mild (${k})`);
  assert.deepEqual(fisheyeAt(0, 0, w, h, k).map((v) => +v.toFixed(6)), [0, 0]);
  assert.deepEqual(fisheyeAt(640, 360, w, h, k), [640, 360]);
  const [x] = fisheyeAt(740, 360, w, h, k);
  assert.ok(x < 740 && x > 640, `near the middle a pixel shows the scene nearer the centre: magnified (${x.toFixed(1)})`);
  assert.deepEqual(fisheyeAt(100, 100, w, h, 0), [100, 100]);
  assert.equal(actionLens({ views: { actionK: 0 } }, null), 0);
  assert.equal(actionLens({ views: { actionK: 1 } }, null), k);
  assert.equal(actionLens({ views: { actionK: 1 }, captain: { binoUp: true } }, null), 0);
  assert.equal(actionLens({ views: { actionK: 0 } }, { on: true, actionK: 0.5 }), k * 0.5, 'Cruise: its Auto shot');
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
