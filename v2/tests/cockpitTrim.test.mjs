// The trimmed coaming (v2/render/cockpit/trim.js) on the committed desktop and wide bakes, no browser (the browser half:
// v2/tests/pages/dialModules.page.mjs, the ends against BINOS and VHF on screen):
//   the ends    the shell's gelcoat, cap and sole end at `end`, just past every part on the console; nothing else moves past it
//   the inside  every vertex inside |x| <= from and below the sink's height (TRIM.flatY), or inboard of its ramp, is where the bake put it
//   no rise     no vertex climbs; the side coamings aft of the console sit low (a rim, no wall where the pods were)
//   the parts   the console's parts (BINOS, VHF, the switches, the winches) keep their nodes; the pods' groups move in with the ends
//   symmetry    the left end mirrors the right
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit, composeNodes } from '../render/cockpit/asset.js';
import { trimCockpit, TRIM } from '../render/cockpit/trim.js';

const load = async (name) => parseCockpit(readFileSync(new URL(`../assets/cockpit/${name}.ckb.gz`, import.meta.url)));
const SHELL = ['ck_gelcoat', 'ck_teak_cap', 'ck_teak_sole'];

for (const bake of ['desktop', 'wide']) {
  test(`${bake}: the coaming ends just past the console, symmetric, the console untouched`, async () => {
    const a = await load(bake), before = Float32Array.from(a.streams.position), nodesBefore = structuredClone(a.json.nodes);
    const t = trimCockpit(a);
    assert.ok(t.k > 0 && t.k < 1 && t.meshes >= 3, `squeezed (k ${t.k.toFixed(3)}, ${t.meshes} meshes)`);
    assert.ok(Math.abs(t.end - t.from - TRIM.end) < 1e-9);
    const P = a.streams.position;
    let maxL = 0, maxR = 0, moved = 0, climbed = 0, sideTop = -9;
    for (const m of a.json.meshes) {
      const shell = SHELL.includes(a.json.materials[m.mat].name);
      for (let v = m.vfirst; v < m.vfirst + m.vcount; v++) {
        const x = P[3 * v], z = P[3 * v + 2];
        if (shell) { if (x < 0) maxL = Math.max(maxL, -x); else maxR = Math.max(maxR, x); }
        const y = P[3 * v + 1], y0 = before[3 * v + 1];
        if (Math.abs(before[3 * v]) <= t.from && (y0 <= TRIM.flatY || Math.abs(before[3 * v]) <= TRIM.flatX[0]) && (x !== before[3 * v] || y !== y0)) moved++;
        if (y > y0 + 1e-6) climbed++;
        if (shell && Math.abs(before[3 * v]) >= TRIM.flatX[1] && z >= TRIM.flatZ[1]) sideTop = Math.max(sideTop, y);
      }
    }
    assert.ok(maxL <= t.end + 1e-4 && maxR <= t.end + 1e-4, `the ends at ${maxL.toFixed(3)} / ${maxR.toFixed(3)} m, end ${t.end.toFixed(3)}`);
    assert.ok(Math.abs(maxL - maxR) < 0.01, 'symmetric');
    assert.equal(moved, 0, 'nothing over the console inside `from` moved');
    assert.equal(climbed, 0, 'no vertex climbs');
    assert.ok(sideTop <= TRIM.flatY + (1 - TRIM.flat) * 0.6 + 1e-4, `the side coamings sit low (top ${sideTop.toFixed(3)} m)`);
    // every node but the two pod groups keeps its place
    const pods = new Set([a.json.roles.inst.chart.g, a.json.roles.inst.wind.g]);
    a.json.nodes.forEach((n, i) => { if (!pods.has(i)) assert.deepEqual(n.p, nodesBefore[i].p, `node ${i}`); });
    // the console's parts (in their own frames) all lie inside `from`
    const W = composeNodes(a.json.nodes);
    const binos = W[16 * a.json.anchors.binos + 12], vhf = W[16 * a.json.anchors.vhf + 12];
    assert.ok(Math.abs(binos) < t.from && Math.abs(vhf) < t.from && t.end - Math.abs(binos) < 0.45, `BINOS ${binos.toFixed(2)}, VHF ${vhf.toFixed(2)}, end ${t.end.toFixed(2)}`);
    assert.ok(Math.abs(a.json.nodes[a.json.roles.inst.chart.g].p[0]) <= t.end, 'the chart pod group moved in with the end');
  });
}
