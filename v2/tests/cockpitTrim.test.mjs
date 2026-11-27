// The trimmed coaming (v2/render/cockpit/trim.js) and the binoculars on deck (v2/render/cockpit/lens.js) on the committed desktop
// and wide bakes, no browser (the browser half: v2/tests/pages/dialModules.page.mjs, the ends on screen and the click):
//   the tools   BINOS and VHF hidden with their words; no radio tool, no vhf anchor; their bezels folded
//   the ends    the shell ends at `end`; no vertex climbs; outboard of the console nothing stands over the front deck's top; aft of the
//               console's face nothing is left outboard of it (the side coamings folded onto the face)
//   the inside  every vertex inboard of the press's ramp, forward of the fold, is where the bake put it
//   the lens    the binoculars (or ?lens=mono) on the front deck, mirror of the throttle lever's ball about the centreline, low; its
//               roles take the old button's (the eyecups light, the armour glows, the hit cell's anchor on it)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit, composeNodes } from '../render/cockpit/asset.js';
import { trimCockpit, TRIM } from '../render/cockpit/trim.js';
import { addLens, dropConsoleTools, LENS } from '../render/cockpit/lens.js';

const load = async (name) => parseCockpit(readFileSync(new URL(`../assets/cockpit/${name}.ckb.gz`, import.meta.url)));
const SHELL = ['ck_gelcoat', 'ck_teak_cap', 'ck_teak_sole'];

for (const bake of ['desktop', 'wide']) {
  test(`${bake}: no BINOS or VHF; the coaming ends at its teak, low, folded aft; the console untouched`, async () => {
    const a = await load(bake), before = Float32Array.from(a.streams.position);
    const d = dropConsoleTools(a);
    assert.ok(d.hidden === 4 && d.folded > 0, `BINOS, VHF and their words hidden, ${d.folded} bezel triangles folded`);
    assert.ok(!a.json.roles.tools.radio && a.json.anchors.vhf == null, 'no radio tool, no vhf anchor');
    const t = trimCockpit(a);
    assert.ok(t.k > 0 && t.k < 1 && t.folded > 0, `squeezed (k ${t.k.toFixed(3)}) and folded (${t.folded})`);
    const P = a.streams.position;
    let maxX = 0, climbed = 0, high = 0, aftOut = 0, moved = 0;
    for (const m of a.json.meshes) {
      const shell = SHELL.includes(a.json.materials[m.mat].name);
      for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        const x0 = before[3 * v], y0 = before[3 * v + 1], z0 = before[3 * v + 2], x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
        if (y > y0 + 1e-6) climbed++;
        if (!shell) continue;
        maxX = Math.max(maxX, Math.abs(x));
        if (Math.abs(x0) > TRIM.lowX[1] && y > t.deck + 1e-4) high++;
        if (Math.abs(x0) > TRIM.cutX && z > TRIM.cutZ + TRIM.kz * 12) aftOut++;   // 12 m: the sole runs to 9 m aft
        if (Math.abs(x0) <= TRIM.lowX[0] && z0 <= TRIM.cutZ && (x !== x0 || y !== y0 || z !== z0)) moved++;
      }
    }
    assert.ok(maxX <= t.end + 1e-4, `the shell ends at ${maxX.toFixed(3)} m (end ${t.end.toFixed(3)})`);
    assert.equal(climbed, 0, 'no vertex climbs');
    assert.equal(high, 0, `outboard of the console nothing stands over the front deck (${t.deck.toFixed(3)} m)`);
    assert.equal(aftOut, 0, 'aft of the console\'s face nothing is left outboard of it');
    assert.equal(moved, 0, 'the console inboard is untouched');
  });
}

for (const kind of ['bino', 'mono']) {
  test(`${kind}: on the front deck, mirror of the throttle lever, low; it is the binoculars' control`, async () => {
    const a = await load('desktop');
    dropConsoleTools(a); trimCockpit(a);
    const nMesh = a.json.meshes.length, nVert = a.json.layout.vertexCount;
    const L = addLens(a, { kind });
    assert.equal(a.json.meshes.length, nMesh + 4); assert.equal(a.json.layout.vertexCount, nVert + L.verts);
    assert.equal(a.streams.position.length, 3 * a.json.layout.vertexCount, 'the streams re-laid for the new count');
    const W = composeNodes(a.json.nodes), knob = W[16 * a.json.anchors.knob + 12], deck = W[16 * a.json.roles.winch.jib.at + 13];
    assert.ok(Math.abs(L.at[0] + knob) < 1e-6, `x ${L.at[0].toFixed(3)} mirrors the lever's ${knob.toFixed(3)}`);
    // its highest point: low over the deck
    let top = -9; for (const m of a.json.meshes.slice(nMesh)) { const o = 16 * m.node; for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) top = Math.max(top, W[o + 13] + a.streams.position[3 * v + 1]); }
    assert.ok(top - deck < 0.1 && top - deck > 0.04, `${(100 * (top - deck)).toFixed(1)} cm over the deck`);
    const T = a.json.roles.tools.binoculars;
    assert.ok(a.json.nodes[T.ring].parent === a.json.nodes[T.cap].parent && a.json.materials[T.capMat].name === 'lens_armour', 'the eyecups light, the armour glows');
    assert.equal(a.json.nodes[a.json.anchors.binos].parent, a.json.nodes[T.ring].parent, 'the hit cell\'s anchor on the glasses');
    assert.ok(LENS[kind]);
  });
}
