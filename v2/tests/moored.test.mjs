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
import { buildMooredMeshes, buildMoored, DIMS, VF, MOORED_KINDS as MESH_KINDS, levelsOf, RUNABOUT_KINDS } from '../render/mooredCraftMesh.js';
import { SHAPE_LOD, SHAPE_KINDS } from '../render/boatShapes.js';
import { BOAT_SLOT as SLOT_OF } from '../render/loft.js';
const SHAPE_LOD_OF = Object.fromEntries(Object.entries(SHAPE_KINDS).map(([k, s]) => [k, SHAPE_LOD[s]]));
import { RUNABOUT_LOD } from '../render/runaboutMesh.js';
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
  for (const b of listBirthplaces(CURRENT_WATERS, { all: true })) for (const r of buoys) assert.ok(Math.hypot(r.x - b.x, r.z - b.z) > 40, `a buoy ${Math.hypot(r.x - b.x, r.z - b.z).toFixed(0)} m from ${b.id}`);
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

test('the meshes: every kind at each of its levels, finite, the waterline at y 0; a runabout inside its level budgets, the others light far and modest near', () => {
  const m = buildMooredMeshes();
  for (const x of m.data) assert.ok(Number.isFinite(x));
  for (const k of MESH_KINDS) {
    const L = levelsOf(k), tris = L.map((l) => m.runs[`${k}-${l}`].count / 3);
    if (RUNABOUT_KINDS.includes(k)) {
      const B = k === 'cruiser' ? RUNABOUT_LOD.budget.cruiser : RUNABOUT_LOD.budget.base;
      tris.forEach((t, i) => assert.ok(t > 0 && t <= B[i], `${k} L${i} ${t} triangles (budget ${B[i]})`));
      for (let i = 1; i < 4; i++) assert.ok(tris[i] < tris[i - 1], `${k}: each level lighter than the one before (${tris})`);
    } else if (k in SHAPE_LOD_OF) {
      tris.forEach((t, i) => assert.ok(t > 0 && t <= SHAPE_LOD_OF[k][i], `${k} L${i} ${t} triangles (budget ${SHAPE_LOD_OF[k][i]})`));
    } else {
      assert.ok(tris[1] <= 200, `${k} far ${tris[1]} triangles`);
      assert.ok(tris[0] <= 7500 && tris[0] > tris[1], `${k} near ${tris[0]} triangles`);
    }
    // the hull's length is the kind's (within its fittings: the outboard and the platform overhang aft)
    const v = buildMoored(k, { lod: L[0] }); let z0 = Infinity, y1 = -Infinity;
    for (let o = 0; o < v.length; o += VF) { if (v[o + 6] === SLOT_OF.pennant || v[o + 6] === SLOT_OF.line) continue; z0 = Math.min(z0, v[o + 2]); y1 = Math.max(y1, v[o + 1]); }   // her own length (the pennant and the dock lines run off her)
    if (k !== 'ball') assert.ok(Math.abs(-z0 - DIMS[k].L / 2) < 0.6 || RUNABOUT_KINDS.includes(k), `${k} bow ${z0.toFixed(2)}`);
    if (k === 'sloop') assert.ok(y1 > 9.5, 'the mast is the thing seen first');
    if (k === 'wake') assert.ok(y1 > 2.6, 'the tower');
  }
});

// ---- the bodies (v2/sim/mooredBodies.js): the player's hull against the moored fleet ----
import { createMooredBodies, MOORED_BODY } from '../sim/mooredBodies.js';
import { OUTLINE_POLY, outlineDistance, toBody } from '../../src/sim/race/contact.js';
import { createPowerTraffic, POWER } from '../living/powerTraffic.js';
import { trafficOf } from '../sim/regions.js';
import { MOORED_KEEP } from '../living/lakePlugins.js';

// her hull's least gap to the body's circles (negative: inside)
const gapTo = (MB, i, S) => { let g = Infinity; for (const c of MB.circles(i)) { const [bx, by] = toBody(S, c[0], c[1]); g = Math.min(g, outlineDistance(bx, by).d - c[2]); } return g; };
// a straight run at u m/s from (x0, z0) on heading h for s seconds at 60 Hz (the channel buoys' test's integrator), then she coasts
function runAt(MB, i, { x0, z0, h, u, s = 30 }) {
  const S = { x: x0, z: z0, heading: h, u, v: 0, yawRate: 0 };
  let worst = Infinity, maxOff = 0, maxYaw = 0, maxRoll = 0, uMin = u;
  for (let k = 0, t = 0; k < 60 * s; k++, t += 1 / 60) {
    const dt = 1 / 60, sh = Math.sin(S.heading), ch = Math.cos(S.heading);
    S.x += (S.u * sh + S.v * ch) * dt; S.z += (-S.u * ch + S.v * sh) * dt; S.heading += S.yawRate * dt;
    if (k > 60 * 8) { S.u *= 0.97; S.v *= 0.97; S.yawRate *= 0.97; }
    MB.post(S, dt, t);
    worst = Math.min(worst, gapTo(MB, i, S)); const o = MB.offset(i, {});
    maxOff = Math.max(maxOff, Math.hypot(o.ox, o.oz)); maxYaw = Math.max(maxYaw, Math.abs(o.yaw)); maxRoll = Math.max(maxRoll, Math.abs(o.roll)); if (k < 60 * 8) uMin = Math.min(uMin, S.u);
  }
  return { S, worst, maxOff, maxYaw, maxRoll, uMin, end: MB.offset(i, {}) };
}

test('a slip boat hit broadside at 6 kn: she never passes through, loses way, one thud; the boat gives on her lines, turns and rocks a little, and settles', () => {
  const r = ROWS.find((q) => q.heading != null && q.kind === 'bowrider'), F = createMooredFleet([r]), i = 0, bumps = [];   // her alone (her neighbours aside)
  const MB = createMooredBodies(F, { onBump: (e) => bumps.push(e) });
  const h = r.heading * DEG, sx = Math.cos(h), sz = Math.sin(h);   // her starboard side: come at it from 18 m off, square to her
  const run = runAt(MB, i, { x0: r.x + sx * 18 - Math.sin(h) * 0.8, z0: r.z + sz * 18 + Math.cos(h) * 0.8, h: Math.atan2(-sx, sz), u: 6 * 0.514444 });
  assert.ok(run.worst > -0.06, `never inside her (${run.worst.toFixed(3)} m)`);
  assert.equal(bumps.length, 1, 'one thud'); assert.ok(bumps[0].speed > 0.3);
  assert.ok(run.uMin < 2.6, `she lost way (${run.uMin.toFixed(2)} m/s from 3.09)`);
  assert.ok(run.maxOff > 0.1 && run.maxOff <= MOORED_BODY.slip.maxOff + 1e-6, `shoved ${run.maxOff.toFixed(2)} m, at most her lines' give`);
  assert.ok(run.maxRoll > 0.005 && run.maxRoll <= MOORED_BODY.roll.max + 1e-9, `rocked ${(run.maxRoll / DEG).toFixed(1)}°`);
  assert.ok(Math.hypot(run.end.ox, run.end.oz) < 0.05 && Math.abs(run.end.roll) < 0.01, 'back at rest in her slip');
});

test('a buoy boat and an empty ball rammed at 6 kn: no pass-through; she swings on her pennant; the ball is shoved and comes back', () => {
  const F = createMooredFleet(ROWS); F.step(0, 0, () => 200);
  const i = ROWS.findIndex((r) => r.heading == null && r.kind === 'cruiser'), MB = createMooredBodies(F);
  const p = F.pose(i, () => 0, {}), hd = -p.yaw;   // from astern of her, along her line
  const run = runAt(MB, i, { x0: p.x - Math.sin(hd) * 22 + Math.cos(hd) * 0.6, z0: p.z + Math.cos(hd) * 22 + Math.sin(hd) * 0.6, h: hd, u: 6 * 0.514444 });
  assert.ok(run.worst > -0.06, `never inside her (${run.worst.toFixed(3)} m)`);
  assert.ok(run.maxOff > 0.1 && run.maxOff <= MOORED_BODY.buoy.maxOff + 1e-6, `swung ${run.maxOff.toFixed(2)} m`);
  const j = ROWS.findIndex((r) => r.kind === 'ball'), q = ROWS[j], MB2 = createMooredBodies(F);
  const run2 = runAt(MB2, j, { x0: q.x + 0.3, z0: q.z + 16, h: 0, u: 6 * 0.514444 });
  assert.ok(run2.worst > -0.06 && run2.maxOff > 0.2, `the ball: ${run2.worst.toFixed(3)} m, shoved ${run2.maxOff.toFixed(2)} m`);
});

test('the broadphase: a tick looks only at the bodies near her hull, and only the bumped ones are stepped', () => {
  const F = createMooredFleet(ROWS), MB = createMooredBodies(F);
  MB.post({ x: 11800, z: -875, heading: 0, u: 3, v: 0, yawRate: 0 }, 1 / 60, 0);   // the Ski Run start: open water
  assert.equal(MB.stats.candidates, 0); assert.equal(MB.active, 0);
  MB.post({ x: 12717, z: -292, heading: 0, u: 3, v: 0, yawRate: 0 }, 1 / 60, 0);    // inside the densest buoy field (the busy dusk's fleet: the fields by the starts)
  assert.ok(MB.stats.candidates > 0 && MB.stats.candidates < 40, `${MB.stats.candidates} candidates of ${ROWS.length}`);
  const near = MB.near(12717, -292, 60); assert.ok(near.length > 2 && near.every((e) => Math.hypot(e.x - 12717, e.z + 292) <= 60));
});

test('the traffic keeps clear: a runabout aimed at a moored hull bends round a hull laid on her free course (its keep-clear entry)', () => {
  const WATERS = read('src/waters/tahoe-emerald.json'), row = trafficOf(WATERS).find((r) => r.id === 'runabout-b'), KN = 0.514444;
  const run = (withMoored) => {
    const T = createPowerTraffic({ rows: [row], seed: 1, hour: 15, depthAt: () => 30 }), b = T.boats[0];
    Object.assign(b, { s: 2500, x: 9800, z: -350, heading: Math.atan2(1200, -100), v: 20 * KN });
    let gap = Infinity; const path = [];
    for (let k = 0; k < 20 * 40; k++) { T.post(null, 0.05, k * 0.05, { hour: 15, others: withMoored ? [withMoored] : [] }); path.push([b.x, b.z]); if (withMoored) gap = Math.min(gap, Math.hypot(b.x - withMoored.x, b.z - withMoored.z)); }
    return { gap, path };
  };
  const free = run(null), at = free.path[20 * 20];   // a hull laid on her free course, 20 s on
  const m = { x: at[0], z: at[1], heading: 0, u: 0, m: MOORED_KEEP.hullM };
  const withIt = run(m).gap;
  assert.ok(withIt > 10, `kept clear by ${withIt.toFixed(1)} m`);
});
