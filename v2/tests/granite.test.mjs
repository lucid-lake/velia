// The granite boulders (render/granite.js): the shipped meshes decode into five scanned variants of three LODs each within their
// triangle budgets, every instance is deterministic and seated at its row, the files stay small, and only a region that opts in
// (Sand Harbor) has a site. Behaviour, not source text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { GRANITE, GRANITE_MESH, GRANITE_ATLAS, graniteFor, decodeGranite, graniteInstances } from '../render/granite.js';

const bytes = gunzipSync(readFileSync(fileURLToPath(GRANITE_MESH)));
const { variants } = decodeGranite(new Uint8Array(bytes));

test('the meshes: five scanned variants, three LODs each, inside their budgets, unit radius, sitting on their base', () => {
  assert.equal(variants.length, 5);
  for (const v of variants) {
    assert.ok(v.height > 0.5 && v.height < 1.7, `height ${v.height}`);
    const tris = v.lods.map((l) => l.idx.length / 3);
    assert.ok(tris[0] <= 2400 && tris[1] <= 600 && tris[2] <= 160 && tris[0] > tris[1] && tris[1] > tris[2], `${tris}`);
    for (const l of v.lods) {
      let rmax = 0, ymin = Infinity; for (let k = 0; k < l.pos.length; k += 3) { rmax = Math.max(rmax, Math.hypot(l.pos[k], l.pos[k + 2])); ymin = Math.min(ymin, l.pos[k + 1]); }
      assert.ok(rmax > 0.8 && rmax < 1.5 && Math.abs(ymin) < 0.05, `radius ${rmax.toFixed(2)}, base ${ymin.toFixed(3)}`);
      assert.ok(l.idx.every((i) => i < l.pos.length / 3));
      for (let k = 0; k < l.uv.length; k++) assert.ok(l.uv[k] >= 0 && l.uv[k] <= 1);
    }
  }
});

test('the files stay small (lazy: fetched only with an opted-in level)', () => {
  const total = statSync(fileURLToPath(GRANITE_MESH)).size + statSync(fileURLToPath(GRANITE_ATLAS)).size;
  assert.ok(total < 400e3, `${total} B`);
});

test('the sites: Sand Harbor only; its instances deterministic, each at its row, a block as tall as its scan and squash allow', () => {
  const site = graniteFor('sand-harbor');
  assert.ok(site && site.rows.length > 100);
  for (const k of ['bay', 'south-lake', 'tahoe-west', 'tahoe-city', 'incline-village']) assert.equal(graniteFor(k), null, k);
  const a = graniteInstances(site.rows, 5, variants.map((v) => v.height)), b = graniteInstances(site.rows, 5, variants.map((v) => v.height));
  assert.deepEqual(a, b);
  const used = new Set(a.map((i) => i.v)); assert.equal(used.size, 5, 'every variant in use');
  a.forEach((inst, i) => {
    const [x, , z, r] = site.rows[i];
    assert.ok(inst.m[9] === x && inst.m[11] === z, 'at its row');
    const h = inst.top - inst.base; assert.ok(h > 0.5 * r * GRANITE.squash[0] && h < 1.7 * r * GRANITE.squash[1], `height ${h.toFixed(2)} for r ${r}`);
  });
});
