// The left edge on a live v2 page: empty. The nav column went on 2026-11-25 and the Pro instruments panel that replaced it went on
// 2026-11-28: PRO's numbers live on the two dials (src/ui/captainView.js coachPro, src/ui/chartplotter.js):
//   - no .lk-nav, no navColumn on Sail's UI, no Pro panel, with the cockpit's PRO on; the passage service stays (the beacon reads it)
//   - Setup › Screen has no Pro instruments row (the PRO switch is the one place)
//   - PRO on: both dials wear their bezels (src/ui/proBezel.js), at 1280 x 720 and 1920 x 1080; PRO off: none
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/navColumn.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const Q = 'mode=sail&hour=15&seed=1&noload=1&hud=full&arrival=0&pro=1&once=0&fv=1&hm=0&chatter=0&start=1200,-1050&heading=232&winddir=180&windspeed=7';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// The station can appear before the chart and coach have mounted.
const ready = (page) => page.waitForFunction(() => {
  const ui = window.__velia?.m4?.ui;
  return !!(window.__velia?.ready && ui?.station?.shown && ui.cockpitUp
    && ui.captain?.bezel?.state && ui.chart?.bezel?.bezel?.state);
}, null, { timeout: 240000 });
const proBits = (page) => page.evaluate(() => { const b = window.__velia.m4.ui.captain.bezel.state, c = window.__velia.m4.ui.chart.bezel.bezel.state;
  return { coach: b.on, foot: b.foot.map((f) => f.k).join(), chart: c.on, ww: document.querySelector('.lk-cv .cg .ww')?.textContent ?? '' }; });
try {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch {} }, SEEN);
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
    await ready(page); await page.waitForTimeout(2500);
    const L = `${viewport.width}x${viewport.height}`;
    const g = await page.evaluate(() => ({ nav: !!document.querySelector('.lk-nav'), panel: !!document.querySelector('.lk-proi'), ui: 'navColumn' in window.__velia.m4.ui || 'proHud' in window.__velia.m4.ui,
      passage: !!window.__velia.m4.ui.services.get('passage'), pro: window.__velia.m4.ui.pro, row: !!document.querySelector('#tp-set-screen [data-set="prohud"]') }));
    check(!g.nav && !g.panel && !g.ui && !g.row && g.passage && g.pro, `${L}: PRO on, the left edge empty (no column, no panel, no Setup row), the passage service stays (${JSON.stringify(g)})`);
    const on = await proBits(page);
    check(on.coach && on.chart && /^VMG/.test(on.foot) && !on.ww, `${L}: PRO on, both dials' bezels (${JSON.stringify(on)})`);
    await page.evaluate(() => window.__velia.m4.ui.setPro(false)); await page.waitForTimeout(800);
    const off = await proBits(page);
    check(!off.coach && !off.chart && off.ww === 'windward', `${L}: PRO off, the plain dials (${JSON.stringify(off)})`);
    check(errors.length === 0, `${L}: no page errors (${errors.slice(0, 2).join(' | ') || 'none'})`);
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
