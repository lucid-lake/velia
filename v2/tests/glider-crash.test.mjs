// The crash as shown (v2/living/gliderCrash.js with v2/sim/glider/replay.js, tumble.js and crashFx.js): the hit's motion, the replay
// at a third of its speed from a tripod that never moves, the word over it, the settling, the wave and the card on the crash's own clock;
// any key skips the replay; Reduce Motion cuts plainly to a still; a cut crash shows no wing after its contact, but a course's never cuts. A fuzz of 200 crashes of
// all three crafts over hills, a lake and real-sized stands: the camera is never under the crowns or the ground (1 m), and the tripod
// sees the whole line in. The particles and the voices: closed form, the counts the brief names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrashShow, CRASH_SHOW, liveFov } from '../living/gliderCrash.js';
import { createPoseRing, sideCamera, REPLAY, replayFov } from '../sim/glider/replay.js';
import { crashFx, FX } from '../sim/glider/crashFx.js';
import { crashPlan } from '../audio/gliderCrashSound.js';
import { createCanopyTop } from '../sim/glider/canopyTop.js';
import { createLanding } from '../sim/glider/landing.js';
import { createCraft, stepFrame, poseOf, rho } from '../sim/glider/flight.js';
import { POLARS, steadyGlide } from '../sim/glider/polars.js';
import { packBits } from '../forest/format.js';
import { mulberry32 } from '../../src/sim/core/rng.js';

const DT = 1 / 60, STILL = { wx: 0, wy: 0, wz: 0, dw: 0 };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
// the test's own line of sight (not replay.js clearSight): marched every 0.25 m from the lens to q, never under the surface, but for the
// last REPLAY.losEndM where the craft meets the crowns or the ground
function sees(e, q, surfaceAt) {
  const d = Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]);
  for (let s = 0.25; s < d - REPLAY.losEndM; s += 0.25) {
    const u = s / d;
    if (e[1] + (q[1] - e[1]) * u < surfaceAt(e[0] + (q[0] - e[0]) * u, e[2] + (q[2] - e[2]) * u)) return false;
  }
  return true;
}

// a world: rolling hills with a steep face, a lake in the low ground, stands of 10–40 m trees on the land (the forest's records)
const height = (x, z) => 30 + 40 * Math.sin(x / 210) * Math.cos(z / 260) + 25 * Math.max(0, Math.sin((x + z) / 90)) - 0.04 * x;
function world() {
  const r = mulberry32(77), recs = [];
  for (let z = -900; z < 900; z += 9) for (let x = -900; x < 900; x += 9) {
    const jx = x + 7 * r(), jz = z + 7 * r(), y = height(jx, jz);
    if (y < 1 || Math.sin(jx / 70) * Math.cos(jz / 55) < -0.2) continue;   // the lake, and the gaps between stands
    recs.push([jx, jz, y, 10 + 30 * r(), 2 + 3 * r()]);
  }
  const u = new Uint32Array(recs.length * 4), f = new Float32Array(u.buffer);
  recs.forEach(([x, z, y, h, rr], k) => { f[4 * k] = x; f[4 * k + 1] = z; f[4 * k + 2] = y; u[4 * k + 3] = packBits(h, rr, 0, false); });
  const top = createCanopyTop({ height, cover: { coverOf: (x, z, o) => Object.assign(o, { forest: 0, urban: 0, rock: 0, known: true }) } });
  top.setTrees(u);
  return top;
}
const kindAt = (x, z) => { const h = height(x, z); if (h < 0) return 'water'; const e = 20, s = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e); return s > 0.6 ? 'rock' : 'meadow'; };

// fly a craft until its landing machine says crash, keeping the drawn poses: → { end, pose, vel, ring, t } or null (a calm end)
function crashOf(top, polar, { x, z, up, heading, ctl }) {
  const y = top.at(x, z) + up + polar.footM;
  const c = createCraft(polar, { p: { x, y, z }, heading, speedMs: steadyGlide(polar, polar.clTrim, rho(y)).speedMs, w: { x: 0, y: 0, z: 0 } });
  const lm = createLanding({ height, kindAt, canopy: top }), ring = createPoseRing(), pose = {};
  let t = 0;
  for (let i = 0; i < 40 * 60; i++) {
    stepFrame(c, ctl(t), STILL, (a, b) => Math.max(0, height(a, b)), DT); t += DT;
    poseOf(c, pose);
    const rec = { craft: polar.id, x: pose.x, y: pose.y, z: pose.z, heading: pose.heading, pitch: pose.pitch, bank: pose.bank, n: 1, V: pose.airspeed, upright: 0, swing: { roll: 0, pitch: 0 }, brake: [0, 0] };
    const e = lm.step(c, DT, t);
    if (lm.state === 'crash') return { end: lm.end, pose: rec, vel: [c.v.x, c.v.y, c.v.z], ring, t, polar };
    if (e && lm.state !== 'aloft' && lm.state !== 'flare') return null;
    ring.push(t, rec);
  }
  return null;
}
// run a show to its card (or 30 s), checking each frame's camera; → the frames' records
function run(top, k, { reduced = false, skipAt = null } = {}) {
  const show = createCrashShow({ surfaceAt: (x, z) => top.at(x, z), height });
  show.begin({ end: k.end, pose: k.pose, vel: k.vel, ring: k.ring, t: k.t, cam: null, view: 'chase', reduced, polar: k.polar });
  const frames = [], cam = {}, pose = {};
  let t = k.t;
  for (let i = 0; i < 30 * 60 && !show.cardDue; i++) {
    if (skipAt != null && i === skipAt) show.skip();
    show.step(DT, t += DT);
    const c = show.camera(cam, DT), p = show.pose(pose);
    frames.push({ phase: show.phase, replay: show.stats().replay, tc: show.stats().tc, pos: [...c.pos], pose: p ? { ...p } : null, wave: p?.wave ?? 0, word: show.stats().word });
  }
  return { show, frames };
}

test('the timeline: the hit moving live, the replay at a third of its speed from a still tripod with the word, the settling, the wave at 2 s, the card at 2.6 s', () => {
  const top = world();
  // a hang glider at W full, 6 m over the crowns, into a stand
  let k = null;
  for (let x = -600; x < 600 && !k; x += 37) k = crashOf(top, POLARS.hang, { x, z: 0, up: 6, heading: Math.PI / 2, ctl: () => ({ pitch: 1, roll: 0 }) });
  assert.ok(k, 'a crash'); assert.equal(k.end.cut, false);
  const { show, frames } = run(top, k);
  const phases = [...new Set(frames.map((f) => f.phase))];
  assert.deepEqual(phases, ['live', 'replay', 'rest']);
  const live = frames.filter((f) => f.phase === 'live'), rep = frames.filter((f) => f.phase === 'replay');
  near(live.length * DT, REPLAY.liveS, 2 * DT, 'the hit shown live');
  near(rep.length * DT, (Math.min(REPLAY.preS, k.t - k.ring.span[0]) + REPLAY.postS) / REPLAY.speed, 3 * DT, 'the replay at a third');
  const before = Math.min(REPLAY.preS, k.t - k.ring.span[0]);
  const hit = Math.round(before / (REPLAY.speed * DT));
  near(rep[hit].replay, before / (before + REPLAY.postS), 0.003, 'contact stays on its beat');
  assert.ok(rep.every((f, i) => !i || f.replay >= rep[i - 1].replay), 'forward throughout the ramp');
  assert.ok(rep[hit + 12].replay - rep[hit].replay < rep[12].replay * 0.7, 'dwell at impact');
  assert.ok(rep.every((f) => f.word === show.word && f.pos.every((v, i) => v === rep[0].pos[i])), 'the tripod never moves; the word over it');
  assert.ok(frames.filter((f) => f.phase === 'rest').every((f) => f.pos.every((v, i) => v === rep[0].pos[i])), 'nor after it');
  const wave = frames.find((f) => f.wave > 0);
  near(wave.tc, CRASH_SHOW.waveS, 2 * DT, 'the wave'); near(frames.at(-1).tc, CRASH_SHOW.cardS, 2 * DT, 'the card');
  // the hit moves the craft live (not a frozen stop), and it has settled by the card
  const moved = Math.hypot(live.at(-1).pose.x - live[0].pose.x, live.at(-1).pose.y - live[0].pose.y, live.at(-1).pose.z - live[0].pose.z);
  assert.ok(moved > 0.3, `the craft moves through the hit: ${moved.toFixed(2)} m in the live ${REPLAY.liveS} s`);
  assert.ok(frames.at(-1).pose.V < 0.5, `settled by the card: ${frames.at(-1).pose.V.toFixed(2)} m/s`);
  // a key in the replay skips to the rest
  const s2 = run(top, k, { skipAt: live.length + 30 });
  assert.ok(s2.frames.length < frames.length - 200, 'skipped');
});

test('Reduce Motion: no replay, a plain cut to the still tripod with the word until the card; a cut crash shows no wing after the contact', () => {
  const top = world();
  let k = null;
  for (let x = -600; x < 600 && !k; x += 37) k = crashOf(top, POLARS.hang, { x, z: 0, up: 6, heading: Math.PI / 2, ctl: () => ({ pitch: 1, roll: 0 }) });
  const r = run(top, k, { reduced: true });
  assert.deepEqual([...new Set(r.frames.map((f) => f.phase))], ['live', 'still', 'rest']);
  assert.ok(r.frames.filter((f) => f.phase === 'still').every((f) => f.word), 'the word over the still');
  // a cut crash (an open pilot into a crown over 80 km/h): the replay at once, ending before the contact, then nothing drawn
  let s = null;
  for (let x = -600; x < 600 && !s; x += 37) s = crashOf(top, POLARS.sailplane, { x, z: 100, up: 8, heading: Math.PI / 2, ctl: () => ({ pitch: 1, roll: 0 }) });
  assert.equal(s?.end.cut, false, 'the sailplane\'s crash is shown (its pilot in a closed cockpit)');
  s = { ...s, end: { ...s.end, cut: true } };
  const c = run(top, s);
  assert.equal(c.frames[0].phase, 'replay', 'the replay at once');
  assert.ok(c.frames.filter((f) => f.phase === 'replay').every((f) => f.pose && Math.hypot(f.pose.x - s.pose.x, f.pose.z - s.pose.z) > 0.5), 'never the contact');
  assert.ok(c.frames.filter((f) => f.phase === 'rest').every((f) => f.pose === null), 'no wing after it');
  assert.ok(c.show.cardDue);
});

test('a fuzz of 200 crashes, every craft: the camera never under the crowns or the ground; the tripod sees the line in; each hit at rest within 5 m', () => {
  const top = world(), r = mulberry32(2026), crafts = [POLARS.hang, POLARS.para, POLARS.sailplane];
  let n = 0, tries = 0, frames = 0, worst = Infinity, hidden = 0, replays = 0;
  const far = [];
  const kinds = {};
  while (n < 200 && tries < 4000) {
    tries++;
    const polar = crafts[tries % 3], pitch = r() < 0.6 ? 1 : r() * 2 - 1, roll = r() < 0.5 ? 0 : r() * 2 - 1, turnAt = 3 * r();
    const k = crashOf(top, polar, { x: -700 + 1400 * r(), z: -700 + 1400 * r(), up: 2 + 40 * r(), heading: 2 * Math.PI * r(), ctl: (t) => ({ pitch, roll: t > turnAt ? roll : 0 }) });
    if (!k) continue;
    n++; kinds[k.end.cause] = (kinds[k.end.cause] ?? 0) + 1;
    const { frames: F, show } = run(top, k);
    // the hit ends within 5 m of the contact (of the wingtip or the wing panel a branch caught: the wing yaws round it; of the
    // sailplane's half span: its 15 m wing yaws round and its fuselage slides on), never under the ground
    if (!k.end.cut) {
      const r = show.stopPose(4, {}), d = Math.hypot(r.x - k.pose.x, r.z - k.pose.z), tip = /^(tip|joint)/.test(show.stats().tumble.caught ?? '') || polar.id === 'sailplane';
      if (!(d <= 5 + (tip ? polar.spanM / 2 : 0) && r.y >= Math.max(0, height(r.x, r.z)) - 1.5)) far.push(`${n} ${polar.id} ${k.end.cause}: ${d.toFixed(1)} m off, ${(r.y - height(r.x, r.z)).toFixed(1)} m up`);
    }
    for (const f of F) {
      frames++;
      const gap = f.pos[1] - top.at(f.pos[0], f.pos[2]);
      worst = Math.min(worst, gap);
      assert.ok(gap >= 1, `crash ${n} (${polar.id}, ${k.end.cause}) ${f.phase}: the camera ${gap.toFixed(2)} m over the surface`);
      // the craft's middle, wherever it is not buried in a crown deeper than a line of sight reaches (a pilot hanging inside one, the
      // sailplane slid down under its neighbours' crowns: the highest crown within 2 m round it)
      const mid = f.pose && [f.pose.x, f.pose.y + polar.wingUpM / 2, f.pose.z];
      if (f.phase === 'replay') replays++;
      const cover = mid && Math.max(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => top.at(mid[0] + (k < 8 ? 2 * Math.cos(k * Math.PI / 4) : 0), mid[2] + (k < 8 ? 2 * Math.sin(k * Math.PI / 4) : 0))));
      if (f.phase === 'replay' && mid && mid[1] >= cover - REPLAY.losEndM / 2 && !sees(f.pos, mid, (x, z) => top.at(x, z))) hidden++;
    }
  }
  assert.equal(n, 200, `${n} crashes in ${tries} tries`);
  assert.ok(Object.keys(kinds).length >= 3, JSON.stringify(kinds));
  assert.ok(frames > 200 * 60, `${frames} frames`);
  // a hit's way on through the crowns can leave no place that sees all of it: at most 1 replay frame in 2000 out of sight
  assert.ok(hidden <= replays / 2000, `${hidden} of ${replays} replay frames with the craft out of the tripod's sight`);
  assert.deepEqual(far, [], 'every hit at rest within 5 m of its contact, over the ground');
  console.log(`# 200 crashes ${JSON.stringify(kinds)}, ${frames} frames, the camera at least ${worst.toFixed(2)} m over the surface`);
});

test('the tripod: beside the line, clear of the surface by 3 m, every point of the line in clear sight; else high over the contact', () => {
  const flat = () => 0, path = [[0, 10, 0], [10, 8, 0], [20, 6, 0], [30, 4, 0]];
  const cam = sideCamera(path, [1, 0], flat);
  assert.ok(Math.abs(cam.pos[2]) >= REPLAY.dist[0] * 0.99, 'to the side');
  assert.ok(path.every((q) => sees(cam.pos, q, flat)));
  // a wall of crowns 60 m tall all round but the line's own slot: nothing beside it sees in; behind the contact, high, seeing it all
  const wall = (x, z) => (Math.abs(z) < 3 ? 0 : 60);
  const hi = sideCamera(path, [1, 0], wall);
  assert.ok(hi.pos[1] - wall(hi.pos[0], hi.pos[2]) >= 40 && path.every((q) => sees(hi.pos, q, wall)), `behind and high: ${hi.pos}`);
  // a slot too narrow to see down: it rises until it does
  const deep = (x, z) => (Math.abs(z) < 0.5 && x > 25 ? 0 : x > 5 ? 60 : 0);
  const up = sideCamera(path, [1, 0], deep);
  assert.ok(path.every((q) => sees(up.pos, q, deep)) || up.pos[1] >= 200, `rises: ${up.pos}`);
});

test('the particles: a burst of needles and twigs from a crown, a dust puff for 1.2 s, the splash (a few soft drops, one foam sheet) never under the lake; deterministic', () => {
  const out = new Float32Array(256 * 4), at = { x: 0, y: 20, z: 0 }, kindOf = (i) => Math.floor(out[4 * i + 3] / 2);
  for (const [kind, F] of Object.entries(FX)) {
    const n = crashFx(kind, 0.5, at, out, 0, 256), again = new Float32Array(256 * 4), all = F.n + (F.column?.n ?? 0) + (F.foam ? 1 : 0);
    crashFx(kind, 0.5, at, again, 0, 256);
    assert.ok(n > 0.6 * F.n && n <= all, `${kind}: ${n}`); assert.deepEqual([...out.slice(0, 4 * n)], [...again.slice(0, 4 * n)], `${kind}: the same each time`);
    for (let i = 0; i < n; i++) assert.ok([F.kind, F.twigKind, F.foam?.kind].includes(kindOf(i)), `${kind}: its shader kind (${kindOf(i)})`);
    const life = Math.max(F.s, F.column?.s ?? 0, F.foam ? F.foam.from + F.foam.s : 0);
    assert.equal(crashFx(kind, life + 0.5, at, out, 0, 256), 0, `${kind}: gone after its life`);
  }
  // the splash: a few drops (never a snowfall of them) and a short column thrown up over 2 m at 0.5 s; then one foam sheet on the
  // water, its edge spreading past 5 m by 3 s, fading
  const sp = new Float32Array(256 * 4), on = (t) => { const n = crashFx('water', t, { x: 0, y: 0, z: 0 }, sp, 0, 256); return Array.from({ length: n }, (_, i) => ({ y: sp[4 * i + 1], kind: Math.floor(sp[4 * i + 3] / 2), a: sp[4 * i + 3] % 2 })); };
  const drops = (t) => on(t).filter((q) => q.kind === FX.water.kind);
  assert.ok(Math.max(...drops(0.5).map((q) => q.y)) > 2, 'the column thrown up');
  assert.ok(Math.max(...[0.1, 0.3, 0.5, 0.8].map((t) => drops(t).length)) <= 24 && drops(0.3).every((q) => q.a <= 0.6), 'a few soft drops');
  const sheet = (t) => on(t).filter((q) => q.kind === FX.water.foam.kind);
  assert.equal(sheet(0.1).length, 0, 'no foam before it lands'); assert.equal(sheet(3).length, 1, 'one foam sheet');
  assert.ok(sheet(3)[0].y > 5 && sheet(3)[0].y > sheet(1)[0].y && sheet(1)[0].y > sheet(0.4)[0].y, `its edge spreads: ${[0.4, 1, 3].map((t) => sheet(t)[0].y.toFixed(1))} m`);
  assert.ok(sheet(4)[0].a < sheet(1)[0].a, 'and fades');
  assert.ok(FX.trees.n >= 40 && FX.trees.n <= 80 && FX.ground.n === 30);
  const dust = new Float32Array(256 * 4), nd = crashFx('ground', 0.6, at, dust, 0, 256);
  assert.ok(Array.from({ length: nd }, (_, i) => dust[4 * i + 3] % 2).every((a) => a <= FX.ground.alpha), 'the dust a thin puff, never pale balls');
  // the crown's burst: thrown out from the wing, then falling; the twigs fall faster than the needles
  const a = new Float32Array(256 * 4), b = new Float32Array(256 * 4), c = new Float32Array(256 * 4);
  crashFx('trees', 0.3, at, a, 0, 256); crashFx('trees', 1.2, at, b, 0, 256); crashFx('trees', 0.02, at, c, 0, 256);
  assert.ok(b[1] < a[1], 'a needle falls');
  const reach = (o, i) => Math.hypot(o[4 * i] - at.x, o[4 * i + 2] - at.z);
  assert.ok(reach(a, 1) > reach(c, 1) + 0.5, `thrown out: ${reach(c, 1).toFixed(2)} → ${reach(a, 1).toFixed(2)} m`);
  const kinds = (o, n) => Array.from({ length: n }, (_, i) => Math.floor(o[4 * i + 3] / 2));
  const nb = crashFx('trees', 1.2, at, b, 0, 256), kb = kinds(b, nb), drop = (k) => { const ys = kb.map((x, i) => [x, b[4 * i + 1]]).filter(([x]) => x === k).map(([, y]) => y); return at.y - ys.reduce((s, y) => s + y, 0) / ys.length; };
  assert.ok(kb.filter((k) => k === FX.trees.twigKind).length >= 10, 'small twigs among the needles');
  assert.ok(drop(FX.trees.twigKind) > drop(FX.trees.kind) + 0.5, `twigs fall faster: ${drop(FX.trees.twigKind).toFixed(1)} vs ${drop(FX.trees.kind).toFixed(1)} m`);
  const w = new Float32Array(256 * 4), nw = crashFx('water', 0.9, { x: 0, y: 0, z: 0 }, w, 0, 256);
  for (let i = 0; i < nw; i++) assert.ok(w[4 * i + 1] >= 0, 'spray over the lake');
  assert.equal(crashFx('trees', 0.5, at, out, 250, 3), 3, 'the room left in the buffer');
});

test('the voices: 3–5 branch cracks over 0.3 s and the sail\'s thump in a crown; a thud and a 0.4 s scrape on the ground; the splash on the water', () => {
  for (let seed = 1; seed < 20; seed++) {
    const t = crashPlan('trees', seed), cracks = t.filter((v) => v.type === 'crack');
    assert.ok(cracks.length >= 3 && cracks.length <= 5); assert.ok(cracks.every((v) => v.at <= 0.3 && v.f >= 2000 && v.f <= 5000 && v.dur === 0.03));
    assert.ok(t.some((v) => v.type === 'thump' && v.f === 70));
  }
  assert.deepEqual(crashPlan('ground').map((v) => v.type), ['thud', 'scrape']); assert.equal(crashPlan('ground')[1].dur, 0.4);
  assert.deepEqual(crashPlan('water').map((v) => [v.type, v.gain]), [['splash', 0.6]]);
});

test('the replay\'s lens holds the craft large in the frame: it closes on the craft by its distance (its span about half the frame\'s height), never wider than the tripod\'s nor tighter than its least', () => {
  for (const [span, d] of [[9.9, 26], [15, 46], [8.8, 60], [15, 200]]) {
    const fov = replayFov(span, d), share = span / (2 * d * Math.tan((fov / 2) * Math.PI / 180));
    assert.ok(fov <= REPLAY.fov && fov >= REPLAY.fovMin, `${fov.toFixed(1)}°`);
    if (fov > REPLAY.fovMin && fov < REPLAY.fov) assert.ok(Math.abs(share - 1 / REPLAY.frameK) < 1e-9, `the span ${share.toFixed(2)} of the frame at ${d} m`);
  }
  assert.ok(replayFov(9.9, 60) < 25 && replayFov(9.9, 5) === REPLAY.fov, 'tight far off, the tripod\'s own lens close by');
  // in a show: the replay's frames carry the lens on the craft
  const top = world(); let k = null;
  for (let x = -600; x < 600 && !k; x += 37) k = crashOf(top, POLARS.hang, { x, z: 0, up: 6, heading: Math.PI / 2, ctl: () => ({ pitch: 1, roll: 0 }) });
  const show = createCrashShow({ surfaceAt: (x, z) => top.at(x, z), height });
  show.begin({ end: k.end, pose: k.pose, vel: k.vel, ring: k.ring, t: k.t, cam: null, view: 'chase', reduced: false, polar: k.polar });
  let t = k.t, tight = 0, small = 0, n = 0; const cam = {};
  for (let i = 0; i < 600 && !show.cardDue; i++) {
    show.step(DT, t += DT); const c = show.camera(cam, DT);
    if (show.phase !== 'replay') continue;
    n++; if (c.fov < REPLAY.fov) tight++;
    const d = Math.hypot(c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]), share = k.polar.spanM / (2 * d * Math.tan((c.fov / 2) * Math.PI / 180));
    if (share < 1 / REPLAY.frameK - 1e-6 && c.fov > REPLAY.fovMin) small++;
  }
  assert.ok(n > 0 && small === 0, `${tight} of ${n} replay frames on a closed lens; ${small} with the craft under its share of the frame`);
});

test('a hard crash breaks the hang glider\'s wing: the side that struck folds up as it hits, by the contact\'s speed; a soft arrival and the lake keep it whole; the paraglider\'s canopy deflates', async () => {
  const { GLIDER_WGSL, HANG_FOLD } = await import('../render/glider.js');
  const { wgslScope } = await import('./helpers/wgslEval.mjs');
  const fold = (speed, { kind = 'ground', polar = POLARS.hang, bank = -0.5 } = {}) => {
    const ring = createPoseRing(), rec = { x: 0, y: kind === 'water' ? 1.5 : 2, z: 0, heading: Math.PI / 2, pitch: -0.2, bank, n: 1, V: speed, upright: 0, swing: { roll: 0, pitch: 0 }, brake: [0, 0] };
    for (let i = 0; i < 60; i++) ring.push(i / 60, { ...rec, x: i * speed / 60 });
    const show = createCrashShow({ surfaceAt: () => 0, height: () => (kind === 'water' ? -5 : 0) });
    show.begin({ end: { kind, cut: false, cause: kind }, pose: { ...rec, x: speed }, vel: [speed, -0.35 * speed, 0], ring, t: 1, cam: null, view: 'chase', reduced: true, polar });
    const out = {}; return [show.stopPose(0, out).fold, show.stopPose(3, out).fold];
  };
  const hard = fold(14);
  assert.ok(hard[0] === 0 && hard[1] < -0.2, `the struck (left) wing folds as it hits: ${hard}`);
  assert.ok(fold(14, { bank: 0.5 })[1] > 0.2, 'the right wing when it struck');
  assert.equal(fold(4)[1], 0, 'a soft arrival');
  assert.equal(fold(14, { kind: 'water' })[1], 0, 'the lake');
  assert.ok(fold(14, { polar: POLARS.para })[1] > 0.2, 'the paraglider\'s canopy comes down deflated');
  // the vertex shader turns only the struck side outboard of the hinge, by the fold's share of HANG_FOLD.deg
  const fa = (u, fd) => wgslScope(GLIDER_WGSL(''), 'let fd = GI[').lets(['fd', 'fs', 'fk', 'fa'], { GI: Array(64).fill({ w: fd }), uc: { x: u } }).fa;
  const full = HANG_FOLD.deg * Math.PI / 180;
  assert.ok(Math.abs(fa(-0.8, -1) - full) < 1e-3 && fa(0.8, -1) === 0 && fa(-0.2, -1) === 0, 'the left wing outboard of the hinge');
  assert.ok(Math.abs(fa(0.8, 0.5) - full / 2) < 1e-3 && fa(0.8, 0) === 0, 'by the amount; none in flight');
  const halfway = fa(-(HANG_FOLD.hingeU + HANG_FOLD.bendU / 2), -1);
  assert.ok(halfway > full * 0.3 && halfway < full * 0.7, `a bend over the span, never one sharp crease: ${(halfway / full).toFixed(2)} of the turn half way`);
});

test('the closer camera: the live lens holds the craft at a fifth of the frame\'s width (more when nearer than its widest lens allows); a course\'s quick crash holds live on the hit, no replay, no word', () => {
  for (const d of [12, 25, 40, 60]) for (const aspect of [16 / 9, 4 / 3]) {
    const fov = liveFov(POLARS.hang.spanM, d, aspect), share = POLARS.hang.spanM / (2 * d * Math.tan((fov * Math.PI) / 360) * aspect);
    // a fifth where the lens can open that wide (from about 30 m); nearer, at its widest, the craft fills more
    assert.ok(d < 30 ? share >= CRASH_SHOW.frameShare : Math.abs(share - CRASH_SHOW.frameShare) < 0.005, `${d} m, aspect ${aspect.toFixed(2)}: the span ${(share * 100).toFixed(1)} % of the width`);
  }
  const ring = createPoseRing(), rec = { x: 0, y: 20, z: 0, heading: 0, pitch: 0, bank: 0, n: 1, V: 14, upright: 0, swing: { roll: 0, pitch: 0 }, brake: [0, 0] };
  for (let i = 0; i < 120; i++) ring.push(i / 60, { ...rec, x: i * 14 / 60 });
  const words = [], show = createCrashShow({ surfaceAt: () => 0, height: () => 0, word: { show: (w) => words.push(w), hide() {} } });
  show.begin({ end: { kind: 'ground', cut: false, cause: 'ground' }, pose: { ...rec, x: 28 }, vel: [14, -2, 0], ring, t: 2, cam: { pos: [-60, 30, 0] }, view: 'chase', reduced: false, polar: POLARS.hang, quick: true });
  const cam = {}, phases = new Set();
  let t = 2, far = 0;
  for (let i = 0; i < 180; i++) {
    show.step(1 / 60, t += 1 / 60); phases.add(show.phase);
    const c = show.camera(cam, 1 / 60, 16 / 9), d = Math.hypot(c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]);
    far = Math.max(far, POLARS.hang.spanM / (2 * d * Math.tan((c.fov * Math.PI) / 360) * 16 / 9));
  }
  assert.deepEqual([...phases], ['live'], 'live on the hit for 3 s: no replay');
  assert.equal(words.length, 0, 'no word');
  assert.ok(far >= CRASH_SHOW.frameShare - 0.01, `the craft framed at ${(far * 100).toFixed(0)} % of the width`);
});

test('a course\'s fast crown hit is never cut: the wing drawn at its stop in front of the closer lens, the needles falling and the sound, for the whole beat', () => {
  const ring = createPoseRing(), rec = { x: 0, y: 20, z: 0, heading: Math.PI / 2, pitch: 0, bank: 0, n: 1, V: 27, upright: 0, swing: { roll: 0, pitch: 0 }, brake: [0, 0] };
  for (let i = 0; i < 120; i++) ring.push(i / 60, { ...rec, x: i * 27 / 60 });
  for (const polar of [POLARS.hang, POLARS.sailplane]) {
    const played = [], show = createCrashShow({ surfaceAt: (x) => (x > 54 ? 19.5 : 0), height: () => 0, sound: { play: (s) => played.push(s) } });
    show.begin({ end: { kind: 'trees', cut: true, cause: 'trees' }, pose: { ...rec, x: 54 }, vel: [27, -3, 0], ring, t: 2, cam: { pos: [20, 30, 0] }, view: 'chase',
      reduced: false, polar, quick: true });
    const cam = {}, out = {};
    let t = 2, drawn = 0, fx = 0, inFrame = 0;
    for (let i = 0; i < 90; i++) {
      show.step(1 / 60, t += 1 / 60);
      const q = show.pose(out), c = show.camera(cam, 1 / 60, 16 / 9);
      if (!q) continue;
      drawn++; fx = Math.max(fx, show.fx(new Float32Array(4 * 512), 0, 512));
      // the wing's centre inside the lens's middle half, its span at a fifth of the width or more
      const f = [c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]], d = Math.hypot(...f), w = [q.x - c.pos[0], q.y - c.pos[1], q.z - c.pos[2]];
      const off = Math.acos(Math.min(1, (f[0] * w[0] + f[1] * w[1] + f[2] * w[2]) / (d * Math.hypot(...w)))) * 180 / Math.PI;
      if (off < c.fov / 4 && polar.spanM / (2 * Math.hypot(...w) * Math.tan((c.fov * Math.PI) / 360) * 16 / 9) >= CRASH_SHOW.frameShare - 0.01) inFrame++;
    }
    assert.equal(show.cut, false, `${polar.id}: not a cut crash`);
    assert.equal(drawn, 90, `${polar.id}: the wing drawn every frame of the beat (${drawn} of 90)`);
    assert.ok(inFrame >= 80, `${polar.id}: framed close and centred ${inFrame} of 90 frames`);
    assert.ok(fx > 20, `${polar.id}: the needles fall (${fx} motes)`);
    assert.deepEqual(played, ['trees'], `${polar.id}: the hit heard`);
  }
});

test('the struck crown shakes: its shake starts at full amplitude and dies away over about 3 s (render/forest.js CROWN_HIT)', async () => {
  const { CROWN_HIT, hitAmp } = await import('../render/forest.js');
  assert.equal(hitAmp(0), CROWN_HIT.amp);
  assert.ok(hitAmp(0.5) < hitAmp(0.2) && hitAmp(0.5) > 0.3, `half a second: ${hitAmp(0.5).toFixed(2)} m`);
  assert.equal(hitAmp(4), 0, 'still again by 4 s');
});

test('the struck crown keeps two or three boughs bent: near the hit\'s height on the trees round it, bent down from the stem and staying so (render/forest.js BOUGH_BENT)', async () => {
  const { BOUGH_BENT, bentAmt, NEAR_DRAW_WGSL } = await import('../render/forest.js');
  const { wgslScope } = await import('./helpers/wgslEval.mjs');
  const src = NEAR_DRAW_WGSL('struct Frame { cam: vec4f }', 1, [{ ni: 3 }]);
  // droop (m) of a bough rr m long, its tree d m from the hit, dy m off its height, bent by amt
  const droop = (bough, { d = 1, dy = 0, rr = 2, amt = 1, seed = 77 } = {}) => {
    const W = wgslScope(src, 'fn boughBent('), env = { bough, wy: 30 + dy, rr, seed, U: { bent: { y: 30, w: amt } }, xz: 0, length: () => d };
    W.lets(['struck', 'picked'], env); return W.expr('return ', env);
  };
  const bent = Array.from({ length: 30 }, (_, k) => droop(k)).filter((v) => v > 0);
  assert.ok(bent.length >= 4 && bent.length <= 14, `about a third of a crown's boughs in the band: ${bent.length} of 30`);
  near(bent[0], 2 * Math.tan(BOUGH_BENT.deg * Math.PI / 180), 1e-4, 'its tip bent down by deg');
  const k = Array.from({ length: 30 }, (_, i) => i).find((i) => droop(i) > 0);
  assert.equal(droop(k, { d: BOUGH_BENT.treeR + 0.5 }), 0, 'a tree further off untouched');
  assert.equal(droop(k, { dy: BOUGH_BENT.band + 0.5 }), 0, 'a bough far under the hit untouched');
  assert.equal(droop(-1), 0, 'the stem and the cards never bent');
  assert.equal(bentAmt(0), 0); assert.equal(bentAmt(BOUGH_BENT.inS), 1); assert.equal(bentAmt(60), 1, 'still bent a minute on');
});

test('the strike drives debris forward, a dive lifts more water, and replay samples stay deterministic', () => {
  const burst = (kind, velocity) => {
    const out = new Float32Array(4 * 100);
    const n = crashFx(kind, 0.35, { x: 0, y: 0, z: 0 }, out, 1, 98, 1, velocity);
    assert.equal(out[0], 0);
    return Array.from({ length: n }, (_, i) => out.slice(4 * (i + 1), 4 * (i + 2)));
  };
  for (const kind of ['trees', 'ground', 'water']) {
    const right = burst(kind, [20, -2, 0]), left = burst(kind, [-20, -2, 0]);
    assert.deepEqual(right, burst(kind, [20, -2, 0]));
    assert.ok(right.reduce((sum, p, i) => sum + p[0] - left[i][0], 0) > right.length);
    assert.deepEqual(right.map(p => p[1]), left.map(p => p[1]));
  }
  const flat = burst('ground', [20, -2, 0]), slope = new Float32Array(4 * flat.length);
  crashFx('ground', 0.35, { x: 0, y: 0, z: 0, dx: 0.5 }, slope, 0, flat.length, 1, [20, -2, 0]);
  flat.forEach(([x, y], i) => near(slope[4 * i + 1], y + x * 0.5, 1e-5, 'dust follows the slope'));
  const peak = v => Math.max(...burst('water', v).map(p => p[1]));
  assert.ok(peak([0, -18, 0]) > peak([18, -1, 0]) + 0.75);
});
