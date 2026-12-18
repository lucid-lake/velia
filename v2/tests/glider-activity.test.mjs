// The glider as an activity: its policy on six devices (never a phone), its tablet hands' policy, its row, the camera rig's
// comfort numbers (sim/gliderCam.js), the key ramp (sim/gliderInput.js), the wind at a flying ear (audio/gliderMix.js), the eagle
// guided into the launch column (sim/birds.js guide, setAir), the boat's shuttle while you fly (sim/glider/skipperLoop.js), the
// wing's mesh (render/gliderMesh.js) and the seam's beds input (engine/player.js beds).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeatures, POLICIES } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { activityRow, listed } from '../engine/activities.js';
import { createGliderCam, GCAM } from '../sim/gliderCam.js';
import { createKeyRamp, readGliderPad, touchFly, inFlyZone, mergeHands, GPAD, FLY } from '../sim/gliderInput.js';
import { gliderWind } from '../audio/gliderMix.js';
import { createBirdSim, KEEP_M } from '../sim/birds.js';
import { clearLeg, SKIPPER_LOOP } from '../sim/glider/skipperLoop.js';
import { HANG, SLOT, VF } from '../render/gliderMesh.js';
import { createPlayer } from '../engine/player.js';
import { ledgerHtml } from '../ui/chart/panelPlan.js';
import { CRAFTS } from '../ui/crafts.js';
import { vignette } from '../ui/activityArt.js';
import { GLIDERS } from '../../src/ui/settings.js';
import { LEAN_CLASS, TIP as TIP_CLASS } from '../ui/leanSkipper.js';
import { TIPS, viewsOf } from '../living/gliderPlayer.js';
import { hangMesh } from './helpers/crafts.mjs';

const DEG = Math.PI / 180;
const fakeProfile = (win, gpu) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu }), on: () => () => {} });
const tierOf = (dev, gpu, flags = {}, headless = false) => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search: '' } }, gpu), doc: null }).configure({ headless, flags }).feature('playGlider').tier;

test('the policy: a desktop or a tablet at L0-L2 (a capture too); never a phone or L3', () => {
  for (const [dev, g, want] of [['desktop', 0, 'on'], ['desktop', 2, 'on'], ['desktop', 3, 'off'], ['ipadPro', 1, 'on'], ['iphoneTurned', 1, 'off'], ['androidSideways', 0, 'off']]) assert.equal(tierOf(dev, g), want, `${dev} L${g}`);
  assert.equal(tierOf('desktop', 0, {}, true), 'on', 'a capture');
  assert.ok(POLICIES.playGlider.why.length > 20);
});

test('the tablet hands: the flying finger on a touch or mixed input where the glider is on; never on keys alone or a phone', () => {
  const touchOf = (dev, flags = {}) => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search: '' } }, 0), doc: null }).configure({ headless: false, flags }).feature('gliderTouch').tier;
  assert.equal(touchOf('ipadPro'), 'on');
  assert.equal(touchOf('desktop'), 'off');
  assert.equal(touchOf('desktop', { touch: '1' }), 'on');
  assert.equal(touchOf('ipadPro', { touch: '0' }), 'off');
  assert.equal(touchOf('iphoneTurned'), 'off');
});

test('the row: Glider, its own chunk and policy, Launch, one left dial; listed only where its policy is on', () => {
  const r = activityRow('glider');
  assert.equal(r.label, 'Glider'); assert.equal(r.sub, 'silent flight over the lake'); assert.equal(r.go, 'Launch');
  assert.equal(r.feature, 'playGlider'); assert.equal(typeof r.chunk, 'function'); assert.equal(r.played, 'glider');
  assert.deepEqual(r.dials, { left: 'chart', right: null }); assert.deepEqual(r.keys, {});
  assert.deepEqual(listed((n) => ({ on: n === 'playGlider' })).map((x) => x.id), ['sail', 'glider']);
  assert.deepEqual(listed(() => ({ on: false })).map((x) => x.id), ['sail']);
});

// a steady flight for the rig: a circle of radius R at speed V turning `turnDegS`, or straight
function flight(t, { V = 12.5, turnDegS = 0, bankDeg = 0, gammaDeg = 0, x0 = 0, y = 500, z0 = 0 } = {}) {
  const w = turnDegS * DEG, h = w * t;
  if (!w) return { x: x0, y, z: z0 - V * t, vx: 0, vy: 0, vz: -V, heading: 0, bank: bankDeg * DEG, gamma: gammaDeg * DEG };
  const R = V / w;
  return { x: x0 + R * (1 - Math.cos(h)), y, z: z0 - R * Math.sin(h), vx: V * Math.sin(h), vy: 0, vz: -V * Math.cos(h), heading: h, turn: w, bank: bankDeg * DEG, gamma: gammaDeg * DEG };
}
const rollOf = (o) => { const f = [o.target[0] - o.pos[0], o.target[1] - o.pos[1], o.target[2] - o.pos[2]], l = Math.hypot(f[0], f[2]); const rx = -f[2] / l, rz = f[0] / l; return Math.asin(Math.max(-1, Math.min(1, o.up[0] * rx + o.up[2] * rz))); };
const yawOf = (o) => Math.atan2(o.target[0] - o.pos[0], -(o.target[2] - o.pos[2]));
const pitchOf = (o) => Math.atan2(o.target[1] - o.pos[1], Math.hypot(o.target[0] - o.pos[0], o.target[2] - o.pos[2]));

test('the rig: 15 % of the bank in the view (at most 5°, none under Reduce Motion); the yaw never past 40°/s; a fixed lens; the up vector up', () => {
  const cam = createGliderCam(), env = { aspect: 16 / 9 };
  let o;
  for (let i = 0; i < 1200; i++) o = cam.step(1 / 60, flight(i / 60, { bankDeg: 30 }), null, env);
  assert.ok(Math.abs(rollOf(o) / DEG - 4.5) < 0.15, `roll ${rollOf(o) / DEG}`);
  assert.ok(o.up[1] > Math.cos((Math.abs(GCAM.chase.pitchDeg) + 6) * DEG), 'the camera is upright (only its look down and the roll tilt it)');
  for (let i = 0; i < 1200; i++) o = cam.step(1 / 60, flight(i / 60, { bankDeg: 40 }), null, env);
  assert.ok(Math.abs(rollOf(o) / DEG - 5) < 0.1, `capped roll ${rollOf(o) / DEG}`);
  const red = createGliderCam();
  for (let i = 0; i < 600; i++) o = red.step(1 / 60, flight(i / 60, { bankDeg: 30 }), null, { ...env, reduced: true });
  assert.ok(Math.abs(rollOf(o)) < 1e-9, 'reduced: no roll');
  // a heading step of 180°: the yaw rate never over 40°/s (20°/s reduced)
  for (const [reduced, cap] of [[false, 40], [true, 20]]) {
    const c2 = createGliderCam(); let was = null, max = 0;
    for (let i = 0; i < 600; i++) { const p = flight(0); p.heading = i < 60 ? 0 : Math.PI; const q = c2.step(1 / 60, p, null, { ...env, reduced }); const y = yawOf(q); if (was != null) max = Math.max(max, Math.abs(Math.atan2(Math.sin(y - was), Math.cos(y - was))) * 60 / DEG); was = y; }
    assert.ok(max <= cap + 0.5, `yaw rate ${max.toFixed(1)}°/s (cap ${cap})`);
  }
  assert.equal(o.fov, GCAM.chase.fov);
  cam.view('eye'); o = cam.step(1 / 60, flight(0), null, env); assert.equal(o.fov, GCAM.eye.fov); assert.equal(o.near, GCAM.eye.near);
});

test('the rig in a circle: the steady yaw lag about 9° at 26.7°/s, under 15°; the same path at 30, 60 and 120 Hz', () => {
  // the page hands the rig last frame's pose (placeCamera runs before the step): the pose at t − dt
  const run = (hz, s = 30) => { const cam = createGliderCam(); let o; for (let i = 1; i <= s * hz; i++) o = cam.step(1 / hz, flight((i - 1) / hz, { turnDegS: 26.7, bankDeg: 32 }), null, {}); return { o, f: flight(s, { turnDegS: 26.7 }) }; };
  const { o, f } = run(60), lag = Math.abs(Math.atan2(Math.sin(yawOf(o) - f.heading), Math.cos(yawOf(o) - f.heading))) / DEG;
  assert.ok(lag > 7 && lag < 15, `lag ${lag.toFixed(2)}°`);
  const a = run(30).o, b = run(120).o;
  assert.ok(Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]) < 0.05, 'eye path at 30 and 120 Hz');
});

test('the rig: the climb angle shows at 20 % (at most 4°); turbulence keeps under 30 % of the wing\'s fast heave; the eye over the ground', () => {
  const cam = createGliderCam(); let o;
  for (let i = 0; i < 1200; i++) o = cam.step(1 / 60, flight(i / 60, { gammaDeg: -10 }), null, {});
  assert.ok(Math.abs(pitchOf(o) / DEG - (GCAM.chase.pitchDeg - 2)) < 0.15, `pitch ${pitchOf(o) / DEG}`);
  const c2 = createGliderCam(); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 1200; i++) { const p = flight(i / 60); p.y += 0.5 * Math.sin(2 * Math.PI * 2 * i / 60); const q = c2.step(1 / 60, p, null, {}); if (i > 600) { lo = Math.min(lo, q.pos[1]); hi = Math.max(hi, q.pos[1]); } }
  assert.ok((hi - lo) / 2 <= 0.3 * 0.5 + 1e-3, `eye heave ±${((hi - lo) / 2).toFixed(3)} m of the wing's ±0.5 m`);
  // a wing 5 m over a 30° slope rising behind it: the eye 3 m or more over the ground, never closer than 8 m
  const slope = (x, z) => 100 + Math.max(0, z) * Math.tan(30 * DEG);
  const c3 = createGliderCam();
  for (let i = 0; i < 120; i++) o = c3.step(1 / 60, { ...flight(0, { y: 105 }), z: 0 }, null, { groundAt: slope });
  assert.ok(o.pos[1] - slope(o.pos[0], o.pos[2]) >= 3 - 1e-6, `eye ${(o.pos[1] - slope(o.pos[0], o.pos[2])).toFixed(2)} m over the ground`);
  assert.ok(Math.hypot(o.pos[0], o.pos[1] - 105, o.pos[2]) >= 8 - 1e-6);
});

test('the pilot\'s eye: a gust\'s quick heave of the airframe reaches the eye less 0.15 m of its bob (0.22 m under Reduce Motion), a slow climb in full', () => {
  for (const [reduced, cap] of [[false, 0.15], [true, 0.22]]) {
    const cam = createGliderCam(); cam.view('eye');
    let lo = Infinity, hi = -Infinity, off = 0;
    for (let i = 0; i < 1200; i++) {
      const p = flight(i / 60, { y: 300 }), bob = 0.4 * Math.sin(2 * Math.PI * 1.5 * i / 60); p.y += bob;
      const q = cam.step(1 / 60, p, null, { reduced });
      if (i > 600) { lo = Math.min(lo, q.pos[1] - (p.y - bob)); hi = Math.max(hi, q.pos[1] - (p.y - bob)); off = Math.max(off, Math.abs(q.pos[1] - p.y - GCAM.eye.at[1])); }
    }
    assert.ok((hi - lo) / 2 < 0.4 - cap + 0.02 && (hi - lo) / 2 > 0.4 - cap - 0.05, `${reduced ? 'reduced' : 'full'}: the eye bobs ±${((hi - lo) / 2).toFixed(3)} m of the airframe's ±0.4 m`);
    assert.ok(off <= cap + 0.13, 'never far from the seat');
  }
  // a steady climb of 3 m/s: the eye rides the airframe (no lag beyond the cap)
  const cam = createGliderCam(); cam.view('eye'); let q, p;
  for (let i = 0; i < 1200; i++) { p = flight(i / 60, { y: 300 + 3 * i / 60 }); q = cam.step(1 / 60, p, null, {}); }
  assert.ok(Math.abs(q.pos[1] - p.y - GCAM.eye.at[1]) <= 0.15 + 0.13);
});

test('the approach: near the ground the chase eases in to 11 m behind, 2.4 m over the wing and a near-level look; aloft it is as before', () => {
  const cam = createGliderCam(), env = { groundAt: () => 0, aspect: 16 / 9 }, at = (y, n) => { let o; for (let i = 0; i < n; i++) o = cam.step(1 / 60, flight(0, { y }), null, env); return o; };
  const behind = (o) => Math.hypot(o.pos[0], o.pos[2] - flight(0).vz / 60);   // from the pose carried forward by the frame
  let o = at(300, 600);
  assert.ok(Math.abs(behind(o) - GCAM.chase.back) < 0.05 && Math.abs(o.pos[1] - 300 - GCAM.chase.up) < 0.05, 'aloft: the chase\'s own distance behind and height');
  assert.ok(Math.abs(pitchOf(o) / DEG - GCAM.chase.pitchDeg) < 0.1);
  o = at(1, 1);
  assert.ok(behind(o) > GCAM.chase.back - 0.3 && o.pos[1] - 1 > GCAM.chase.up - 0.3, 'no jump: the approach eases in');
  o = at(1, 900);   // standing: the centre of gravity 1 m over the ground for 15 s
  assert.ok(Math.abs(behind(o) - GCAM.approach.back) < 0.1, `${behind(o).toFixed(2)} m behind`);
  assert.ok(Math.abs(o.pos[1] - 1 - GCAM.approach.up) < 0.05, `${(o.pos[1] - 1).toFixed(2)} m over the wing`);
  assert.ok(Math.abs(pitchOf(o) / DEG - GCAM.approach.pitchDeg) < 0.1, `pitch ${(pitchOf(o) / DEG).toFixed(2)}°`);
});

test('the chase frames the wing big enough to read as a wing and the lake under it: the span over a third of the width, the root chord over 40 px, the horizon in the top quarter', () => {
  const cam = createGliderCam(), W = 1280, H = 720; let o;
  for (let i = 0; i < 600; i++) o = cam.step(1 / 60, flight(i / 60, { y: 300 }), null, { aspect: W / H });
  const p = flight(10, { y: 300 }), f = [o.target[0] - o.pos[0], o.target[1] - o.pos[1], o.target[2] - o.pos[2]], fl = Math.hypot(...f), fw = f.map((v) => v / fl);
  const r = [-fw[2], 0, fw[0]], rl = Math.hypot(...r), rt = r.map((v) => v / rl), up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  const k = (H / 2) / Math.tan(o.fov / 2 * DEG);
  // a point in the wing's level frame (x starboard, y up, z aft; the heading's own) to the screen (px from the top left)
  const scr = (x, y, z) => { const h = p.heading, w = [p.x + x * Math.cos(h) - z * Math.sin(h), p.y + y, p.z + x * Math.sin(h) + z * Math.cos(h)], d = [w[0] - o.pos[0], w[1] - o.pos[1], w[2] - o.pos[2]];
    const zc = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]; return [W / 2 + k * (d[0] * rt[0] + d[2] * rt[2]) / zc, H / 2 - k * (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / zc]; };
  const L = scr(-HANG.spanM / 2, HANG.keelY, 0), R = scr(HANG.spanM / 2, HANG.keelY, 0);
  assert.ok((R[0] - L[0]) / W > 0.35, `the span ${(100 * (R[0] - L[0]) / W).toFixed(0)} % of the width`);
  const nose = scr(0, HANG.keelY, HANG.noseZ), tail = scr(0, HANG.keelY, HANG.noseZ + 1.96);
  assert.ok(Math.abs(tail[1] - nose[1]) > 40, `the root chord ${Math.abs(tail[1] - nose[1]).toFixed(0)} px tall`);
  const horizon = H / 2 - k * Math.tan(-Math.asin(fw[1]));
  assert.ok(horizon < H / 4 && horizon > 0, `the horizon ${horizon.toFixed(0)} px from the top`);
  assert.ok(nose[1] > H / 2, 'the wing under the middle, the lake around it');
});

test('the rig carries last frame\'s pose forward by this frame\'s dt (no judder at 30 fps)', () => {
  const cam = createGliderCam(), p = flight(1), o = cam.step(1 / 30, p, null, {});
  const back = Math.hypot(o.pos[0] - p.x, o.pos[2] - (p.z + p.vz / 30));
  assert.ok(Math.abs(back - GCAM.chase.back) < 1e-6, `the eye ${back} m behind the carried pose`);
});

test('the keys: a held key eases on and settles back to exactly 0 when let go; opposite keys cancel; the same at any frame rate', () => {
  const runAt = (hz) => {
    const r = createKeyRamp(), o = {}, xs = [];
    for (let i = 0; i < hz * 1.2; i++) { r.step(1 / hz, new Set(['KeyW']), o); xs.push(o.pitch); }
    const held = o.pitch;
    let n = 0; while (o.pitch !== 0 && n < hz * 3) { r.step(1 / hz, new Set(), o); n++; }
    return { held, back: n / hz, xs };
  };
  const [a, b, c] = [30, 60, 120].map(runAt);
  for (const r of [a, b, c]) {
    assert.ok(r.held > 0.97 && r.held <= 1, `held 1.2 s: ${r.held}`);
    assert.ok(r.back > 0.5 && r.back < 1.5, `back to exactly 0 in ${r.back} s`);
    assert.ok(r.xs.every((x, i) => i === 0 || x >= r.xs[i - 1]), 'never back while held');
  }
  assert.ok(Math.abs(a.held - c.held) < 1e-3 && Math.abs(a.back - c.back) <= 1 / 30 + 1e-9, `30 Hz and 120 Hz alike: ${a.held} ${c.held}, ${a.back} ${c.back} s`);
  const r = createKeyRamp(), o = {};
  for (let i = 0; i < 60; i++) r.step(1 / 60, new Set(['KeyA', 'KeyD']), o);
  assert.equal(o.roll, 0);
  for (let i = 0; i < 300; i++) r.step(1 / 60, new Set(['ArrowLeft']), o);
  assert.ok(o.roll < -0.99, `ArrowLeft held 5 s: ${o.roll}`);
});

test('the flying ear: louder and brighter with airspeed, thinner at the stall; no lap at 30 m over the water, no shore birds at 150 m', () => {
  const base = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1 }, hz: { wind: 1000 }, rate: { buffetDepth: 0.3 }, pan: { wind: 0.4, rig: 0.2 } });
  const at = (V, o = {}) => gliderWind(base(), { airspeed: V, vTrim: 12, vs: 10, hAgl: 300, overWater: true, ...o });
  assert.ok(Math.abs(at(12).gains.wind - 1) < 1e-9); assert.ok(Math.abs(at(20.8).gains.wind - 1.8) < 1e-9);
  assert.ok(at(15).gains.wind > at(12).gains.wind);
  assert.ok(Math.abs(20 * Math.log10(at(10).gains.wind / at(11.5).gains.wind * Math.pow(11.5 / 10, 1.2)) + 3.1) < 0.2, 'about −3 dB at the stall');
  assert.ok(at(10).hz.wind < at(12).hz.wind);
  assert.equal(at(12, { hAgl: 30 }).gains.lap, 0); assert.equal(at(12, { hAgl: 0 }).gains.lap, 1); assert.equal(at(12, { hAgl: 0, overWater: false }).gains.lap, 0);
  assert.equal(at(12, { hAgl: 150 }).gains.birds, 0); assert.equal(at(12, { hAgl: 30 }).gains.birds, 1);
  assert.ok(at(12, { edge: 1 }).rate.buffetDepth > at(12).rate.buffetDepth); assert.ok(at(12, { core: 1 }).rate.buffetDepth < at(12).rate.buffetDepth);
  assert.equal(at(12).pan.wind, 0);
});

test('the seam\'s beds: the played thing\'s ear on the input; the boat\'s input untouched', () => {
  const P = createPlayer();
  const thing = { active: false, beds: () => ({ earWind: 14, camDistMin: 2000, windAdjust: (o) => o }) };
  P.add('glider', thing);
  const inp = { earWind: 5, pan: 0.5, camDist: 20, windAdjust: null };
  assert.deepEqual(P.beds({ ...inp }), inp, 'on the boat: as it was');
  thing.active = true;
  const o = P.beds({ ...inp });
  assert.equal(o.earWind, 14); assert.equal(o.pan, 0); assert.equal(o.camDist, 2000); assert.equal(typeof o.windAdjust, 'function');
});

test('the eagle: guided onto the launch column at its height, circling there while the air is set; given back to v1\'s soaring after', () => {
  const S = createBirdSim({ terrain: { heightAt: () => 200 }, seed: 1 });
  S.setDaylight(50, [0, 1, 0]);
  const col = { x: 3000, z: -2000 };
  S.guide({ x: col.x, y: 700, z: col.z, side: 1, top: 720 });
  S.setAir(() => ({ x: col.x, z: col.z, top: 720 }));
  const e = S.find('eagle');
  let far = 0;
  for (let i = 0; i < 60 * 120; i++) { S.update(i / 60, [0, 500, 0]); if (i > 600) far = Math.max(far, Math.hypot(e.pos[0] - col.x, e.pos[2] - col.z)); }
  assert.ok(far < 2.5 * e.sp.flight.circleR, `the eagle kept within ${far.toFixed(0)} m of the column for 2 min`);
  assert.ok(S.guided); assert.equal(e.mode, 'soar');
  S.setAir(null);
  assert.ok(!S.guided);
});

test('the eagle guided onto her circle\'s time: it starts where it is put and goes round in about the 14.3 s her 30° circle takes', () => {
  const S = createBirdSim({ terrain: { heightAt: () => 200 }, seed: 1 });
  S.setDaylight(50, [0, 1, 0]);
  const col = { x: 3000, z: -2000 }, periodS = 14.3, at = 1.0;
  const e = S.guide({ x: col.x, y: 700, z: col.z, side: 1, top: 720, periodS, at });
  S.setAir(() => ({ x: col.x, z: col.z, top: 720 }));
  assert.ok(Math.abs(Math.atan2(e.pos[2] - col.z, e.pos[0] - col.x) - at) < 1e-9, 'it starts at the angle asked');
  let turned = 0, was = at;
  for (let i = 0; i < 60 * 60; i++) {
    S.update(i / 60, [0, 500, 0]);
    const a = Math.atan2(e.pos[2] - col.z, e.pos[0] - col.x); if (i >= 600) turned += Math.atan2(Math.sin(a - was), Math.cos(a - was)); was = a;
  }
  const took = (50 * 2 * Math.PI) / turned;   // over the last 50 s
  assert.ok(Math.abs(took - periodS) < 0.1 * periodS, `a circle in ${took.toFixed(1)} s`);
});

test('the guided eagle drifts with its column and holds its lead ahead of her round it', () => {
  const S = createBirdSim({ terrain: { heightAt: () => 200 }, seed: 1 });
  S.setDaylight(50, [0, 1, 0]);
  const periodS = 14.3, lead = 70 * DEG, w = 2 * Math.PI / periodS, R = 30;
  let cx = 3000, cz = -2000;
  const e = S.guide({ x: cx, y: 700, z: cz, side: 1, top: 720, periodS, at: 0, lead });
  let her = { x: cx, z: cz }, far = 0, sum = 0, n = 0;
  S.setAir(() => ({ x: cx, z: cz, top: 720, her }));
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60; cx += 9 / 60;   // the column drifting east at 9 m/s (a 17 kn afternoon); she circles it clockwise from above (+x toward +z)
    her = { x: cx + R * Math.cos(w * t + 1.0), z: cz + R * Math.sin(w * t + 1.0) };
    S.update(t, [0, 500, 0]);
    if (t > 20) {
      far = Math.max(far, Math.hypot(e.pos[0] - cx, e.pos[2] - cz));
      const d = Math.atan2(e.pos[2] - cz, e.pos[0] - cx) - Math.atan2(her.z - cz, her.x - cx); sum += Math.atan2(Math.sin(d), Math.cos(d)); n++;
    }
  }
  assert.ok(far < 2 * e.sp.flight.circleR, `the eagle kept within ${far.toFixed(0)} m of the drifting column`);
  assert.ok(Math.abs(sum / n - lead) < 30 * DEG, `its lead ${(sum / n / DEG).toFixed(0)}° (asked 70°)`);
});

test('the guided eagle climbs with her in a strong thermal, a little over her, and its planned place near her camera is kept', () => {
  const S = createBirdSim({ terrain: { heightAt: () => 200 }, seed: 1 });
  S.setDaylight(50, [0, 1, 0]);
  const col = { x: 3000, z: -2000 }, periodS = 14.3, R = 30, w = 2 * Math.PI / periodS;
  const e = S.guide({ x: col.x, y: 704, z: col.z, side: 1, top: 704, periodS, at: 0, lead: 30 * DEG });
  let y = 700, her = { x: col.x + R, z: col.z }, under = 0, near = Infinity, wide = 0;
  let climb = 0;   // her climb as the player reports it: over the last 10 s, so it lags her real 3 m/s
  S.setAir(() => ({ x: col.x, z: col.z, top: y + 4, her, climb }));
  for (let i = 0; i < 60 * 40; i++) {
    const t = i / 60; y += 3 / 60; climb += (3 - climb) * (1 - Math.exp(-1 / 600));   // she climbs 3 m/s
    her = { x: col.x + R * Math.cos(w * t), z: col.z + R * Math.sin(w * t) };
    const cam = [her.x - 18 * -Math.sin(w * t), y + 6, her.z - 18 * Math.cos(w * t)];   // 18 m behind her on her circle
    S.update(t, cam);
    if (t > 10) { under = Math.max(under, y - e.pos[1]); near = Math.min(near, Math.hypot(e.pos[0] - cam[0], e.pos[1] - cam[1], e.pos[2] - cam[2])); wide = Math.max(wide, Math.hypot(e.pos[0] - col.x, e.pos[2] - col.z)); }
  }
  assert.ok(under < 5, `the eagle fell ${under.toFixed(1)} m under her while she climbed 3 m/s`);
  assert.ok(near >= KEEP_M - 1e-6 && near < 60, `its nearest to her camera ${near.toFixed(1)} m (the birds' ${KEEP_M} m floor kept)`);
  assert.ok(wide < 60, `it stayed round the column, ${wide.toFixed(0)} m from it at most (the floor moves it out a little; a soft push would drive it off)`);
});

test('the boat\'s shuttle: a clear beam-reach leg, shorter where the shore is near, none where every way is shoal', () => {
  const deep = () => 30, L = clearLeg(deep, 0, 0, 0);
  assert.equal(L, SKIPPER_LOOP.legM);
  const shore = (x, z) => (z < -400 ? 1 : 30);   // land 400 m north
  assert.ok(clearLeg(shore, 0, 0, 0) < 400 && clearLeg(shore, 0, 0, 0) >= SKIPPER_LOOP.minM, `north toward the shore: ${clearLeg(shore, 0, 0, 0)} m`);
  assert.equal(clearLeg(() => 1, 0, 0, 0), 0);
});

test('the wing\'s mesh: the published span and area, the material slots it draws, finite, under 15,000 triangles (the trailing edge\'s eight columns a bay, the pod\'s rows for its folds and its faces round the body for a round outline up close; the 0.6 ms frame budget is the perf gate)', () => {
  const m = hangMesh();
  assert.ok(m.tris < 15000, `${m.tris} triangles`);
  let minX = Infinity, maxX = -Infinity; const slots = new Set();
  for (let i = 0; i < m.runs.near.count + m.runs.proxy.count; i++) { const x = m.data[i * VF]; if (!Number.isFinite(x)) assert.fail('NaN'); const sl = m.data[i * VF + 6]; slots.add(sl); if (sl <= SLOT.under) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); } }
  assert.ok(Math.abs(maxX - minX - HANG.spanM) < 0.05, `span ${(maxX - minX).toFixed(2)} m`);
  const [n, , , rt, , lt] = m.planform; const area = (HANG.spanM / 2) * ((rt[1] - n[1]) + (m.planform[2][1] - m.planform[1][1]));
  assert.ok(Math.abs(area - HANG.areaM2) < 0.01, `planform area ${area.toFixed(2)} m²`); assert.ok(lt);
  for (const s of Object.values(SLOT)) if (s < SLOT.cell) assert.ok(slots.has(s), `slot ${s} drawn`);   // from cell on: the paraglider's (para-mesh.test.mjs)
  const R = m.runs;
  assert.ok(R.proxy.first === R.near.count && R.proxy.count > 0 && R.near.count % 3 === 0 && R.proxy.count % 3 === 0, 'the pilot\'s stand-in right after the near level, whole triangles');
});

test('the wing\'s mesh is wound by its normals: each triangle faces the way its vertices\' normals point (the shader lights its front)', () => {
  const m = hangMesh(), d = m.data, P = (k) => [d[k * VF], d[k * VF + 1], d[k * VF + 2]];
  let bad = 0, n = 0;
  for (let t = 0; t < m.count; t += 3) {
    const a = P(t), b = P(t + 1), c = P(t + 2), e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(...g) < 1e-12) continue;
    let dot = 0; for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) dot += g[q] * d[(t + k) * VF + 3 + q];
    n++; if (dot < 0) bad++;
  }
  assert.equal(bad, 0, `${bad} of ${n} triangles wound against their normals`);
});

test('the profile\'s layers (?layers=, __velia.setLayers): without "glider" the wing, its pilot, its shadow, wires and motes are not drawn', async () => {
  const { GLIDER } = await import('../living/plugins/glider.js');
  const drawn = [];
  const g = { ready: true, play: { active: true }, render: { drawSolid: () => drawn.push('solid'), drawClear: () => drawn.push('clear') } };
  for (const on of [true, false]) {
    drawn.length = 0;
    const c = { L: { glider: on } };
    GLIDER.at['scene.solid2'](g, c, {}, {}, { race: false, uw: false }); GLIDER.at['scene.clear'](g, c, {}, {}, { race: false, uw: false });
    assert.deepEqual(drawn, on ? ['solid', 'clear'] : [], `the glider layer ${on ? 'on' : 'off'}`);
  }
});

// a standard-mapping pad: four axes, buttons by index pressed
const pad = (axes = [0, 0, 0, 0], down = []) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })) });
test('the gamepad: the left stick flies (x banks, up is faster) past a 0.12 dead zone; the right stick looks; Y, Menu and d-pad up are edges', () => {
  const prev = [], o = {};
  readGliderPad(pad([0.1, -0.1, 0, 0]), prev, 1 / 60, o);
  assert.deepEqual([o.roll, o.pitch, o.look], [0, 0, null], 'inside the dead zone: nothing');
  readGliderPad(pad([1, -1, 0.5, 0]), prev, 0.5, o);
  assert.equal(o.roll, 1); assert.equal(o.pitch, 1, 'the stick up: faster');
  assert.ok(o.look[0] > 0 && o.look[0] < GPAD.lookX * 0.5 && o.look[1] === 0, `look ${o.look}`);
  readGliderPad(pad([0, 0.6, 0, 0], [GPAD.viewBtn, GPAD.switchBtn]), prev, 1 / 60, o);
  assert.ok(o.pitch < 0 && o.view && o.switchDown && !o.switchUp && !o.menu, 'the stick down: slower; Y and d-pad up pressed');
  readGliderPad(pad([0, 0, 0, 0], [GPAD.viewBtn, GPAD.switchBtn]), prev, 1 / 60, o);
  assert.ok(!o.view && !o.switchDown && !o.switchUp, 'held: no second edge');
  readGliderPad(pad(), prev, 1 / 60, o);
  assert.ok(o.switchUp, 'd-pad up let go: T released');
  readGliderPad(pad([0, 0, 0, 0], [GPAD.menuBtn]), prev, 1 / 60, o);
  assert.ok(o.menu);
  readGliderPad(null, prev, 1 / 60, o);
  assert.deepEqual([o.roll, o.pitch, o.look, o.view, o.menu], [0, 0, null, false, false], 'no pad (or hands off): zeros');
});

test('the flying finger: the right half under the top bar; sideways banks and up is faster, full at 0.12 of the screen; lifted, nothing', () => {
  const W = 1180, H = 820, o = {};
  assert.ok(inFlyZone(900, 400, W, H) && !inFlyZone(400, 400, W, H) && !inFlyZone(900, 40, W, H) && !inFlyZone(900, H - 10, W, H));
  touchFly({ x0: 900, y0: 400, x: 900 + FLY.frac * W * 1.01, y: 400 - FLY.frac * H * 1.01 }, W, H, o);
  assert.deepEqual([o.roll, o.pitch], [1, 1], 'full at 0.12 of the screen');
  touchFly({ x0: 900, y0: 400, x: 900 + FLY.frac * W / 2, y: 400 }, W, H, o);
  assert.ok(o.roll > 0.2 && o.roll < 0.5 && o.pitch === 0, `half way: the pad's curve (${o.roll})`);
  touchFly({ x0: 900, y0: 400, x: 900 - FLY.frac * W * 2, y: 400 + FLY.frac * H * 1.01 }, W, H, o);
  assert.deepEqual([o.roll, o.pitch], [-1, -1], 'left and down: a left bank, slower (near the ground the flare)');
  touchFly({ x0: 900, y0: 400, x: 905, y: 398 }, W, H, o);
  assert.deepEqual([o.roll, o.pitch], [0, 0], 'a small wobble is inside the dead zone');
  touchFly(null, W, H, o);
  assert.deepEqual([o.roll, o.pitch], [0, 0]);
});

test('the hands add up: keys, pad and finger summed per axis and clamped to ±1', () => {
  const o = {};
  mergeHands(o, { roll: 1, pitch: 0 }, { roll: 0.5, pitch: -0.3 }, { roll: 0, pitch: -0.9 });
  assert.deepEqual([o.roll, o.pitch], [1, -1]);
  mergeHands(o, { roll: 0.4, pitch: 0.2 }, { roll: -0.1 }, {});
  assert.ok(Math.abs(o.roll - 0.3) < 1e-12 && Math.abs(o.pitch - 0.2) < 1e-12);
});

test('the menu card: a Glider row in the activity legend (its vignette, its line, the table\'s order), its caption and Launch', () => {
  const tabs = [...ledgerHtml().matchAll(/data-vb="(\w+)"[^>]*>(<svg class="vg"[^]*?<\/svg>)<span class="nm"><b>([^<]+)<\/b><i>([^<]+)<\/i>/g)].map((m) => ({ id: m[1], svg: m[2], name: m[3], sub: m[4] }));
  assert.deepEqual(tabs.map((t) => t.id), ['halcyon', 'tessie', 'glider'], 'the table\'s order');
  const g = tabs[2], r = activityRow('glider');
  assert.deepEqual([g.name, g.sub, g.svg], [r.label, r.sub, vignette(r)]);
  assert.match(r.caption, /near your start/, 'its caption: the crafts\' description (the strip shows the crafts)');
  assert.deepEqual(CRAFTS.map(([id]) => id).sort(), [...GLIDERS].sort(), 'the crafts are the settings\' gliders');
  assert.deepEqual(CRAFTS.map(([id]) => id), ['hang', 'sailplane', 'para'], 'the card\'s order: the two heroes first');
  assert.equal(r.go, 'Launch');
});

test('the first flight\'s lines: each kind a once-ever tip on the skipper\'s line, in the keys\' words and a finger\'s; the camera ▾ rows', () => {
  for (const t of Object.values(TIPS)) {
    assert.equal(LEAN_CLASS[t.kind], TIP_CLASS, `${t.kind}: a tip row`);
    assert.ok(t.keys && t.touch && (t.keys !== t.touch || t === TIPS.ring), `${t.kind}: both hands' words`);
  }
  assert.equal(TIPS.ring.keys, 'Fly through a ring to start its course.'); assert.equal(TIPS.ring.touch, TIPS.ring.keys, 'the ring\'s line names no key: the same for a finger');
  assert.match(TIPS.bank.keys, /^A and D/); assert.match(TIPS.bank.touch, /right/); assert.match(TIPS.flare.keys, /hold S/); assert.match(TIPS.flare.touch, /drag down/); assert.match(TIPS.dive.keys, /^W to dive/); assert.match(TIPS.brake.keys, /^Hold Space for the \{tool\}/); assert.match(TIPS.brake.touch, /second finger/);
  assert.deepEqual(viewsOf('hang').map((v) => v[0]), [...GCAM.views], 'the camera ▾ lists the rig\'s views');
});

test('the crash\'s silence: the rush and the wires cut with the crash (cut 1), half at 0.5, untouched without it', () => {
  const base = () => ({ gains: { wind: 1, lap: 1, birds: 1, loon: 1, rig: 0.5 }, hz: { wind: 1000 }, rate: { buffetDepth: 0.3 }, pan: { wind: 0, rig: 0 } });
  const at = (cut) => gliderWind(base(), { airspeed: 12, vTrim: 12, vs: 10, hAgl: 300, cut });
  assert.equal(at(1).gains.wind, 0); assert.equal(at(1).gains.rig, 0);
  assert.ok(Math.abs(at(0.5).gains.wind - 0.5) < 1e-9 && Math.abs(at(undefined).gains.wind - 1) < 1e-9);
});

test('the pad\'s A tries again: an edge, once per press', () => {
  const prev = [], o = {};
  readGliderPad(pad([0, 0, 0, 0], [GPAD.againBtn]), prev, 1 / 60, o);
  assert.equal(GPAD.againBtn, 0); assert.ok(o.again, 'A pressed');
  readGliderPad(pad([0, 0, 0, 0], [GPAD.againBtn]), prev, 1 / 60, o);
  assert.ok(!o.again, 'held: no second edge');
  readGliderPad(null, prev, 1 / 60, o);
  assert.ok(!o.again, 'hands off');
});

test('the pad\'s B skips the replay: an edge, once per press, apart from A', () => {
  const prev = [], o = {};
  readGliderPad(pad([0, 0, 0, 0], [GPAD.skipBtn]), prev, 1 / 60, o);
  assert.equal(GPAD.skipBtn, 1); assert.ok(o.skip && !o.again, 'B pressed');
  readGliderPad(pad([0, 0, 0, 0], [GPAD.skipBtn]), prev, 1 / 60, o);
  assert.ok(!o.skip, 'held: no second edge');
});
