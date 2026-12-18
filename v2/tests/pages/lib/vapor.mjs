// Compare adjacent draws with the vapor layer, then one without it.
import { PNG } from 'pngjs';
import { LAYERS } from '../../../../tools/lib/airBudget.mjs';

const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

export async function checkVapor(t, check) {
  const shot = async () => PNG.sync.read(await t.page.screenshot({ type: 'png' }));
  const step = (keep) => t.eval((k) => window.__velia.setLayers(k), keep, 'the layers').then(() => t.sailFor(0.00001)).then(shot);
  const control = await step(null), A = await step(null), B = await step(LAYERS.filter((l) => l !== 'smoke').join(','));
  await t.eval(() => window.__velia.setLayers(null), null, 'all layers');
  const W = A.width, H = A.height;
  let light = 0, dark = 0, black = 0;
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    if (y < 56 || (x < 210 && y < 250) || (x > 1070 && y < 250)) continue;
    const a = lum(A.data, i * 4), b = lum(B.data, i * 4);
    // Exclude foliage and HUD pixels that also shift between two draws with vapor.
    if (Math.abs(lum(control.data, i * 4) - a) > 3) continue;
    if (a - b > 6) light++;
    if (b - a > 6) dark++;
    if (b - a > 12 && a < 0.55 * b) black++;
  }
  check(light > 250 && black < 0.05 * light, `translucent vapor: ${light} lighter pixels, ${dark} darker, ${black} near-black changes`);
}
