// The glider's wingtip smoke against the low sun (render/wingSmoke.js, render/sunRays.js): the hang glider at golden hour flies toward the sun,
// the chase camera looking into it, and the trail reads dark against what is behind it, not a hair under the haze:
//   backlit    over the trail's pixels (the frame with the smoke against the same frame with its draw dropped, the ?layers measurement
//              switch), the darkest quarter keeps at most 0.6 of the background's luminance (the sun's rays were once lit over it: 0.8)
// Run by `npm run test:pages:v2 -- gliderSmokeBacklit` (LAKESHORE_BASE set), or node v2/tests/pages/gliderSmokeBacklit.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness, SEEN } from './lib/harness.mjs';
import { LAYERS } from '../../../tools/lib/airBudget.mjs';
import { createSun } from '../../sim/sun.js';

const h = await harness();
const { check } = h;
const HOUR = 19.9;
const Q = `seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=${HOUR}&mute=1&stage=off&cinema=0&birth=zephyr-cove&weather=fair`;
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang', gliderSmoke: true, launchRun: true },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => {
    const s = window.__velia.played.get?.('glider')?.stats?.();
    if (s?.state === 'stand') document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
    return !!s?.craft && s.state === 'aloft';
  }, null, { what: 'flying', within: 40, timeout: 240000, step: 0.2, alsoWall: true });
  await t.sailFor(8);
  // turn toward the sun, then fly straight 18 s to lay a straight trail into it
  const sd = createSun().sunAt(HOUR), az = (Math.atan2(sd.x, -sd.z) * 180) / Math.PI, wrap = (a) => ((a + 540) % 360) - 180;
  for (let i = 0; i < 600; i++) {
    const c = await t.eval(() => window.__velia.played.get('glider').stats().craft, null, 'the craft');
    const err = wrap(az - c.heading), want = Math.max(-25, Math.min(25, err * 0.8));
    await t.eval((k) => window.__velia.played.get('glider').hold(k), c.bank < want - 4 ? ['KeyD'] : c.bank > want + 4 ? ['KeyA'] : [], 'the keys');
    if (Math.abs(err) < 6 && Math.abs(c.bank) < 5 && i > 5) break;
    await t.sailFor(0.1);
  }
  await t.eval(() => window.__velia.played.get('glider').hold([]), null, 'let go');
  await t.sailFor(18);
  await t.page.addStyleTag({ content: '#lk-help,#lk-stats,.lk-help-tab{visibility:hidden!important}' });
  await t.eval(() => window.__velia.played.get('glider').setView('chase'), null, 'the chase view'); await t.sailFor(1.2);
  const shot = async () => PNG.sync.read(await t.page.screenshot({ type: 'png' }));
  const step = (keep) => t.eval((k) => window.__velia.setLayers(k), keep, 'the layers').then(() => t.sailFor(0.001)).then(shot);
  const A = await step(null), B = await step(LAYERS.filter((l) => l !== 'smoke').join(','));
  await t.eval(() => window.__velia.setLayers(null), null, 'all layers');
  const W = A.width, H = A.height, ratios = [];
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    if (y < 56 || (x < 210 && y < 250) || (x > 1070 && y < 250)) continue;   // the top bar and the two dials
    const a = lum(A.data, i * 4), b = lum(B.data, i * 4);
    if (b - a > 6) ratios.push(a / Math.max(b, 1e-3));
  }
  ratios.sort((p, q) => p - q);
  const top = ratios.slice(0, Math.max(1, Math.round(ratios.length * 0.25))), mean = top.reduce((p, q) => p + q, 0) / top.length;
  check(ratios.length >= 300 && mean <= 0.6, `backlit: ${ratios.length} trail pixels, the darkest quarter at ${mean.toFixed(2)} of the background`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  h.check(false, `the backlit smoke's page: ${e.stack ?? e}`);
}
await h.done();
