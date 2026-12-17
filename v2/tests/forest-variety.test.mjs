// The forest's variety (v2/forest/variety.js): openings and granite break the rules' stand without emptying it, the aspen
// stands only where a region asks for it and only on wet low ground, lodgepole gathers on the wet shore, a region's knobs
// merge over the defaults, the stand's tone stays within its range, and the draw's and the terrain's WGSL carry it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scatterSlot, scatterWgsl } from '../forest/scatter.js';
import { REGION, REGIONS } from '../forest/lod.js';
import { VARIETY, TONE, ASPEN_DATA, varietyOf, standTone, openAt, rockAt, wetAt } from '../forest/variety.js';
import { pickVariant } from '../forest/trees.js';
import { SHAPES, ASPEN_LAYER, CARD_DRAW_WGSL } from '../render/forest.js';
import { wgslStruct } from '../engine/uniforms.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { makeSampler, loadTerrain } from '../../src/sim/terrain-data.js';
import { ground, TAHOE } from './helpers/ground.mjs';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { pickDay } from '../../src/sim/day.js';

const ctxP = Promise.all([loadTerrain('full'), ground('full')]).then(([D, G]) => {
  const Sm = makeSampler(D), tmp = new Float32Array(11);
  return { field: { height: (x, z) => G.height(x, z) }, cover: (x, z) => Array.from(Sm.cover(x, z, tmp)), S: pickDay(CURRENT_WATERS, 'highlight').season, treeline: CURRENT_WATERS.treeline, y0: TAHOE.y0 ?? 1897.89 };
});
const OFF = { gaps: 0, clump: 0, rock: 0, lodgeShore: 0, aspen: 0, snagExtra: 0, hStand: 0 };
function sweep(ctx, R, step = 9) {
  const out = { n: 0, valid: 0, why: {}, layers: {}, aspenWet: 0, hs: [] };
  for (let cj = 3; cj < R.th * R.n; cj += step) for (let ci = 2; ci < R.tw * R.n; ci += step) {
    const s = scatterSlot(ci, cj, ctx, R); out.n++;
    if (!s.valid) { out.why[s.why] = (out.why[s.why] ?? 0) + 1; continue; }
    out.valid++; out.layers[s.layer] = (out.layers[s.layer] ?? 0) + 1; out.hs.push(s.h);
    if (s.layer === ASPEN_DATA && s.y < VARIETY.aspenM + 1) out.aspenWet++;
  }
  return out;
}

test('openings and granite thin the dense stands (a tenth to two fifths of the slots), never empty it; the defaults are the bay\'s rules', async () => {
  const ctx = await ctxP;
  const flat = sweep(ctx, { ...REGION, variety: OFF }), v = sweep(ctx, REGION);
  const kept = v.valid / flat.valid;
  assert.ok(kept > 0.6 && kept < 0.92, `kept ${(kept * 100).toFixed(0)} % (${v.valid} of ${flat.valid}; ${JSON.stringify(v.why)})`);
  assert.ok(v.why.open > 0 && v.why.rock > 0, JSON.stringify(v.why));
  assert.equal(v.layers[ASPEN_DATA] ?? 0, 0, 'no aspen unless a region asks');
  assert.equal(varietyOf(REGION), VARIETY);
});

test('a region\'s aspens stand on wet low ground, in groves; its knobs merge over the defaults', async () => {
  const ctx = await ctxP;
  const R = { ...REGIONS['tahoe-city'], variety: { aspen: 0.6, rock: 1 } };
  assert.equal(varietyOf(R).aspen, 0.6); assert.equal(varietyOf(R).gaps, VARIETY.gaps);
  const v = sweep(ctx, R, 7);
  const na = v.layers[ASPEN_DATA] ?? 0;
  assert.ok(na > 20, `${na} aspens (${JSON.stringify(v.layers)})`);
  assert.ok(v.aspenWet / na > 0.6, `${v.aspenWet} of ${na} aspens within ${VARIETY.aspenM} m of the lake`);
  assert.ok(na / v.valid < 0.25, 'aspens a minority of the stand');
});

test('the rules, one by one: openings by a noise, granite only on a slope, wet ground by cover and the shore band', () => {
  let open = 0; for (let i = 0; i < 400; i++) open += openAt(i * 37.1, i * 19.7) > 0.3 ? 1 : 0;
  assert.ok(open > 20 && open < 300, `${open} of 400 points in an opening`);
  for (let i = 0; i < 200; i++) assert.equal(rockAt(i * 31, i * 17, 0.2), 0, 'no granite break on a gentle slope');
  let rock = 0; for (let i = 0; i < 200; i++) rock += rockAt(i * 31, i * 17, 1.0) > 0.3 ? 1 : 0;
  assert.ok(rock > 20, `${rock} of 200 steep points break for granite`);
  const c = new Array(11).fill(0); c[5] = 1;
  assert.ok(wetAt(c, 3, 0.05) > 0.9 && wetAt(c, 200, 0.05) < 0.05 && wetAt(c, 3, 0.6) < 0.05);
  c[8] = 0.5; assert.ok(wetAt(c, 200, 0.05) > 0.9, 'a wetland is wet anywhere');
});

test('the aspen: its own atlas layer, picked from its data layer; the stand\'s tone within its range; the WGSL builds', () => {
  assert.equal(SHAPES[ASPEN_LAYER].id, 'aspen'); assert.equal(pickVariant(ASPEN_DATA, 0.2, 0.5), ASPEN_LAYER);
  // the lobed crown only inside the two places' boxes: every aspen elsewhere is the plain one
  const PL = SHAPES.findIndex((q) => q.id === 'aspen-place');
  assert.equal(pickVariant(ASPEN_DATA, 0.2, 0.5, -3300, -24000), PL); assert.equal(pickVariant(ASPEN_DATA, 0.2, 0.5, 13100, -6000), PL);
  assert.equal(pickVariant(ASPEN_DATA, 0.2, 0.5, 1000, -1000), ASPEN_LAYER); assert.equal(pickVariant(ASPEN_DATA, 0.2, 0.5), ASPEN_LAYER);
  // the shader's rule is the same: an aspen in a place's box takes the place's crown, and only there
  const W = CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256, varietyOf({ variety: { lean: 0 } }));
  for (const [x, z] of [[-3300, -24000], [13100, -6000], [1000, -1000], [0, 0], [-3300, -6000]]) for (const l of [ASPEN_DATA, ASPEN_DATA + 1]) {
    assert.equal(wgslScope(W, 'fn treeOf(').cond(`l == ${ASPEN_DATA}u`, { l, x, z }), l === ASPEN_DATA && pickVariant(ASPEN_DATA, 0.2, 0.5, x, z) === PL, `the shader's place at ${x}, ${z} (layer ${l})`);
  }
  let lo = 9, hi = 0;
  for (let i = 0; i < 2000; i++) { const t = standTone(i * 53.3, i * 29.1); for (const k of t) { lo = Math.min(lo, k); hi = Math.max(hi, k); } }
  const m = (1 + TONE.value) * (1 + TONE.hue);
  assert.ok(lo >= 1 / m - 1e-6 && hi <= m + 1e-6 && hi - lo > 0.15, `tone ${lo.toFixed(3)}..${hi.toFixed(3)}`);
  for (const R of Object.values(REGIONS)) assert.match(scatterWgsl({ ...R, variety: { aspen: 0.4 } }), /fn vary\(/);
  assert.match(CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256, varietyOf({ variety: { lean: 0 } })), /fn treeLean/);
});
