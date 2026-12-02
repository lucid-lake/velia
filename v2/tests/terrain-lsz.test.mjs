// The packed terrain grids (.lsz, v2/terrain/pack.js): lossless against the .lsh they come from (every code identical, the
// phone set's first stage and the basin's cover), smaller than it, and the stream plan's fetch names (levels.js packStages).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpredict, decodeGrid16 } from '../terrain/decode.js';
import { packHeights, packCover, unpack, isPacked, KIND_H, KIND_C } from '../terrain/pack.js';
import { streamPlan, packStages, packedFiles } from '../terrain/levels.js';

const T = new URL('../../terrain/', import.meta.url);
const full = JSON.parse(readFileSync(new URL('tahoe.json', T), 'utf8')), phone = JSON.parse(readFileSync(new URL('tahoe-phone.json', T), 'utf8'));
const south = ['south.json', 'south-phone.json'].map((f) => JSON.parse(readFileSync(new URL(`south/${f}`, T), 'utf8')));
const byFile = new Map([...packedFiles([full, phone]), ...packedFiles(south, 'south')].map((P) => [P.file, P]));

for (const f of ['island-h.lsh', 'bay-h2.lsh', 'lake-h4.lsh', 'ring-h4.lsh', 'bay-c.lsh', 'lake-c.lsh', 'basin-c.lsh', 'lake-d.lsh', 'south/south-h.lsh', 'south/south-c.lsh', 'south/south-d.lsh']) {
  test(`.lsz round trip: ${f} decodes to the .lsh's codes, in fewer bytes`, () => {
    const P = byFile.get(f), gz = readFileSync(new URL(f, T)), p = gunzipSync(gz);
    const codes = P.kind === 'h' ? unpredict(p, P.w, P.h) : p.subarray(0, P.w * P.h);
    const z = P.kind === 'h' ? packHeights(codes, P.w, P.h) : packCover(codes, P.w, P.h);
    assert.ok(isPacked(z) && !isPacked(gz));
    assert.ok(z.length < gz.length * 0.95, `${z.length} vs ${gz.length}`);
    const u = unpack(z);
    assert.equal(u.kind, P.kind === 'h' ? KIND_H : KIND_C);
    assert.deepEqual([u.w, u.h], [P.w, P.h]);
    assert.equal(u.codes.constructor, P.kind === 'h' ? Uint16Array : Uint8Array);
    assert.equal(u.codes.length, codes.length);
    let bad = 0;
    for (let i = 0; i < codes.length; i++) if (u.codes[i] !== codes[i]) bad++;
    assert.equal(bad, 0);
  });
}

test('.lsz: edge cases (one texel, one row, wrap-round residuals, every class) round-trip', () => {
  const cases = [[1, 1], [7, 1], [1, 9], [33, 17]];
  for (const [w, h] of cases) {
    const q = new Uint16Array(w * h), c = new Uint8Array(w * h);
    let s = 12345;
    for (let k = 0; k < w * h; k++) { s = (s * 1103515245 + 12345) >>> 0; q[k] = k % 5 === 0 ? (s >>> 16) : k % 2 ? 65535 : 0; c[k] = (s >>> 24) & 0xff; }
    assert.deepEqual(unpack(packHeights(q, w, h)).codes, q);
    assert.deepEqual(unpack(packCover(c, w, h)).codes, c);
  }
});

test('decodeGrid16 reads a .lsz and a .lsh to the same codes', async () => {
  const P = byFile.get('island-h.lsh'), gz = new Uint8Array(readFileSync(new URL('island-h.lsh', T)));
  const a = await decodeGrid16(gz, P.w, P.h), b = await decodeGrid16(packHeights(a, P.w, P.h), P.w, P.h);
  assert.deepEqual(b, a);
  await assert.rejects(decodeGrid16(packHeights(a, P.w, P.h), P.w + 1, P.h));
});

test('packStages: every grid fetches its .lsz (file unchanged), off gives the plan back', () => {
  const plan = streamPlan(full, phone, 'phone');
  const packed = packStages(plan, true);
  assert.equal(packed.flat().length, plan.flat().length);
  for (const g of packed.flat()) { assert.match(g.file, /\.lsh$/); assert.equal(g.src, g.file.replace(/\.lsh$/, '.lsz')); assert.ok(byFile.has(g.file)); }
  assert.equal(packStages(plan, false), plan);
  const reg = Object.freeze({ kind: 'h', slot: 'bay', region: 'south', file: 'south/south-h.lsh' });
  assert.equal(packStages([[reg]], true)[0][0].src, 'south/south-h.lsz');
});
