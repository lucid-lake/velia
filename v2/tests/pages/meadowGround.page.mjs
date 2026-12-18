// The meadows' ground layer on the real page (render/meadow.js, src/core/features.js meadowGround): the Upper Truckee marsh from 150 m
// (v2/living/airScene.js meadow) with the layer and without it (?meadow=0), on the test clock: the meadow turns from the bare ground's
// brown to the grass's olive and straw. (Two loads reach the path at different moments, so the lake beyond is not compared.)
// Run by `node tools/test_pages.mjs --app v2 meadowGround`, or node v2/tests/pages/meadowGround.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness } from './lib/harness.mjs';
import { airQuery } from '../../living/airScene.js';

const h = await harness();
const { check } = h;
// the screen's meadow (below the shore, beside the glider), at 1280 × 720
const MEADOW_BOX = [[100, 300, 500, 700], [780, 520, 1180, 700]];
const shot = async (m) => {
  const t = await h.boot({ viewport: [1280, 720], query: `${airQuery('meadow')}&attract=0&mute=1&meadow=${m}`,
    ready: () => {
      const L = document.getElementById('lk-load');
      if (L?.dataset.state === 'home') L.querySelector('.lk-links .lk-go')?.click();
      return !!window.__velia.air?.()?.flying;
    } });
  // The streamed aerial photograph covers the procedural grass once
  // loaded. Isolate the meadow fallback on both sides of this comparison.
  await t.eval(() => { window.__velia.ground.dropDrape(); }, null, 'isolate the meadow layer');
  await t.sailFor(3);
  const png = PNG.sync.read(await t.page.screenshot({ type: 'png' }));
  check(t.errors.length === 0, `meadow=${m}: no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();
  return png;
};
// over the boxes: the mean |difference| of the two shots, and the mean green-over-red of one
const boxes = (png, B, f) => {
  let s = 0, n = 0;
  for (const [x0, y0, x1, y1] of B) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += f((y * png.width + x) * 4); n++; }
  return s / n;
};
try {
  const on = await shot(1), off = await shot(0);
  const d = (B) => boxes(on, B, (i) => Math.abs(on.data[i] - off.data[i]) + Math.abs(on.data[i + 1] - off.data[i + 1]) + Math.abs(on.data[i + 2] - off.data[i + 2]));
  const gr = (png) => boxes(png, MEADOW_BOX, (i) => png.data[i + 1] - png.data[i]);
  const dm = d(MEADOW_BOX), gOn = gr(on), gOff = gr(off);
  check(dm > 10, `the meadow changes with the layer: ${dm.toFixed(2)} a pixel`);
  check(gOn > gOff + 5, `the meadow greener with it (green over red ${gOn.toFixed(1)} against ${gOff.toFixed(1)})`);
} catch (e) { check(false, `${e?.stack ?? e}`); }
await h.done();
