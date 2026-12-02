// The near trees (LOD0, v2/forest/near.js): a tree big on the screen drawn as its real mesh. The node side: the size rule
// and its crossfade, the near meshes (the same boughs as the baked tree's, built finer), the merged buffers the draw reads,
// the policy (desktop meshes, phone cards). The GPU side (the cull's list, the sort, the draw) is checked on a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEAR, NEAR_CAP_MAX, SLOT_BITS, nearWeight, nearKey, mergeMeshes, nearAt } from '../forest/near.js';
import { buildAll, FL, KIND } from '../forest/trees.js';
import { SHAPES, CAP } from '../render/forest.js';
import { FOREST } from '../forest/lod.js';

const N = NEAR.desktop;

test('the switch is by size on the screen: a card under px0, the mesh over px1, a smooth crossfade between', () => {
  const f = 1716;   // 2560 × 1600 at a 50° view
  assert.equal(nearWeight(20, 20 * f / (N.px0 - 1), f), 0);
  assert.equal(nearWeight(20, 20 * f / (N.px1 + 1), f), 1);
  const mid = nearWeight(20, 20 * f / ((N.px0 + N.px1) / 2), f);
  assert.ok(Math.abs(mid - 0.5) < 1e-9, `mid ${mid}`);
  // a long lens: the same tree five times as far is the same size on the screen, so the same share
  assert.equal(nearWeight(20, 300, 5 * f).toFixed(9), nearWeight(20, 60, f).toFixed(9));
  // never decreasing as the tree comes closer
  let last = -1; for (let d = 400; d > 5; d -= 1) { const w = nearWeight(25, d, f); assert.ok(w >= last); last = w; }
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
