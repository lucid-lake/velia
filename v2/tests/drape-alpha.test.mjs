// The air drape's tiles hold straight colour with their alpha in its own plane (tools/ground/build_drape.py save_tile; the manifest
// says so), and the page premultiplies as it decodes (terrain/premultiply.js, after the worker's 2D canvas, which keeps colour
// premultiplied in 8 bits): along a tier's soft outline, where alpha falls under a tenth, the colour the shader recovers
// (render/terrain.js drapeTier: rgb / a) stays the photo's. Tiles stored premultiplied went through the canvas premultiplied a second
// time and came back as a few coarse steps: divided by a small alpha, white, lime and orange texels in a line at the tier's edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premultiply } from '../terrain/premultiply.js';
import { DRAPE } from '../terrain/photo.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const man = JSON.parse(readFileSync(resolve(ROOT, 'v2', DRAPE.manifest), 'utf8'));
// a 2D canvas's round trip of one RGBA texel as the file holds it: stored premultiplied in 8 bits, read back divided
const canvas = (c, a) => { const p = Math.round(c * a / 255); return a === 0 ? 0 : Math.min(255, Math.round(p * 255 / a)); };
// the colour the shader reads back from a texel on the GPU (premultiplied rgb, alpha), in levels
const shaderColour = (pm, a) => Math.min(255, pm / a * 255);

test('the manifest: the tiles hold straight colour', () => {
  assert.equal(man.alpha, 'straight');
});

test('premultiply: each colour times its alpha, rounded once; a whole texel untouched', () => {
  const d = new Uint8ClampedArray([200, 100, 50, 255, 200, 100, 50, 128, 255, 255, 255, 0, 10, 20, 30, 3]);
  assert.deepEqual([...premultiply(d)], [200, 100, 50, 255, 100, 50, 25, 128, 0, 0, 0, 0, 0, 0, 0, 3]);
});

test('along a tier\'s outline (alpha 1 to 25 of 255) the shader recovers the photo\'s colour within its alpha\'s own step', () => {
  let worst = 0, worstOld = 0;
  for (let a = 1; a <= 25; a++) {
    for (const c of [18, 40, 63, 90, 140, 200]) {   // the forest's shade to a sunlit road
      // as built now: straight in the file, through the canvas, premultiplied by the page
      const d = new Uint8ClampedArray([canvas(c, a), canvas(c, a), canvas(c, a), a]); premultiply(d);
      const err = Math.abs(shaderColour(d[0], a) - c), step = 255 / a / 2;   // (8 bits of premultiplied colour: half a level over a)
      assert.ok(err <= step + 1e-9, `alpha ${a}, colour ${c}: read ${shaderColour(d[0], a).toFixed(1)}`);
      worst = Math.max(worst, err * a / 255);   // its share of the pixel (the shader weights it by a)
      // stored premultiplied: through the canvas premultiplied again
      worstOld = Math.max(worstOld, Math.abs(shaderColour(canvas(Math.round(c * a / 255), a), a) - c) * a / 255);
    }
  }
  assert.ok(worst <= 0.5 + 1e-9, `the pixel's error: ${worst.toFixed(2)} levels`);
  assert.ok(worstOld > 4 * worst, `the old encoding's: ${worstOld.toFixed(2)} levels`);
});
