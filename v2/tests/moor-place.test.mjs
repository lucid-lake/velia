// MOOR's place on the console (render/cockpit/moor.js): its placard and words end left of REEF's rotary and its "0 1", its button
// moves with them, and the look (the same meshes, the same size) is the bake's. Pure: reads the baked asset, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit, composeNodes } from '../render/cockpit/asset.js';
import { moveMoor, MOOR } from '../render/cockpit/moor.js';

const REEF_ZERO_X = 2.0;   // m, root x: the "0" of REEF's "0 1 2" sits at about 2.04; the placard must end before it

// the x extent of every vertex under a node, in the root's frame
function extent(a, node) {
  const N = a.json.nodes, W = composeNodes(N), P = a.streams.position; let lo = Infinity, hi = -Infinity, n = 0;
  for (const m of a.json.meshes) {
    let p = m.node; while (p != null && p >= 0 && p !== node) p = N[p].parent;
    if (p !== node) continue;
    const o = 16 * m.node;
    for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { const x = W[o] * P[3 * v] + W[o + 4] * P[3 * v + 1] + W[o + 8] * P[3 * v + 2] + W[o + 12]; lo = Math.min(lo, x); hi = Math.max(hi, x); n++; }
  }
  return { lo, hi, n, w: hi - lo };
}

test('MOOR: the placard, its words and the button clear REEF\'s numbers, and keep their size', async () => {
  const load = async () => parseCockpit(readFileSync(new URL('../assets/cockpit/desktop.ckb.gz', import.meta.url)));
  const a0 = await load(), a = await load();
  const R = a.json.roles.moor, was = extent(a0, R.plate);
  assert.ok(was.hi > REEF_ZERO_X, 'in the bake the placard reaches over the "0 1"');
  const r = moveMoor(a);
  assert.equal(r.moved, true);
  const now = extent(a, R.plate), words = extent(a, R.lines);
  assert.ok(now.hi < REEF_ZERO_X, `the placard ends left of REEF's "0" (${now.hi.toFixed(3)} m)`);
  assert.ok(words.hi < REEF_ZERO_X && words.lo > 1.5, `its words stay on it (${words.lo.toFixed(2)}..${words.hi.toFixed(2)})`);
  assert.ok(Math.abs(now.w - was.w) < 0.02, `same placard width (${was.w.toFixed(3)} to ${now.w.toFixed(3)} m)`);
  const W0 = composeNodes(a0.json.nodes), W1 = composeNodes(a.json.nodes), b = R.g;
  assert.ok(W1[16 * b + 12] < W0[16 * b + 12] - 0.2, 'the button moved toward the wheel with it');
  assert.ok(Math.abs(W1[16 * b + 13] - W0[16 * b + 13]) < 1e-6, 'at the same height');
  assert.ok(Math.abs((now.lo + now.hi) / 2 - MOOR.toX) < 0.03, 'centred where MOOR.toX says');
});
