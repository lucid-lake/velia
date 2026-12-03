// The south shore's moored fleet (v2/sim/mooredFleet.js, render/mooredCraftMesh.js, render/mooredCraft.js): the shipped plan is a fresh
// bake; the slip boats sit in water deep enough, clear of the docks, the piers and each other, bow in; the central dock's slips stay free
// for the player's berth; the buoy boats lie to the wind with the bow toward the ball and ride the water; the pilot's way out and the
// starts stay clear; every kind's mesh is finite, light far and modest near.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planFleet, createMooredFleet, rowsOf, packRow, KIND_DIMS, MOORED, MOORED_KINDS } from '../sim/mooredFleet.js';
import { buildMooredMeshes, buildMoored, DIMS, VF, MOORED_KINDS as MESH_KINDS } from '../render/mooredCraftMesh.js';
import { freeBerths } from '../sim/berthMark.js';
import { ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { MARINA_ROUTE } from '../sim/sailOut.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const SHIPPED = read('v2/assets/towns/moored.json'), ROWS = rowsOf(SHIPPED), H = read('v2/assets/towns/harbour.json');
const DEG = Math.PI / 180;
const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / L2)); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
// a boat's footprint: its outline's points (bow, stern, the sides at the middle and the quarters)
const outline = (r) => {
  const D = KIND_DIMS[r.kind], L = D.L * r.scale, B = D.B * r.scale, h = r.heading * DEG, f = [Math.sin(h), -Math.cos(h)], s = [Math.cos(h), Math.sin(h)];
  return [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.3, 0.45], [-0.4, 0.5], [0.3, -0.45], [-0.4, -0.5]].map(([a, b]) => [r.x + f[0] * L * a + s[0] * B * b, r.z + f[1] * L * a + s[1] * B * b]);
};

test('the shipped plan is a fresh bake (tools/v2-moored-pack.mjs), and the rows round-trip', { timeout: 120000 }, async () => {
  const { packMoored } = await import('../../tools/v2-moored-pack.mjs');
  const { json } = await packMoored();
  assert.deepEqual(json.boats, SHIPPED.boats);
  assert.deepEqual(ROWS.map(packRow), SHIPPED.boats);
  assert.deepEqual([...MOORED_KINDS], [...MESH_KINDS]);
});

test('the mix: a full July marina and buoy fields, mostly runabouts, sloops only on the buoys, an empty ball for the rest', () => {
  const slips = ROWS.filter((r) => r.heading != null), buoys = ROWS.filter((r) => r.heading == null), boats = buoys.filter((r) => r.kind !== 'ball');
  assert.ok(slips.length >= 20, `slip boats ${slips.length}`);
  assert.ok(boats.length >= 100, `buoy boats ${boats.length}`);
  assert.ok(!slips.some((r) => r.kind === 'sloop' || r.kind === 'ball'));
  const share = (k, list) => list.filter((r) => r.kind === k).length / list.length;
  assert.ok(share('bowrider', [...slips, ...boats]) + share('covered', [...slips, ...boats]) > 0.4, 'runabouts lead');
  assert.ok(share('sloop', boats) > 0.1 && share('sloop', boats) < 0.3);
  const white = ROWS.filter((r) => r.kind !== 'ball' && r.hull < 3).length / ROWS.filter((r) => r.kind !== 'ball').length;
  assert.ok(white > 0.6, `off-white hulls ${white.toFixed(2)}`);
});

test("Lakeside: the wall rows' boats lie bow in, clear of the docks, the piles and each other; the player's berths are all still free", () => {
  const lk = ROWS.filter((r) => r.heading != null && r.x > 12850 && r.x < 12950 && r.z > -600 && r.z < -460);
  assert.ok(lk.length >= 5);
  for (const r of lk) {
    for (const p of outline(r)) {
      for (const d of H.docks) assert.ok(segD(p[0], p[1], d.a[0], d.a[1], d.b[0], d.b[1]) > d.width / 2 + 0.05, `boat at ${r.x},${r.z} on a dock`);
      for (const q of H.piles) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.2, `boat at ${r.x},${r.z} on a pile`);
    }
    // bow toward the crib (west-ish: the wall rows' slips open east)
    assert.ok(Math.sin(r.heading * DEG) < -0.8, `heading ${r.heading}`);
  }
  const occupied = ANCHORED_BOATS.filter((b) => b.slip).map((b) => b.slip.id);
  const free = freeBerths(H, { occupied });
  for (const b of free) for (const r of lk) assert.ok(Math.hypot(b.x - r.x, b.z - r.z) > 4, `a berth at ${b.x},${b.z} under a moored boat`);
});

test("Ski Run Marina: boats on both sides of its piers, bow to the pier, clear of every other pier segment and of each other", () => {
  const P = read('v2/assets/towns/piers.json').piers, B = MOORED.skiRun.box;
  const segs = P.filter(([ax, az, bx, bz]) => [ax, bx].every((x) => x > B[0] && x < B[1]) && [az, bz].every((z) => z > B[2] && z < B[3]));
  const sr = ROWS.filter((r) => r.heading != null && r.x > B[0] - 20 && r.x < B[1] + 20 && r.z > B[2] - 20 && r.z < B[3] + 20);
  assert.ok(sr.length >= 12, `Ski Run boats ${sr.length}`);
  for (const r of sr) {
    const own = segs.reduce((m, s) => Math.min(m, segD(r.x, r.z, s[0], s[1], s[2], s[3])), Infinity), L = KIND_DIMS[r.kind].L * r.scale;
    assert.ok(own > L / 2 && own < L / 2 + 1.6, `off her pier ${own.toFixed(2)}`);
    for (const p of outline(r)) for (const s of segs) assert.ok(segD(p[0], p[1], s[0], s[1], s[2], s[3]) > 0.55, 'a hull over a pier');
  }
  for (let i = 0; i < sr.length; i++) for (let j = i + 1; j < sr.length; j++) assert.ok(Math.hypot(sr[i].x - sr[j].x, sr[i].z - sr[j].z) > 2.4, 'two boats in one slip');
});

test("the buoy fields stand clear of the pilot's way out and of every start", () => {
  const buoys = ROWS.filter((r) => r.heading == null), P = MARINA_ROUTE.points;
  for (const r of buoys) for (let i = 0; i + 1 < P.length; i++) assert.ok(segD(r.x, r.z, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]) > 60);
  for (const b of listBirthplaces(CURRENT_WATERS, { all: true })) for (const r of buoys) assert.ok(Math.hypot(r.x - b.x, r.z - b.z) > 100, `a buoy ${Math.hypot(r.x - b.x, r.z - b.z).toFixed(0)} m from ${b.id}`);
});

test('a buoy boat lies to the wind: downwind of her ball, bow toward it, sheering and swinging slowly to a shift; a slip boat stays put; both ride the water', () => {
  const i = ROWS.findIndex((r) => r.heading == null && r.kind === 'sloop'), F = createMooredFleet(ROWS), r = ROWS[i];
  F.step(0, 0, () => 200, [i]);
  const p = F.pose(i, () => 0, {});
  const hd = -p.yaw, toBall = Math.atan2(r.x - p.x, -(r.z - p.z));
  assert.ok(Math.abs(Math.atan2(Math.sin(hd - toBall), Math.cos(hd - toBall))) < 1e-6, 'bow toward the ball');
  const off = Math.hypot(p.x - r.x, p.z - r.z);
  assert.ok(Math.abs(off - (MOORED.buoy.pennantM + KIND_DIMS.sloop.L * r.scale / 2)) < 1e-6);
  const fromDeg = ((hd / DEG) % 360 + 360) % 360;
  assert.ok(Math.abs(((fromDeg - 200 + 540) % 360) - 180) <= MOORED.sheerDeg + 0.5, `bow ${fromDeg.toFixed(1)}° into a 200° wind`);
  // a 90° shift: after 5 s she has barely moved; after a few minutes she lies to the new wind
  F.step(5, 5, () => 290, [i]); const a = -F.pose(i, () => 0, {}).yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(a - hd), Math.cos(a - hd))) < 30 * DEG);
  for (let t = 10; t < 400; t += 1) F.step(1, t, () => 290, [i]);
  const b = ((-F.pose(i, () => 0, {}).yaw / DEG) % 360 + 360) % 360;
  assert.ok(Math.abs(((b - 290 + 540) % 360) - 180) <= MOORED.sheerDeg + 2, `after the shift ${b.toFixed(1)}°`);
  // the water: a slope under her pitches her (bow up on a rising sea ahead), the heave is the mean
  const j = ROWS.findIndex((q) => q.heading != null), q = ROWS[j], hdj = q.heading * DEG;
  const ramp = (x, z) => 0.2 + 0.05 * ((x - q.x) * Math.sin(hdj) - (z - q.z) * Math.cos(hdj));
  const s = F.pose(j, ramp, {});
  assert.ok(Math.abs(s.y - 0.2) < 1e-6 && s.pitch > 0.02 && Math.abs(s.roll) < 1e-6);
  assert.equal(s.x, q.x); assert.equal(-s.yaw, hdj);
});

test('the meshes: every kind near and far, finite, the waterline at y 0, a light far LOD and a modest near one', () => {
  const m = buildMooredMeshes();
  for (const x of m.data) assert.ok(Number.isFinite(x));
  for (const k of MESH_KINDS) {
    const near = m.runs[`${k}-near`].count / 3, far = m.runs[`${k}-far`].count / 3;
    assert.ok(far <= 200, `${k} far ${far} triangles`);
    assert.ok(near <= 7500 && near > far, `${k} near ${near} triangles`);
    // the hull's length is the kind's (within its fittings: the outboard and the platform overhang aft)
    const v = buildMoored(k, { lod: 'near' }); let z0 = Infinity, z1 = -Infinity, y1 = -Infinity;
    for (let o = 0; o < v.length; o += VF) { z0 = Math.min(z0, v[o + 2]); z1 = Math.max(z1, v[o + 2]); y1 = Math.max(y1, v[o + 1]); }
    if (k !== 'ball') assert.ok(Math.abs(-z0 - DIMS[k].L / 2) < 0.6, `${k} bow ${z0.toFixed(2)}`);
    if (k === 'sloop') assert.ok(y1 > 9.5, 'the mast is the thing seen first');
    if (k === 'wake') assert.ok(y1 > 2.6, 'the tower');
  }
});
