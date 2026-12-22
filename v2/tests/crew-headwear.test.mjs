import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { outfitKayak } from '../render/kayak/outfit.js';
import { CREW_EYE_Y } from '../render/boat/crewMaterial.js';

test('close wardrobe stays on the head and preserves the core draw and all source parts', async () => {
  const src = readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url));
  const base = await parseKayakAsset(src);
  const orig = outfitKayak(base);
  const saved = structuredClone(base.json.parts);
  const dressed = outfitKayak(base, true);
  assert.deepEqual(base.json.parts, saved);
  assert.equal(dressed.parts.length, orig.parts.length);
  const v = new DataView(dressed.vertexBytes);
  for (const o of orig.parts) {
    const p = dressed.parts.find(q => q.name === o.name);
    assert.equal(p.coreIndexCount, o.coreIndexCount);
    assert.deepEqual(new Uint8Array(dressed.vertexBytes, p.firstVertex * 24, o.vertexCount * 24),
                     new Uint8Array(orig.vertexBytes, o.firstVertex * 24, o.vertexCount * 24));
    assert.deepEqual(dressed.indices.subarray(p.firstIndex, p.firstIndex + o.indexCount),
                     orig.indices.subarray(o.firstIndex, o.firstIndex + o.indexCount));
    const n = p.vertexCount - o.vertexCount;
    assert.equal(p.indexCount, o.indexCount);
    assert.equal((p.dressedCount ?? p.indexCount) - p.indexCount, n);
    if (!(p.name in CREW_EYE_Y)) { assert.equal(n, 0); continue; }
    assert.ok(n > 0 && n < 4200 && n % 3 === 0 && p.vertexCount <= 65535);
    const classes = new Set();
    for (let i = 0; i < n; i++) {
      const id = dressed.indices[p.firstIndex + o.indexCount + i];
      assert.equal(id, o.vertexCount + i);
      const offset = (p.firstVertex + id)*24;
      assert.equal(v.getUint8(offset + 12), 6);
      assert.equal(v.getUint8(offset + 16), 255);
      const cls = v.getUint8(offset + 20);
      classes.add(cls);
      const xyz = [0, 2, 4].map(k => v.getInt16(offset + k, true)*2.5 / 32767);
      if (cls === 31) {
        assert.ok(Math.abs(xyz[1] - CREW_EYE_Y[p.name])<.027);
        assert.ok(xyz[2] > .064 && xyz[2] < .112);
      }
    }
    assert.deepEqual(classes, new Set(p.name==='male'?[31, 32, 33]:[31, 32, 33, 34, 35]));
  }
});
