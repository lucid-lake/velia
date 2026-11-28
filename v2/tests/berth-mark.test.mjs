// Docking phase 2, the berth seen and heard (v2/sim/berthMark.js on Lakeside Marina's plan v2/assets/towns/harbour.json; the tackle's
// contact events, src/sim/boat/tackle.js; the cue's split, src/sfx.js contactCue): the outline shows at the nearest free berth inside
// 25 m under 1.5 m/s and hides otherwise; the four fenders hang on the side nearer the pier; a pier contact is an event with its
// closing speed; the fenders squeak under 0.5 m/s and the hull thuds from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeBerths, createBerthMark, nearestBerth, dashSegments, fenderSide, contactMat, bumpMat, bowOf, FENDERS, BERTH_MARK } from '../sim/berthMark.js';
import { dynamicHarbour, PART, STRIDE } from '../render/harbourMesh.js';
import { ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { hullToWorld } from '../sim/seamanship.js';
import { createTackle } from '../../src/sim/boat/tackle.js';
import { contactCue, SQUEAK_MS } from '../../src/sfx.js';

const DEG = Math.PI / 180;
const H = JSON.parse(readFileSync(new URL('../assets/towns/harbour.json', import.meta.url), 'utf8'));
const TAKEN = ANCHORED_BOATS.filter((r) => r.slip).map((r) => r.slip.id);
const BERTHS = freeBerths(H, { occupied: TAKEN });
const slip = (id) => BERTHS.find((b) => b.kind === 'slip' && b.id === id);
// a boat state whose bow lies d m straight out from a slip's mouth, heading into it, at sog
function approach(b, d, sog = 1) {
  const h = b.headingDeg * DEG, f = [Math.sin(h), -Math.cos(h)], L = 8.64;
  const bow = [b.mouth[0] - f[0] * d, b.mouth[1] - f[1] * d];
  return { x: bow[0] - f[0] * L / 2, z: bow[1] - f[1] * L / 2, heading: h, sog, u: sog, v: 0, yawRate: 0 };
}

test('the free berths: the main dock\'s deep slips less the four neighbours\', and the deep alongside berth; each outline round her hull inside its slip', () => {
  const ids = BERTHS.filter((b) => b.kind === 'slip').map((b) => b.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [0, 1, 2, 3, 4, 6, 11, 12, 14], 'deep (the plan\'s boat) on the central main dock, no neighbour in it');
  for (const t of TAKEN) assert.ok(!slip(t), `slip ${t} has a neighbour`);
  assert.deepEqual(BERTHS.filter((b) => b.kind === 'alongside').map((b) => b.id), [0], 'the shallow alongside berth (1.7 m) is not hers');
  // a slip's outline sits between its fingers: 3.75 m wide in a 4.1 m clear slip; 9.4 m long
  const b = slip(11), c = b.corners, w = Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1]), l = Math.hypot(c[1][0] - c[2][0], c[1][1] - c[2][1]);
  assert.ok(Math.abs(w - 3.75) < 0.01 && Math.abs(l - 9.44) < 0.02, `${w.toFixed(2)} × ${l.toFixed(2)} m`);
  // dashed like the chart's stroke: 0.6 m on, about 0.5 m off, a dash at every corner
  const segs = dashSegments(c);
  assert.ok(segs.length > 18 && segs.length < 30, `${segs.length} dashes`);
  for (const [x0, z0, x1, z1] of segs) assert.ok(Math.abs(Math.hypot(x1 - x0, z1 - z0) - BERTH_MARK.dashM) < 1e-6);
  for (const p of c) assert.ok(segs.some(([x0, z0]) => Math.hypot(x0 - p[0], z0 - p[1]) < 1e-6), 'a dash starts at each corner');
});

test('the outline shows at the nearest free slip with her bow inside 25 m under 1.5 m/s, and hides otherwise', () => {
  const b = slip(11);
  const fresh = () => createBerthMark(BERTHS);
  assert.equal(fresh().update(approach(b, 12, 1.0)), b, 'bow 12 m off the mouth at 1 m/s: slip 11');
  assert.equal(fresh().update(approach(b, 24, 1.4)), b, 'inside 25 m under 1.5 m/s');
  assert.equal(fresh().update(approach(b, 12, 1.6)), null, 'too fast: 1.6 m/s');
  // far away (outside the basin, beyond every berth's 25 m)
  assert.equal(fresh().update({ x: 12880, z: -620, heading: 0, sog: 0.5 }), null, 'no free berth within 25 m');
  // the nearest one only, by the bow's distance
  const s = approach(b, 12, 1.0), n = nearestBerth(BERTHS, s, 25);
  assert.equal(n.berth, b);
  for (const o of BERTHS) if (o !== b) assert.ok(Math.hypot(...[0, 1].map((k) => bowOf(s)[k] - (o.mouth ?? [o.x, o.z])[k])) >= n.d - 1e-6 || o.mouth === null);
  // once shown it holds a little past the line, then hides: 26 m kept, 28 m gone; 1.6 m/s kept, 1.8 m/s gone
  const m = fresh();
  assert.equal(m.update(approach(b, 20, 1.0)), b);
  const away = { x: 12950, z: -470, heading: 0, sog: 1.0 };   // up on the shore's side, far from every berth's mouth
  assert.ok(nearestBerth(BERTHS, away, 30) === null, 'the probe point is clear of every berth');
  assert.equal(m.update(away), null, 'moved away: hidden');
  m.update(approach(b, 20, 1.0));
  assert.equal(m.update(approach(b, 20, 1.6)), b, 'kept at 1.6 m/s');
  assert.equal(m.update(approach(b, 20, 1.8)), null, 'hidden at 1.8 m/s');
  // docked: hidden
  m.update(approach(b, 5, 0.3));
  assert.equal(m.update(approach(b, 0, 0), { docked: true }), null, 'tied up: no outline');
});

test('the cast-off draws no box round her: the berth she leaves waits until she has been 25 m clear of it, then shows on her return', () => {
  const a0 = BERTHS.find((b) => b.kind === 'alongside' && b.id === 0), h = a0.headingDeg * DEG;
  const at = (back, sog = 0.5) => ({ x: a0.x - Math.sin(h) * back, z: a0.z + Math.cos(h) * back, heading: h, sog });
  const m = createBerthMark(BERTHS);
  assert.equal(m.update(at(0, 0), { docked: true }), null);
  assert.equal(m.update(at(0.5)), null, 'just cast off: nothing');
  assert.equal(m.update(at(8)), null, '8 m astern: still nothing');
  assert.equal(m.update(at(40)), null, '40 m off: nothing near');
  assert.equal(m.update(at(10)), a0, 'back within 25 m: her berth outlined');
});

test('the fenders: four, on the side nearer the pier (her lines\' side tied up, else the nearest pier\'s), none when the crew has them in', () => {
  assert.equal(fenderSide({ fenders: false, lines: [] }, { x: 0, z: 0, heading: 0 }), 0);
  assert.equal(fenderSide({ fenders: true, lines: [{ py: -1.2 }] }, { x: 0, z: 0, heading: 0 }), -1, 'tied port side to');
  assert.equal(fenderSide({ fenders: true, lines: [{ py: 1.2 }] }, { x: 0, z: 0, heading: 0 }), 1, 'tied starboard side to');
  // the real tackle: a pier 3 m off her port side (heading north: port is west), slow; the crew hangs them, port
  for (const [px, side] of [[-3, -1], [3, 1]]) {
    const pier = { a: [px, -20], b: [px, 20], half: 1 };
    const tk = createTackle({ piers: [pier] });
    const s = { x: 0, z: 0, heading: 0, u: 0.4, v: 0, yawRate: 0, sog: 0.4 };
    tk.ext(s, 1 / 60); tk.ext(s, 1 / 60);   // the crew reads the last tick's gap
    assert.ok(tk.state.fenders, 'slow by a pier: fenders out');
    assert.equal(fenderSide(tk.state, s), side, `the pier at x ${px}: side ${side}`);
  }
  // a long pier whose middle lies far astern still reads by its nearest point (the old midpoint rule could pick the wrong side)
  const tk = createTackle({ piers: [{ a: [-2.8, -5], b: [-2.8, 200], half: 1 }] });
  const s = { x: 0, z: 0, heading: 20 * DEG, u: 0.3, v: 0, yawRate: 0, sog: 0.3 };
  tk.ext(s, 1 / 60); tk.ext(s, 1 / 60);
  assert.equal(fenderSide(tk.state, s), -1);
  // the mesh: four fenders hung against her topsides on that side (no doubling with a second set)
  const pose = { x: 100, z: 200, heave: 0, heading: 30 * DEG, heel: 0, pitch: 0 };
  for (const side of [-1, 1]) {
    const r = dynamicHarbour(pose, null, side, [100, 200], hullToWorld);
    const f = new Float32Array(r.V), u8 = new Uint8Array(r.V), stb = [Math.cos(pose.heading), Math.sin(pose.heading)], fwd = [Math.sin(pose.heading), -Math.cos(pose.heading)];
    const along = new Set();
    for (let k = 0; k < r.verts; k++) {
      const o = k * STRIDE; if (u8[o + 16] !== PART.fender) continue;
      const x = f[o / 4], z = f[o / 4 + 2];   // from the origin = her middle
      const across = x * stb[0] + z * stb[1];
      assert.ok(across * side > 1.2 && Math.abs(across) < 1.9, `a fender ${across.toFixed(2)} m across on side ${side}`);
      along.add(Math.round((x * fwd[0] + z * fwd[1]) * 4) / 4);
    }
    const groups = [...along].sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.5);
    assert.equal(groups.length, FENDERS.length, `${groups.length} fenders`);
    assert.equal(FENDERS.length, 4);
  }
});

test('a pier contact is an event with its closing speed; one per touch, none while she stays off', () => {
  const pier = { a: [-3, -20], b: [-3, 20], half: 0.5 };   // its face at x = −2.5
  const run = (vSide, startX, ticks = 240) => {
    const tk = createTackle({ piers: [pier] }), dt = 1 / 120;
    tk.fenders(false);   // the crew holds them in: the bare rubrail's 3 cm gap
    const s = { x: startX, z: 0, heading: 0, u: 0, v: vSide, yawRate: 0, sog: Math.abs(vSide) };
    const ev = [];
    for (let i = 0; i < ticks; i++) {
      tk.ext(s, dt);
      // the body frame's sway (y starboard) at heading 0 is world +x; move her, then the hard rule
      s.x += s.v * dt; tk.post(s, dt);
      ev.push(...tk.drainContacts());
    }
    return ev;
  };
  for (const v of [0.2, 0.45, 0.8, 1.6]) {
    const ev = run(-v, -0.6);
    assert.equal(ev.length, 1, `${v} m/s: one event (${ev.length})`);
    assert.equal(ev[0].kind, 'pier');
    assert.ok(Math.abs(ev[0].v - v) < 0.02, `closing ${ev[0].v.toFixed(3)} m/s for ${v}`);
    assert.equal(ev[0].fenders, false);
  }
  assert.equal(run(0.3, -0.6).length, 0, 'moving away: none');
  assert.equal(run(0, -0.6).length, 0, 'lying 0.3 m off: none');
});

test('the sound: on the fenders a squeak under 0.5 m/s and a thud from it, louder with speed; bare hull and other bumps thud', () => {
  assert.equal(SQUEAK_MS, 0.5);
  assert.equal(contactCue(0.1, 'fender').kind, 'squeak');
  assert.equal(contactCue(0.49, 'fender').kind, 'squeak');
  assert.equal(contactCue(0.5, 'fender').kind, 'thud');
  assert.equal(contactCue(1.2, 'fender').kind, 'thud');
  assert.equal(contactCue(0.2, 'wood').kind, 'thud', 'no fenders: the hull');
  assert.ok(contactCue(0.4, 'fender').gain > contactCue(0.1, 'fender').gain, 'a firmer kiss squeaks louder');
  assert.ok(contactCue(1.5, 'fender').gain > contactCue(0.6, 'fender').gain, 'a harder hit thuds louder');
  assert.equal(contactMat(true), 'fender'); assert.equal(contactMat(false), 'wood');
  assert.equal(bumpMat('slip-13:1'), 'fender', 'a neighbour in her slip has her fenders out');
  assert.equal(bumpMat('anc-viking-1:0'), 'wood');
});
