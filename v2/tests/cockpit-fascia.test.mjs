import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCockpit } from '../render/cockpit/asset.js';
import { editCockpit } from '../render/cockpit.js';

for (const bake of ['desktop', 'wide']) {
  const load = () => parseCockpit(readFileSync(new URL('../assets/cockpit/' + bake + '.ckb.gz', import.meta.url)));
  function rail(a) {
    const { json } = a;
    const tubes = json.meshes.filter(m => json.nodes[m.node].parent === json.roles.helm &&
      json.materials[m.mat].name === 'ck_stainless_tube');
    const vertices = [];
    for (const m of tubes) {
      for (let i = m.vfirst; i < m.vfirst + m.vcount; i++) {
        const [x, y, z] = a.streams.position.subarray(3 * i, 3 * i + 3);
        if (Math.abs(x) > 0.20 && z < -0.1) vertices.push(y);
      }
    }
    assert.ok(vertices.length);
    return vertices;
  }
  test(bake + ' helm banks follow the shell, leaving the cover and helm targets independent', async () => {
    const a = await load();
    const { json } = a;
    const { meshes, materials, roles } = json;
    const cover = meshes.find(m => m.node === json.cover.meshNodes[0]);
    const coords = m => a.streams.position.slice(m.vfirst * 3, (m.vfirst + m.vcount) * 3);
    const original = coords(cover), guard = rail(a);
    const anchors = Object.fromEntries(['hub', 'wheelTop', 'knob', 'lever'].map(k => [k, json.anchors[k]]));
    editCockpit(a);
    assert.deepEqual(coords(cover), original);
    const bowed = rail(a);
    assert.ok(Math.max(...bowed) < Math.max(...guard) - 0.04);
    assert.equal(Math.min(...bowed), Math.min(...guard));
    for (const [key, value] of Object.entries(anchors)) {
      assert.ok(Number.isInteger(value), key);
      assert.equal(json.anchors[key], value);
    }
    const banks = meshes.filter(m => materials[m.mat].name === 'ck_surround');
    assert.equal(banks.length, 1);
    const [bank] = banks;
    assert.equal(bank.node, roles.content);
    assert.ok(bank.vcount < 1500);
    const sides = new Set();
    for (let i = bank.vfirst; i < bank.vfirst + bank.vcount; i++) {
      const [x, y, z] = a.streams.position.subarray(3 * i, 3 * i + 3);
      assert.ok(Math.abs(x) > 0.8 && Math.abs(x) < 2.4);
      assert.ok(y < 0.4 && y > -0.16 && z > -1.8 && z < -1.3);
      const n = a.streams.normal.subarray(4 * i, 4 * i + 3);
      assert.ok(Math.abs(Math.hypot(...n) - 127) < 1);
      sides.add(Math.sign(x));
    }
    assert.equal(sides.size, 2);
    for (let i = bank.first; i < bank.first + bank.count; i += 3) {
      const tri = a.indices.subarray(i, i + 3);
      assert.ok(tri.every(k => k >= bank.vfirst && k < bank.vfirst + bank.vcount));
      assert.ok(tri.every(k => a.streams.position[k * 3] * a.streams.position[tri[0] * 3] > 0));
    }
  });

  test(bake + ' original dial pods keep their mounting geometry', async () => {
    const a = await load();
    const guard = rail(a);
    editCockpit(a, { trim: false });
    assert.deepEqual(rail(a), guard);
    assert.ok(!a.json.materials.some(m => m.name === 'ck_surround'));
  });
}
