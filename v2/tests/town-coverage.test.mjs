import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeMask, encodeMask, joinMasks, RASTER } from '../towns/format.js';
import { COVER } from '../towns/coverage.js';

function marked(bytes, x, z) {
  const i = Math.floor((x - COVER.x) / COVER.step), j = Math.floor((z - COVER.z) / COVER.step);
  const words = new Uint32Array(bytes.buffer);
  const bit = j * COVER.side + i;
  return !!(words[words[3] + (bit >>> 5)] & (1 << (bit & 31)));
}

test('joined coverage encloses bilinear mip and cubic support, including odd rows and both channels', () => {
  function mask(kind, cell, ch, x0) {
    const w = 131, h = 33, data = new Uint8Array(w * h * ch);
    data[ch - 1] = 255;
    data[(17 * w + 63) * ch] = 255;
    data[data.length - 1] = 255;
    return encodeMask([{ kind, x0, z0: -513, cell, w, h, ch, data }]);
  }
  const a = mask(RASTER.SKI, 25, 1, -16000);
  const b = mask(RASTER.TOWN, 4, 2, 123);
  const bytes = joinMasks(a, b);
  assert.ok(!marked(bytes, 0, 0));
  for (const r of decodeMask(bytes).rasters) {
    for (let l = 0; l < r.levels; l++) {
      const cell = r.cell * 2 ** l;
      if (l && cell > 2 * COVER.fp) break;
      const w = Math.ceil(r.w / 2 ** l), h = Math.ceil(r.h / 2 ** l);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = r.offs[l] + (j * w + i) * r.ch;
        if (!bytes[k] && (r.ch === 1 || !bytes[k + 1])) continue;
        const reach = !l && r.kind === RASTER.TOWN ? 2 : 1;
        for (const dx of [-reach, 0, reach]) for (const dz of [-reach, 0, reach]) {
          assert.ok(marked(bytes, r.x0 + (i + 0.5 + dx) * cell, r.z0 + (j + 0.5 + dz) * cell));
        }
      }
    }
  }
  assert.ok(!marked(joinMasks(a, encodeMask([])), 123, -513));
});
