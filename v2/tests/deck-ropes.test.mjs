// Halcyon's loose ropes (render/boat/deckRopes.js): laid on v1's real cockpit (the GLBs' up-facing surfaces), never through it
// nor floating over it, clear of the crew's feet, connected to the winches, clutches and the cleat, lighter on a phone; the
// mainsheet's tail follows the traveller car; the device policy (src/core/features.js deckRopes). Behaviour: the builders' output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGlb } from '../engine/gltf.js';
import { buildBoatModels } from '../render/boat/models.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { BOAT_MODELS } from '../../tools/build/glb-pack.mjs';
import { COCKPIT as CK } from '../../src/boat/cockpitPoints.js';
import { POLICIES } from '../../src/core/features.js';
import { FLOOR, footClear } from '../render/boat/crewSteps.js';
import { deckRopes, deckRopesMesh, mainTailLive, refillMainTail, ROPE_SURF, FURL_CLEAT, MAIN_TAIL } from '../render/boat/deckRopes.js';

const ROOT = resolve(import.meta.dirname, '../..');
// the cockpit's up-facing surfaces from v1's models, a 2 cm grid of height lists (canvas, glass and the dodger left out)
const HF = (() => {
  const set = buildBoatModels(Object.fromEntries(BOAT_MODELS.map((n) => [n, parseGlb(readFileSync(resolve(ROOT, 'models/boat', `${n}.glb`)))])), { dims: DEFAULT_DIMS, canvas: { canvas: '#C8B48C', trim: '#1F2A48' } });
  const SKIP = /canvas$|dodger|acrylic|portal|interior|glass|lifering|wheel|turks|stainless_turned|engine_|throttle/;
  const G = 0.02, X0 = -1.7, Z0 = -4.6, NX = 170, NZ = 470, cells = Array.from({ length: NX * NZ }, () => []);
  const P = set.position, I = set.index;
  for (const r of ['always', 'near', 'detail']) {
    const g = set.ranges[r];
    for (let t = g.first; t < g.first + g.count; t += 3) {
      const ids = [I[t], I[t + 1], I[t + 2]]; if (SKIP.test(set.materialNames[set.mat[ids[0]]] ?? '')) continue;
      const [A, B, C] = ids.map((v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]]);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny / (Math.hypot(nx, ny, nz) || 1) < 0.35) continue;   // up-facing only
      const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (Math.abs(d) < 1e-12) continue;
      for (let i = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) - X0) / G - 0.5)); i <= Math.min(NX - 1, Math.floor((Math.max(A[0], B[0], C[0]) - X0) / G - 0.5)); i++)
        for (let k = Math.max(0, Math.ceil((Math.min(A[2], B[2], C[2]) - Z0) / G - 0.5)); k <= Math.min(NZ - 1, Math.floor((Math.max(A[2], B[2], C[2]) - Z0) / G - 0.5)); k++) {
          const px = X0 + (i + 0.5) * G, pz = Z0 + (k + 0.5) * G;
          const w1 = ((px - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (pz - A[2])) / d, w2 = ((B[0] - A[0]) * (pz - A[2]) - (px - A[0]) * (B[2] - A[2])) / d;
          if (w1 < -1e-6 || w2 < -1e-6 || w1 + w2 > 1 + 1e-6) continue;
          cells[k * NX + i].push(A[1] + w1 * (B[1] - A[1]) + w2 * (C[1] - A[1]));
        }
    }
  }
  // the highest surface under a point (at most `up` over it): the floor it rests on
  const under = (x, z, y, up = 0.003) => { const i = Math.round((x - X0) / G - 0.5), k = Math.round((z - Z0) / G - 0.5); let b = null; for (const h of cells[k * NX + i] ?? []) if (h <= y + up && (b == null || h > b)) b = h; return b; };
  return { under };
})();

test('the ropes rest on v1\'s cockpit: no point inside a surface, every laid stretch touching the surface or a rope under it', () => {
  const ropes = deckRopes({ tier: 'full' });
  assert.deepEqual(ropes.map((r) => r.name).sort(), ['clutch-tail-P1', 'clutch-tail-P2', 'clutch-tail-S1', 'clutch-tail-S2', 'dockline-coil-P', 'dockline-coil-S', 'furling-line', 'jib-halyard-coil', 'jibsheet-tail-P', 'jibsheet-tail-S', 'main-halyard-coil', 'pushpit-coil', 'backstay-coil', 'fender-line-0', 'fender-line-1'].sort());
  let laid = 0, sunk = 0, floating = 0, worst = 0;
  for (const rp of ropes) {
    const r = rp.d / 2;
    for (const p of rp.pts) {
      // (inside a winch's or the clutch's own radius the line is in the jaws, the stripper or the cam: hardware it runs through)
      if ([1, -1].some((s) => [CK.winch(s), CK.halyardWinch(s), ...CK.clutches(s)].some((W) => Math.hypot(p[0] - W[0], p[2] - W[2]) < 0.115))) continue;
      if (Math.abs(p[2] - 4.30) < 0.04 && p[1] > 1.45) continue;   // over the pushpit's top rail (the coil hangs on it)
      const h = HF.under(p[0], p[2], p[1]);
      if (h == null) continue;
      const gap = p[1] - r - h;   // the rope's underside over the floor under it
      if (gap < -0.0035) { sunk++; worst = Math.min(worst, gap); }
      if (ROPE_SURF.deckY(p[0], p[2]) != null && Math.abs(p[1] - r - ROPE_SURF.deckY(p[0], p[2])) < 0.004) { laid++; if (Math.abs(gap) > 0.0115) floating++; }   // (11.5 mm: the sole's ropes rest 7 mm over the GLB's teak, where the GPU frame shows its surface)
    }
  }
  assert.ok(laid > 400, `most of the heaps lie on the deck (${laid} points)`);
  assert.equal(sunk, 0, `no point under the surface (worst ${(worst * 1000).toFixed(1)} mm)`);
  assert.ok(floating / laid < 0.03, `a laid point is on the model's own surface within 11.5 mm (${floating} of ${laid} off)`);
});

test('the heaps lie on clear sole: none where the helmsman stands, the crew sits at the winch or plants her feet crossing', () => {
  const feet = [];
  for (const s of [1, -1]) {
    feet.push([s * 0.25, 2.93], [s * 0.82, 2.65], [s * 0.82, 2.76], [s * 0.82, 2.54], [s * 0.55, 2.0], [s * 0.55, 1.87], [s * 0.55, 2.13]);   // the helm's feet, the winch seat's (crew.js WINCHAT), the rail's
    for (let z = FLOOR.fwdZ; z <= FLOOR.roundZ + 0.1; z += 0.05) feet.push([s * 0.4, z]);   // the crossing's band forward of the wheel
  }
  for (const rp of deckRopes({ tier: 'full' })) for (const p of rp.pts) {
    if (Math.abs(p[1] - rp.d / 2 - ROPE_SURF.sole) > 0.03) continue;   // on the sole only
    for (const f of feet) assert.ok(Math.hypot(p[0] - f[0], p[2] - f[1]) > 0.14, `${rp.name} at ${p[0].toFixed(2)}, ${p[2].toFixed(2)} under a foot at ${f}`);
    assert.ok(footClear(p[0], p[2], 0.02) || p[2] < FLOOR.fwdZ || (p[2] > 3.2 && Math.abs(p[0]) < 0.97), `on real sole, not inside the pedestal (aft of the helmsman's heels counts) ${p[0].toFixed(2)}, ${p[2].toFixed(2)}`);
    assert.ok(p[2] > 2.82, `${rp.name}: the sole's heaps are aft of the winch seat's feet (${p[2].toFixed(2)})`);
  }
});

test('the lines start at real hardware: the sheets on the primaries\' drums, the halyards on the cabin-top winches, the tails out of the clutches, the furling line into its cleat', () => {
  const by = Object.fromEntries(deckRopes({ tier: 'full' }).map((r) => [r.name, r]));
  const nearDrum = (rp, W, R, y0, y1) => rp.pts.filter((p) => Math.abs(Math.hypot(p[0] - W[0], p[2] - W[2]) - R) < 0.008 && p[1] > y0 && p[1] < y1).length;
  for (const [s, k] of [[1, 'S'], [-1, 'P']]) {
    assert.ok(nearDrum(by[`jibsheet-tail-${k}`], CK.winch(s), 0.06, 1.25, 1.34) > 30, `three turns on the ${k} primary`);
    assert.ok(nearDrum(by[`${s > 0 ? 'main' : 'jib'}-halyard-coil`], CK.halyardWinch(s), 0.0515, 1.40, 1.45) > 15, `two turns on the ${k} halyard winch`);
    for (const c of [1, 2]) { const cl = CK.clutches(s)[c]; assert.ok(by[`clutch-tail-${k}${c}`].pts.some((p) => Math.hypot(p[0] - cl[0], p[2] - cl[2]) < 0.02), `the tail runs through clutch ${c}`); }
  }
  assert.ok(by['furling-line'].pts.some((p) => Math.hypot(p[0] - FURL_CLEAT[0], p[1] - FURL_CLEAT[1] - 0.016, p[2] - FURL_CLEAT[2]) < 0.03), 'the furling line through its cleat');
  assert.ok(by['furling-line'].pts[0][2] < -3.1, 'from the drum at the stem');
  // a dropped heap: no bend tighter than about 4 diameters (rope's stiffness), and its bends vary (wide loops and tight ones)
  const h = by['jibsheet-tail-S'].pts.filter((p) => p[1] < 0.6);
  let curv = []; for (let i = 2; i < h.length; i += 2) { const a = h[i - 2], b = h[i - 1], c = h[i]; const ab = Math.hypot(b[0] - a[0], b[2] - a[2]), bc = Math.hypot(c[0] - b[0], c[2] - b[2]), ac = Math.hypot(c[0] - a[0], c[2] - a[2]); const s2 = (ab + bc + ac) / 2, area = Math.sqrt(Math.max(0, s2 * (s2 - ab) * (s2 - bc) * (s2 - ac))); if (area > 1e-7) curv.push(4 * area / (ab * bc * ac)); }
  curv.sort((x, y) => x - y);
  assert.ok(curv[Math.floor(curv.length * 0.98)] < 1 / (3.4 * 0.012), `no kink: the tightest bends (98th percentile) over 3.4 diameters (${(1 / curv[Math.floor(curv.length * 0.98)] * 1000).toFixed(0)} mm)`);
  assert.ok(curv[Math.floor(curv.length * 0.8)] > 1.5 * curv[Math.floor(curv.length * 0.3)], 'the heap\'s bends vary (loose loops and straighter runs)');
});

test('the mesh: full on a desktop, lite (fewer sides, steps and pieces) on a phone; the vertex records carry the rope flag', () => {
  const F = deckRopesMesh({ tier: 'full' }), L = deckRopesMesh({ tier: 'lite' });
  assert.ok(F.triangles < 75000 && F.triangles > 20000, `full ${F.triangles} triangles`);
  assert.ok(L.triangles < F.triangles / 3, `lite ${L.triangles} triangles`);
  assert.ok(!L.pieces.includes('furling-line'), 'no furling line on a phone');
  let ropeVerts = 0; for (let i = 0; i < F.mr.length; i += 2) if (F.mr[i] < -0.5) ropeVerts++;
  assert.ok(ropeVerts > F.vertices * 0.95, 'rope vertices carry mr.x < −0.5 (the shader\'s rope branch); the cleat is a plain solid');
  for (let i = 0; i < F.color.length; i++) assert.ok(F.color[i] >= 0 && F.color[i] <= 1);
  // the contact shade: a band under every laid stretch, darkest under the rope, nothing at its edge
  const C = F.contact; let dark = 0, clear = 0;
  for (let i = 0; i < C.color.length; i += 3) { if (C.color[i] < 0.7) dark++; if (C.color[i] > 0.999) clear++; }
  assert.ok(C.triangles > 5000 && dark > 500 && clear > 1000, `the contact shade (${C.triangles} triangles, ${dark} dark, ${clear} clear edge vertices)`);
});

test('every rope triangle faces out (the solid pipeline culls back faces: round 1 drew the tubes inside out and they sank into the teak from above)', () => {
  const M = deckRopesMesh({ tier: 'full' }), P = M.position, N = M.normal, I = M.index;
  let out = 0, tris = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
    const u = [0, 1, 2].map((i) => P[3 * b + i] - P[3 * a + i]), v = [0, 1, 2].map((i) => P[3 * c + i] - P[3 * a + i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l < 1e-12) continue;
    tris++; if (n[0] * N[3 * a] + n[1] * N[3 * a + 1] + n[2] * N[3 * a + 2] > 0) out++;
  }
  assert.ok(out / tris > 0.993, `${out} of ${tris} counter-clockwise from outside`);
});

test('the mainsheet\'s tail follows the traveller car: the leg starts at the car, the pile stays, the topology fixed', () => {
  const m = mainTailLive(0, 'full'), n = m.position.length, pile = m.position.slice(n - 3);   // the end cap's centre: the pile's end
  for (const x of [0.45, -0.5, 0.1]) {
    assert.equal(refillMainTail(m, x), true);
    assert.equal(m.position.length, n);
    assert.ok(Math.abs(m.position[0] - x) < 0.02, `the first ring at the car (${m.position[0].toFixed(3)} vs ${x})`);
    assert.deepEqual(Array.from(m.position.slice(n - 3)), Array.from(pile), 'the pile on the hatch does not move');
  }
  const z = []; for (let i = 2; i < n; i += 3) z.push(m.position[i]);
  assert.ok(Math.max(...z) <= MAIN_TAIL.box.z[1] + 0.02, 'the pile stays on the cabin top, forward of its aft edge');
});

test('the policy: full on a desktop or a tablet, lite on a phone, the flag wins; a capture full', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.deckRopes.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'full');
  assert.equal(tier({ form: 'tablet', gpu: 2 }), 'full');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'lite');
  assert.equal(tier({ form: 'phone', gpu: 0 }, true), 'full');
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { ropes: 'off' }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 0 }, false, { ropes: 'full' }), 'full');
});
