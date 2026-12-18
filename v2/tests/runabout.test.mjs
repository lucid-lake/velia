// The runabout (render/runaboutMesh.js, render/runaboutShade.js) and its wiring through the fleet tables: every kit at every level is
// finite and inside its budget, the hardware the 15 m bar counts is there at L0, the moored parts and the skipper are where their use
// says, the moored drive tilts clear of the water, the levels' table and its cap, and the moored fleet and the traffic both draw it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRunabout, KITS, RUN_KITS, HULLS, HULL_OF, MOTOR, RUNABOUT_LOD, lodBand, HELM, SLOT, VF } from '../render/runaboutMesh.js';
import { rbFlags, RB_FLAG } from '../render/runaboutShade.js';
import { buildMooredMeshes, levelFor, capL0, RUNABOUT_KINDS, MOORED_KINDS, levelsOf } from '../render/mooredCraftMesh.js';
import { buildCraftMeshes, craftKey, kitOf } from '../render/smallCraftMesh.js';
import { rowsOf, PALETTE } from '../sim/mooredFleet.js';
import { hull as loftHull } from '../render/loft.js';
import MOORED_JSON from '../assets/towns/moored.json' with { type: 'json' };
import { buildMoored } from '../render/mooredCraftMesh.js';
import { C28, buildTritoon } from '../render/boatShapes.js';
import { trafficOf } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { startTriangles, TODAY_START_TRIS } from '../../tools/v2-moored-pack.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const verts = (a) => { const out = []; for (let i = 0; i < a.length; i += VF) out.push([a[i], a[i + 1], a[i + 2], a[i + 6]]); return out; };
const tris = (a) => a.length / VF / 3;

test('every kit at every level: finite, whole triangles, inside its budget, each level lighter than the one before', () => {
  for (const kit of KITS) {
    const B = kit === 'cruiser' ? RUNABOUT_LOD.budget.cruiser : RUNABOUT_LOD.budget.base, n = [];
    for (let l = 0; l < 4; l++) {
      const a = buildRunabout(kit, { lod: l });
      assert.equal(a.length % (VF * 3), 0); for (const x of a) assert.ok(Number.isFinite(x));
      n.push(tris(a)); assert.ok(n[l] <= B[l], `${kit} L${l}: ${n[l]} triangles (budget ${B[l]})`);
    }
    for (let l = 1; l < 4; l++) assert.ok(n[l] < n[l - 1], `${kit}: ${n}`);
    assert.ok(n[0] > 4 * n[1] * 0.9 || kit === 'covered', `${kit}: L1 about a quarter of L0 (${n})`);
  }
});

// the moored shader lights a hull face by its normal and bends one turned from the eye round to a grazing angle (the silhouette's
// facets): a whole side whose normals point into the boat is bent everywhere and mirrors the sky and the low sun as a white lamp
test('both topsides face outboard at every level: the runabouts\' lofted hull and the sloop\'s far hull, port as starboard', () => {
  for (const kind of ['bowrider', 'covered', 'wake', 'cruiser', 'sloop']) for (const lod of levelsOf(kind)) {
    const a = buildMoored(kind, { lod }); let mx = 0;
    for (let i = 0; i < a.length; i += VF) if (a[i + 6] === SLOT.hull) mx = Math.max(mx, Math.abs(a[i]));
    const side = { port: [0, 0], stbd: [0, 0] };   // [outboard, inboard] among the outermost topside vertices (85 % of the beam out, over the water)
    for (let i = 0; i < a.length; i += VF) {
      if (a[i + 6] !== SLOT.hull || Math.abs(a[i]) < 0.85 * mx || a[i + 1] < 0.05) continue;
      side[a[i] < 0 ? 'port' : 'stbd'][Math.sign(a[i]) * a[i + 3] > 0 ? 0 : 1]++;
    }
    for (const [name, [out, inb]] of Object.entries(side)) assert.ok(out + inb > 0 && out / (out + inb) >= 0.6, `${kind} ${lod} ${name}: ${out} outboard, ${inb} inboard`);
    assert.equal(side.port[0], side.stbd[0], `${kind} ${lod}: the sides mirror (${side.port} / ${side.stbd})`);
  }
});

test('L0 carries the hardware the 15 m bar counts: six cleats, the bow eye, port red and starboard green lenses, the stern light at 1.05 m, the cove stripe, the outboard\'s cowl and prop, fenders, lines and the pennant', () => {
  const H = HULLS.bowrider, v = verts(buildRunabout('bowrider', { lod: 0 })), has = (pred) => v.some(([x, y, z, s]) => pred(x, y, z, s));
  // cleats: stainless near the gunwale at the bow, midships and the stern, each side
  for (const sx of [-1, 1]) for (const u of [0.07, 0.5, 0.93]) { const z = -H.L / 2 + u * H.L; assert.ok(has((x, y, zz, s) => s === SLOT.metal && Math.sign(x) === sx && Math.abs(zz - z) < 0.12 && y > H.sheer - 0.05), `a cleat at u ${u} side ${sx}`); }
  assert.ok(has((x, y, z, s) => s === SLOT.metal && Math.abs(x) < 0.02 && Math.abs(y - 0.3) < 0.05 && z < -H.L / 2 + 0.7), 'the bow eye on the stem, 0.3 m over the water');
  assert.ok(has((x, y, z, s) => s === SLOT.lensR && x < 0) && !has((x, y, z, s) => s === SLOT.lensR && x > 0), 'red to port');
  assert.ok(has((x, y, z, s) => s === SLOT.lensG && x > 0) && !has((x, y, z, s) => s === SLOT.lensG && x < 0), 'green to starboard');
  assert.ok(has((x, y, z, s) => s === SLOT.lensW && y > H.sheer + 0.95), 'the all-round light on its pole');
  for (const k of ['stripe', 'cowl', 'prop', 'fender', 'line', 'pennant', 'bimini', 'boot', 'glass', 'seat']) assert.ok(has((x, y, z, s) => s === SLOT[k]), k);
  // the cruiser's kit: the coachroof's windows, the radome on the arch, the pulpit, the sterndrive (no outboard cowl)
  const c = verts(buildRunabout('cruiser', { lod: 0 }));
  assert.ok(c.some(([, y, , s]) => s === SLOT.liner && y > HULLS.cruiser.sheer + 1.4), 'the radome on the arch');
  assert.ok(c.some(([, , , s]) => s === SLOT.leg) && !c.some(([, , , s]) => s === SLOT.cowl), 'a sterndrive, no outboard');
  assert.ok(Math.max(...c.map((p) => p[2])) - Math.min(...c.map((p) => p[2])) > 8.8, 'the stretched hull and her platform');
  // the wake boat's tower over 2.6 m; the covered kit's canvas over the open boat, no seats under it
  assert.ok(verts(buildRunabout('wake', { lod: 0 })).some(([, y]) => y > 2.6));
  const cv = verts(buildRunabout('covered', { lod: 0 }));
  assert.ok(cv.some(([, , , s]) => s === SLOT.canvas) && !cv.some(([, , , s]) => s === SLOT.seat));
});

test('a use\'s parts: moored carries the mooring gear and no figure; under way the skipper at the helm and no mooring gear', () => {
  for (const kit of RUN_KITS) {
    const run = verts(buildRunabout(kit, { lod: 0, use: 'run' })), moor = verts(buildRunabout(kit, { lod: 0 }));
    const gear = [SLOT.fender, SLOT.line, SLOT.pennant, SLOT.bimini, SLOT.boot];
    assert.ok(!run.some(([, , , s]) => gear.includes(s)) && moor.some(([, , , s]) => gear.includes(s)), kit);
    assert.ok(run.some(([, , , s]) => s === SLOT.rider) && !moor.some(([, , , s]) => s >= SLOT.rider && s <= SLOT.glove), kit);
    const h = HELM[kit]; assert.ok(h.seat[1] > h.sole && h.wheel[2] < h.seat[2], `${kit}: the wheel ahead of the seat`);
  }
  assert.ok(!verts(buildRunabout('bowrider', { lod: 3, use: 'run' })).some(([, , , s]) => s === SLOT.rider), 'no figure at L3');
});

test('the moored drive tilts up about its pivot (the outboard clear of the water) (render/runaboutShade.js rbPose\'s turn), the cowl over the stern', () => {
  for (const kit of ['bowrider', 'cruiser']) {
    const M = MOTOR[kit], c = Math.cos(M.tilt), s = Math.sin(M.tilt), H = HULLS[HULL_OF[kit]];
    const turn = ([, y, z]) => { const dy = y - M.pivot[0], dz = z - M.pivot[1]; return [M.pivot[0] + dy * c - dz * s, M.pivot[1] + dy * s + dz * c]; };
    const parts = verts(buildRunabout(kit, { lod: 0 })).filter(([, , , sl]) => sl === SLOT.prop || sl === SLOT.leg);
    const low = Math.min(...parts.map((p) => turn(p)[0])), downLow = Math.min(...parts.map((p) => p[1]));
    assert.ok(downLow < -0.2, `${kit}: leg down, the prop in the water (${downLow.toFixed(2)})`);
    assert.ok(kit === 'cruiser' ? low > downLow + 0.25 : low > 0.15, `${kit}: tilted, the drive's lowest point ${low.toFixed(2)} m (down ${downLow.toFixed(2)})`);   // the outboard clear of the water; the sterndrive trimmed up, its prop at the surface
    if (kit === 'bowrider') { const cowl = verts(buildRunabout(kit, { lod: 0 })).filter((p) => p[3] === SLOT.cowl).map(turn); assert.ok(Math.min(...cowl.map((q) => q[1])) < H.L / 2, 'the cowl tips forward over the transom'); }
  }
  assert.equal(MOTOR.wake, null, 'an inboard has no tilt');
});

test('the levels: 60, 300 and 1200 m with hysteresis, never L0 on a phone; only the nearest six keep L0', () => {
  assert.deepEqual(RUNABOUT_LOD.edges, [60, 300, 1200]);
  assert.deepEqual([10, 59, 61, 299, 301, 1199, 1201, 3000].map((d) => lodBand(d)), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(lodBand(63, 0), 0); assert.equal(lodBand(57, 1), 1); assert.equal(lodBand(310, 1), 1); assert.equal(lodBand(290, 2), 2);
  assert.equal(lodBand(5, null, { noL0: true }), 1);
  assert.equal(levelFor('bowrider', 30), 0); assert.equal(levelFor('pontoon', 30), 0); assert.equal(levelFor('pontoon', 270), 1); assert.equal(levelFor('ball', 270, 0), 0);
  const d = new Float64Array([50, 10, 40, 20, 30, 55, 5, 45]), c = [0, 1, 2, 3, 4, 5, 6, 7];
  assert.equal(capL0(c, d), 6); assert.deepEqual(c.slice(0, 6), [6, 1, 3, 4, 2, 7]);
});

test('the flags: a slip boat shows fenders and lines, a buoy boat the pennant; the cover has no bimini; one per boat, by her own number', () => {
  const a = rbFlags('bowrider', { slip: true, phase: 0.2 }), b = rbFlags('bowrider', { slip: false, phase: 0.2 });
  assert.ok(a & RB_FLAG.slip && !(a & RB_FLAG.ball) && b & RB_FLAG.ball && !(b & RB_FLAG.slip));
  assert.equal(rbFlags('covered', { slip: true, phase: 0.01 }) & (RB_FLAG.up | RB_FLAG.folded), 0);
  let up = 0, fold = 0, none = 0;
  for (let i = 0; i < 200; i++) { const f = rbFlags('bowrider', { slip: true, phase: i / 200 }); if (f & RB_FLAG.up) up++; else if (f & RB_FLAG.folded) fold++; else none++; assert.ok(!((f & RB_FLAG.up) && (f & RB_FLAG.folded))); }
  assert.ok(up > 40 && fold > 40 && none > 20, `${up} up, ${fold} folded, ${none} without`);
});

test('the fleet tables draw it: the moored kinds are its kits (the same meshes), the traffic\'s power rows its kits under way, no old runabout run left', () => {
  const M = buildMooredMeshes();
  for (const k of RUNABOUT_KINDS) for (let l = 0; l < 4; l++) assert.equal(M.runs[`${k}-L${l}`].count / 3, tris(buildRunabout(k, { lod: l })), `${k} L${l}`);
  assert.ok(!Object.keys(M.runs).some((k) => /^(bowrider|covered|wake|cruiser)-(near|far)$/.test(k)), 'no near/far runabout meshes');
  const C = buildCraftMeshes(), power = trafficOf(CURRENT_WATERS, 'power');
  assert.ok(power.length >= 6);
  // (a pontoon: the tri-toon under way; the rest the runabout's kits, the charter's cruiser too)
  for (const r of power.filter((q) => kitOf(q) !== 'pontoon')) for (let l = 0; l < 4; l++) assert.equal(C.runs[craftKey('power', kitOf(r), l)].count / 3, tris(buildRunabout(kitOf(r), { lod: l, use: 'run' })), `${r.id} L${l}`);
  for (const l of [0, 1, 2, 3]) assert.equal(C.runs[craftKey('power', 'pontoon', l)].count / 3, tris(buildTritoon(l, { use: 'run' })), `pontoon L${l}`);
  assert.ok(power.some((r) => kitOf(r) === 'wake'), 'a wake boat out under way');
  assert.ok(!Object.keys(C.runs).some((k) => k === 'power-near' || k === 'power-far'));
  const rows = rowsOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/moored.json'), 'utf8')));
  assert.ok(rows.every((r) => MOORED_KINDS.includes(r.kind)) && rows.some((r) => RUNABOUT_KINDS.includes(r.kind)));
});

test('the cost bound: the moored triangles at every start pose with the runabout\'s levels stay under today\'s', async () => {
  const rows = rowsOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/moored.json'), 'utf8')));
  const T = await startTriangles(rows);
  for (const [id, t] of Object.entries(T)) assert.ok(t.tris <= (TODAY_START_TRIS[id] ?? 0), `${id}: ${t.tris} > ${TODAY_START_TRIS[id]}`);
});

// the hull's skin half-width at (y, z) from its lofted sections (render/loft.js hull's rows), for the fit checks
function skinAt(H) {
  const B = { quad() {}, squad() {}, tri() {}, tube() {}, norm: (v) => v }, { port } = loftHull(B, H, { n: 28, detail: 2 });
  const x = (pts, y) => { for (let j = 0; j < pts.length - 1; j++) { const a = pts[j], b = pts[j + 1]; if ((a[1] - y) * (b[1] - y) <= 0) { const t = (y - a[1]) / ((b[1] - a[1]) || 1e-6); return Math.abs(a[0] + (b[0] - a[0]) * t); } } return 0; };
  return (y, z) => { let i = 0; while (i < port.length - 2 && port[i + 1][0][2] < z) i++; const a = port[i], b = port[i + 1], t = Math.max(0, Math.min(1, (z - a[0][2]) / ((b[0][2] - a[0][2]) || 1e-6))); return x(a, y) + (x(b, y) - x(a, y)) * t; };
}

test('the open bows\' seat bases stand inside the topsides along their length (no corner through the skin near the stem)', () => {
  for (const kit of ['bowrider', 'wake']) {
    const H = HULLS[HULL_OF[kit]], skin = skinAt(H);
    const out = verts(buildRunabout(kit, { lod: 0 })).filter(([x, y, z, s]) => (s === SLOT.liner || s === SLOT.seat) && z < 0 && y > 0.05 && y < H.sheer - 0.05 && Math.abs(x) > skin(y, z) + 0.01);
    assert.equal(out.length, 0, `${kit}: ${out.length} liner or seat points outside the skin, e.g. ${out.slice(0, 2).map((p) => p.map((c) => c.toFixed(2)).join(',')).join(' ')}`);
  }
});

test('the cruiser: a moulded coachroof (rounded shoulders, a crowned top) and a curved wrap screen at L0, an off-white, ivory or sand hull', () => {
  const v = verts(buildRunabout('cruiser', { lod: 0 })), H = HULLS.cruiser;
  const glass = v.filter((p) => p[3] === SLOT.glass && p[1] > H.sheer + 0.3);
  const xs = [...new Set(glass.map((p) => p[0].toFixed(2)))];
  assert.ok(xs.length >= 12, `the screen's panes round its arc (${xs.length} distinct x)`);
  const roofTop = v.filter((p) => p[3] === SLOT.deck && p[1] > H.sheer + 0.4);
  assert.ok(new Set(roofTop.map((p) => p[1].toFixed(2))).size >= 6, 'the coachroof top crowned (many heights), not a flat lid');
  const light = new Set([0, 1, 2, 7]), cruisers = MOORED_JSON.boats.filter((b) => MOORED_JSON.kinds[b[3]] === 'cruiser');
  assert.ok(cruisers.length > 0 && cruisers.every((b) => light.has(b[5])), `every cruiser's gelcoat light (${cruisers.map((b) => PALETTE.hull[b[5]]).join(' ')})`);
});

test('the Catalina\'s furled genoa: a slim roll round the forestay, thickest over the drum, tapering to its head', () => {
  const v = verts(buildMoored('sloop', { lod: 'L0' })).filter((p) => p[3] === SLOT.sail);
  assert.ok(v.length > 100, 'the genoa is its own sail part');
  const a = C28.stay.stem, b = C28.stay.head, e = b.map((c, i) => c - a[i]), L = Math.hypot(...e), u = e.map((c) => c / L);
  const radius = (lo, hi) => Math.max(...v.map((p) => { const d = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / L; if (t < lo || t > hi) return 0; const r = d.map((c, i) => c - t * L * u[i]); return Math.hypot(...r); }));
  const foot = radius(0.05, 0.15), head = radius(0.8, 0.92);
  assert.ok(foot < 0.09 && foot > 0.04, `the foot's roll ${foot.toFixed(3)} m`);
  assert.ok(head < 0.03 && head < foot / 2, `the head ${head.toFixed(3)} m, tapering`);
});

test('Tahoe classic retains its helm and closes the bow over a sterndrive hull', () => {
  const row = trafficOf(CURRENT_WATERS, 'power').find(r => r.id === 'runabout-b');
  assert.equal(kitOf(row), 'classic');
  assert.equal(kitOf({ ...row, kit: 'wake' }), 'wake');
  for (const [lod, budget] of RUNABOUT_LOD.budget.base.entries()) {
    const mesh = buildRunabout('classic', { lod, use: 'run' });
    assert.ok(tris(mesh) <= budget && mesh.every(Number.isFinite));
    const points = verts(mesh);
    if (lod === 0) {
      assert.ok(points.some(([x, , z, slot]) => slot === SLOT.glass && x === 0 && z < -0.8), 'closed windscreen');
      for (const side of [-1, 1]) {
        assert.ok(points.some(([x, y, z, slot]) => slot === SLOT.metal && x * side > 0.69 && z > 3.31 && y > 0.31),
          'paired transom fittings');
      }
    }
    assert.ok(!points.some(([, , , slot]) => slot === SLOT.cowl));
    if (lod < 2) {
      assert.ok(points.some(([, , , slot]) => slot === SLOT.prop));
      assert.ok(points.some(([x, , z, slot]) => slot === SLOT.deck && Math.abs(x) < 0.01 && z < -2));
      assert.ok(!points.some(([, , z, slot]) => slot === SLOT.seat && z < -1.5));
    }
  }
});
