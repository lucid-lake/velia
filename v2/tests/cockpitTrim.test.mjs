// The trimmed coaming (v2/render/cockpit/trim.js) and the binoculars on deck (v2/render/cockpit/lens.js) on the committed desktop
// and wide bakes, no browser (the browser half: v2/tests/pages/dialModules.page.mjs, the ends on screen and the click):
//   the tools   BINOS and VHF hidden with their words; no radio tool, no vhf anchor; their bezels folded
//   the ends    the cockpit ends at the console's corner with the original finish (its own cap and cream swept round), no hump
//               and nothing outboard of it
//   the inside  every vertex inboard of the press's ramp is where the bake put it
//   the lens    the binoculars stand where the throttle lever's ball is, mirrored (its height, its distance from the centreline), on the
//               lever's own mount drawn again at -x, eyepieces aft (to the helm) with their peek glass; its roles take the old button's
//               (the eyecups light, the armour glows, the hit cell's anchor on it)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit, composeNodes } from '../render/cockpit/asset.js';
import { trimCockpit, TRIM } from '../render/cockpit/trim.js';
import { addLens, dropConsoleTools, LENS } from '../render/cockpit/lens.js';

const load = async (name) => parseCockpit(readFileSync(new URL(`../assets/cockpit/${name}.ckb.gz`, import.meta.url)));
const SHELL = ['ck_gelcoat', 'ck_teak_cap', 'ck_teak_sole'];

for (const bake of ['desktop', 'wide']) {
  test(`${bake}: no BINOS or VHF; the cockpit ends at the console's corner with the original finish, no hump; the console untouched`, async () => {
    const a = await load(bake), before = Float32Array.from(a.streams.position), n0 = a.json.layout.vertexCount, m0 = a.json.meshes.length;
    const d = dropConsoleTools(a);
    assert.ok(d.hidden === 4 && d.folded > 0, `BINOS, VHF and their words hidden, ${d.folded} bezel triangles folded`);
    assert.ok(!a.json.roles.tools.radio && a.json.anchors.vhf == null, 'no radio tool, no vhf anchor');
    const t = trimCockpit(a);
    assert.ok(t.clipped > 0 && t.swept > 0, `cut (${t.clipped} triangles clipped) and finished (${t.swept} swept vertices)`);
    const names = a.json.meshes.slice(m0).map((m) => a.json.materials[m.mat].name);
    assert.ok(names.includes('ck_teak_cap') && names.includes('ck_gelcoat'), 'the finish is the bake\'s own teak cap and cream');
    const P = a.streams.position, I = a.indices, reach = TRIM.cutX + TRIM.run + 0.45;
    let high = 0, far = 0, moved = 0;
    for (const m of a.json.meshes) {
      if (!SHELL.includes(a.json.materials[m.mat].name)) continue;
      for (let k = m.first; k < m.first + m.count; k += 3) {
        if (I[k] === I[k + 1] && I[k + 1] === I[k + 2]) continue;   // folded away
        for (const v of [I[k], I[k + 1], I[k + 2]]) {
          const x = Math.abs(P[3 * v]), y = P[3 * v + 1];
          if (x > TRIM.cutX + 1e-4 && y > t.deck + 1e-3) high++;
          if (x > reach) far++;
        }
      }
    }
    for (let v = 0; v < n0; v++) if (Math.abs(before[3 * v]) <= TRIM.lowX && (P[3 * v] !== before[3 * v] || P[3 * v + 1] !== before[3 * v + 1] || P[3 * v + 2] !== before[3 * v + 2])) moved++;
    assert.equal(high, 0, `no hump: nothing past the console's corner stands over the front deck's top (${t.deck.toFixed(2)} m)`);
    assert.equal(far, 0, `nothing outboard of the finished end (${reach.toFixed(2)} m)`);
    assert.equal(moved, 0, 'the console inboard of the corner is untouched');
    assert.ok(t.sections >= 4, `the cap's and the cream's cross-sections on both sides (${t.sections})`);
  });
}

test('the binoculars: lying straight on the winches\' deck (nothing under them), mirror of the throttle lever\'s ball; big objectives forward, the small eyepieces aft with the peek glass', async () => {
  const a = await load('desktop');
  dropConsoleTools(a); trimCockpit(a);
  const nMesh = a.json.meshes.length, nVert = a.json.layout.vertexCount, W0 = composeNodes(a.json.nodes), k = 16 * a.json.anchors.knob, deck = W0[16 * a.json.roles.winch.jib.at + 13];
  const L = addLens(a);
  assert.equal(a.json.layout.vertexCount, nVert + L.verts); assert.equal(a.streams.position.length, 3 * a.json.layout.vertexCount, 'the streams re-laid');
  assert.ok(Math.abs(L.at[0] + W0[k + 12] + LENS.left) < 1e-6, `x ${L.at[0].toFixed(3)}: the ball's mirror (${W0[k + 12].toFixed(3)}) moved ${LENS.left} m to port`);
  const added = a.json.meshes.slice(nMesh), mats = added.map((m) => a.json.materials[m.mat].name);
  assert.ok(mats.includes('lens_peek') && mats.includes('lens_armour') && !mats.some((n) => /cradle|lever/.test(n)), `the glasses and their peek glass, nothing under them (${[...new Set(mats)].join(', ')})`);
  const W = composeNodes(a.json.nodes), P = a.streams.position; let lo = 9, frontZ = 9, backZ = -9;
  for (const m of added) { const o = 16 * m.node; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { const y = W[o + 1] * P[3 * v] + W[o + 5] * P[3 * v + 1] + W[o + 9] * P[3 * v + 2] + W[o + 13]; lo = Math.min(lo, y); } }
  assert.ok(Math.abs(lo - deck) < 0.003, `resting on the deck (${(1000 * (lo - deck)).toFixed(1)} mm)`);
  const g = added.find((m) => a.json.materials[m.mat].name === 'lens_peek'), o = 16 * g.node, n = a.streams.normal;
  const nz = W[o + 2] * n[4 * g.vfirst] + W[o + 6] * n[4 * g.vfirst + 1] + W[o + 10] * n[4 * g.vfirst + 2];
  assert.ok(nz > 0, 'the eyepieces face aft, to the helm');
  assert.ok(LENS.bino.eyeR < LENS.bino.rearR && LENS.bino.rearR < LENS.bino.barrelR, 'the barrels taper from the big objectives to the small eyepieces');
  const T = a.json.roles.tools.binoculars;
  assert.ok(a.json.nodes[T.ring].parent === a.json.nodes[T.cap].parent && a.json.materials[T.capMat].name === 'lens_armour', 'the eyecups light, the armour glows');
  assert.equal(a.json.nodes[a.json.anchors.binos].parent, a.json.nodes[T.ring].parent, 'the hit cell\'s anchor on the glasses');
});

test('the nameplate: her name on the PRO cover, in the transom\'s lettering colours; the cover hides it while open', async () => {
  const { addPlate, PLATE } = await import('../render/cockpit/plate.js');
  const a = await load('desktop'); dropConsoleTools(a); trimCockpit(a); addLens(a);
  const m0 = a.json.meshes.length, pl = addPlate(a);
  const m = a.json.meshes.slice(m0);
  assert.equal(m.length, 1); assert.equal(a.json.materials[m[0].mat].name, 'ck_nameplate'); assert.equal(m[0].node, pl.node);
  assert.equal(PLATE.name, 'Halcyon');
  const cover = a.json.meshes.find((q) => q.node === a.json.cover.meshNodes[0]), P = a.streams.position;
  let x0 = 9, x1 = -9; for (let v = cover.vfirst; v < cover.vfirst + cover.vcount; v++) { x0 = Math.min(x0, P[3 * v]); x1 = Math.max(x1, P[3 * v]); }
  assert.ok(PLATE.x - PLATE.w / 2 > x0 && PLATE.x + PLATE.w / 2 < x1, 'on the cover');
});

test('the two-boats line: a TIP, shown once ever (the lean skipper remembers it)', async () => {
  const { createLeanSkipper } = await import('../ui/leanSkipper.js');
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const L = createLeanSkipper({ storage });
  L.update(30);
  assert.equal(L.allow('tip.helm.halcyon'), true);
  L.update(60);
  assert.equal(L.allow('tip.helm.halcyon'), false, 'never again this visit');
  const L2 = createLeanSkipper({ storage }); L2.update(60);
  assert.equal(L2.allow('tip.helm.halcyon'), false, 'nor the next');
  const L3 = createLeanSkipper({ storage: { getItem: () => null, setItem() {} }, firstDue: () => true }); L3.update(60);
  assert.equal(L3.allow('tip.helm.halcyon'), false, 'it waits for the first sail\'s intro');
});
