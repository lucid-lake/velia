// The trimmed coaming (v2/render/cockpit/trim.js) and the binoculars on deck (v2/render/cockpit/lens.js) on the committed desktop
// and wide bakes, no browser (the browser half: v2/tests/pages/dialModules.page.mjs, the ends on screen and the click):
//   the tools   BINOS and VHF hidden with their words; no radio tool, no vhf anchor; their bezels folded
//   the ends    a boat's quarters: the shell keeps half its width outboard of the console (the corner's radius kept, only narrower);
//               no vertex climbs; outboard of the console nothing stands over the front deck's top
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
  test(`${bake}: no BINOS or VHF; the coaming's ends a boat's quarters, low; the console untouched`, async () => {
    const a = await load(bake), before = Float32Array.from(a.streams.position);
    const d = dropConsoleTools(a);
    assert.ok(d.hidden === 4 && d.folded > 0, `BINOS, VHF and their words hidden, ${d.folded} bezel triangles folded`);
    assert.ok(!a.json.roles.tools.radio && a.json.anchors.vhf == null, 'no radio tool, no vhf anchor');
    const t = trimCockpit(a);
    assert.ok(Math.abs(t.k - TRIM.k) < 1e-9, `the quarters keep ${t.k} of their width`);
    const P = a.streams.position;
    let maxX = 0, climbed = 0, high = 0, moved = 0;
    for (const m of a.json.meshes) {
      const shell = SHELL.includes(a.json.materials[m.mat].name);
      for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        const x0 = before[3 * v], y0 = before[3 * v + 1], z0 = before[3 * v + 2], x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
        if (y > y0 + 1e-6) climbed++;
        if (!shell) continue;
        maxX = Math.max(maxX, Math.abs(x));
        if (Math.abs(x0) > TRIM.lowX[1] && y > t.deck + 1e-4) high++;
        if (Math.abs(x0) <= TRIM.lowX[0] && (x !== x0 || y !== y0 || z !== z0)) moved++;
      }
    }
    assert.ok(maxX <= t.end + 1e-4, `the shell ends at ${maxX.toFixed(3)} m (end ${t.end.toFixed(3)})`);
    assert.equal(climbed, 0, 'no vertex climbs');
    assert.equal(high, 0, `outboard of the console nothing stands over the front deck (${t.deck.toFixed(3)} m)`);
    assert.equal(moved, 0, 'the console inboard is untouched');
    // a boat's quarter, not a cut box: the cap's outer edge turns from the console's line to the side over at least 0.3 m fore and aft
    const cap = a.json.meshes.find((m) => a.json.materials[m.mat].name === 'ck_teak_cap'), edge = new Map();
    for (let v = cap.vfirst; v < cap.vfirst + cap.vcount; v++) { if (P[3 * v] > 0) continue; const z = Math.round(P[3 * v + 2] * 20) / 20; edge.set(z, Math.max(edge.get(z) ?? 0, -P[3 * v])); }
    const zs = [...edge.keys()].sort((p, q) => p - q), xMax = Math.max(...edge.values());
    const zIn = zs.find((z) => edge.get(z) > t.from + 0.02), zOut = zs.find((z) => edge.get(z) > xMax - 0.02);
    assert.ok(zOut - zIn >= 0.3, `the quarter turns over ${(zOut - zIn).toFixed(2)} m fore and aft (from ${t.from.toFixed(2)} to ${xMax.toFixed(2)} m out)`);
  });
}

test('the binoculars: on the winches\' deck in a low cradle (no post), mirror of the throttle lever\'s ball across the centreline; eyepieces aft with the peek glass', async () => {
  const a = await load('desktop');
  dropConsoleTools(a); trimCockpit(a);
  const nMesh = a.json.meshes.length, nVert = a.json.layout.vertexCount, W0 = composeNodes(a.json.nodes), k = 16 * a.json.anchors.knob, deck = W0[16 * a.json.roles.winch.jib.at + 13];
  const L = addLens(a);
  assert.equal(a.json.layout.vertexCount, nVert + L.verts); assert.equal(a.streams.position.length, 3 * a.json.layout.vertexCount, 'the streams re-laid');
  assert.ok(Math.abs(L.at[0] + W0[k + 12]) < 1e-6, `x ${L.at[0].toFixed(3)} mirrors the ball's ${W0[k + 12].toFixed(3)}`);
  const added = a.json.meshes.slice(nMesh), mats = added.map((m) => a.json.materials[m.mat].name);
  assert.ok(mats.includes('lens_peek') && mats.includes('lens_armour') && !mats.includes('ck_lever_box'), `the glasses and their peek glass, no lever housing (${[...new Set(mats)].join(', ')})`);
  // every added vertex stands on or over the deck, and the lowest is the deck (the cradle stands on it: no float, no post)
  const W = composeNodes(a.json.nodes); let lo = 9, hi = -9;
  for (const m of added) { const o = 16 * m.node; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) { const P = a.streams.position, y = W[o + 1] * P[3 * v] + W[o + 5] * P[3 * v + 1] + W[o + 9] * P[3 * v + 2] + W[o + 13]; lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  assert.ok(Math.abs(lo - deck) < 0.006 && hi - deck < 0.3, `on the deck (${(100 * (lo - deck)).toFixed(1)} cm), ${(100 * (hi - deck)).toFixed(0)} cm tall`);
  const g = added.find((m) => a.json.materials[m.mat].name === 'lens_peek'), o = 16 * g.node, n = a.streams.normal;
  const ny = W[o + 1] * n[4 * g.vfirst] + W[o + 5] * n[4 * g.vfirst + 1] + W[o + 9] * n[4 * g.vfirst + 2], nz = W[o + 2] * n[4 * g.vfirst] + W[o + 6] * n[4 * g.vfirst + 1] + W[o + 10] * n[4 * g.vfirst + 2];   // the glass's normal in the root frame
  assert.ok(nz > 0 && ny > 0, 'the eyepieces face aft and a little up, to the helm');
  const T = a.json.roles.tools.binoculars;
  assert.ok(a.json.nodes[T.ring].parent === a.json.nodes[T.cap].parent && a.json.materials[T.capMat].name === 'lens_armour', 'the eyecups light, the armour glows');
  assert.equal(a.json.nodes[a.json.anchors.binos].parent, a.json.nodes[T.ring].parent, 'the hit cell\'s anchor on the glasses');
});
