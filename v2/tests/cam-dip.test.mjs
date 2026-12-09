// The camera pick's dip cut (v2/ui/camDip.js, v2/ui/views.js setDip): a pick of camera fades the view to dark over CAM_DIP.outS,
// cuts once on the dark frame to the new camera's settled pose, and fades back in over CAM_DIP.inS; rapid picks retarget with no
// stacked fade and no step in the veil; Reduce Motion is a plain cut; with the dip off the eased move is as before
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamDip, createVeilPaint, CAM_DIP } from '../ui/camDip.js';
import { createViews } from '../ui/views.js';
import { CURRENT_VESSEL } from '../../src/sim/vessels/current.js';

const DEG = Math.PI / 180, DT = 1 / 60;
const boatAt = (o = {}) => ({ x: 100, z: 200, heading: 0.4, heel: -12 * DEG, pitch: 0, heave: 0, ...o });
const followOf = (b) => ({ pos: [b.x - 10 * Math.sin(b.heading), 3, b.z + 10 * Math.cos(b.heading)], target: [b.x, 1.5, b.z], fov: 50 });
const gap = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);

test('the dip: out over 0.15 s, one apply on the dark frame, in over 0.25 s; nothing runs when idle', () => {
  assert.deepEqual({ ...CAM_DIP }, { outS: 0.15, inS: 0.25 });
  const applied = [], d = createCamDip({ apply: (v) => applied.push(v) });
  assert.equal(d.step(DT, 'follow'), 0); assert.equal(d.active, false);
  assert.equal(d.request('helm', 'follow'), 'dip'); assert.equal(d.want, 'helm');
  let t = 0, darkAt = null, doneAt = null, prev = 0, worstUp = 0;
  for (let i = 0; i < 60; i++) {
    t += DT; const k = d.step(DT, applied.length ? 'helm' : 'follow');
    if (applied.length && darkAt == null) { darkAt = t; assert.equal(k, 1, 'the cut frame is fully dark'); }
    if (darkAt != null && !d.active && doneAt == null) doneAt = t;
    if (darkAt == null) worstUp = Math.max(worstUp, k - prev);
    prev = k;
  }
  assert.deepEqual(applied, ['helm'], 'one cut');
  assert.ok(Math.abs(darkAt - 0.15) < DT + 1e-9, `dark at ${darkAt.toFixed(3)} s`);
  assert.ok(Math.abs(doneAt - darkAt - 0.25) < DT + 1e-9, `back in ${(doneAt - darkAt).toFixed(3)} s`);
  assert.equal(d.dark, 0); assert.equal(d.want, null);
});

test('rapid picks: the newest wins during the fade out, a pick back fades in with no cut, a pick during the fade in dips again from where it is', () => {
  const applied = [], d = createCamDip({ apply: (v) => applied.push(v) });
  let shown = 'follow';
  const run = (s) => { let last = d.dark, step = 0; for (let t = 0; t < s; t += DT) { const k = d.step(DT, shown); step = Math.max(step, Math.abs(k - last)); last = k; if (applied.length) shown = applied.at(-1); } return step; };
  d.request('helm', shown); run(0.05); d.request('action', shown);
  const s1 = run(1);
  assert.deepEqual(applied, ['action'], 'the newest pick, cut once'); assert.ok(s1 < 0.2, `the veil never steps (${s1.toFixed(3)})`);
  d.request('follow', shown); run(0.05); const k0 = d.dark; d.request('action', shown);
  assert.equal(d.phase, 'in', 'a pick back to the camera on screen: fade back in'); assert.ok(d.dark === k0);
  run(1); assert.deepEqual(applied, ['action'], 'no cut for a pick back');
  d.request('helm', shown); run(0.2); assert.equal(applied.at(-1), 'helm'); assert.equal(d.phase, 'in');
  run(0.1); const mid = d.dark; assert.ok(mid > 0 && mid < 1);
  d.request('follow', shown); const k1 = d.dark; d.step(DT, shown);
  assert.ok(d.dark >= k1, 'the fade out picks up from the darkness on screen (no flash to bright)');
  run(1); assert.equal(applied.at(-1), 'follow'); assert.equal(applied.length, 3); assert.equal(d.active, false);
});

test('Reduce Motion: a plain cut, no fade', () => {
  const applied = [], d = createCamDip({ apply: (v) => applied.push(v), reduced: () => true });
  assert.equal(d.request('helm', 'follow'), 'cut'); assert.deepEqual(applied, ['helm']); assert.equal(d.active, false); assert.equal(d.dark, 0);
});

test('the veil paint writes only on a change', () => {
  const w = [], p = createVeilPaint((op, s) => w.push([op, s]));
  p.paint(0); p.paint(0.5); p.paint(0.5); p.paint(1); p.paint(0);
  assert.deepEqual(w, [[0.5, 0], [1, 0], [0, 0]]);
});

for (const [from, to] of [['follow', 'helm'], ['helm', 'action'], ['action', 'follow'], ['follow', 'action'], ['helm', 'follow']]) {
  test(`views with the dip: ${from} → ${to} shows the old camera until dark, jumps once on the dark frame to the settled pose`, () => {
    const b = boatAt(), f = followOf(b), cuts = [];
    const V = createViews({ vessel: CURRENT_VESSEL, view: from, followYaw: () => 0, reduced: () => false }).setDip(true);
    V.onCut((v) => cuts.push(v));
    for (let t = 0; t < 1; t += DT) V.pose(DT, f, b);   // the old camera settled
    const old = V.pose(DT, f, b);
    assert.equal(V.set(to), to); assert.equal(V.view, to, 'the pick shows at once (the menu)'); assert.equal(V.shown, from, 'the camera waits');
    const poses = [];
    for (let t = 0; t < 0.6; t += DT) poses.push({ p: V.pose(DT, f, b), dark: V.dark, shown: V.shown });
    const ref = createViews({ vessel: CURRENT_VESSEL, view: to, followYaw: () => 0, reduced: () => false });
    const settled = ref.pose(DT, f, b);
    const moves = poses.map((x, i) => gap(x.p, i ? poses[i - 1].p : old));
    const jumps = moves.map((m, i) => [m, i]).filter(([m]) => m > 0.01);
    assert.equal(jumps.length, 1, `one jump (moves ${moves.map((m) => m.toFixed(2)).join(' ')})`);
    const j = jumps[0][1];
    assert.equal(poses[j].dark, 1, 'the jump is on a fully dark frame'); assert.equal(poses[j].shown, to);
    assert.ok(gap(poses[j].p, settled) < 1e-6, `the new camera at its settled pose (${gap(poses[j].p, settled)} m off)`);
    assert.ok(poses.slice(0, j).every((x) => gap(x.p, old) < 1e-6 && x.dark < 1), 'before the cut: the old camera, unmoved');
    assert.ok(poses.slice(j).every((x) => gap(x.p, settled) < 1e-6), 'after the cut: at rest (no ease catching up)');
    assert.ok(poses.at(-1).dark === 0, 'faded back in');
    assert.deepEqual(cuts, [to]);
    assert.equal(V.k, to === 'helm' ? 1 : 0); assert.equal(V.actionK, to === 'action' ? 1 : 0);
  });
}

test('views with the dip: C steps from the pick (rapid C presses retarget), a knockdown cut wins, the dip off keeps the eased move', () => {
  const b = boatAt(), f = followOf(b);
  const V = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0, reduced: () => false }).setDip(true);
  V.pose(DT, f, b); V.next(); V.next();
  assert.equal(V.view, 'action', 'two presses: Action'); assert.equal(V.shown, 'follow');
  for (let t = 0; t < 0.6; t += DT) V.pose(DT, f, b);
  assert.equal(V.shown, 'action'); assert.equal(V.actionK, 1);
  V.set('helm'); V.pose(DT, f, b); V.cut('follow');
  assert.equal(V.view, 'follow'); for (let t = 0; t < 0.6; t += DT) V.pose(DT, f, b);
  assert.equal(V.shown, 'follow', 'the knockdown cut stands'); assert.equal(V.dark, 0);
  const R = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0, reduced: () => true }).setDip(true);
  R.pose(DT, f, b); R.set('helm'); assert.equal(R.shown, 'helm', 'Reduce Motion: cut at once'); assert.equal(R.k, 1); assert.equal(R.dark, 0);
  const E = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0 });
  E.pose(DT, f, b); E.set('helm'); E.pose(0.3, f, b);
  assert.ok(E.k > 0 && E.k < 1, 'no dip: the eased move as before'); assert.equal(E.dark, 0);
  const H = createViews({ vessel: CURRENT_VESSEL, followYaw: () => 0 }).setDip(true);
  H.pose(DT, f, b); H.set('helm', { dip: false }); H.pose(0.3, f, b);
  assert.ok(H.k > 0 && H.k < 1, '{ dip: false } (the hand-over): the eased move');
});
