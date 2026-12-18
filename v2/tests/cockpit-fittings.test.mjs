import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit } from '../render/cockpit/asset.js';
import { fitControls } from '../render/cockpit/fittings.js';
import { createCockpitRig } from '../render/cockpit/rig.js';

for (const bake of ['desktop', 'wide']) {
  test(bake + ' split spokes clear the center mark and meet the leather within the old wheel envelope', async () => {
    const asset = await parseCockpit(readFileSync(new URL('../assets/cockpit/' + bake + '.ckb.gz', import.meta.url)));
    const { meshes, nodes } = asset.json;
    fitControls(asset);
    const points = name => meshes.filter(m => nodes[m.node].name === name).flatMap(m =>
      Array.from(new Set(asset.indices.subarray(m.first, m.first + m.count)), i =>
        asset.streams.position.subarray(3 * i, 3 * i + 3)));
    const rim = points('wheel_rim');
    assert.ok(rim.some(([x, y]) => Math.hypot(x, y) < 0.04), 'original hub retained');
    assert.ok(rim.every(([x, y]) => Math.hypot(x, y) < 0.414), 'no projecting handles');
    assert.ok(!rim.some(([x, y]) => Math.abs(x) < 0.07 && y > 0.10 && y < 0.35), 'open sightline');
    for (const a of [Math.PI / 3, Math.PI, -Math.PI / 3]) {
      const local = rim.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
      for (const side of [-1, 1]) {
        assert.ok(local.some(([w, h]) => w * side > 0.016 && Math.abs(h - 0.20) < 0.005), 'fork');
        assert.ok(local.some(([w, h]) => Math.abs(w) < 0.02 && w * side > 0 && h > 0.37), 'contact');
      }
    }
    const mark = points('wheel_turks').map(([x]) => x);
    assert.ok(Math.min(...mark) < -0.035 && Math.max(...mark) > 0.035);
  });

  test(bake + ' hardware keeps control anchors, follows its rig and stays within the mesh budget', async () => {
    const asset = await parseCockpit(readFileSync(new URL('../assets/cockpit/' + bake + '.ckb.gz', import.meta.url)));
    const { json } = asset, { nodes, meshes, roles } = json;
    const anchors = structuredClone(json.anchors), count = meshes.length, start = json.layout.vertexCount;
    const added = fitControls(asset);
    assert.ok(added > 0 && added <= 2500);
    assert.equal(meshes.length - count, 6);
    assert.deepEqual(json.anchors, anchors);
    const fitted = meshes.filter(m => m.vfirst >= start);
    assert.equal(fitted.length, 8);
    for (const m of fitted) {
      assert.ok(nodes[m.node] && json.materials[m.mat]);
      for (const i of asset.indices.subarray(m.first, m.first + m.count)) {
        assert.ok(i >= m.vfirst && i < m.vfirst + m.vcount);
        const n = asset.streams.normal.subarray(i * 4, i * 4 + 3);
        assert.ok(Math.abs(Math.hypot(...n) - 127) < 1);
      }
    }
    const rig = createCockpitRig(json, { coverFrames: asset.coverFrames });
    for (const [side, { hd, tail }] of Object.entries(roles.winch)) {
      const grip = fitted.filter(m => nodes[m.node].parent === hd);
      assert.equal(grip.length, 1);
      const rest = nodes[tail].r[1];
      rig.winch(side, { fly: 1 });
      assert.equal(rig.nodes[hd].visible, false);
      assert.equal(rig.nodes[tail].visible, false);
      rig.winch(side, { fly: 0 });
      assert.ok(rig.nodes[hd].visible && rig.nodes[tail].visible);
      assert.equal(rig.nodes[tail].r[1], rest);
    }
    const word = roles.labels.find(l => l.text === 'SAILS');
    rig.set({ night: 1, exposure: 2 }, 1 / 60);
    const backlight = rig.matState[word.mat].emissive;
    rig.set({ night: 1, exposure: 10 }, 1 / 60);
    assert.ok(backlight > 0);
    assert.equal(rig.matState[word.mat].emissive, backlight);
  });
}
