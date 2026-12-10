// The sailboats' level of detail by size on the screen (regatta/lod.js; 2026-11-28): the switch reads the boat's height in pixels
// (the binoculars and the zoom count), keeps its hysteresis, and never cuts: a band change is a screen-door crossfade over fadeS in
// which both models are drawn and every pixel belongs to exactly one of them. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fleetLod, LOD_BANDS, LOD_PX, lodState, lodPx, focalOf, BOAT_H_M, DEFAULT_FOCAL_PX } from '../regatta/lod.js';
import { lodDither, lodDraws } from '../render/lodCut.js';
import { perspectiveReversed, lookDir, multiply, mat4 } from '../engine/math.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { buildRigParts } from '../render/boat/mesh.js';

const F = DEFAULT_FOCAL_PX;
const atPx = (px, focal = F, eyeY = 6) => { const d3 = BOAT_H_M * focal / px; return Math.sqrt(Math.max(0, d3 * d3 - (BOAT_H_M / 2 - eyeY) ** 2)); };   // the distance a boat stands px tall at
// a band's share of the boat's pixels this frame (the arriving model's k, the leaving one's 1 − k)
const share = (r, band) => (r.band === band ? (r.from ? r.k : 1) : r.from === band ? 1 - r.k : 0);
// the WGSL screen door (render/boat.js lodCut, render/raceProps.js lodCut): true = this pixel is cut from this model
const cut = (g, c) => (c <= 0 ? false : c >= 2 ? g >= c - 2 : g < c);

test('the boat\'s height: the waterline to the masthead of the dims, and the view\'s focal length from its matrix', () => {
  const rig = buildRigParts(DEFAULT_DIMS);
  let top = -1; for (let i = 1; i < rig.mast.position.length; i += 3) top = Math.max(top, rig.mast.position[i]);
  assert.ok(Math.abs(DEFAULT_DIMS.HULL.mastStepY + top - BOAT_H_M) < 0.1, `BOAT_H_M ${BOAT_H_M} vs the model's ${(DEFAULT_DIMS.HULL.mastStepY + top).toFixed(2)} m`);
  for (const fov of [50, 20, 6.5]) {   // the follow camera, a zoom, the binoculars
    const P = mat4(), V = mat4(), vp = mat4();
    perspectiveReversed(P, fov * Math.PI / 180, 16 / 9, 0.3, 30000); { const d = [0.6, -0.2, 0.77], l = Math.hypot(...d); lookDir(V, [3, 9, -2], d.map((x) => x / l)); } multiply(vp, P, V);
    const f = focalOf(vp, 720), want = 0.5 * 720 / Math.tan(fov * Math.PI / 360);
    assert.ok(Math.abs(f - want) < want * 1e-4, `${fov}°: ${f.toFixed(2)} px vs ${want.toFixed(2)}`);
  }
  assert.ok(Math.abs(lodPx([0, 6, 0], { x: atPx(72), z: 0 }) - 72) < 1e-6);
});

test('a fresh banding by size: near over nearIn (the largest maxNear only), far under farIn, mid between; the binoculars re-band', () => {
  const eye = [0, 6, 0], out = [];
  const px = [140, 100, 66, 30, 7, 4], boats = px.map((p, i) => ({ x: atPx(p) * Math.cos(i), z: atPx(p) * Math.sin(i) }));
  assert.deepEqual(fleetLod({ eye, focalPx: F }, boats, LOD_BANDS.mac, out).map((r) => r.band), ['near', 'near', 'mid', 'mid', 'mid', 'far'], 'the Mac');
  assert.deepEqual(fleetLod({ eye, focalPx: F }, boats, LOD_BANDS.lite, out).map((r) => r.band), ['near', 'mid', 'mid', 'mid', 'mid', 'far'], 'lite: the largest one only');
  assert.ok(out.every((r) => r.from === null && r.k === 1), 'a fresh banding fades nothing');
  // the binoculars (6.5° from the 50° lens: 8.4 × the focal length) in one frame: a cut, banded afresh by the new size
  const st = lodState();
  fleetLod({ eye, focalPx: F }, boats, LOD_BANDS.mac, out, st, 1 / 60);
  const zoom = 0.5 * 720 / Math.tan(6.5 * Math.PI / 360);
  fleetLod({ eye, focalPx: zoom }, boats, LOD_BANDS.mac, out, st, 1 / 60);
  assert.deepEqual(out.map((r) => r.band), ['near', 'near', 'near', 'near', 'mid', 'mid'], 'through the binoculars (×8.4): 140, 100, 66 and 30 px boats near, 7 and 4 px mid');
  assert.ok(out.every((r) => r.from === null), 'the zoom is a cut: no fade');
  assert.equal(LOD_BANDS.mac.maxNear, 5); assert.equal(LOD_BANDS.lite.maxNear, 1, 'a phone keeps its one full boat (features.js fleetDetail)');
});

test('the hysteresis: near from 72 px, mid again under 60; far under 6, mid again over 8; each change a fade, one band at a time', () => {
  const st = lodState(), out = [], eye = [0, 6, 0], seen = [];
  // she sails in and out at 1 m a frame (a boat, not a jump: LOD_CUT_M is 40 m)
  const walk = (from, to) => { const d0 = atPx(from), d1 = atPx(to), n = Math.ceil(Math.abs(d1 - d0) / 1); for (let k = 0; k <= n; k++) { fleetLod({ eye, focalPx: F }, [{ x: d0 + (d1 - d0) * k / n, z: 0 }], LOD_BANDS.mac, out, st, 1 / 60); const r = out[0]; if (seen.at(-1)?.[0] !== r.band) seen.push([r.band, +r.px.toFixed(2), r.from]); } };
  walk(40, 120); walk(120, 2); walk(2, 40);
  assert.deepEqual(seen.map(([b]) => b), ['mid', 'near', 'mid', 'far', 'mid'], JSON.stringify(seen));
  [40, 72, 60, 6, 8].forEach((want, i) => assert.ok(Math.abs(seen[i][1] - want) <= 0.6, `${seen[i][0]} at ${seen[i][1]} px (${want})`));
  assert.deepEqual(seen.slice(1).map(([, , from]) => from), ['mid', 'near', 'mid', 'far'], 'each change starts a fade from the band before');
});

test('FOV-aware without a cut: a slow zoom grows a mid boat over nearIn and she fades in; zooming out she fades back', () => {
  const st = lodState(), out = [], eye = [0, 6, 0], b = [{ x: atPx(40), z: 0 }];
  let f = F, inAt = null, outAt = null;
  fleetLod({ eye, focalPx: f }, b, LOD_BANDS.mac, out, st, 1 / 60);
  for (let i = 0; i < 400; i++) { f *= 1.01; fleetLod({ eye, focalPx: f }, b, LOD_BANDS.mac, out, st, 1 / 60); if (inAt == null && out[0].band === 'near') inAt = out[0].px; }
  for (let i = 0; i < 400; i++) { f /= 1.01; fleetLod({ eye, focalPx: f }, b, LOD_BANDS.mac, out, st, 1 / 60); if (inAt != null && outAt == null && out[0].band === 'mid') outAt = out[0].px; }
  assert.ok(inAt >= 72 && inAt < 73, `near at ${inAt?.toFixed(1)} px`); assert.ok(outAt < 60 && outAt > 59, `mid again at ${outAt?.toFixed(1)} px`);
});

test('no pop: over a long wander (boats, the eye, the zoom) every model\'s share moves at most dt / fadeS a frame; the budget holds', () => {
  for (const bands of [LOD_BANDS.mac, LOD_BANDS.lite]) {
    const st = lodState(), out = [], eye = [0, 6, 0], dt = 1 / 60, step = dt / bands.fadeS + 1e-9;
    const path = (i, t) => { const r = 60 + 70 * i + 150 * Math.sin(t * 0.07 + i), a = t * (0.03 + 0.012 * i) + i * 1.3; return { x: Math.cos(a) * r, z: Math.sin(a) * r, key: `b${i}` }; };
    let prev = null, fades = 0, worst = 0, held = 0, cuts = 0;
    for (let fr = 0; fr < 150 * 60; fr++) {
      const t = fr * dt, boats = [0, 1, 2, 3, 4, 5].map((i) => path(i, t));
      const focal = F * (1 + 0.6 * Math.max(0, Math.sin(t * 0.05)));   // a slow zoom in and out (no cut)
      eye[0] = 4 * Math.sin(t * 0.1); eye[2] = 4 * Math.cos(t * 0.1);
      if (fr === 4000) { eye[0] += 300; cuts++; }   // one camera cut: a fresh banding, allowed to jump
      fleetLod({ eye, focalPx: focal }, boats, bands, out, st, dt);
      const now = out.map((r) => ['near', 'mid', 'far'].map((b) => share(r, b)));
      if (prev && fr !== 4000 && fr !== 4001) for (let i = 0; i < now.length; i++) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(now[i][k] - prev[i][k]));
      for (const r of out) { const s = share(r, 'near') + share(r, 'mid') + share(r, 'far'); assert.ok(Math.abs(s - 1) < 1e-9, 'the shares cover the boat'); if (r.from) fades++; }
      held = Math.max(held, out.filter((r) => r.band === 'near' || r.from === 'near').length);
      prev = now; if (fr === 4000) prev = null;
    }
    assert.ok(worst <= step, `the largest share step ${worst.toFixed(4)} ≤ ${step.toFixed(4)} (no single-frame pop)`);
    assert.ok(held <= bands.maxNear, `at most ${bands.maxNear} boats hold a full-detail slot (${held})`);
    assert.ok(fades > 100, `the wander faded (${fades} boat-frames)`);
    assert.equal(cuts, 1);
  }
});

test('a fade that turns back reverses where it is; the screen door gives every pixel to exactly one model', () => {
  const st = lodState(), out = [], eye = [0, 6, 0], dt = 1 / 60;
  const glide = (a, b, n = 40) => { for (let k = 0; k <= n; k++) fleetLod({ eye, focalPx: F }, [{ x: a + (b - a) * k / n, z: 0 }], LOD_BANDS.mac, out, st, dt); };
  fleetLod({ eye, focalPx: F }, [{ x: atPx(50), z: 0 }], LOD_BANDS.mac, out, st, dt);
  glide(atPx(50), atPx(71.9));   // a hair under 72: still mid
  fleetLod({ eye, focalPx: F }, [{ x: atPx(75), z: 0 }], LOD_BANDS.mac, out, st, dt);   // grows over 72: the fade to near starts
  for (let i = 0; i < 10; i++) fleetLod({ eye, focalPx: F }, [{ x: atPx(75), z: 0 }], LOD_BANDS.mac, out, st, dt);
  const r = out[0], k0 = r.k;
  assert.equal(r.band, 'near'); assert.equal(r.from, 'mid'); assert.ok(k0 > 0.3 && k0 < 0.45, `a third in (${k0.toFixed(2)})`);
  fleetLod({ eye, focalPx: F }, [{ x: atPx(63), z: 0 }], LOD_BANDS.mac, out, st, dt);   // she sails off (two frames, 23 m each)
  const k1 = r.k;
  fleetLod({ eye, focalPx: F }, [{ x: atPx(55), z: 0 }], LOD_BANDS.mac, out, st, dt);   // under 60 mid-fade
  assert.equal(r.band, 'mid'); assert.equal(r.from, 'near'); assert.ok(Math.abs(share(r, 'near') - k1) <= dt / LOD_PX.fadeS + 1e-9, `the near share carries on from where it was (${k1.toFixed(3)} → ${share(r, 'near').toFixed(3)})`);
  // the codes: the leaving model k, the arriving 2 + k; a pixel's noise g is drawn by exactly one of them, at every k
  for (const k of [0, 0.01, 0.25, 0.5, 0.75, 0.99]) {
    const R = { band: 'near', from: 'mid', k };
    const cn = lodDither(R, 'near'), cm = lodDither(R, 'mid');
    assert.ok(lodDraws(R, 'near') && lodDraws(R, 'mid') && !lodDraws(R, 'far'));
    let drawnN = 0;
    for (let g = 0; g < 1; g += 1 / 997) { const n = !cut(g, cn), m = !cut(g, cm); assert.ok(n !== m, `k ${k}, noise ${g.toFixed(3)}: one model`); if (n) drawnN++; }
    assert.ok(Math.abs(drawnN / 997 - k) < 0.01, `the arriving model holds k of the pixels (${(drawnN / 997).toFixed(3)} vs ${k})`);
  }
  assert.equal(lodDither({ band: 'mid', from: null, k: 1 }, 'mid'), 0, 'steady: drawn whole');
});

test('records follow the boat\'s key: a reordered or shortened list keeps each boat\'s band and fade', () => {
  const st = lodState(), out = [], eye = [0, 6, 0], dt = 1 / 60;
  const A = { x: atPx(100), z: 0, key: 'a' }, B = { x: 0, z: atPx(30), key: 'b' }, C = { x: -atPx(4), z: 0, key: 'c' };
  fleetLod({ eye, focalPx: F }, [A, B, C], LOD_BANDS.mac, out, st, dt);
  const z0 = B.z;
  for (let k = 1; k <= 80; k++) { B.z = z0 + (atPx(80) - z0) * k / 80; fleetLod({ eye, focalPx: F }, [A, B, C], LOD_BANDS.mac, out, st, dt); if (out[1].from) break; }   // b sails closer: her fade starts
  for (let i = 0; i < 5; i++) fleetLod({ eye, focalPx: F }, [A, B, C], LOD_BANDS.mac, out, st, dt);
  const kb = out[1].k;
  fleetLod({ eye, focalPx: F }, [C, B], LOD_BANDS.mac, out, st, dt);   // a gone, the order changed
  assert.equal(out[0].band, 'far'); assert.equal(out[1].band, 'near'); assert.equal(out[1].from, 'mid');
  assert.ok(Math.abs(out[1].k - kb - dt / LOD_PX.fadeS) < 1e-9, 'b\'s fade went on');
  assert.equal(st.recs.size, 2, 'a\'s record dropped');
});

test('a boat that jumps (a restart\'s box, a respawn) is banded afresh, alone: no fade for her, the others go on', () => {
  const st = lodState(), out = [], eye = [0, 6, 0], dt = 1 / 60;
  const A = { x: atPx(30), z: 0, key: 'a' }, B = { x: 0, z: atPx(100), key: 'b' };
  fleetLod({ eye, focalPx: F }, [A, B], LOD_BANDS.mac, out, st, dt);
  assert.equal(out[0].band, 'mid'); assert.equal(out[1].band, 'near');
  A.x = atPx(120);   // a jump of 200 m: near at once
  fleetLod({ eye, focalPx: F }, [A, B], LOD_BANDS.mac, out, st, dt);
  assert.equal(out[0].band, 'near'); assert.equal(out[0].from, null); assert.equal(out[1].band, 'near');
});

test('the lake\'s draw distance: a boat past drawM fades out (far → none) and back in, never a cut', () => {
  const bands = { ...LOD_BANDS.mac, drawM: 2600 }, st = lodState(), out = [], eye = [0, 6, 0], dt = 1 / 60;
  const seq = [];
  for (let d = 2000; d < 3000; d += 2) { fleetLod({ eye, focalPx: F }, [{ x: d, z: 0 }], bands, out, st, dt); if (seq.at(-1) !== out[0].band) seq.push(out[0].band); }
  for (let d = 3000; d > 2000; d -= 2) { fleetLod({ eye, focalPx: F }, [{ x: d, z: 0 }], bands, out, st, dt); if (seq.at(-1) !== out[0].band) seq.push(out[0].band); }
  assert.deepEqual(seq, ['far', 'none', 'far']);
});
