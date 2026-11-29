// The marina's opening fly-over (v2/ui/marinaIntro.js): the opening frames the basin, the gap and her in 16:9 and 4:3 through the orbit's
// first seconds; one continuous path, never still before it lands, into the Boat view with bounded acceleration and no velocity step; any
// input shortens it (never a wait, never a snap); the pilot waits until pilotAtS; Reduce Motion and a disabled page skip it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARINA_INTRO as I, introEase, introPose, overviewPose, spinS, createMarinaIntro } from '../ui/marinaIntro.js';
import { crewShown } from '../render/boat/crew.js';
import { marinaEye, BOAT_MARINA } from '../sim/camTilt.js';

const DEG = Math.PI / 180, FPS = 60, DT = 1 / FPS;
const H = JSON.parse(readFileSync(new URL('../assets/towns/harbour.json', import.meta.url)));
const BERTH = [12897.15, 0, -552.81], HEADING = 118.22 * DEG;   // src/waters/tahoe-emerald.json, the harbour row
const fakeWin = () => { const L = {}; return { L, addEventListener: (k, f, o) => { (L[k] ??= []).push(f); o?.signal?.addEventListener?.('abort', () => { L[k] = L[k].filter((g) => g !== f); }); }, fire: (k) => { for (const f of L[k] ?? []) f(); } }; };
// the Boat view in the slip: the marina view astern of her (camTilt.js marinaEye, elevation 12°), aimed lookDownM under her aim point
const playView = (at = BERTH) => { const aim = [at[0], at[1] + BOAT_MARINA.aimY, at[2]]; return { pos: marinaEye(aim, HEADING + Math.PI, 12 * DEG), target: [aim[0], aim[1] - BOAT_MARINA.lookDownM, aim[2]], fov: 40, near: 0.2 }; };

// a point's place on the screen (x, y: −1..1, y up) from a pose and an aspect
function ndc(c, p, aspect) {
  const f = c.target.map((v, i) => v - c.pos[i]), fl = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / fl));
  const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r.forEach((v, i) => (r[i] = v / rl));
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = p.map((v, i) => v - c.pos[i]), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], t = Math.tan((c.fov * DEG) / 2);
  return [(d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z / t / aspect, (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z / t];
}
// one whole run at 60 fps with an optional input at skipAt (s) and the Boat view moving at vel (m/s, her backing out): every frame's eye
function run({ skipAt = null, vel = [0, 0] } = {}) {
  const win = fakeWin(), m = createMarinaIntro({ enabled: true, win });
  m.arm(); assert.equal(m.start(), true);
  const eyes = [], phases = [];
  for (let i = 0; i < 20 * FPS && m.active; i++) {
    const t = i * DT;
    if (skipAt != null && Math.abs(t - skipAt) < DT / 2) win.fire('keydown');
    const at = [BERTH[0] + vel[0] * t, 0, BERTH[2] + vel[1] * t];
    eyes.push(m.camera(playView(at)).pos); phases.push(m.state.phase);
    m.step(DT);
  }
  return { m, win, eyes, phases, secs: eyes.length * DT };
}
// the eye's per-frame speed (m/s), acceleration (m/s²) and its largest one-frame velocity change (m/s)
function motion(eyes) {
  const v = eyes.slice(1).map((e, i) => e.map((x, k) => (x - eyes[i][k]) / DT));
  const a = v.slice(1).map((w, i) => w.map((x, k) => (x - v[i][k]) / DT));
  const n = (q) => Math.hypot(...q), daMax = Math.max(...a.slice(1).map((w, i) => n(w.map((x, k) => x - a[i][k]))));
  return { vMax: Math.max(...v.map(n)), aMax: Math.max(...a.map(n)), dvMax: Math.max(...a.map((q) => n(q) * DT)), daMax, v0: n(v[0]), vEnd: n(v.at(-1)) };
}

test('the ease: 0 to 1, monotone, its speed and acceleration zero at both ends and bounded between', () => {
  assert.equal(introEase(0), 0); assert.equal(introEase(1), 1); assert.equal(introEase(-1), 0); assert.equal(introEase(2), 1);
  const h = 1e-4, sp = (u) => (introEase(u + h) - introEase(u - h)) / (2 * h), ac = (u) => (introEase(u + h) - 2 * introEase(u) + introEase(u - h)) / (h * h);
  let last = 0, vMax = 0, aMax = 0;
  for (let u = 0; u <= 1 + 1e-9; u += 0.001) { const s = introEase(u); assert.ok(s >= last - 1e-12); last = s; if (u > h && u < 1 - h) { vMax = Math.max(vMax, sp(u)); aMax = Math.max(aMax, Math.abs(ac(u))); } }
  assert.ok(sp(h) < 1e-3 && sp(1 - h) < 1e-3, 'at rest at both ends');
  assert.ok(Math.abs(ac(2 * h)) < 0.05 && Math.abs(ac(1 - 2 * h)) < 0.05, 'no acceleration step at either end');
  assert.ok(Math.abs(vMax - 1 / (1 - I.rampK)) < 1e-3, `the steady pace ${vMax.toFixed(3)}`);
  assert.ok(aMax < 8, `the acceleration bounded (${aMax.toFixed(2)} per move²)`);
});

test('the opening frames her berth, the gap, the wall head and the moored boats in 16:9 and 4:3 through the orbit, the crew drawn', () => {
  const gap = [H.entrance.centre[0], 1, H.entrance.centre[1]], free = H.breakwaters.find((w) => w.free), head = [...free.path.at(-1)];
  const green = H.breakwaters.find((w) => w.light === 'green'), greenEnd = green.path.at(-1);
  const moored = H.slips.filter((s) => s.boat).map((s) => [s.x, 0, s.z]).filter((p) => p[2] < -515);   // the boats of the slips nearest the gap
  const must = { her: [BERTH[0], 1.5, BERTH[2]], gap, head: [head[0], 1.4, head[1]], green: [greenEnd[0], 1.2, greenEnd[1]], ...Object.fromEntries(moored.map((p, i) => [`moored${i}`, p])) };
  assert.ok(moored.length >= 4, `${moored.length} moored boats checked`);
  // the first 3 s: the opening pose turned by the orbit so far (the descent has barely begun: checked below)
  for (const tau of [0, 1.5, 3, 3.5]) {
    const o = overviewPose(I, I.azDeg + I.spinDegS * spinS(tau));
    const eyeBoat = Math.hypot(...o.pos.map((v, i) => v - BERTH[i]));
    assert.equal(crewShown({ distM: eyeBoat }), '', `the crew drawn at ${eyeBoat.toFixed(0)} m`);
    for (const aspect of [16 / 9, 4 / 3]) {
      for (const [k, p] of Object.entries(must)) {
        const [x, y] = ndc(o, p, aspect);
        assert.ok(Math.abs(x) < 0.9 && y > -0.62 && y < 0.8, `${tau} s, ${aspect.toFixed(2)}: ${k} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
      const [, yb] = ndc(o, must.her, aspect), [, yg] = ndc(o, gap, aspect), [, yh] = ndc(o, must.head, aspect);
      assert.ok(yb < yg && yg < yh, 'the way out reads bottom to top: her berth, the gap, the wall head');
    }
  }
  const o = overviewPose();
  assert.ok(o.pos[1] >= 80 && o.pos[1] <= 120, `the eye ${o.pos[1].toFixed(0)} m up`);
  const m = createMarinaIntro({ enabled: true, win: fakeWin() }); m.arm(); m.start(); for (let t = 0; t < 3.5; t += DT) m.step(DT);
  assert.ok(m.progress < 0.05, `at 3.5 s the descent has barely begun (${m.progress.toFixed(3)}): the overview still reads`);
});

test('a whole run: one path, 7-9 s, never still before the landing, bounded acceleration, no velocity step, lands at rest', () => {
  const { m, eyes, secs } = run();
  assert.ok(secs >= 7 && secs <= 9 && Math.abs(secs - I.totalS) < 2 * DT, `${secs.toFixed(2)} s`);
  assert.deepEqual(eyes[0].map((v) => +v.toFixed(6)), overviewPose().pos.map((v) => +v.toFixed(6)), 'it opens on the opening pose');
  const sp = eyes.slice(1).map((e, i) => Math.hypot(...e.map((x, k) => x - eyes[i][k])) / DT);
  const lo = Math.min(...sp.slice(Math.round(0.4 * FPS), sp.length - Math.round(0.4 * FPS)));
  assert.ok(lo > 0.5, `never still: the eye's slowest from 0.4 s to 0.4 s before the landing ${lo.toFixed(2)} m/s`);
  const mo = motion(eyes);
  assert.ok(mo.dvMax < 1.6, `no one-frame velocity step (the largest change ${mo.dvMax.toFixed(2)} m/s in a frame)`);
  assert.ok(mo.aMax < 95, `bounded acceleration (${mo.aMax.toFixed(1)} m/s²)`);
  assert.ok(mo.vEnd < 0.5, `it lands at rest on the view (${mo.vEnd.toFixed(2)} m/s)`);
  assert.equal(m.state.endedBy, 'time');
  const v = playView(); assert.deepEqual(m.camera(v), v, 'the Boat view itself after it');
});

test('the move lands on a moving view (the pilot backing her out) with no step', () => {
  const { eyes, m } = run({ vel: [-0.55, -0.25] });
  const mo = motion(eyes);
  assert.ok(mo.dvMax < 1.6, `no velocity step (${mo.dvMax.toFixed(2)} m/s in a frame)`);
  assert.equal(m.state.endedBy, 'time');
});

test('the view turns at 3-8°/s in the opening, never stops turning or moving before the landing, never faster than 40°/s', () => {
  const win = fakeWin(), m = createMarinaIntro({ enabled: true, win }); m.arm(); m.start();
  const yp = []; for (let i = 0; i < 10 * FPS && m.active; i++) { const c = m.camera(playView()); const d = c.target.map((v, k) => v - c.pos[k]); yp.push([Math.atan2(d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]); m.step(DT); }
  const rates = (k) => yp.slice(1).map((q, i) => Math.abs(Math.atan2(Math.sin(q[k] - yp[i][k]), Math.cos(q[k] - yp[i][k]))) / DT / DEG);
  const yaw = rates(0), pitch = rates(1);
  const open = yaw.slice(Math.round(0.8 * FPS), Math.round(1.5 * FPS));
  assert.ok(Math.min(...open) >= 3 && Math.max(...open) <= 8, `the opening's orbit ${Math.min(...open).toFixed(1)}-${Math.max(...open).toFixed(1)}°/s`);
  assert.ok(Math.min(...yaw.slice(Math.round(0.4 * FPS), yaw.length - Math.round(0.6 * FPS))) > 0.5, 'it never stops turning before the landing');
  assert.ok(Math.max(...yaw) < 40, `yaw at most ${Math.max(...yaw).toFixed(1)}°/s`); assert.ok(Math.max(...pitch) < 20, `pitch at most ${Math.max(...pitch).toFixed(1)}°/s`);
});

test('any key, click, touch or wheel shortens it: in play within about 2 s, never a snap; the input still reaches the game', () => {
  const full = run().secs;
  for (const at of [0.5, 2.0, 3.5, 5.5]) {
    const { eyes, secs, m } = run({ skipAt: at });
    const mo = motion(eyes), k = Math.round(at * FPS), around = motion(eyes.slice(Math.max(0, k - 4), k + 5));
    assert.ok(secs < full - 0.3, `an input at ${at} s: ${secs.toFixed(2)} s (the whole run ${full.toFixed(2)} s)`);
    assert.ok(secs - at <= I.skipS + I.rampS, `an input at ${at} s: in the Boat view ${(secs - at).toFixed(2)} s later`);
    const aCap = 95 * ((I.totalS - at) / I.skipS) ** 2;   // the whole run's bound at the quicker clock
    assert.ok(around.daMax < 0.1 * aCap + 30, `an input at ${at} s: no velocity step at the input (the acceleration changes ${around.daMax.toFixed(1)} m/s² in a frame)`);
    assert.ok(mo.aMax < aCap, `an input at ${at} s: the quicker move's acceleration bounded (${mo.aMax.toFixed(0)} m/s²)`);
    assert.ok(mo.vEnd < 1.5, `an input at ${at} s: it lands softly (${mo.vEnd.toFixed(2)} m/s)`);
    assert.equal(m.state.skipped, true);
  }
  for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel']) {
    const win = fakeWin(), m = createMarinaIntro({ enabled: true, win }); m.arm(); m.start(); m.step(0.5);
    win.fire(ev);
    assert.equal(m.state.skipped, true, ev); assert.equal(m.holding, false, `${ev}: the pilot may go`);
  }
  const win = fakeWin(), m = createMarinaIntro({ enabled: true, win }); m.arm(); m.start();
  let n = 0; while (m.active && n++ < 20 * FPS) m.step(DT);
  assert.equal((win.L.keydown ?? []).length, 0, 'its listeners gone after it');
});

test('armed on the opening pose behind the cards; the pilot waits until pilotAtS; once a page load', () => {
  const m = createMarinaIntro({ enabled: true, win: fakeWin() });
  assert.equal(m.active, false); assert.deepEqual(m.camera(playView()), playView(), 'not armed: the view itself');
  assert.equal(m.arm(), true); assert.equal(m.holding, true);
  const o = m.camera(playView()); assert.ok(o.pos[1] > 80, 'armed: the opening pose (the loading card lifts onto it)');
  m.start(); for (let t = 0; t < I.pilotAtS - 0.1; t += DT) m.step(DT);
  assert.equal(m.holding, true, 'the pilot waits');
  for (let t = 0; t < 0.2; t += DT) m.step(DT);
  assert.equal(m.holding, false, 'and casts off as the camera comes down');
  let n = 0; while (m.active && n++ < 20 * FPS) m.step(DT);
  assert.equal(m.start(), false, 'once a page load'); assert.equal(m.arm(), false);
  const d = createMarinaIntro({ enabled: true, win: fakeWin() }); d.arm(); d.disarm();
  assert.equal(d.active, false); assert.equal(d.start(), false, 'another mode or start: disarmed for good');
});

test('Reduce Motion and a disabled page (a capture, ?headless=1, an automated browser, ?arrival=0) never play it', () => {
  const r = createMarinaIntro({ enabled: true, reduced: () => true, win: fakeWin() });
  r.arm(); assert.equal(r.start(), false); assert.equal(r.active, false); assert.equal(r.state.endedBy, 'reduced');
  const off = createMarinaIntro({ enabled: false, win: fakeWin() });
  assert.equal(off.arm(), false); assert.equal(off.start(), false); assert.equal(off.enabled, false); assert.deepEqual(off.camera(playView()), playView());
});

test('introPose: the ends are the opening and the view; the turn goes clockwise first and stays continuous', () => {
  const o = overviewPose(), v = playView();
  const a = introPose(v, o, 0).pose, b = introPose(v, o, 1).pose;
  assert.ok(Math.hypot(...a.pos.map((x, i) => x - o.pos[i])) < 1e-6 && Math.hypot(...a.target.map((x, i) => x - o.target[i])) < 1e-6);
  assert.equal(b, v);
  const { turn } = introPose(v, o, 0.5);
  assert.ok(Math.abs(turn / DEG - 148) < 3, `clockwise round: ${(turn / DEG).toFixed(1)}° (the opening's 150° to astern of her)`);
  const wrapped = introPose(v, o, 0.5, turn + 2 * Math.PI).turn; assert.ok(Math.abs(wrapped - (turn + 2 * Math.PI)) < 1e-9, 'continuous with the last turn, not wrapped back');
});
