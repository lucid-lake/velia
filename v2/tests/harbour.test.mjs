// The harbour in detail (docking phase 1, the detail round: v2/render/harbourMesh.js on v2/assets/towns/harbour.json, drawn by
// v2/render/harbour.js): the plan is a fresh bake of v1's layout; the mesh has every part the owner asked for (floating docks at 0.45 m
// of freeboard over a dark float, capped piles from the bed, cleats on every finger, pedestals, bumpers, gangways to the bank, riprap,
// the crib, a light on each head, the club with its windows and terrace, the boathouse, the kiosk, the canopy and its pumps); every
// triangle faces its own normal (the back faces cull); the lite tier is light; the scale is real (an 8.6 m boat in a 5 m slip, clear of
// both fingers); the neighbours in their slips are the plan's; the player's own lines and fenders are built from the tackle's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHarbour, dynamicHarbour, slipPose, STRIDE, PART, TIERS, HARBOUR } from '../render/harbourMesh.js';
import { nearHarbour, RANGE } from '../render/harbour.js';
import { ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { piersOf, hullToWorld } from '../sim/seamanship.js';
import { createTackle } from '../../src/sim/boat/tackle.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const H = JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/harbour.json'), 'utf8'));
const PIERS = piersOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')));
const SLIPS = ANCHORED_BOATS.filter((r) => r.slip);
const NEIGHBOURS = SLIPS.map((r) => r.slip);
const FULL = buildHarbour(H, { tier: 'full', neighbours: NEIGHBOURS }), LITE = buildHarbour(H, { tier: 'lite', neighbours: NEIGHBOURS });
const DEG = Math.PI / 180;

// the vertices of a built mesh: position (world), normal, part
function verts(M) {
  const f = new Float32Array(M.V), i8 = new Int8Array(M.V), u8 = new Uint8Array(M.V), n = M.verts;
  return Array.from({ length: n }, (_, k) => { const o = k * STRIDE; return { p: [f[o / 4] + M.origin[0], f[o / 4 + 1], f[o / 4 + 2] + M.origin[1]], n: [i8[o + 12] / 127, i8[o + 13] / 127, i8[o + 14] / 127], part: u8[o + 16] }; });
}
const VF = verts(FULL);

test('the plan is a fresh bake of v1\'s layout (tools/v2-harbour-bake.mjs), a few kB: 4 main docks, 72 fingers, 168 piles, 72 slips, 2 breakwaters, the club, its wing, the boathouse, the kiosk', () => {
  execFileSync(process.execPath, [resolve(ROOT, 'tools/v2-harbour-bake.mjs'), '--check'], { stdio: 'pipe' });
  assert.ok(readFileSync(resolve(ROOT, 'v2/assets/towns/harbour.json')).length < 30000);
  const kinds = (k) => H.docks.filter((d) => d.kind === k).length;
  assert.deepEqual([kinds('main'), kinds('finger'), kinds('fuel'), H.piles.length, H.slips.length, H.breakwaters.length], [4, 72, 1, 168, 72, 2]);
  assert.deepEqual(H.buildings.map((b) => b.kind), ['club', 'clubWing', 'boathouse', 'kiosk']);
});

test('every part is in the mesh: decks, rub rails, floats, piles and caps, cleats on every finger, pedestals, bumpers, gangways, riprap, the crib, two head lights, the buildings\' walls, roofs, trim, glass, a terrace railing, the canopy and pumps', () => {
  const have = new Set(FULL.parts);
  for (const [k, id] of Object.entries(PART)) assert.ok(have.has(id), `the full tier has ${k}`);
  const c = FULL.counts;
  assert.equal(c.piles, 168); assert.equal(c.gangways, 5); assert.equal(c.lights, 2); assert.equal(c.buildings, 4);
  assert.equal(c.cleats, 72 * 4 + 8, 'four on every finger (root and tip, both edges) and two at each main dock\'s end');
  assert.ok(c.pedestals >= 30 && c.bumpers === 144 && c.rocks > 800, JSON.stringify(c));
  assert.equal(c.fenders, 3 * NEIGHBOURS.length); assert.equal(c.lines, 2 * NEIGHBOURS.length);
  // the lite tier keeps the docks, piles, tip cleats, the riprap (fewer, coarser), the buildings and the lights
  assert.equal(LITE.counts.cleats, 72 * 2 + 8); assert.equal(LITE.counts.bumpers, 0); assert.equal(LITE.counts.lines, 0);
  assert.equal(LITE.counts.piles, 168); assert.equal(LITE.counts.buildings, 4); assert.equal(LITE.counts.lights, 2);
});

test('budgets: the full tier under 175k triangles, the lite under 45k (a phone: one draw, no new download but the 20 kB plan); the shadow caster draws only the buildings and the canopy', () => {
  assert.ok(FULL.I.length / 3 < 175000, `full ${FULL.I.length / 3}`);
  assert.ok(LITE.I.length / 3 < 45000, `lite ${LITE.I.length / 3}`);
  assert.ok(LITE.V.byteLength < 1.6e6, `lite vertex bytes ${LITE.V.byteLength}`);
  const casters = new Set([PART.wall, PART.roof, PART.trim, PART.soffit, PART.glass, PART.door, PART.terrace, PART.rail, PART.canopy, PART.pump, PART.pole, PART.lamp]);
  for (let k = 0; k < FULL.shadowCount; k++) assert.ok(casters.has(VF[FULL.I[k]].part), `shadow index ${k}: part ${VF[FULL.I[k]].part}`);
  assert.ok(FULL.shadowCount > 0 && FULL.shadowCount < FULL.I.length / 10);
});

test('every triangle faces its own normal (wound counter-clockwise from outside: the back faces cull without holes)', () => {
  let bad = 0, n = 0;
  for (let k = 0; k < FULL.I.length; k += 3) {
    const a = VF[FULL.I[k]], b = VF[FULL.I[k + 1]], c = VF[FULL.I[k + 2]];
    const u = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], w = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
    const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(...g);
    if (L < 1e-9) continue;
    const nn = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]];
    n++; if (g[0] * nn[0] + g[1] * nn[1] + g[2] * nn[2] <= 0) bad++;
  }
  assert.equal(bad, 0, `${bad} of ${n} triangles face away from their normal`);
});

test('the floating docks: the deck at 0.45 m of freeboard, the dark rub rail under its lip, the float\'s body down to 0.35 m under the water', () => {
  const ys = (part) => VF.filter((v) => v.part === part).map((v) => v.p[1]);
  const deckTop = Math.max(...ys(PART.deck).filter((y) => y < 1));
  assert.ok(Math.abs(deckTop - HARBOUR.freeboard) < 1e-3 && HARBOUR.freeboard >= 0.4 && HARBOUR.freeboard <= 0.5, `deck ${deckTop}`);
  assert.ok(Math.min(...ys(PART.float)) <= HARBOUR.floatBot + 1e-3);
  const rub = ys(PART.rub).filter((y) => y < 0.9); assert.ok(Math.max(...rub) <= HARBOUR.freeboard && Math.min(...rub) < HARBOUR.freeboard - 0.2);
  // the piles from the bed (or 6 m down) to about 1.6 m, each top varied within ±0.18 m
  const tops = []; for (const [x, z] of H.piles.slice(0, 40)) tops.push(Math.max(...VF.filter((v) => v.part === PART.pile && Math.hypot(v.p[0] - x, v.p[2] - z) < 0.2).map((v) => v.p[1])));
  assert.ok(Math.max(...tops) - Math.min(...tops) > 0.1 && tops.every((t) => t > 1.3 && t < 1.85), tops.map((t) => t.toFixed(2)).join(' '));
});

test('real scale: an 8.6 m boat in a 5 m slip; the harbour\'s birthplace is slip 20\'s pose to 1 cm; every neighbour and the player clear of both fingers (0.14 m to 0.8 m), inside the 1 m tie-up', () => {
  const row = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), me = slipPose(H, 20);
  assert.ok(Math.hypot(me.x - row.berth.x, me.z - row.berth.z) < 0.01 && Math.abs(me.headingDeg - row.berth.headingDeg) < 0.01, JSON.stringify(me));
  const f = H.docks.filter((d) => d.kind === 'finger'), pitch = Math.hypot(f[1].a[0] - f[0].a[0], f[1].a[1] - f[0].a[1]);
  assert.ok(Math.abs(pitch - 5.0) < 0.01, `slip pitch ${pitch}`);
  const tk = createTackle({ piers: PIERS });
  for (const p of [me, ...NEIGHBOURS]) {
    const s = { x: p.x, z: p.z, heading: p.headingDeg * DEG, u: 0, v: 0, yawRate: 0, sog: 0 }, gap = tk.hullGap(s);
    assert.ok(gap > 0.14 && gap < 0.8, `gap ${gap.toFixed(3)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.ok(tk.canTie(s).ok);
  }
});

test('the neighbours: four boats in the plan\'s slips (slipPose to 1 cm), none in the player\'s slip 20, made fast (no swing, no riding light)', () => {
  assert.equal(SLIPS.length, 4);
  for (const r of SLIPS) {
    const p = slipPose(H, r.slip.id);
    assert.ok(Math.hypot(p.x - r.slip.x, p.z - r.slip.z) < 0.01 && Math.abs(p.headingDeg - r.slip.headingDeg) < 0.01, `${r.id}: ${JSON.stringify(p)}`);
    assert.notEqual(r.slip.id, 20);
  }
});

test('her own lines: a cleat and a sagging rope for each of the tackle\'s lines; three fenders on the pier\'s side; nothing when none', () => {
  const pose = { x: 5203.05, z: 1668.04, heading: 281.91 * DEG, heave: 0, heel: 0, pitch: 0 };
  const lines = [{ px: 3.8, py: -1.2, cleat: [5200.9, 1670.0] }, { px: -3.9, py: -1.2, cleat: [5206.0, 1670.6] }];
  const a = dynamicHarbour(pose, lines, -1, FULL.origin, hullToWorld);
  assert.ok(a.count > 300 && a.verts > 100, `${a.count} indices`);
  const parts = new Set(); const u8 = new Uint8Array(a.V); for (let k = 0; k < a.verts; k++) parts.add(u8[k * STRIDE + 16]);
  assert.deepEqual([...parts].sort((p, q) => p - q), [PART.metal, PART.fender, PART.line].sort((p, q) => p - q));
  const none = dynamicHarbour(pose, [], 0, FULL.origin, hullToWorld);
  assert.equal(none.count, 0);
});

test('the range: built and drawn near the harbour only (3 km on a desktop, 1.5 km at the lite tier; the towns\' coarse harbour beyond); the open lake and Emerald Bay never build it', () => {
  assert.ok(nearHarbour([5203, 0, 1668], FULL.box, RANGE.full) && nearHarbour([5203, 0, 1668], null, RANGE.lite));
  assert.ok(!nearHarbour([210, 0, 50], null, RANGE.full * RANGE.buildK), 'Off Fannette: never');
  assert.ok(!nearHarbour([11800, 0, -875], null, RANGE.full * RANGE.buildK), 'Off Ski Run: never');
  assert.ok(TIERS.full.pileSides > TIERS.lite.pileSides);
});

test('device policy: the full harbour on a desktop and a tablet, the lite one on a phone; a capture is always full', () => {
  const fakeProfile = (win) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu: 1 }), on: () => () => {} });
  const tier = (dev, headless = false) => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search: '' } }), doc: null }).configure({ headless, flags: {} }).feature('harbourDetail').tier;
  assert.equal(tier('desktop'), 'full');
  assert.equal(tier('iphoneTurned'), 'lite');
  assert.equal(tier('iphoneTurned', true), 'full');
});
