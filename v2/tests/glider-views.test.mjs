// The glider's camera views (v2/sim/gliderCam.js RIGS, v2/living/gliderPlayer.js viewsOf): each craft's 4 views in their C order,
// each view's placement rules on straight, turning and climbing flights over land, a slope and the lake (over the ground or the
// water, never inside the wing, its horizon within its limit), the paraglider's canopy and pilot in every one of its frames, the
// side view's slow sweep, and the C cycle in the player (kept across a relaunch and a craft).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGliderCam, RIGS, GCAM, GCAM_PARA, GCAM_SAIL, wingClear } from '../sim/gliderCam.js';
import { HORIZON } from '../sim/steadyCamera.js';
import { createGliderPlayer, viewsOf, VIEW_ROWS } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { LAUNCH } from '../sim/glider/launch.js';
import { activityRows } from '../engine/activities.js';
import { MARKS } from '../ui/activityMarks.js';

const DEG = Math.PI / 180;
const ENV = { aspect: 16 / 9 };
// a steady flight: straight or a turn at turnDegS, a bank and a climb angle, at height y
function flight(t, { V = 12, turnDegS = 0, bankDeg = 0, gammaDeg = 0, y = 400 } = {}) {
  const w = turnDegS * DEG, h = w * t, vy = V * Math.sin(gammaDeg * DEG);
  if (!w) return { x: 0, y: y + vy * t, z: -V * t, vx: 0, vy, vz: -V, heading: 0, turn: 0, bank: bankDeg * DEG, gamma: gammaDeg * DEG };
  const R = V / w;
  return { x: R * (1 - Math.cos(h)), y: y + vy * t, z: -R * Math.sin(h), vx: V * Math.sin(h), vy, vz: -V * Math.cos(h), heading: h, turn: w, bank: bankDeg * DEG, gamma: gammaDeg * DEG };
}
const rollOf = (o) => { const f = [o.target[0] - o.pos[0], o.target[1] - o.pos[1], o.target[2] - o.pos[2]], l = Math.hypot(f[0], f[2]); const rx = -f[2] / l, rz = f[0] / l; return Math.asin(Math.max(-1, Math.min(1, o.up[0] * rx + o.up[2] * rz))); };
const pitchOf = (o) => Math.atan2(o.target[1] - o.pos[1], Math.hypot(o.target[0] - o.pos[0], o.target[2] - o.pos[2]));
// the craft's frame point l (x starboard, y up, z aft) in the world for pose q
function at(l, q) {
  const ch = Math.cos(q.heading), sh = Math.sin(q.heading), cb = Math.cos(q.bank), sb = Math.sin(q.bank), cg = Math.cos(q.gamma), sg = Math.sin(q.gamma);
  const x1 = l[0] * cb + l[1] * sb, y1 = -l[0] * sb + l[1] * cb, y2 = y1 * cg - l[2] * sg, z2 = y1 * sg + l[2] * cg;
  return [q.x + x1 * ch - z2 * sh, q.y + y2, q.z + x1 * sh + z2 * ch];
}
// whether world point w is inside the frame (fov vertical, 16:9), with a margin share of the half sizes
function inFrame(o, w, margin = 0.95, aspect = 16 / 9) {
  const f = [o.target[0] - o.pos[0], o.target[1] - o.pos[1], o.target[2] - o.pos[2]], fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const u = o.up, r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], rl = Math.hypot(...r);
  const uu = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [w[0] - o.pos[0], w[1] - o.pos[1], w[2] - o.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z <= 0) return false;
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / rl / z, y = (d[0] * uu[0] + d[1] * uu[1] + d[2] * uu[2]) / rl / z, ty = Math.tan(o.fov * DEG / 2);
  return Math.abs(y) <= ty * margin && Math.abs(x) <= ty * aspect * margin;
}
// whether the ground leaves the line from a to b clear by air m (n samples)
const clearLine = (ga, a, b, air = 0.5, n = 64) => { for (let i = 1; i < n; i++) { const t = i / n; if (ga(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t) + air > a[1] + (b[1] - a[1]) * t) return false; } return true; };
const run = (K, view, fl, env, s = 12, hz = 60) => { const c = createGliderCam(K); c.view(view); let o; for (let i = 0; i < s * hz; i++) o = c.step(1 / hz, fl(i / hz), null, env); return { o, p: fl((s * hz - 1) / hz + 1 / hz), cam: c }; };
// the grounds: a lake at 0, a meadow 380 m up (the flight 20 m over it) and a 25° slope rising to the right of the track
const GROUNDS = {
  lake: { groundAt: () => -30, y: 400 },
  meadow: { groundAt: () => 380, y: 400 },
  slope: { groundAt: (x) => 360 + Math.max(0, x) * Math.tan(25 * DEG), y: 372 },
};
const FLIGHTS = { straight: {}, turn: { turnDegS: 18, bankDeg: 30 }, turnLeft: { turnDegS: -18, bankDeg: -30 }, climb: { gammaDeg: 6, bankDeg: 10, turnDegS: 6 }, dive: { gammaDeg: -12 } };
const ROLL_MAX = { chase: GCAM.chase.rollMaxDeg, eye: 30 * HORIZON.roll, tip: GCAM.tip.rollMaxDeg, front: 0, side: 0 };

test('each craft: 4 views in their C order, named in plain words; the paraglider has no pilot\'s eye (its canopy is overhead)', () => {
  assert.deepEqual([...GCAM.views], ['chase', 'eye', 'tip', 'side']);
  assert.deepEqual([...GCAM_PARA.views], ['chase', 'tip', 'front', 'side']);
  assert.deepEqual([...GCAM_SAIL.views], ['chase', 'eye', 'tip', 'side']);
  assert.equal(RIGS.sailplane, GCAM_SAIL, 'the sailplane flies its own rig');
  assert.equal(viewsOf('sailplane')[0][2], 'sailplane', 'the sailplane\'s chase wears its mark');
  for (const [id, K] of Object.entries(RIGS)) {
    assert.equal(K.views.length, 4, `${id}: ${K.views.length} views`);
    assert.equal(K.views[0], 'chase', `${id}: the chase first`);
    const rows = viewsOf(id);
    assert.deepEqual(rows.map((r) => r[0]), [...K.views], `${id}: the camera ▾ lists the rig in its order`);
    for (const [v, word, icon] of rows) { assert.match(word, /^[A-Z][a-z]+$/, `${id} ${v}: one plain word`); assert.ok(icon, `${id} ${v}: an icon`); }
  }
  assert.equal(viewsOf('para')[0][2], 'paraglider', 'the paraglider\'s chase wears its mark');
  for (const v of Object.keys(VIEW_ROWS)) assert.ok(Object.values(RIGS).some((K) => K.views.includes(v)), `${v}: a row some craft flies`);
});

test('every view on every flight and ground: over the ground (3 m over land, 1.5 m over the lake), never inside the wing, the horizon within its limit', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const view of K.views) for (const [gname, G] of Object.entries(GROUNDS)) for (const [fname, F] of Object.entries(FLIGHTS)) {
    const fl = (t) => flight(t, { ...F, y: G.y - (F.gammaDeg ?? 0) * 0 }), env = { ...ENV, groundAt: G.groundAt };
    const c = createGliderCam(K); c.view(view);
    let worstG = Infinity, worstW = Infinity, worstR = 0;
    for (let i = 0; i < 8 * 60; i++) {
      const p = fl(i / 60), o = c.step(1 / 60, p, null, env), carried = fl((i + 1) / 60);
      if (view !== 'eye') worstG = Math.min(worstG, o.pos[1] - Math.max(G.groundAt(o.pos[0], o.pos[2]) + 3, 1.5));
      worstW = Math.min(worstW, wingClear(K, o.pos, { ...carried, heading: p.heading + p.turn / 60 }));
      worstR = Math.max(worstR, Math.abs(rollOf(o)) / DEG);
    }
    const what = `${id} ${view}, ${fname} over the ${gname}`;
    if (view !== 'eye') assert.ok(worstG >= -1e-6, `${what}: ${worstG.toFixed(2)} m under the ground rule`);
    assert.ok(worstW >= (view === 'eye' ? 0.2 : 0.3), `${what}: ${worstW.toFixed(2)} m from the wing`);
    assert.ok(worstR <= ROLL_MAX[view] + 0.05, `${what}: roll ${worstR.toFixed(2)}° (limit ${ROLL_MAX[view]}°)`);
  }
});

test('the views\' pitch: front and side look near level at the craft (within 20°), the tip down at the pilot', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const view of K.views) {
    const { o } = run(K, view, (t) => flight(t, { turnDegS: 18, bankDeg: 30 }), { ...ENV, groundAt: () => 0 });
    const pitch = pitchOf(o) / DEG;
    if (view === 'front' || view === 'side') assert.ok(Math.abs(pitch) <= 20, `${id} ${view}: pitch ${pitch.toFixed(1)}°`);
    if (view === 'tip') assert.ok(pitch < 0 && pitch > -50, `${id} tip: ${pitch.toFixed(1)}°`);
  }
});

test('the paraglider\'s every view frames the canopy and the pilot together; the hang glider\'s outside views frame its pilot and keel', () => {
  const canopy = [[0, 7.6, 0.5], [-3.6, 6.5, 0.5], [3.6, 6.5, 0.5]], pilot = [[0, 0.6, 0.1], [0, -0.6, 0.1]];
  for (const [fname, F] of Object.entries(FLIGHTS)) for (const view of GCAM_PARA.views) {
    const { o, p } = run(GCAM_PARA, view, (t) => flight(t, F), { ...ENV, groundAt: () => 0 }, 20);
    const q = { ...p, heading: p.heading };
    // the tip camera's own (near) half of the canopy runs out of its frame past the lens, the arc curving away from it
    for (const l of [...canopy.filter((c) => view !== 'tip' || c[0] >= 0), ...pilot]) assert.ok(inFrame(o, at(l, q)), `para ${view}, ${fname}: [${l}] in the frame`);
  }
  for (const view of GCAM.views.filter((v) => v !== 'eye')) {
    const { o, p } = run(GCAM, view, (t) => flight(t, FLIGHTS.turn), { ...ENV, groundAt: () => 0 }, 20);
    for (const l of [[0, 0, 0], [0, 1.3, -1.2], [0, 1.3, 1.1]]) assert.ok(inFrame(o, at(l, p)), `hang ${view}: [${l}] in the frame`);
  }
  // the sailplane's outside views: its cockpit and its tail (the wingtip's camera looks along the wing at the cockpit)
  for (const view of GCAM_SAIL.views.filter((v) => v !== 'eye')) {
    const { o, p } = run(GCAM_SAIL, view, (t) => flight(t, FLIGHTS.turn), { ...ENV, groundAt: () => 0 }, 20);
    for (const l of [[0, 0.2, -1.2], ...(view === 'tip' ? [] : [[0, 0.9, 4]])]) assert.ok(inFrame(o, at(l, p)), `sailplane ${view}: [${l}] in the frame`);
  }
});

test('front and side keep a clear line to the craft: a hill between pulls them in, and they ease back out once it is past', () => {
  // a wall 20 m over the flight, 10 to 13 m to the right of the track, for the first 150 m of it; the flight 400 m up over a 300 m floor
  const wall = (x, z) => (x > 10 && x < 13 && z > -150 ? 420 : 300);
  for (const [id, K] of Object.entries(RIGS)) for (const view of ['front', 'side'].filter((v) => K.views.includes(v))) {
    const c = createGliderCam(K); c.view(view);
    let blocked = 0, far = 0;
    for (let i = 0; i < 40 * 60; i++) {
      const p = flight(i / 60), o = c.step(1 / 60, p, null, { ...ENV, groundAt: wall });
      const q = flight((i + 1) / 60), craft = [q.x, q.y + K[view].look[1], q.z];
      if (i > 0 && !clearLine(wall, o.pos, craft)) blocked++;
      if (i / 60 > 36) far = Math.max(far, Math.hypot(o.pos[0] - craft[0], o.pos[2] - craft[2]));
    }
    assert.equal(blocked, 0, `${id} ${view}: ${blocked} frames with the wall between`);
    assert.ok(far > K[view].dist * 0.9, `${id} ${view}: back out to ${far.toFixed(1)} m once past`);
  }
});

test('the side view sweeps slowly (about 4°/s at most) between its azimuths; under Reduce Motion it holds still beside the craft', () => {
  for (const K of Object.values(RIGS)) for (const reduced of [false, true]) {
    const c = createGliderCam(K); c.view('side');
    let was = null, max = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 90 * 60; i++) {
      const p = flight(i / 60), o = c.step(1 / 60, p, null, { ...ENV, reduced });
      const az = Math.atan2(o.pos[0] - p.x, -(o.pos[2] - (p.z + p.vz / 60))) / DEG;   // off the nose, clockwise
      if (was != null) max = Math.max(max, Math.abs(az - was) * 60);
      lo = Math.min(lo, az); hi = Math.max(hi, az); was = az;
    }
    if (reduced) assert.ok(hi - lo < 0.5, `reduced: held at ${lo.toFixed(1)}°`);
    else {
      assert.ok(max <= 4.5, `the sweep at ${max.toFixed(2)}°/s`);
      assert.ok(lo < K.side.azDeg[0] + 8 && hi > K.side.azDeg[1] - 8, `from ${lo.toFixed(0)}° to ${hi.toFixed(0)}°`);
    }
  }
});

const DT = 1 / 60, sun = createSun();
function player(craft) {
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const veils = [];
  const G = createGliderPlayer({ B, height: () => 50, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update() {} }), services: () => null, reduced: () => false,
    veil: (op, s) => veils.push([op, s]), headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', birds: () => null, heli: () => null,
    craft: () => craft.id, setCraft: (id) => { craft.id = id; } });
  return { G, veils };
}
const frames = (G, n) => { for (let i = 0; i < n; i++) { G.camera(DT, {}, null); G.step(DT); } };
const press = (G) => { G.hold(['KeyC']); frames(G, 1); G.hold([]); frames(G, 40); };

test('the sailplane starts in the cockpit without changing the other craft defaults', () => {
  const { G } = player({ id: 'sailplane' });
  assert.ok(G.swap().ok); frames(G, 40);
  assert.equal(G.view().view, 'eye');
  for (const id of ['para', 'hang', 'sailplane']) {
    assert.ok(G.switchCraft(id)); frames(G, 60);
    assert.equal(G.view().view, id === 'sailplane' ? 'eye' : 'chase');
  }
  press(G);
  assert.equal(G.view().view, 'tip');
  G.setView('chase'); frames(G, 40);
  G.again(); frames(G, 60);
  assert.equal(G.view().view, 'chase');
  G.switchCraft('hang'); frames(G, 60);
  G.switchCraft('sailplane'); frames(G, 60);
  assert.equal(G.view().view, 'chase', 'an explicit view survives switching back');
});

test('C cycles the craft\'s views in order under the dip, back to the chase; the view kept across a relaunch, a return and the other craft', () => {
  const craft = { id: 'hang' }, { G, veils } = player(craft);
  assert.ok(G.swap().ok); frames(G, 40);
  assert.equal(G.view().view, 'chase');
  const seen = [];
  for (let i = 0; i < GCAM.views.length; i++) { const n = veils.length; press(G); seen.push(G.view().view); assert.equal(veils[n]?.[0], 1, 'each change under the dip'); }
  assert.deepEqual(seen, [...GCAM.views.slice(1), 'chase'], 'C walks the order and wraps');
  press(G); press(G); assert.equal(G.view().view, 'tip');
  G.again(); frames(G, 60); assert.equal(G.view().view, 'tip', 'kept across the end card\'s Launch');
  G.back(); frames(G, 60); G.swap(); frames(G, 60); assert.equal(G.view().view, 'tip', 'kept across T and back');
  craft.id = 'para'; frames(G, 60);
  assert.equal(G.craft.polar.id, 'para'); assert.equal(G.view().view, 'tip', 'the same view on the paraglider');
  press(G); assert.equal(G.view().view, 'front', 'the paraglider\'s own next view');
  assert.deepEqual(G.views.map((v) => v[0]), [...GCAM_PARA.views], 'the camera ▾ lists the paraglider\'s views');
  craft.id = 'hang'; frames(G, 60); assert.equal(G.view().view, 'tip', 'front has no hang-glider twin: the view in its place in the order');
});

test('the first flight is the hang glider; the end card\'s craft button launches again in the craft pressed, saved for the next Launch; its plain Launch keeps the craft', () => {
  const first = player({ id: undefined }).G;
  assert.ok(first.swap().ok); frames(first, 40);
  assert.equal(first.stats().craftId, 'hang', 'no craft picked yet: the hang glider');
  const craft = { id: 'hang' }, { G } = player(craft);
  assert.ok(G.swap().ok); frames(G, 40);
  assert.equal(G.stats().craftId, 'hang');
  G.again('para'); frames(G, 60);
  assert.equal(craft.id, 'para', 'the pick saved');
  assert.equal(G.stats().craftId, 'para', 'flying the paraglider');
  G.again(); frames(G, 60);
  assert.equal(G.stats().craftId, 'para', 'Launch keeps it');
});

test('the top bar\'s craft switch: aloft, the next craft flies on from the same place and heading under the veil, on the approach (under 60 m over the surface) raised to 150 m over the ground, the sailplane never under its tow release; saved as the card\'s pick; on the ground, a fresh Launch', () => {
  const craft = { id: 'hang' }, { G, veils } = player(craft);
  assert.equal(G.craftId, null, 'not flying: no craft on the bar');
  assert.ok(G.swap().ok); frames(G, 40);
  assert.deepEqual(G.crafts.map((r) => r[0]), ['hang', 'sailplane', 'para'], 'the card\'s three crafts in its order (the two heroes first)');
  assert.ok(G.crafts.every(([, word, mark]) => word && MARKS[mark]), 'each with its word and mark');
  assert.equal(new Set(G.crafts.map((r) => r[2]).concat(activityRows().find((r) => r.id === 'glider').glyph)).size, 4, 'each craft\'s own mark, none the activity button\'s beside it');
  assert.equal(G.craftId, 'hang');
  // high over the meadow (50 m up): the paraglider takes over where the hang glider is
  G.place({ x: 300, y: 900, z: -200, heading: 1.2 }); frames(G, 2);
  const before = { ...G.stats().craft }, n = veils.length;
  assert.ok(G.switchCraft('para'));
  assert.equal(G.switchCraft('sailplane'), false, 'a second press while the veil falls is dropped');
  assert.equal(veils[n]?.[0], 1, 'under the veil');
  frames(G, 30);
  const after = G.stats();
  assert.equal(craft.id, 'para', 'saved as the pick'); assert.equal(after.craftId, 'para'); assert.equal(G.craftId, 'para');
  assert.ok(Math.hypot(after.craft.x - before.x, after.craft.z - before.z) < 15 && Math.abs(after.craft.y - before.y) < 15, `the same place (${JSON.stringify(before)} → ${JSON.stringify(after.craft)})`);
  assert.ok(Math.abs(after.craft.heading - before.heading) < 5, `the same heading (${before.heading}° → ${after.craft.heading}°)`);
  // on a ridge line's height, 80 m over the ground (60 m or more over the crowns or the ground): the craft flies on at that height
  G.place({ x: 300, y: 50 + 80, z: -200, heading: 0 }); frames(G, 2);
  assert.ok(G.switchCraft('hang')); frames(G, 30);
  assert.ok(Math.abs(G.stats().craft.y - 130) < 3, `the hang glider at ${G.stats().craft.y} m (it was at 130 m)`);
  assert.ok(G.switchCraft('para')); frames(G, 30);
  // low on the approach: raised to 150 m over the ground; the sailplane to its tow release
  G.place({ x: 300, y: 50 + 30, z: -200, heading: 0 }); frames(G, 2);
  assert.ok(G.switchCraft('hang')); frames(G, 30);
  assert.ok(Math.abs(G.stats().craft.y - (50 + LAUNCH.clearM)) < 3, `the hang glider at ${G.stats().craft.y} m (the ground 50 m)`);
  assert.ok(G.switchCraft('sailplane')); frames(G, 30);
  assert.equal(G.stats().craftId, 'sailplane');
  assert.ok(Math.abs(G.stats().craft.y - LAUNCH.tow.upM) < 5, `the sailplane at ${G.stats().craft.y} m (its tow release ${LAUNCH.tow.upM} m)`);
  assert.equal(G.switchCraft('sailplane'), false, 'the craft flown: no switch');
  // down on the meadow: a fresh Launch in the next craft
  G.place({ x: 300, y: 50.5, z: -200, heading: 0 }); frames(G, 400);
  assert.notEqual(G.stats().state, 'aloft', 'landed');
  assert.ok(G.switchCraft('hang')); frames(G, 40);
  const L = G.stats();
  assert.equal(L.craftId, 'hang'); assert.equal(L.state, 'aloft', 'a fresh Launch'); assert.ok(L.craft.y - 50 >= LAUNCH.clearM, `aloft at ${L.craft.y} m`);
});

test('sailplane gaze leads turns symmetrically, settles straight and yields to manual look', () => {
  const cam = createGliderCam(GCAM_SAIL);
  cam.view('eye');
  function glance(rate, dt, look = null, reduced = false) {
    const pose = flight(0, { turnDegS: rate, bankDeg: rate * 2 });
    const { pos, target } = cam.step(dt, pose, look, { reduced });
    return Math.atan2(target[0] - pos[0], pos[2] - target[2]) / DEG - rate * dt;
  }
  function hold(rate, fps) {
    let angle;
    for (let i = 0; i < fps; i++) angle = glance(rate, 1 / fps);
    return angle;
  }
  assert.ok(Math.abs(hold(0.9, 60)) < 1e-8);
  const right = hold(20, 30);
  assert.ok(right > 7 && right < 8);
  cam.reset();
  const left = hold(-20, 120);
  assert.ok(Math.abs(left + right) < 1e-8);
  assert.ok(Math.abs(glance(-20, 0, [-DEG, 0]) - left - 1) < 1e-8);
  assert.ok(Math.abs(hold(-20, 60) - left - 1) < 1e-8);
  cam.reset();
  assert.ok(Math.abs(glance(20, 0)) < 1e-8);
  hold(20, 60);
  assert.ok(Math.abs(hold(0, 60)) < 0.4);
  assert.ok(Math.abs(glance(20, 1 / 60, null, true)) < 1e-8);
  cam.view('chase'); cam.view('eye');
  assert.ok(Math.abs(glance(0, 0)) < 1e-8);
});

test('seated sailplane glance follows the bank, stops at the shoulder and returns to the nose', () => {
  const dir = o => o.target.map((x, i) => (x - o.pos[i]) / 10);
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  for (const side of [-1, 1]) {
    const cam = createGliderCam(GCAM_SAIL);
    cam.view('eye');
    const p = flight(0, { bankDeg: 35 });
    const forward = dir(cam.step(1 / 60, p, null, ENV));
    const wing = cam.step(1 / 60, p, [-side * Math.PI / 2, 0], ENV);
    const look = dir(wing);
    assert.ok(side * look[0] > 0.7);
    assert.ok(side * (look[1] - forward[1]) < -0.1, 'look down on the low side, up on the high side');
    assert.ok(Math.abs(dot(look, wing.up)) < 1e-6);
    const stop = dir(cam.step(1 / 60, p, [-side * 9, 0], ENV));
    assert.ok(side * stop[0] > 0.7 && stop[2] < 0.22, 'cannot wrap into the headrest');
    let centre;
    for (let i = 0; i < 600; i++) centre = cam.step(1 / 60, p, null, ENV);
    assert.ok(dot(dir(centre), forward) > 0.999);
  }
});

test('sailplane side orbit retains the full span on both banks and narrow windows', () => {
  for (const aspect of [16 / 9, 4 / 3, 0.65]) for (const bankDeg of [0, -30, 30, -45, 45]) {
    const cam = createGliderCam(GCAM_SAIL);
    cam.view('side');
    for (let i = 0; i <= 600; i++) {
      const pose = flight(0, { bankDeg, V: 0 });
      const o = cam.step(0.1, pose, null, { aspect });
      for (const side of [-1, 1]) {
        const tip = at([side * 7.5, 0.58, 0], pose);
        assert.ok(inFrame(o, tip, 0.94, aspect), 'aspect '+aspect+', bank '+bankDeg+', side '+side+', step '+i);
      }
    }
  }
});
