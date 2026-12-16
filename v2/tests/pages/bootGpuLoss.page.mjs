// The GPU device lost mid-play on a phone (engine/deviceLoss.js, engine/plugins.js guardFrames, engine/bootFail.js): the field's
// iPhone Safari load_fail "frame error: GPUDevice.createCommandEncoder: Unable to make command encoder." 7 s into the load.
//   an iPhone (844 × 390, Safari's UA, touch), the live page, booted: createCommandEncoder starts throwing WebKit's error (its
//   GPU process gone, device.lost still pending). The page reloads once by itself and boots again, one quality level lower
//   (source 'lost'), with no failed card; a second loss in the same tab ends on the failed card with its Reload button, no
//   further reload.
// Run by `npm run test:pages:v2 -- bootGpuLoss`, or node v2/tests/pages/bootGpuLoss.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const level = () => window.__velia.quality?.state ?? null;
// WebKit's throw once its GPU process is gone: every new encoder, from the switch on (installed before the page makes its device)
const SWITCH = () => {
  const P = GPUDevice.prototype, f = P.createCommandEncoder;
  P.createCommandEncoder = function (d) { if (window.__gone) throw new DOMException('GPUDevice.createCommandEncoder: Unable to make command encoder.', 'OperationError'); return f.call(this, d); };
};
const lose = () => { window.__gone = true; window.__beforeLoss = true; };
const card = () => { const el = document.getElementById('nogpu'); return { shown: !!el && !el.hidden, kind: el?.dataset.kind ?? null, reload: !!el && !el.querySelector('[data-reload]')?.hidden }; };

try {
  const t = await h.boot({ viewport: [844, 390], query: 'seed=1&hour=13&mute=1&attract=0', person: true, init: [[SWITCH]],
    context: { userAgent: UA, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, ready: () => !!window.__velia.quality?.state });
  const before = await t.eval(level, null, 'the level before');
  let navs = 0;
  t.page.on('framenavigated', (f) => { if (f === t.page.mainFrame()) navs++; });
  await t.eval(lose, null, 'the device gone');
  await t.page.evaluate(() => window.__velia.advance(0.5)).catch(() => {});   // the frames that meet the throw (the page may be leaving)
  // the new page: the old one's mark gone (polled; an evaluate that meets the navigation counts as not yet)
  for (const until = Date.now() + 60000; Date.now() < until; await new Promise((r) => setTimeout(r, 250))) {
    if (await t.page.evaluate(() => !window.__beforeLoss && typeof window.__velia?.advance === 'function').catch(() => false)) break;
    await t.page.evaluate(() => window.__velia?.advance?.(0.2)).catch(() => {});   // the test clock's frames, until the loop meets the throw
  }
  await t.booted('after the loss', () => !!window.__velia.quality?.state);
  const after = { q: await t.eval(level, null, 'the level after'), stale: await t.eval(() => !!window.__beforeLoss, null, 'the old page\'s mark'), card: await t.eval(card, null, 'the card after') };
  check(navs >= 1 && !after.stale, `the page reloaded by itself after the loss (${navs} navigation)`);
  check(after.q.level === before.level + 1 && after.q.source === 'lost', `it booted one level lower: L${before.level} → L${after.q.level} (${after.q.source}: ${after.q.why})`);
  check(!after.card.shown, 'no failed card after the reload');
  // the second loss in this tab: the failed card, no reload
  navs = 0;
  await t.eval(lose, null, 'the device gone again');
  await t.page.evaluate(() => window.__velia.advance(0.5)).catch(() => {});
  await t.pause(1500);
  const end = { card: await t.eval(card, null, 'the card after the second loss'), same: await t.eval(() => !!window.__beforeLoss, null, 'the same page') };
  check(navs === 0 && end.same, `the second loss reloads nothing (${navs} navigations)`);
  check(end.card.shown && end.card.kind === 'failed' && end.card.reload, `the failed card with its Reload button (${JSON.stringify(end.card)})`);
  check(t.errors.length === 0, `no page errors (${t.errors[0] ?? 'none'})`);
  await t.close();
} catch (e) {
  check(false, `run: ${String(e?.message ?? e).split('\n')[0]}`);
}
h.done();
