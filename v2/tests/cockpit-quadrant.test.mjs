import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit } from '../render/cockpit/asset.js';
import { fitControls } from '../render/cockpit/fittings.js';
import { quadrantParts } from '../render/cockpit/quadrant.js';
import { createCockpitRig } from '../render/cockpit/rig.js';

for (const bake of ['desktop', 'wide']) {
  test(bake + ' quadrant reuses six draws and tracks the original steering deck targets', async () => {
    const asset = await parseCockpit(readFileSync(new URL('../assets/cockpit/' + bake + '.ckb.gz', import.meta.url)));
    const { json } = asset, { nodes, meshes, roles, anchors } = json;
    const before = createCockpitRig(structuredClone(json));
    const count = meshes.length;
    const quadrant = quadrantParts(asset);
    const parts = quadrant.map(g => g.replace);
    fitControls(asset, quadrant);
    assert.equal(meshes.length, count + 6, 'only the wheel, leads and switch tips add draws');
    assert.ok(parts.reduce((n, m) => n + m.vcount, 0) <= 900);
    assert.equal(parts.length, 6);
    const stem = roles.stem, base = nodes[stem].parent;
    assert.equal(parts.filter(m => m.node === base).length, 3);
    assert.equal(parts.filter(m => m.node === stem).length, 3);
    for (const m of parts) {
      for (const i of asset.indices.subarray(m.first, m.first + m.count)) {
        assert.ok(i >= m.vfirst && i < m.vfirst + m.vcount);
        const n = asset.streams.normal.subarray(i * 4, i * 4 + 3);
        assert.ok(Math.abs(Math.hypot(...n) - 127) < 1);
        if (m.node === base && asset.streams.position[i * 3 + 1] < 0.1) assert.ok(asset.streams.position[i * 3 + 2] <= 0.065, 'engine button clear');
      }
    }
    const after = createCockpitRig(json);
    const size = bake === 'wide' ? { w: 844, h: 390, phone: true } : { w: 1280, h: 720 };
    before.layout(size);
    after.layout(size);
    for (const lever of [-1, 0, 1]) {
      before.set({ lever });
      after.set({ lever });
      for (const target of ['knob', 'lever']) assert.deepEqual(after.project(target), before.project(target));
      const center = after.projectNode(stem, nodes[anchors.knob].p);
      const knob = after.project('knob');
      assert.ok(Math.hypot(center.x - knob.x, center.y - knob.y) < 0.001);
    }
  });
}
