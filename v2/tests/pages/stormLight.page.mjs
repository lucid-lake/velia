// A distant strike seen from a dry boat. Compare patches off the channel,
// at the same elevation, so a brighter bolt alone cannot pass this test.
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { launchChrome } from '../../../tools/lib/serve.mjs';

const base = process.env.LAKESHORE_BASE;
assert.ok(base, 'run with npm run test:pages:v2 -- stormLight');
const browser = await launchChrome();
const query = 'hour=17&cam=L&wind=2&weather=storm&cloudcov=0.6&stormref=3336,-8090&seed=1&hud=0&birds=0&headless=1';
async function sample(lit) {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  try {
    await p.goto(base + '/?' + query + '&stormt=150.27');
    await p.waitForFunction(() => !!window.__velia?.renderOnce, null, { timeout: 120000 });
    const { rain, flash, pose } = await p.evaluate(async enabled => {
      const v = window.__velia;
      // Suppress only the illumination uniforms in the control. The visible
      // channel, clock, moving water and camera follow the same replay.
      const fill = v.storm.fillFrame.bind(v.storm);
      if (!enabled) v.storm.fillFrame = (u, eye, haze, _, ceiling) => fill(u, eye, haze, false, ceiling);
      for (let i = 0; i < 25; i++) await v.renderOnce();
      const { eye, look, simT, exposure } = v._stats();
      const { rain, flash, time } = v.storm.weather;
      return { rain, flash, pose: { eye, look, simT, exposure, time } };
    }, lit);
    assert.equal(rain, 0);
    const image = PNG.sync.read(await p.screenshot());
    assert.deepEqual(errors, []);
    return { flash, image, pose };
  } finally { await p.close(); }
}
function mean({ data, width }, x) {
  let sum = 0;
  for (let y = 110; y < 186; y++) for (let i = x; i < x + 58; i++) {
    const j = (y * width + i) * 4;
    sum += 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
  }
  return sum / (76 * 58);
}
try {
  const a = await sample(false), b = await sample(true);
  assert.deepEqual(a.pose, b.pose);
  assert.ok(a.flash === b.flash && b.flash > 0);
  const delta = x => mean(b.image, x) - mean(a.image, x);
  const near = delta(232), far = delta(680);
  assert.ok(near >= 5 && near > 1.5 * far, JSON.stringify({ near, far }));
  console.log('PASS dry eye, directional storm light', { near, far });
} finally { await browser.close(); }
