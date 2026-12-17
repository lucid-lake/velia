// The near trees (LOD0, v2/forest/near.js): a tree big on the screen drawn as its real mesh. The node side: the size rule
// and its hand-over in time (the GPU's twin read from the cull's and the draws' WGSL), the near meshes (the same boughs as
// the baked tree's, built finer), the merged buffers the draw reads, the policy (desktop meshes, phone cards). The GPU side
// (the cull's list, the sort, the draw) is checked on a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEAR, NEAR_CAP_MAX, NEAR_FADE_S, SLOT_BITS, nearHand, nearShares, nearKey, mergeMeshes, nearAt, NEAR_PART, partScale, partAt } from '../forest/near.js';
import { buildAll, FL, KIND, ANCHOR, packAnchor, unpackAnchor, BRUSH0, txsOf } from '../forest/trees.js';
import { SHAPES, CAP, CARD_DRAW_WGSL, CULL_WGSL } from '../render/forest.js';
import { wgslStruct } from '../engine/uniforms.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { FOREST } from '../forest/lod.js';

const N = NEAR.desktop;

test('the switch is by size on the screen, kept per tree and dissolved in time: a still camera settles on the card or the mesh', () => {
  const mid = (N.px0 + N.px1) / 2, step = (1 / 60) / NEAR_FADE_S;
  // new to the band (or a capture's snap): its side at once, by the band's middle
  assert.deepEqual(nearHand(N.px0 + 1, null, step), { w: 0, side: 0 });
  assert.deepEqual(nearHand(mid + 1, null, step), { w: 1, side: 1 });
  // a still camera anywhere in the band, whatever the weight it came with: whole card or whole mesh within the dissolve
  for (let px = N.px0 + 1; px < N.px1 + 50; px += 7) for (const w0 of [0, 0.3, 0.5, 0.8, 1]) for (const s0 of [0, 1]) {
    let h = { w: w0, side: s0 };
    for (let f = 0; f < Math.ceil(1 / step) + 1; f++) h = nearHand(px, h, step);
    assert.ok(h.w === 0 || h.w === 1, `px ${px} from ${w0}/${s0}: settled at ${h.w}`);
  }
  // coming closer: the card till the band's top, then the mesh comes in over NEAR_FADE_S; going away: back to the card under
  // the middle; between the two the side it was on (no flicker for a tree held in the band)
  let h = nearHand(N.px0 + 1, null, step);
  for (let px = N.px0 + 1; px <= N.px1; px += 1) { h = nearHand(px, h, step); assert.equal(h.w, 0); }
  h = nearHand(N.px1 + 1, h, step); assert.ok(h.w > 0 && h.w < 0.1, `the dissolve starts: ${h.w}`);
  for (let f = 0; f < 30; f++) h = nearHand(N.px1 + 1, h, step);
  assert.equal(h.w, 1);
  h = nearHand(mid + 2, h, step); assert.equal(h.w, 1, 'held in the band: still the mesh');
  h = nearHand(mid - 2, h, step); assert.ok(h.w < 1 && h.w > 0.9, `under the middle: the card comes back (${h.w})`);
});

test('in the dissolve one of the two is always whole, so the tree is never see-through', () => {
  for (let w = 0; w <= 1.0001; w += 0.01) {
    const { mesh, card } = nearShares(Math.min(w, 1));
    assert.ok(Math.max(mesh, card) === 1, `w ${w.toFixed(2)}: mesh ${mesh.toFixed(2)}, card ${card.toFixed(2)}`);
  }
  assert.deepEqual(nearShares(0), { mesh: 0, card: 1 }); assert.deepEqual(nearShares(1), { mesh: 1, card: 0 });
});

test('the GPU runs the same hand-over and the same shares (the cull\'s nearJoin, the draws\' share functions)', () => {
  const step = 0.07, U = (snap) => ({ sway: { y: N.px0, z: N.px1 }, fade: { x: step, y: snap ? 1 : 0, z: 9 } });
  // nearJoin's lines from the band's middle to the new weight, last frame's record (seed 5, frame 8) or a stranger's
  const gpu = (px, was, snap = false) => {
    const S = wgslScope(CULL_WGSL, 'fn nearJoin(');
    const env = { px, U: U(snap), seed: 5, frame: 9, was: was ? { x: 5, y: 8, z: Math.round(was.w * 65535), w: was.side } : { x: 77, y: 3, z: 0, w: 0 } };
    S.lets(['mid'], env); let side = S.expr('var side = ', env), w = S.expr('var w = ', { ...env, side });
    if (S.cond('U.fade.y', env)) { side = S.expr('side = ', { ...env, side }); w = S.expr('w = ', { ...env, side, w0: S.lets(['w0'], env).w0 }); }
    return { w, side };
  };
  for (let px = N.px0 + 1; px < N.px1 + 40; px += 9) for (const was of [null, { w: 0, side: 0 }, { w: 0.4, side: 1 }, { w: 1, side: 1 }, { w: 0.6, side: 0 }]) {
    const js = nearHand(px, was, step), g = gpu(px, was);
    assert.ok(Math.abs(g.w - js.w) < 1e-4 && g.side === js.side, `px ${px} was ${JSON.stringify(was)}: gpu ${JSON.stringify(g)} js ${JSON.stringify(js)}`);
    assert.deepEqual(gpu(px, was, true), nearHand(px, null, step), 'a snap: its side at once');
  }
  const draw = CARD_DRAW_WGSL(wgslStruct(), 4, 128, 256), saturate = (x) => Math.min(1, Math.max(0, x));
  for (let w = 0; w <= 1; w += 0.05) {
    const sh = nearShares(w);
    assert.ok(Math.abs(wgslScope(draw, 'fn meshShare(').expr('return ', { w, saturate }) - sh.mesh) < 1e-9, `mesh share at ${w}`);
    assert.ok(Math.abs(wgslScope(draw, 'fn cardShare(').expr('return ', { w, saturate }) - sh.card) < 1e-9, `card share at ${w}`);
  }
  for (const n of [1, 4]) assert.deepEqual(lintWgsl(CARD_DRAW_WGSL(wgslStruct(), n, 128, 256)), []);
  assert.deepEqual(lintWgsl(CULL_WGSL), []);
});

test('the keys order the list by layer, then nearest first, and carry the card\'s slot; a slot fits its bits at the cards\' biggest cap', () => {
  assert.ok(FOREST.desktop.cap <= 1 << SLOT_BITS, 'the cards\' cap fits the slot bits');
  assert.ok(N.cap <= NEAR_CAP_MAX);
  assert.ok(nearKey(2, (1 << SLOT_BITS) - 1, 900) < nearKey(3, 0, 1), 'layer first');
  assert.ok(nearKey(2, 9999, 20) < nearKey(2, 3, 21), 'then nearest first');
  assert.ok(nearKey(12, 5, 5000) < 2 ** 32);
  assert.equal(nearKey(4, 77, 30) & ((1 << SLOT_BITS) - 1), 77, 'the slot comes back');
});

test('the near meshes: the baked tree\'s own boughs (one outline), built finer; the baked meshes unchanged', () => {
  const card = buildAll(SHAPES), near = buildAll(SHAPES, true);
  for (let l = 0; l < SHAPES.length; l++) {
    assert.equal(near[l].boughs, card[l].boughs, `${SHAPES[l].id}: the same boughs`);
    assert.ok(near[l].ni >= card[l].ni, `${SHAPES[l].id}: finer`);
    // no part of the near tree stands outside its crown's frame by more than a hand (the card and the mesh overlap)
    assert.ok(near[l].reach <= SHAPES[l].R * 1.2, `${SHAPES[l].id}: reach ${near[l].reach.toFixed(3)} vs R ${SHAPES[l].R}`);
  }
  const byId = Object.fromEntries(near.map((m, l) => [SHAPES[l].id, { near: m, card: card[l] }]));
  // a fir's bough in branchlet sprays: several times the sheets; a pine's in twigs and tufts
  assert.ok(byId.redfir.near.ni > 3 * byId.redfir.card.ni, 'red fir: branchlet sprays');
  assert.ok(byId.pine.near.ni > 1.8 * byId.pine.card.ni, 'Jeffrey pine: twigs and fuller tufts');
  // the near set's triangles stay within a desktop's frame (the worst tree about 30 k)
  for (const m of near) assert.ok(m.ni / 3 < 30000, `${m.id} ${m.ni / 3} triangles`);
  // every sheet keeps a needle kind (no plain quads); the branchlet kind only in the near set (the bake never sees it)
  for (const m of card) for (let i = 0; i < m.nv; i++) assert.notEqual(m.V[i * FL + 6], KIND.branchlet);
  for (const m of near) for (let i = 0; i < m.nv; i++) { const k = m.V[i * FL + 6]; assert.ok(k >= KIND.spray && k <= KIND.branchlet, `${m.id} kind ${k}`); }
});

test('the merged buffers: each layer\'s vertices and indices where its range says, indices global', () => {
  const near = buildAll(SHAPES, true), M = mergeMeshes(near, FL);
  assert.equal(M.ranges.length, SHAPES.length);
  M.ranges.forEach((r, l) => {
    assert.equal(r.nv, near[l].nv); assert.equal(r.ni, near[l].ni);
    for (let k = 0; k < r.ni; k += 97) { const g = M.I[r.i0 + k]; assert.ok(g >= r.v0 && g < r.v0 + r.nv, `layer ${l}: index in its own range`); assert.equal(g - r.v0, near[l].I[k]); }
    assert.equal(M.V[(r.v0 + 3) * FL + 1], near[l].V[3 * FL + 1]);
  });
  assert.ok(M.V.byteLength + M.I.byteLength < 16e6, `${((M.V.byteLength + M.I.byteLength) / 1e6).toFixed(1)} MB`);
  assert.ok(CAP.trees > 0);
});

test('per quality level: L0 the band, L1 later (a tree bigger on the screen), none from L2', () => {
  assert.deepEqual(nearAt(0), { ...N });
  assert.ok(nearAt(1).px0 > N.px0 && nearAt(1).px1 > N.px1);
  assert.equal(nearAt(2), null); assert.equal(nearAt(3), null);
});

test('a near tree on a widened crown keeps its parts\' proportions: tufts, limbs and the lodgepole\'s sheets carry an anchor and stand where the stretch takes it, never stretched into fans', () => {
  // the anchor's code: two 12-bit numbers a float holds exactly, back within a quarter of a millimetre a metre
  for (const [x, z] of [[0, 0], [0.31, -0.27], [-0.6, 0.6], [0.123456, 0.654321]]) {
    const w = packAnchor(x, z), [ax, az] = unpackAnchor(w);
    assert.ok(w > 1.5 && w === Math.fround(w), `the code ${w} is exact in a float`);
    assert.ok(Math.abs(ax - x) < 3e-4 && Math.abs(az - z) < 3e-4, `(${x}, ${z}) comes back (${ax}, ${az})`);
  }
  const card = buildAll(SHAPES), near = buildAll(SHAPES, true), id = (n) => SHAPES.findIndex((s) => s.id === n);
  // the baked meshes carry none (their bytes are the cards'): a sheet's fourth coordinate is its pattern scale, a tuft's and the bark's 1
  for (const m of card) for (let i = 0; i < m.nv; i++) { const k = m.V[i * FL + 6], w = m.V[i * FL + 13]; if (k === KIND.tuft || k === KIND.bark) assert.equal(w, ANCHOR.none, `${m.id}: no anchor in the bake`); if (k === KIND.spray || k === KIND.curtain) assert.equal(w, Math.fround(txsOf(m.layer)), `${m.id}: the pattern scale`); }
  // the near lodgepole: every sheet of its boughs anchored, several to a bough, each short (the bake's one sheet ran 0.66 of the bough)
  const lp = near[id('lodgepole')], sheets = new Map();
  let tufts = 0, limbRings = 0;
  for (let i = 0; i < lp.nv; i++) {
    const o = i * FL, k = lp.V[o + 6], w = lp.V[o + 13];
    if (k === KIND.spray) {
      assert.ok(w > 1.5, 'a near lodgepole sheet carries its anchor');
      const [ax, az] = unpackAnchor(w), key = `${lp.V[o + 9]}:${w}`, r = Math.hypot(lp.V[o] - ax, lp.V[o + 2] - az) * 16;   // model metres from its anchor (H 16)
      sheets.set(key, Math.max(sheets.get(key) ?? 0, r));
    } else if (k === KIND.tuft) { assert.ok(w > 1.5, 'a tuft carries its anchor'); tufts++; }
    else if (k === KIND.bark && w > 1.5) limbRings++;
  }
  const boughs = new Set([...sheets.keys()].map((k) => k.split(':')[0])).size;
  assert.ok(sheets.size >= 0.9 * BRUSH0.n * boughs && boughs > 20, `${sheets.size} sheets on ${boughs} boughs (${BRUSH0.n} a bough)`);
  // against the bake's one sheet a bough (half its box's diagonal, model metres): the longest near sheet reaches well under it
  const box = new Map(), cl = card[id('lodgepole')];
  for (let i = 0; i < cl.nv; i++) { const o = i * FL; if (cl.V[o + 6] !== KIND.spray) continue; const b = box.get(cl.V[o + 9]) ?? [Infinity, Infinity, -Infinity, -Infinity]; box.set(cl.V[o + 9], [Math.min(b[0], cl.V[o]), Math.min(b[1], cl.V[o + 2]), Math.max(b[2], cl.V[o]), Math.max(b[3], cl.V[o + 2])]); }
  const one = Math.max(...[...box.values()].map((b) => Math.hypot(b[2] - b[0], b[3] - b[1]) * 16 / 2)), reach = Math.max(...sheets.values());
  assert.ok(reach < 0.7 * one, `no near sheet reaches more than ${reach.toFixed(2)} m from its anchor (the bake's one sheet: ${one.toFixed(2)} m)`);
  assert.ok(tufts > 0 && limbRings > 0, 'the tufts and the limbs are anchored too');
  // the pines' tufts and limbs likewise
  const pine = near[id('pine')]; let pt = 0;
  for (let i = 0; i < pine.nv; i++) if (pine.V[i * FL + 6] === KIND.tuft) { assert.ok(pine.V[i * FL + 13] > 1.5); pt++; }
  assert.ok(pt > 100, `${pt} tuft vertices anchored`);
  // the draw's rule: on a crown stretched to 2.2 × the height a part 0.05 from its anchor is drawn NEAR_PART.widen × its own size
  // from it, not 2.2 ×, and its anchor where the stretch puts it; a crown not widened past that draws as before
  const h = 10, wide = 2.2 * h;
  assert.equal(partScale(wide, h), NEAR_PART.widen * h); assert.equal(partScale(0.9 * h, h), 0.9 * h);
  assert.ok(Math.abs(partAt(0.3, 0.3, wide, h) - 0.3 * wide) < 1e-9, 'the anchor rides the stretch: the crown keeps its reach');
  assert.ok(Math.abs((partAt(0.35, 0.3, wide, h) - partAt(0.3, 0.3, wide, h)) - 0.05 * NEAR_PART.widen * h) < 1e-9, 'the part keeps its size');
  assert.ok(Math.abs(partAt(0.35, 0.3, h, h) - 0.35 * h) < 1e-9, 'an unwidened crown is drawn as it was');
  assert.ok(NEAR_PART.widen < 1.5, 'a part is never drawn half again as wide as it is');
});
