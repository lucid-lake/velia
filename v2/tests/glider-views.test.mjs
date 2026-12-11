// The glider's camera views (v2/sim/gliderCam.js RIGS, v2/living/gliderPlayer.js viewsOf): each craft's 4-5 views in their C order,
// each view's placement rules on straight, turning and climbing flights over land, a slope and the lake (over the ground or the
// water, never inside the wing, its horizon within its limit), the paraglider's canopy and pilot in every one of its frames, the
// side view's slow sweep, the spectator's spot and its next one, and the C cycle in the player (kept across a relaunch and a craft).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGliderCam, RIGS, GCAM, GCAM_PARA, GCAM_SAIL, wingClear } from '../sim/gliderCam.js';
import { HORIZON } from '../sim/steadyCamera.js';
import { createGliderPlayer, viewsOf, VIEW_ROWS } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { LAUNCH } from '../sim/glider/launch.js';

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
function inFrame(o, w, margin = 0.95) {
  const f = [o.target[0] - o.pos[0], o.target[1] - o.pos[1], o.target[2] - o.pos[2]], fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const u = o.up, r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], rl = Math.hypot(...r);
  const uu = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [w[0] - o.pos[0], w[1] - o.pos[1], w[2] - o.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z <= 0) return false;
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / rl / z, y = (d[0] * uu[0] + d[1] * uu[1] + d[2] * uu[2]) / rl / z, ty = Math.tan(o.fov * DEG / 2);
  return Math.abs(y) <= ty * margin && Math.abs(x) <= ty * (16 / 9) * margin;
}
// whether the ground leaves the line from a to b clear by air m (n samples)
const clearLine = (ga, a, b, air = 0.5, n = 64) => { for (let i = 1; i < n; i++) { const t = i / n; if (ga(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t) + air > a[1] + (b[1] - a[1]) * t) return false; } return true; };
// the screen height (0 the frame's foot, 1 its top) of a point e rad over the level, seen in the frame's middle column (no roll)
const heightOf = (o, e) => (1 + Math.tan(e - pitchOf(o)) / Math.tan(o.fov * DEG / 2)) / 2;
const run = (K, view, fl, env, s = 12, hz = 60) => { const c = createGliderCam(K); c.view(view); let o; for (let i = 0; i < s * hz; i++) o = c.step(1 / hz, fl(i / hz), null, env); return { o, p: fl((s * hz - 1) / hz + 1 / hz), cam: c }; };
// the grounds: a lake at 0, a meadow 380 m up (the flight 20 m over it) and a 25° slope rising to the right of the track
const GROUNDS = {
  lake: { groundAt: () => -30, y: 400 },
  meadow: { groundAt: () => 380, y: 400 },
  slope: { groundAt: (x) => 360 + Math.max(0, x) * Math.tan(25 * DEG), y: 372 },
};
const FLIGHTS = { straight: {}, turn: { turnDegS: 18, bankDeg: 30 }, turnLeft: { turnDegS: -18, bankDeg: -30 }, climb: { gammaDeg: 6, bankDeg: 10, turnDegS: 6 }, dive: { gammaDeg: -12 } };
const ROLL_MAX = { chase: GCAM.chase.rollMaxDeg, eye: 30 * HORIZON.roll, tip: GCAM.tip.rollMaxDeg, front: 0, side: 0, ground: 0 };

test('each craft: 4 or 5 views in their C order, named in plain words; the paraglider has no pilot\'s eye (its canopy is overhead)', () => {
  assert.deepEqual([...GCAM.views], ['chase', 'eye', 'tip', 'side', 'ground']);
  assert.deepEqual([...GCAM_PARA.views], ['chase', 'tip', 'front', 'side', 'ground']);
  assert.deepEqual([...GCAM_SAIL.views], ['chase', 'eye', 'tip', 'side', 'ground']);
  assert.equal(RIGS.sailplane, GCAM_SAIL, 'the sailplane flies its own rig');
  assert.equal(viewsOf('sailplane')[0][2], 'sailplane', 'the sailplane\'s chase wears its mark');
  for (const [id, K] of Object.entries(RIGS)) {
    assert.ok(K.views.length >= 4 && K.views.length <= 5, `${id}: ${K.views.length} views`);
    assert.equal(K.views[0], 'chase', `${id}: the chase first`);
    const rows = viewsOf(id);
    assert.deepEqual(rows.map((r) => r[0]), [...K.views], `${id}: the camera ▾ lists the rig in its order`);
    for (const [v, word, icon] of rows) { assert.match(word, /^[A-Z][a-z]+$/, `${id} ${v}: one plain word`); assert.ok(icon, `${id} ${v}: an icon`); }
  }
  assert.equal(viewsOf('para')[0][2], 'paraglider', 'the paraglider\'s chase wears its mark');
  for (const v of Object.keys(VIEW_ROWS)) assert.ok(Object.values(RIGS).some((K) => K.views.includes(v)), `${v}: a row some craft flies`);
});

test('every view on every flight and ground: over the ground (3 m over land, a spectator standing, 1.5 m over the lake), never inside the wing, the horizon within its limit', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const view of K.views) for (const [gname, G] of Object.entries(GROUNDS)) for (const [fname, F] of Object.entries(FLIGHTS)) {
    const fl = (t) => flight(t, { ...F, y: G.y - (F.gammaDeg ?? 0) * 0 }), env = { ...ENV, groundAt: G.groundAt };
    const c = createGliderCam(K); c.view(view);
    let worstG = Infinity, worstW = Infinity, worstR = 0;
    for (let i = 0; i < 8 * 60; i++) {
      const p = fl(i / 60), o = c.step(1 / 60, p, null, env), carried = fl((i + 1) / 60);
      if (view !== 'eye') worstG = Math.min(worstG, o.pos[1] - Math.max(G.groundAt(o.pos[0], o.pos[2]) + (view === 'ground' ? K.spot.eyeM : 3), 1.5));   // the spectator stands
      worstW = Math.min(worstW, wingClear(K, o.pos, { ...carried, heading: p.heading + p.turn / 60 }));
      worstR = Math.max(worstR, Math.abs(rollOf(o)) / DEG);
    }
    const what = `${id} ${view}, ${fname} over the ${gname}`;
    if (view !== 'eye') assert.ok(worstG >= -1e-6, `${what}: ${worstG.toFixed(2)} m under the ground rule`);
    assert.ok(worstW >= (view === 'eye' ? 0.2 : 0.3), `${what}: ${worstW.toFixed(2)} m from the wing`);
    assert.ok(worstR <= ROLL_MAX[view] + 0.05, `${what}: roll ${worstR.toFixed(2)}° (limit ${ROLL_MAX[view]}°)`);
  }
});

test('the views\' pitch: front and side look near level at the craft (within 20°), the spectator never steeper than 40°, the tip down at the pilot', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const view of K.views) {
    const { o } = run(K, view, (t) => flight(t, { turnDegS: 18, bankDeg: 30 }), { ...ENV, groundAt: () => 0 });
    const pitch = pitchOf(o) / DEG;
    if (view === 'front' || view === 'side') assert.ok(Math.abs(pitch) <= 20, `${id} ${view}: pitch ${pitch.toFixed(1)}°`);
    if (view === 'ground') assert.ok(Math.abs(pitch) <= 40, `${id} ground: looking ${pitch.toFixed(1)}° up`);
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

test('a hillside behind the craft: the spectator keeps its long lens and the craft in the middle, the land filling the frame\'s lower third', () => {
  // the lake to the north, a mountain wall from 300 m south of the start: the spot ahead on the lake looks back at the craft against it
  const wall = (x, z) => (z > 300 ? 1200 : -30);
  for (const [id, K] of Object.entries(RIGS)) {
    const c = createGliderCam(K); c.view('ground');
    let o, p;
    const first = c.step(1 / 60, flight(0), null, { ...ENV, groundAt: wall }).fov;
    for (let i = 1; i < 6 * 60; i++) { p = flight(i / 60); o = c.step(1 / 60, p, null, { ...ENV, groundAt: wall }); }
    assert.ok(Math.abs(first - o.fov) < 1, `${id}: the cut's first frame already on the long lens (${first.toFixed(1)}° then ${o.fov.toFixed(1)}°)`);
    const craft = [p.x, p.y + K.spot.look[1], p.z], d = Math.hypot(craft[0] - o.pos[0], craft[1] - o.pos[1], craft[2] - o.pos[2]);
    const e = Math.atan2(craft[1] - o.pos[1], Math.hypot(craft[0] - o.pos[0], craft[2] - o.pos[2])), fit = Math.max(K.spot.fovMin, Math.min(K.spot.fovMax, 2 * Math.atan(K.spot.frameM / 2 / d) / DEG));
    assert.ok(e > 10 * DEG, `${id}: the craft ${(e / DEG).toFixed(0)}° up (the horizon rule would widen the lens)`);
    assert.ok(Math.abs(o.fov - fit) < 1, `${id}: the long lens kept (${o.fov.toFixed(1)}°, its frame's ${fit.toFixed(1)}°)`);
    assert.ok(Math.abs(heightOf(o, e) - 0.5) < 0.08, `${id}: the craft in the middle (${heightOf(o, e).toFixed(2)})`);
  }
});

test('the spectator\'s backdrop is land within 1.5 km of the spot (nearer cover renders with its forest; farther, hazed and flat), and a spot with one beats a nearer spot framing the craft against the sky', () => {
  const at0 = (y) => ({ ...flight(0), y });
  for (const [id, K] of Object.entries(RIGS)) {
    const near = createGliderCam(K); near.view('ground'); near.step(1 / 60, at0(120), null, { ...ENV, groundAt: (x, z) => (z > 300 ? 1200 : -30) });
    assert.equal(near.state.back, true, `${id}: a wall 300 m behind the craft is its backdrop`);
    const far = createGliderCam(K); far.view('ground'); far.step(1 / 60, at0(120), null, { ...ENV, groundAt: (x, z) => (z > 2400 ? 1200 : -30) });
    assert.equal(far.state.back, false, `${id}: a wall 2.4 km behind the craft is no backdrop`);
    // the craft 230 m over the lake, a mountain from 600 m east: from the west the spot sees the craft against it, ahead only the sky
    const side = createGliderCam(K); side.view('ground');
    const o = side.step(1 / 60, at0(200), null, { ...ENV, groundAt: (x) => (x > 600 ? 900 : -30) });
    assert.ok(side.state.back && o.pos[0] < -200, `${id}: the spot west of the craft, the mountain behind it (${o.pos.map((v) => v.toFixed(0))}, backdrop ${side.state.back})`);
  }
});

test('the spectator\'s change from the backdrop to the horizon\'s framing eases (the aim under 10°/s, the lens under 10°/s)', () => {
  // the craft climbs from 300 m out of its backdrop (a wall 660 m high from 300 m south), bobbing 2 m in the air
  const wall = (x, z) => (z > 300 ? 660 : -30), c = createGliderCam(GCAM); c.view('ground');
  let was = null, changes = 0, pitch = null, fov = null, dp = 0, df = 0;
  for (let i = 0; i < 30 * 60 && !c.due; i++) {
    const t = i / 60, p = { ...flight(t), y: 300 + 1.5 * t + 2 * Math.sin(2 * Math.PI * 0.7 * t), vy: 1.5 }, o = c.step(1 / 60, p, null, { ...ENV, groundAt: wall });
    if (was !== null && was !== c.state.back) changes++;
    if (pitch !== null) { dp = Math.max(dp, Math.abs(pitchOf(o) - pitch) / DEG * 60); df = Math.max(df, Math.abs(o.fov - fov) * 60); }
    was = c.state.back; pitch = pitchOf(o); fov = o.fov;
  }
  assert.equal(changes, 1, `one change of framing (${changes})`);
  assert.ok(dp < 10 && df < 10, `the aim at ${dp.toFixed(1)}°/s, the lens at ${df.toFixed(1)}°/s at most`);
});

// the crafts' spans seen broadside, m (render/: the hang glider's sail, the canopy's tip to tip, the sailplane's wing)
const SPAN = { hang: 9.9, para: 8.8, sailplane: 15 };
// the spectator's grounds: the lake under a low and a high craft, a meadow 20 m under it, a ridge, the lake 900 m under it
const SPOT_GROUNDS = { lakeLow: { groundAt: () => -30, y: 60 }, meadow: { groundAt: () => 380, y: 400 }, lake: { groundAt: () => -30, y: 400 },
  high: { groundAt: () => -30, y: 900 }, slope: GROUNDS.slope };
test('the spectator shows the craft at least 60 px across on a 1280×720 screen, on every ground, turning or flying straight away, until its next spot is due', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const [gname, G] of Object.entries(SPOT_GROUNDS)) for (const turn of [{ turnDegS: 4, bankDeg: 8 }, { turnDegS: 0, bankDeg: 0 }]) {
    const c = createGliderCam(K); c.view('ground');
    let small = Infinity, n = 0;
    for (let i = 0; i < 300 * 60 && !c.due; i++, n++) {
      const p = flight(i / 60, { ...turn, y: G.y }), o = c.step(1 / 60, p, null, { ...ENV, groundAt: G.groundAt });
      const q = flight((i + 1) / 60, { ...turn, y: G.y }), d = Math.hypot(q.x - o.pos[0], q.y + K.spot.look[1] - o.pos[1], q.z - o.pos[2]);
      small = Math.min(small, 720 * SPAN[id] / (2 * d * Math.tan(o.fov * DEG / 2)));
    }
    assert.ok(n > 60, `${id} over the ${gname}: ${n} frames`);
    assert.ok(small >= 60, `${id} over the ${gname}, ${G.y} m up: the span ${small.toFixed(0)} px at its smallest`);
  }
});

test('the spectator never looks up more than 40°, on every ground and at the sailplane\'s tow release, until its next spot is due: a craft too high over every near spot is framed on the sky from farther out', () => {
  const grounds = { ...SPOT_GROUNDS, tow: { groundAt: () => -30, y: LAUNCH.tow.upM } };
  // a gentle turn, and a thermal's tight circles drifting 5 m/s straight toward the spot the camera took
  const turn = (t, y) => flight(t, { turnDegS: 4, bankDeg: 8, y });
  const drift = (t, y, to) => { const p = flight(t, { turnDegS: 18, bankDeg: 30, y }), l = Math.hypot(to[0], to[2]), wx = 5 * to[0] / l, wz = 5 * to[2] / l; return { ...p, x: p.x + wx * t, z: p.z + wz * t, vx: p.vx + wx, vz: p.vz + wz }; };
  for (const [id, K] of Object.entries(RIGS)) for (const [gname, G] of Object.entries(grounds)) for (const fl of [turn, drift]) {
    const c = createGliderCam(K); c.view('ground');
    const to = c.step(1 / 60, flight(0, { turnDegS: 18, bankDeg: 30, y: G.y }), null, { ...ENV, groundAt: G.groundAt }).pos.slice();
    c.reset();
    let steep = 0, n = 0;
    for (let i = 0; i < 90 * 60 && !c.due; i++, n++) steep = Math.max(steep, pitchOf(c.step(1 / 60, fl(i / 60, G.y, to), null, { ...ENV, groundAt: G.groundAt })) / DEG);
    assert.ok(n > 60, `${id} over the ${gname}: ${n} frames`);
    assert.ok(steep <= 40.5, `${id} over the ${gname}, ${G.y} m up: looking ${steep.toFixed(1)}° up`);
    if (gname === 'high' || gname === 'tow') {
      const o = c.step(0, flight(0, { y: G.y }), null, { ...ENV, groundAt: G.groundAt }), r = Math.hypot(o.pos[0] - flight(0).x, o.pos[2] - flight(0).z);
      assert.ok(c.state.sky && r > Math.max(...K.spot.ringM), `${id} over the ${gname}: on the sky from ${r.toFixed(0)} m off`);
    }
  }
});

test('the spectator cuts rarely: flying straight over the lake at 300 to 700 m, at most 2 new spots in 2 minutes (a spot the craft would pass steeply overhead is never taken); a craft too high for any spot keeps one', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const y of [300, 400, 450, 500, 700, 2500]) {
    const c = createGliderCam(K); c.view('ground');
    let cuts = 0;
    for (let i = 0; i < 120 * 60; i++) { c.step(1 / 60, flight(i / 60, { y }), null, { ...ENV, groundAt: () => -30 }); if (c.due) { cuts++; c.reset(); } }
    assert.ok(cuts <= (y > 1000 ? 0 : 2), `${id}, ${y} m up: ${cuts} new spots in 2 minutes`);
  }
});

test('the spectator keeps the sun behind it: a craft flying north under a sun in the south is seen from a spot looking away from the sun', () => {
  const sun = { x: 0, y: 0.7, z: 0.71 };   // the south, 45° up
  for (const [id, K] of Object.entries(RIGS)) for (const y of [60, 400]) {
    const c = createGliderCam(K); c.view('ground');
    const o = c.step(1 / 60, flight(0, { y }), null, { ...ENV, groundAt: () => -30, sun });
    const dx = -o.pos[0], dz = -o.pos[2], l = Math.hypot(dx, dz), toward = (dx * sun.x + dz * sun.z) / l / Math.hypot(sun.x, sun.z);
    assert.ok(toward <= 0.35, `${id}, ${y} m up: the spot looks ${toward.toFixed(2)} of the way toward the sun (${o.pos.map((v) => v.toFixed(0))})`);
  }
});

test('the spectator keeps some ground in the frame where the craft\'s size allows it (the horizon at least skyH over the foot), else the craft in the middle against the sky, never higher than topK', () => {
  for (const [id, K] of Object.entries(RIGS)) for (const [gname, G] of Object.entries(SPOT_GROUNDS)) {
    const c = createGliderCam(K); c.view('ground');
    let low = 1, high = 0, out = 0, mid = 0;
    for (let i = 0; i < 12 * 60; i++) {
      const p = flight(i / 60, { turnDegS: 6, bankDeg: 10, y: G.y }), o = c.step(1 / 60, p, null, { ...ENV, groundAt: G.groundAt });
      const q = flight((i + 1) / 60, { turnDegS: 6, bankDeg: 10, y: G.y }), craft = [q.x, q.y + K.spot.look[1], q.z];
      const e = Math.atan2(craft[1] - o.pos[1], Math.hypot(craft[0] - o.pos[0], craft[2] - o.pos[2]));
      if (c.state.sky) { if (i > 120) mid = Math.max(mid, Math.abs(heightOf(o, e) - 0.5)); } else low = Math.min(low, heightOf(o, 0));
      high = Math.max(high, heightOf(o, e));
      if (!inFrame(o, craft, 0.9)) out++;
    }
    const what = `${id} over the ${gname}, ${G.y} m up`;
    // over the lake 400 or 900 m under the craft no spot within 560 m can show the lake and the craft 60 px across together: the long
    // lens frames it in the middle against the sky
    assert.equal(c.state.sky, gname === 'lake' || gname === 'high', `${what}: framed against the sky`);
    assert.ok(low >= K.spot.skyH - 0.02, `${what}: the horizon ${low.toFixed(2)} of the frame over its foot`);
    assert.ok(mid < 0.08, `${what}: against the sky the craft ${mid.toFixed(2)} off the middle`);
    assert.ok(high <= K.spot.topK + 0.04, `${what}: the craft as high as ${high.toFixed(2)} of the frame`);
    assert.equal(out, 0, `${what}: ${out} frames with the craft out of the frame`);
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

test('the spectator: a spot near the track that sees the craft over a hill, over the treetops or on a beach, a steady size on the screen, due when the craft is far, a new spot after the reset', () => {
  // a ridge 95 m high left of the track, 190 to 260 m ahead: it hides the craft from the spot the search would pick without it (400 m
  // out, 20° left of the track), so the spot is one that sees the craft past it
  const ridge = (x, z) => (x > -120 && x < -40 && z < -190 && z > -260 ? 395 : 300);
  const c = createGliderCam(GCAM); c.view('ground');
  const fl = (t) => flight(t, { y: 420 }), env = { ...ENV, groundAt: ridge };
  let o = c.step(1 / 60, fl(0), null, env);
  const spot = o.pos.slice();
  assert.ok(spot[1] >= ridge(spot[0], spot[2]) + GCAM.spot.eyeM - 1e-6, 'on the ground, not in it');
  assert.ok(clearLine(ridge, spot, [0, 420.7, 0], 0.9), `the spot (${spot.map((v) => v.toFixed(0))}) sees the craft over the ridge`);
  const d0 = Math.hypot(spot[0], spot[2]);
  assert.ok(d0 > 150 && d0 < 600, `${d0.toFixed(0)} m off`);
  assert.ok(Math.abs(Math.atan2(420.7 - spot[1], d0) / DEG) < 25, 'near the craft\'s height, not under it');
  const sizes = [];
  let dueAt = null;
  for (let i = 1; i < 200 * 60 && dueAt == null; i++) {
    o = c.step(1 / 60, fl(i / 60), null, env);
    const p = fl(i / 60), d = Math.hypot(p.x - o.pos[0], p.y + 0.7 - o.pos[1], p.z - o.pos[2]);
    assert.deepEqual(o.pos, spot, 'the spot holds');
    if (i > 240 && o.fov > GCAM.spot.fovMin + 0.5 && o.fov < GCAM.spot.fovWide - 0.5) sizes.push(GCAM.spot.frameM / (2 * d * Math.tan(o.fov * DEG / 2)));
    if (c.due) dueAt = d;
  }
  assert.ok(dueAt != null && dueAt > GCAM.spot.farM - 20, `due at ${dueAt?.toFixed(0)} m`);
  // a steady size (the lens widened for the horizon while the craft is high over the spot: a share of its frame, held)
  assert.ok(sizes.length > 100 && Math.max(...sizes) / Math.min(...sizes) < 1.3, `the craft's size on the screen ${Math.min(...sizes).toFixed(2)}–${Math.max(...sizes).toFixed(2)} of its frame`);
  c.reset(); o = c.step(1 / 60, fl(200), null, env);
  assert.ok(!c.due && Math.hypot(o.pos[0] - fl(200).x, o.pos[2] - fl(200).z) <= Math.max(...GCAM.spot.ringM) + 1, 'a new spot on the ring round the craft');
  // a forest everywhere but a beach: on the beach at eye height; in the forest, over the treetops
  const beach = (x, z) => Math.hypot(x - 300, z + 200) < 60, kindAt = (x, z) => (beach(x, z) ? 'sand' : 'trees');
  const c3 = createGliderCam(GCAM); c3.view('ground'); o = c3.step(1 / 60, flight(0, { y: 75 }), null, { ...ENV, groundAt: () => 40, kindAt });
  assert.ok(beach(o.pos[0], o.pos[2]) ? Math.abs(o.pos[1] - 40 - GCAM.spot.eyeM) < 1e-6 : o.pos[1] >= 40 + GCAM.spot.treeTopM - 1e-6, `on the beach or over the trees (${o.pos.map((v) => v.toFixed(0))})`);
  const c4 = createGliderCam(GCAM); c4.view('ground'); o = c4.step(1 / 60, flight(0, { y: 75 }), null, { ...ENV, groundAt: () => 40, kindAt: () => 'trees' });
  assert.ok(o.pos[1] >= 40 + GCAM.spot.treeTopM - 1e-6, `over the treetops (${o.pos[1].toFixed(1)} m)`);
  // a hilltop at the craft's height 500 m off beats a nearer spot on the plain 120 m under it: the craft against the hills, level
  const hill = (x, z) => Math.hypot(x - 321, z + 383) < 80, c7 = createGliderCam(GCAM); c7.view('ground');
  o = c7.step(1 / 60, flight(0, { y: 420 }), null, { ...ENV, groundAt: (x, z) => (hill(x, z) ? 418 : 300), kindAt: () => 'sand' });
  assert.ok(hill(o.pos[0], o.pos[2]), `on the hilltop (${o.pos.map((v) => v.toFixed(0))})`);
  // land 200 m up, a craft 420 m up: of the spots on the rings the one looking up least (the farthest ring's), not a nearer, steeper one
  const c5 = createGliderCam(GCAM); c5.view('ground'); o = c5.step(1 / 60, flight(0, { y: 420 }), null, { ...ENV, groundAt: () => 200, kindAt: () => 'sand' });
  const up = Math.atan2(420.7 - o.pos[1], Math.hypot(o.pos[0], o.pos[2])) / DEG;
  assert.ok(up <= Math.atan2(220.7 - GCAM.spot.eyeM, Math.max(...GCAM.spot.ringM)) / DEG + 0.5, `the spot looks ${up.toFixed(1)}° up at the craft`);
  // a craft 500 m up over the plain: the spot on the farthest near ring (560 m: no farther while land may show, where the haze would
  // flatten it); 600 m up, steeper than 40° from every near spot: a spot on the sky's far ring, the craft framed on the sky alone
  for (const [y, ring, sky] of [[440, 560, false], [600, GCAM.spot.skyRingM[0], true]]) {
    const c2 = createGliderCam(GCAM); c2.view('ground'); o = c2.step(1 / 60, flight(0, { y }), null, { ...ENV, groundAt: () => 0 });
    const r2 = Math.hypot(o.pos[0], o.pos[2]);
    assert.ok(Math.abs(r2 - ring) < 1 && (c2.state.sky || !sky), `${y} m up: ${r2.toFixed(0)} m off (on the sky: ${c2.state.sky})`);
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

test('the spectator\'s next spot comes under the dip when it is due', () => {
  const { G, veils } = player({ id: 'hang' });
  G.swap(); frames(G, 40);
  G.setView('ground'); frames(G, 40);
  assert.equal(G.view().view, 'ground');
  const n = veils.length, cam = G.cam;
  cam.state.due = true; frames(G, 30);
  assert.equal(veils[n]?.[0], 1, 'the dip falls'); assert.equal(cam.due, false, 'a new spot placed');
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

test('the spectator frames the sky, not far haze: on a lone hilltop at the craft\'s height over the open lake the frame\'s foot would meet nothing within 1.5 km', () => {
  const hill = (x, z) => Math.hypot(x + 137, z + 376) < 60, ga = (x, z) => (hill(x, z) ? 400 : -30);
  for (const [id, K] of Object.entries(RIGS)) {
    const c = createGliderCam(K); c.view('ground');
    const o = c.step(1 / 60, flight(0, { y: 420 }), null, { ...ENV, groundAt: ga, kindAt: () => 'sand' });
    assert.ok(hill(o.pos[0], o.pos[2]), `${id}: on the hilltop (${o.pos.map((v) => v.toFixed(0))})`);
    assert.equal(c.state.sky, true, `${id}: the long lens on the sky`);
  }
});

test('the spectator\'s change between the horizon and the sky happens once as the craft climbs through it, bobbing in the air', () => {
  for (const [id, K] of Object.entries(RIGS)) {
    const c = createGliderCam(K); c.view('ground');
    let was = null, changes = 0;
    for (let i = 0; i < 40 * 60 && !c.due; i++) {
      const t = i / 60, p = { ...flight(t, { y: 30 }), y: 30 + 1.5 * t + 1.5 * Math.sin(2 * Math.PI * 0.5 * t), vy: 1.5 };
      c.step(1 / 60, p, null, { ...ENV, groundAt: () => -30 });
      if (was !== null && was !== c.state.sky) changes++;
      was = c.state.sky;
    }
    assert.ok(changes <= 1, `${id}: ${changes} changes`);
  }
});

test('the spectator over the forest sees the craft over the treetops, not through the trees uphill of it', () => {
  // a forested, flat-topped knoll 60 m high and 240 m across in a forested bowl 600 m across, the craft 65 m over the knoll's top:
  // from the bowl's floor round the knoll the line to the craft would clear the knoll's ground but run through its trees
  const knoll = (d) => (d > 300 ? 600 : 300 + 60 * Math.max(0, 1 - (d / 120) ** 4));
  const grounds = { knoll: (x, z) => knoll(Math.hypot(x, z)) };
  for (const [id, K] of Object.entries(RIGS)) for (const [gname, ga] of Object.entries(grounds)) {
    const c = createGliderCam(K); c.view('ground');
    const env = { ...ENV, groundAt: ga, kindAt: () => 'trees' };
    const p = flight(0, { y: 425 }), o = c.step(1 / 60, p, null, env);
    const canopy = (x, z) => ga(x, z) + K.spot.treeTopM - 5;
    assert.ok(clearLine(canopy, o.pos, [p.x, p.y + K.spot.look[1], p.z], 0.9, 256), `${id} over the ${gname}: the treetops between (${o.pos.map((v) => v.toFixed(0))})`);
  }
});
