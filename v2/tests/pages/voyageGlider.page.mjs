// The voyage bar's procession on the boot screen (src/ui/voyageBar.js): the sloop, Tessie in her wake and the hang glider last in
// line, low over the rule behind Tessie (not over the boat), the whole procession on screen at 0 % and at 100 % on a desktop
// 1280 × 720 and an upright phone 390 × 844 (which shows the landscape page turned), the glider's bob running while the main
// thread is busy (read off the browser's screencast, which takes the composited frames: barMotion.mjs), and still under
// reduced motion.
//   the order: the glider's box ends before Tessie's starts, along the line; its foot sits above the rule and below the sloop's
//     masthead (low, in line, not hanging over the boat); its span about a sloop's (0.8 to 1.6 glyph widths)
//   the ends: at --p 0 and 1 every drawn part of the procession (each path and circle) lies inside the line's span
//   the bob: transform-only; through a 2 s busy loop the glider's ink moves by at least 0.5 px; the control (its bob paused, a
//     ticker dot keeping the screencast's frames coming) reads under 0.1 px, so the reading can fail
//   reduced motion: no animation on the glider, the sloop's picture or Tessie
// Run by `npm run test:pages:v2 -- voyageGlider`, or node v2/tests/pages/voyageGlider.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { PERSON, RETURNING, startScreencast } from './barMotion.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function open(opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(RETURNING);
  await page.goto(`${BASE}/?hour=13&seed=1&attract=0`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__veliaLoading?.bar?.log?.length > 0 && document.getElementById('lk-load')?.dataset.state === 'company', null, { timeout: 60000, polling: 20 });
  return { ctx, page, errors };
}

// the bar held at v (the creep stopped, every glyph animation at its start): the boxes along the line (layout px; a turned phone's
// layout runs along the line as a desktop's does) of the line, each glyph group and every drawn part
const hold = (page, v) => page.evaluate((v) => {
  window.__veliaLoading?.bar?.stop?.();
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = 0; }
  const S = document.querySelector('#lk-load .lk-sailed'), B = document.querySelector('#lk-load .lk-psloop');
  for (const e of [S, B]) { for (const a of e.getAnimations()) a.cancel(); e.style.animation = 'none'; }
  S.style.transform = `scaleX(${v})`; B.style.transform = `translateX(${v * 100}%)`;
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const svg = B.querySelector('svg');
  const parts = [...svg.querySelectorAll('path,circle')].map(box).filter((q) => q.r > q.l);
  const g = (sel) => { const el = svg.querySelector(sel); return el && box(el); };
  return { line: box(document.querySelector('#lk-load .lk-line')), glider: g('.lk-gl'), tessie: g('.lk-tw'), sloop: box(svg),
    l: Math.min(...parts.map((q) => q.l)), r: Math.max(...parts.map((q) => q.r)) };
}, v);

async function procession(label, opts) {
  const { ctx, page, errors } = await open(opts);
  for (const v of [0, 1]) {
    const m = await hold(page, v);
    check(m.l >= m.line.l && m.r <= m.line.r, `${label} at ${v * 100} %: the whole procession on the line (${m.l.toFixed(1)} to ${m.r.toFixed(1)} px, the line ${m.line.l.toFixed(0)} to ${m.line.r.toFixed(0)})`);
    if (v) continue;
    check(!!m.glider, `${label}: the glider is in the procession`);
    if (!m.glider) continue;
    const gw = m.sloop.r - m.sloop.l, span = (m.glider.r - m.glider.l) / gw;
    check(m.glider.r <= m.tessie.l, `${label}: the glider last in line, behind Tessie (its nose at ${m.glider.r.toFixed(1)} px, her tail at ${m.tessie.l.toFixed(1)})`);
    check(m.glider.b < m.line.t && m.glider.b > m.sloop.t, `${label}: low over the rule, in line (its foot ${(m.line.t - m.glider.b).toFixed(1)} px over the rule, under the masthead's height)`);
    check(span >= 0.8 && span <= 1.6, `${label}: the size of a sloop (${span.toFixed(2)} glyph widths across)`);
  }
  check(!errors.length, `${label}: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
  await ctx.close();
}

// the glider's ink on one frame: the mean row of its cream pixels inside its box (screen px)
function inkRow(png, r) {
  const img = PNG.sync.read(Buffer.from(png, 'base64'));
  let s = 0, n = 0;
  for (let y = Math.max(0, Math.round(r.t)); y < Math.min(img.height, r.b); y++) for (let x = Math.max(0, Math.round(r.l)); x < Math.min(img.width, r.r); x++) {
    const i = (y * img.width + x) * 4; if (img.data[i] > 180 && img.data[i + 1] > 170) { s += y; n++; }
  }
  return n ? s / n : NaN;
}

async function bob() {
  const { ctx, page, errors } = await open(DESKTOP);
  if (!(await page.$('#lk-load .lk-gl'))) { check(false, 'bob: no glider to read'); await ctx.close(); return; }
  // only the glider shows (the still, the mark, the words, the line and the other glyphs hidden), the boat's travel and its own bob held
  const r = await page.evaluate(() => {
    const s = document.createElement('style');
    s.textContent = '#lk-load .lk-bg,#lk-load .lk-company,#lk-load .lk-film,#lk-load .lk-psay,#lk-sea,#lk-load .lk-line{visibility:hidden!important}#lk-load .lk-gl{visibility:visible!important}#lk-load .lk-psloop svg{animation:none!important}';
    document.head.append(s);
    window.__veliaLoading?.bar?.stop?.();
    const B = document.querySelector('#lk-load .lk-psloop'); for (const a of B.getAnimations()) a.cancel(); B.style.animation = 'none'; B.style.transform = 'translateX(40%)';
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:2px;top:2px;width:4px;height:4px;background:#888;z-index:2147483647';
    document.body.append(d); d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(8px)' }], { duration: 300, iterations: Infinity, direction: 'alternate' });
    const q = document.querySelector('#lk-load .lk-gl').getBoundingClientRect(); return { l: q.left - 6, r: q.right + 6, t: q.top - 16, b: q.bottom + 16 };
  });
  const keys = await page.evaluate(() => document.querySelector('#lk-load .lk-gl').getAnimations().filter((a) => a.playState === 'running').map((a) => Object.keys(a.effect.getKeyframes()[0]).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k))));
  check(keys.length === 1 && keys[0].length === 1 && keys[0][0] === 'transform', `the glider bobs by one transform-only animation (${JSON.stringify(keys)})`);
  const cdp = await ctx.newCDPSession(page);
  const run = async () => {
    const cast = await startScreencast(cdp, { width: DESKTOP.viewport.width, height: DESKTOP.viewport.height });
    await page.waitForTimeout(300);
    const span = await page.evaluate(async () => {
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const a = performance.now(); let x = 0; while (performance.now() - a < 2000) x += Math.sqrt(x + 1);
      return [a + performance.timeOrigin, performance.now() + performance.timeOrigin];
    });
    await cast.stop();
    const rows = cast.frames.filter((f) => f.wall * 1000 >= span[0] && f.wall * 1000 <= span[1]).map((f) => inkRow(f.data, r)).filter(Number.isFinite);
    return { n: rows.length, move: rows.length ? Math.max(...rows) - Math.min(...rows) : NaN };
  };
  const live = await run();
  check(live.n >= 10 && live.move >= 0.5, `the glider bobs while the main thread is busy (${live.n} frames in the 2 s block, its ink moved ${live.move.toFixed(2)} px)`);
  await page.evaluate(() => { for (const a of document.querySelector('#lk-load .lk-gl').getAnimations()) a.pause(); });
  const still = await run();
  check(still.n >= 10 && still.move < 0.1, `the control (the bob paused) reads as still (${still.n} frames, ${still.move.toFixed(2)} px), so the reading can fail`);
  check(!errors.length, `bob: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
  await ctx.close();
}

async function reduced() {
  const { ctx, page, errors } = await open({ ...DESKTOP, reducedMotion: 'reduce' });
  const n = await page.evaluate(() => ['.lk-gl', '.lk-tw', '.lk-psloop svg'].map((s) => document.querySelector(`#lk-load ${s}`)?.getAnimations().length ?? -1));
  check(n.every((k) => k === 0), `reduced motion: the glider, Tessie and the sloop's picture hold still (animations ${JSON.stringify(n)}; -1: not found)`);
  check(!errors.length, `reduced motion: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  await procession('desktop 1280x720', DESKTOP);
  await procession('phone 390x844', PHONE);
  await bob();
  await reduced();
} finally { await browser.close(); }
console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
