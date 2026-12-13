// The forest from above (render/forest.js ABOVE): in air mode a card past ABOVE.flat lies flat on its crown and picks its frames by
// its own elevation, up to the top view; so looking straight down at a stand, each tree's drawn axis points along the camera's axis.
// The drawn axis: the frames' own view of the stem (frame k at elevation E_k sees it at E_k), mixed by their weights, laid on the card
// at the card's elevation; its lean is the angle between the two. Read from the card's WGSL (its own lets, evaluated) for the bay's
// real lidar trees under a camera straight down at 100 m and 300 m (the air scenes' heights), 55 deg of view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeForest, unpackBits } from '../forest/format.js';
import { pickVariant, treeSeed, hash01, VARIANT_SALT } from '../forest/trees.js';
import { SHAPES, CROWN_K, SXZ_MAX, ATLAS, ABOVE, CARD_DRAW_WGSL, lookDown } from '../render/forest.js';
import { wgslStruct } from '../engine/uniforms.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const F = decodeForest(new Uint8Array(gunzipSync(readFileSync(new URL('../forest/data/trees.vft', import.meta.url)))));
const f32 = new Float32Array(F.inst.buffer);
const SRC = CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256);
const DEG = Math.PI / 180, ELS = ATLAS.el[1] * DEG;
// the card's frame pick for a view elevation e0 (in the tree's unit frame), air on or off, the view looking down by down (U.air.z):
// the card's elevation e, the rows, the weight
function pick(e0, air, down = 0) {
  const W = wgslScope(SRC, '@vertex fn vs(');
  const env = { e0, U: { air: { x: air, z: down } }, NE: ATLAS.el.length, u32: Math.trunc };
  const { fl, e } = W.lets(['flUp', 'fl', 'e'], env);
  const { fe0, we } = W.lets(['emax', 'ef', 'fe0', 'we'], env);
  return { fl, e, fe0, we };
}
// the drawn axis's angle to the card's own view (deg): the stem as the mixed frames show it, against the card's elevation
function lean(e0, air) {
  const { e, fe0, we } = pick(e0, air), E0 = fe0 * ELS, E1 = (fe0 + 1) * ELS;
  const drawn = Math.atan2((1 - we) * Math.sin(E0) + we * Math.sin(E1), (1 - we) * Math.cos(E0) + we * Math.cos(E1));
  return Math.abs(drawn - e) / DEG;
}
// the stand straight under a camera at agl m: every lidar tree in its 16:9 view, each one's view elevation in its unit frame
function stand(agl) {
  const half = Math.tan(27.5 * DEG) * agl, hx = half * 16 / 9;
  let best = 0, bk = 0;   // the bay box's densest tile: its centre under the camera
  for (let k = 0; k < F.tw * F.th; k++) { const c = F.start[k + 1] - F.start[k]; if (c > best) { best = c; bk = k; } }
  const cx = F.x0 + (bk % F.tw + 0.5) * F.tile, cz = F.z0 + (Math.floor(bk / F.tw) + 0.5) * F.tile, out = [];
  for (let i = 0; i < F.n; i++) {
    const x = f32[4 * i], z = f32[4 * i + 1];
    if (Math.abs(x - cx) > hx || Math.abs(z - cz) > half) continue;
    const b = unpackBits(F.inst[4 * i + 3]); if (b.shrub || b.h < 2) continue;
    const S = SHAPES[pickVariant(b.layer, CROWN_K * b.r / Math.max(b.h, 0.1), hash01((treeSeed(x, z) ^ VARIANT_SALT) >>> 0))];
    const sxz = Math.min(Math.max(CROWN_K * b.r / S.rho, 0.45 * b.h), SXZ_MAX * b.h);
    out.push(Math.atan2((agl / b.h) - 0.5, Math.hypot(x - cx, z - cz) / sxz));
  }
  return out;
}

test('air mode, straight down: every tree of the stand draws its axis within 5 deg of the view (the top view, the card flat)', () => {
  for (const agl of [100, 300]) {
    const es = stand(agl);
    assert.ok(es.length > 50, `a stand under the camera at ${agl} m: ${es.length} trees`);
    const worst = Math.max(...es.map((e0) => lean(e0, 1)));
    console.log(`straight down at ${agl} m: ${es.length} trees, worst lean ${worst.toFixed(2)} deg`);
    assert.ok(worst <= 5, `at ${agl} m the worst lean is ${worst.toFixed(1)} deg`);
  }
});

test('air mode: past ABOVE.flat the card lies flat and shows only the top view; under it the card faces the view', () => {
  const top = pick(85 * DEG, 1);
  assert.ok(Math.abs(top.e - 90 * DEG) < 1e-6 && top.fe0 === ATLAS.el.length - 1 && top.we > 0.999, 'at 85 deg: flat, the top view alone');
  const side = pick(40 * DEG, 1);
  assert.ok(side.fl === 0 && Math.abs(side.e - 40 * DEG) < 1e-9, 'at 40 deg: the card faces the view');
});

test('on the boat (air off) the card is the boat\'s: it faces the view and never reaches past the 60 deg row', () => {
  for (const d of [10, 45, 70, 89]) {
    const p = pick(d * DEG, 0);
    assert.equal(p.fl, 0); assert.equal(p.e, d * DEG);
    assert.ok(p.fe0 <= ATLAS.el.length - 2 && p.fe0 + p.we <= ATLAS.el.length - 1 + 1e-9, `${d} deg: rows ${p.fe0} + ${p.we}`);
  }
});

test('air mode: the card turns flat over ABOVE.flat a little a degree, never in one step (a slow descent sees no tree flip)', () => {
  let worstFl = 0, worstE = 0, prev = pick(55 * DEG, 1);
  for (let d = 55.05; d <= 89.95; d += 0.05) {
    const p = pick(d * DEG, 1);
    worstFl = Math.max(worstFl, Math.abs(p.fl - prev.fl)); worstE = Math.max(worstE, Math.abs(p.e - prev.e) / DEG);
    prev = p;
  }
  // a smoothstep over 10 deg moves at most 1.5 × 0.05 / 10 a step; the card's own elevation at most a few times the step's
  assert.ok(worstFl < 0.01, `the flat turn stepped by ${worstFl.toFixed(3)} in 0.05 deg`);
  assert.ok(worstE < 0.5, `the card's elevation stepped by ${worstE.toFixed(2)} deg in 0.05 deg`);
});

test('air mode, the view straight down: the trees at the frame\'s edges (seen from 50 deg) lie flat too; an oblique view keeps their sides', () => {
  const DOWN = Math.sin(90 * DEG), OBL = Math.sin(32 * DEG);
  assert.equal(lookDown(DOWN), 1); assert.equal(lookDown(OBL), 0);
  const edge = pick(ABOVE.down[1] * DEG, 1, lookDown(DOWN));
  assert.ok(edge.fl > 0.999 && Math.abs(edge.e - 90 * DEG) < 1e-6, `straight down, a tree seen from ${ABOVE.down[1]} deg: flat ${edge.fl}`);
  const side = pick(ABOVE.down[1] * DEG, 1, lookDown(OBL));
  assert.ok(side.fl === 0, `oblique, the same tree faces the view: flat ${side.fl}`);
  // the view tipping down turns the cards a little at a time
  let worst = 0, prev = lookDown(Math.sin(50 * DEG));
  for (let d = 50.1; d <= 90; d += 0.1) { const k = lookDown(Math.sin(d * DEG)); worst = Math.max(worst, k - prev); prev = k; }
  assert.ok(worst < 0.02, `the look's weight stepped by ${worst.toFixed(3)} in 0.1 deg`);
});
