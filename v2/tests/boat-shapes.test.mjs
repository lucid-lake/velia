// The new boat shapes (?boatshapes=1, off by default): the moored Catalina 28, the tri-toon (moored and under way) and the north shore's
// two-deck paddle-wheeler: their sizes against their sources, every level under its locked triangle budget, and the default page
// unchanged (the flag off draws the old meshes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShape, buildC28, buildTritoon, SHAPE_LOD, C28, TRITOON, triangles, VF } from '../render/boatShapes.js';
import { buildMooredMeshes, levelsOf, levelFor, bandedKind, mooredGeom, MOORED_KINDS } from '../render/mooredCraftMesh.js';
import { waterplanesFor, WATERPLANES, tritoonMotor } from '../render/mooredCraft.js';
import { buildCraftMeshes, buildCraft } from '../render/smallCraftMesh.js';
import { buildPaddleTwo, LOD_TWO, lodForTwo, SHAPE_TWO } from '../render/paddleTwoMesh.js';
import { PADDLE_VARIANTS } from '../render/paddleWheeler.js';
import { PADDLE, PADDLE_TWO, paddleDims, paddleRunFor, parsePaddle, createPaddleWheeler, PADDLE_RUN } from '../sim/paddleWheeler.js';
import { BOAT_SLOT } from '../render/loft.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { parseV2Flags, V2_ROWS } from '../engine/flags.js';
import { RB_FLAG } from '../render/runaboutShade.js';

// a mesh's bounding box ([x0, y0, z0, x1, y1, z1]) over the slots kept (all by default), and its slot set
function box(a, keep = null) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], slots = new Set();
  for (let i = 0; i < a.length; i += VF) {
    if (keep && !keep(a[i + 6])) continue;
    slots.add(a[i + 6]);
    for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], a[i + j]); b[j + 3] = Math.max(b[j + 3], a[i + j]); }
  }
  return { b, slots };
}
const finite = (a) => a.every((x) => Number.isFinite(x));

test('the flag: ?boatshapes=1 only, off by default', () => {
  assert.equal(parseV2Flags('').boatshapes, false);
  assert.equal(parseV2Flags('?boatshapes=1').boatshapes, true);
  assert.equal(parseV2Flags('?boatshapes=true').boatshapes, false);
  assert.ok(V2_ROWS.find((r) => r.name === 'boatshapes').doc.includes('off by default'));
});

test('every level of every new shape stays under its locked budget; L3 a sliver; no NaN', () => {
  for (const [s, uses] of [['c28', ['moored']], ['tritoon', ['moored', 'run']]]) for (const use of uses) {
    const t = [0, 1, 2, 3].map((l) => { const a = buildShape(s, l, { use }); assert.ok(finite(a), `${s} ${use} L${l} finite`); return triangles(a); });
    t.forEach((n, l) => assert.ok(n > 0 && n <= SHAPE_LOD[s][l], `${s} ${use} L${l}: ${n} of ${SHAPE_LOD[s][l]}`));
    for (let l = 1; l < 4; l++) assert.ok(t[l] < t[l - 1], `${s} ${use}: L${l} lighter than L${l - 1}`);
  }
  const two = ['near', 'mid', 'far'].map((l) => { const a = buildPaddleTwo({ lod: l }); assert.ok(finite(a)); return triangles(a); });
  two.forEach((n, i) => assert.ok(n <= Object.values(LOD_TWO.budget)[i], `two-deck ${['near', 'mid', 'far'][i]}: ${n}`));
  assert.ok(two[0] < triangles(PADDLE_VARIANTS['3deck'].build('near')), 'the small boat costs less than the 46 m boat');
});

test('the Catalina 28: the player\'s boat\'s own length, beam, truck and draft; the moored kit; no outboard', () => {
  const H = DEFAULT_DIMS.HULL, a = buildC28(0);
  const hull = box(a, (s) => s === BOAT_SLOT.hull).b;
  assert.ok(Math.abs((hull[5] - hull[2]) - H.loa) < 0.25, `length ${(hull[5] - hull[2]).toFixed(2)} vs ${H.loa.toFixed(2)}`);
  assert.ok(Math.abs((hull[3] - hull[0]) - H.beam) < 0.05, `beam ${(hull[3] - hull[0]).toFixed(2)}`);
  assert.ok(Math.abs(hull[1] + H.draft) < 0.02, `draft ${(-hull[1]).toFixed(2)} (the fin)`);
  const all = box(a);
  assert.ok(Math.abs(all.b[4] - C28.top) < 0.5 && C28.top > 12 && C28.top < 12.6, `truck ${C28.top.toFixed(2)} m (brokers: 40.4-41 ft air draft)`);
  for (const s of ['canvas', 'sail', 'spar', 'stay', 'glass', 'dark']) assert.ok(all.slots.has(BOAT_SLOT[s]), `${s} present (cover, furled genoa, spars, wire, trunk windows, rub rail)`);
  for (const s of ['cowl', 'leg', 'prop']) assert.ok(!all.slots.has(BOAT_SLOT[s]), `no ${s}: an inboard diesel`);
  // the furled genoa lies along her forestay: from the drum near the stem to the masthead tang
  assert.ok(C28.stay.stem[2] < -3.9 && C28.stay.head[1] > 11.5, JSON.stringify(C28.stay));
});

test('the tri-toon: 8 ft 6 in beam, a 23 ft deck, three 25 in tubes 22 ft 3 in long, the bimini up 2 m over the deck; run use carries no mooring gear', () => {
  const a = buildTritoon(0, { use: 'moored' }), r = buildTritoon(0, { use: 'run' });
  const deck = box(a, (s) => s === BOAT_SLOT.deck).b;
  assert.ok(Math.abs((deck[3] - deck[0]) - 2.59) < 0.01 && Math.abs((deck[5] - deck[2]) - 7.06) < 0.01, `deck ${(deck[3] - deck[0]).toFixed(2)} × ${(deck[5] - deck[2]).toFixed(2)}`);
  const tubes = box(a, (s) => s === BOAT_SLOT.tube).b;
  assert.ok(Math.abs((tubes[5] - tubes[2]) - TRITOON.tubeL) < 0.05, `tubes ${(tubes[5] - tubes[2]).toFixed(2)} m long`);
  assert.ok(Math.abs((tubes[3] - tubes[0]) - (2 * TRITOON.tubeX + 2 * TRITOON.tubeR)) < 0.01 && Math.abs(TRITOON.tubeR * 2 - 0.635) < 0.001, 'three tubes, 0.635 m across');
  const top = box(a, (s) => s === BOAT_SLOT.bimini).b;
  assert.ok(Math.abs(top[4] - (TRITOON.deckY + 2.0)) < 0.1, `bimini top ${top[4].toFixed(2)} m`);
  const ms = box(a).slots, rs = box(r).slots;
  for (const s of ['fender', 'line', 'pennant', 'bimini', 'biminiTube', 'tube']) { assert.ok(ms.has(BOAT_SLOT[s]), `moored: ${s}`); assert.ok(!rs.has(BOAT_SLOT[s]), `run: no ${s} (the power craft's pipeline draws every slot)`); }
  for (const s of ['cowl', 'leg', 'prop']) assert.ok(ms.has(BOAT_SLOT[s]) && rs.has(BOAT_SLOT[s]), `the outboard's ${s}`);
  // moored: the outboard tilts up about its pivot (the runabouts' tilt), a slip's fenders or a ball's pennant, most biminis up
  const m = tritoonMotor({ heading: 30, phase: 0.01 }), mb = tritoonMotor({ heading: null, phase: 0.01 });
  assert.ok(m[2] < -1 && (m[3] & RB_FLAG.tilt) && (m[3] & RB_FLAG.slip) && (mb[3] & RB_FLAG.ball));
  const up = Array.from({ length: 200 }, (_, i) => tritoonMotor({ heading: null, phase: i / 200 })[3] & RB_FLAG.up).filter(Boolean).length;
  assert.ok(up > 120 && up < 160, `${up} of 200 with the bimini up`);
});

test('the two-deck boat: her operator\'s 19.6 m and 6.1 m, two decks, twin stacks about 9.5 m, a wheel on each quarter; the sim takes her size', () => {
  const a = buildPaddleTwo({ lod: 'near' });
  const hull = box(a, (s) => s === 0).b;   // the hull slot
  assert.ok(Math.abs((hull[5] - hull[2]) - 19.6) < 0.05, `hull ${(hull[5] - hull[2]).toFixed(2)} m`);
  assert.ok(hull[3] - hull[0] <= PADDLE_TWO.beam + 0.01, `hull beam ${(hull[3] - hull[0]).toFixed(2)}`);
  assert.equal(PADDLE_TWO.decks.length, 2);
  const crown = SHAPE_TWO.stacks.y1 + SHAPE_TWO.stacks.crownH; assert.ok(crown > 9 && crown < 10, `stacks ${crown}`);
  const wheels = box(a, (s) => s >= 20).b;
  assert.ok(wheels[0] < -3 && wheels[3] > 3, 'a wheel each side');
  assert.equal(lodForTwo(100), 'near'); assert.equal(lodForTwo(400), 'mid'); assert.equal(lodForTwo(900), 'far'); assert.equal(lodForTwo(100, null, { lite: true }), 'mid');
  // the sim: her hit box, her hull circles, her lights from her own size
  assert.equal(paddleDims('2deck'), PADDLE_TWO); assert.equal(paddleDims(null), PADDLE);
  const K = paddleRunFor({ fastKn: 11, stopS: { pier: 300 } }, '2deck');
  assert.equal(K.hull.length, 5); assert.equal(K.fastKn, 11); assert.equal(K.stopS.pier, 300);
  assert.equal(paddleRunFor(null), PADDLE_RUN); assert.equal(paddleRunFor({ fastKn: 10 }).hull.length, 7);
  const S = createPaddleWheeler({ x: 0, z: 0, headingDeg: 0, kn: 6, P: PADDLE_TWO }), t = S.targets()[0];
  assert.ok(Math.abs(t.L - 19.6) < 0.01 && t.B === 6.1, `hit box ${t.L} × ${t.B}`);
  assert.ok(S.lenses.every((l) => l.at[1] < 9), 'her lights on her own masthead and pilot house');
  for (let i = 0; i < 60; i++) S.post(1 / 30, null);
  assert.ok(S.boat.wheelRate > 6 * 0.514 / PADDLE.wheel.r, 'her small wheels turn faster than the 46 m boat\'s at the same speed');
  // the review row: a fifth field picks her
  assert.deepEqual(parsePaddle('1,2,3,4,2deck'), { x: 1, z: 2, headingDeg: 3, kn: 4, variant: '2deck' });
  assert.deepEqual(parsePaddle('1,2,3,4'), { x: 1, z: 2, headingDeg: 3, kn: 4 });
});

test('the default page draws the old meshes: the flag off changes no moored level, run, waterplane or craft mesh', () => {
  assert.deepEqual(levelsOf('sloop'), ['near', 'far']); assert.deepEqual(levelsOf('pontoon'), ['near', 'far']);
  assert.deepEqual(levelsOf('sloop', true), ['L0', 'L1', 'L2', 'L3']);
  assert.equal(bandedKind('sloop'), false); assert.equal(bandedKind('sloop', true), true); assert.equal(bandedKind('ball', true), false);
  assert.equal(levelFor('sloop', 100), 0); assert.equal(levelFor('sloop', 100, null, false, true), 1);
  const off = buildMooredMeshes(), on = buildMooredMeshes({ shapes: true });
  for (const k of MOORED_KINDS.filter((x) => x !== 'sloop' && x !== 'pontoon')) for (const l of levelsOf(k)) assert.equal(on.runs[`${k}-${l}`].count, off.runs[`${k}-${l}`].count, `${k}-${l} unchanged`);
  assert.ok(!('sloop-L0' in off.runs) && 'sloop-L0' in on.runs && 'pontoon-L3' in on.runs);
  assert.deepEqual(waterplanesFor(false), WATERPLANES);
  const wp = waterplanesFor(true), hb = Math.max(...wp.sloop.map((p) => p[1]));
  assert.ok(Math.abs(2 * hb - DEFAULT_DIMS.HULL.beam * 0.86) < 0.1, `the Catalina's waterline beam ${(2 * hb).toFixed(2)}`);
  assert.ok(wp.sloop.every((p, i) => i === 0 || p[0] > wp.sloop[i - 1][0]), 'stern to stem in z');
  assert.equal(mooredGeom(false).DIMS.sloop.L, 7.6); assert.equal(mooredGeom(true).DIMS.sloop.L, C28.L);
  const cOff = buildCraftMeshes(), cOn = buildCraftMeshes({ shapes: true });
  for (const k of Object.keys(cOff.runs)) if (!k.includes('pontoon')) assert.equal(cOn.runs[k].count, cOff.runs[k].count, `${k} unchanged`);
  assert.equal(cOn.runs['power:pontoon-L0'].count, buildCraft('power', { lod: 0, kit: 'pontoon', shapes: true }).length / VF);
  assert.notEqual(cOn.runs['power:pontoon-L0'].count, cOff.runs['power:pontoon-L0'].count);
});

test('the moored cost bound holds with the new shapes: each start\'s moored triangles under today\'s line', async () => {
  const { startTriangles, TODAY_START_TRIS } = await import('../../tools/v2-moored-pack.mjs');
  const { readFileSync } = await import('node:fs');
  const d = JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8'));
  const rows = d.boats.map((b) => ({ x: b[0], z: b[1], kind: typeof b[3] === 'string' ? b[3] : d.kinds[b[3]] }));
  const T = await startTriangles(rows, { shapes: true });
  for (const [id, t] of Object.entries(T)) assert.ok(t.tris <= (TODAY_START_TRIS[id] ?? 0), `${id}: ${t.tris} > ${TODAY_START_TRIS[id]}`);
});
