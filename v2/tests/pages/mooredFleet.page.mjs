// The moored fleet's runabouts on a live headless page (render/mooredCraft.js, render/runaboutMesh.js), what the node tests cannot reach.
//   Lakeside     at the berth, looking at the wall row: the runabouts within 60 m draw at L0 (at most six); every group a kit and
//                level (no near/far runabout left); no page error, 0 pipelines late
//   Zephyr Cove  the nearest boat 129 m off: no L0, the buoy field at L1 and beyond
//   Tahoe City   the buoys 350 m and more off: L2 and L3 only
//   a phone      ?profile=form:phone at the berth: never L0
//   off          ?moored=0: none drawn
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/mooredFleet.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const KEY = /^((bowrider|covered|wake|cruiser)-L[0-3]|(pontoon|sloop|ball)-(near|far))$/;
const open = async (q) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&hour=13&seed=1&traffic=0&power=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
  const s = await page.evaluate(() => { const st = window.__velia.stats(); return { m: st.moored, pipelines: st.pipelines, errors: window.__velia.errors.slice(0, 3) }; });
  return { page, errors: errors.concat(s.errors), m: s.m, pipelines: s.pipelines };
};
const levels = (m, re) => Object.entries(m?.groups ?? {}).filter(([k]) => re.test(k)).reduce((n, [, c]) => n + c, 0);
try {
  {
    const { page, errors, m, pipelines } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(pipelines.afterFirstFrame === 0, `0 pipelines after the first frame (${pipelines.total} in all)`);
    const keys = Object.keys(m.groups);
    check(keys.length > 0 && keys.every((k) => KEY.test(k)), `every group a kit and level (${keys.join(' ')})`);
    const l0 = levels(m, /-L0$/);
    check(l0 >= 1 && l0 <= 6 && m.l0 === l0, `the wall row's runabouts at L0, at most six (${l0}; stats ${m.l0})`);
    check(m.triangles > 0 && m.calls === keys.length, `one draw a group (${m.calls} draws, ${m.triangles} triangles)`);
    check(m.shadeCalls === keys.filter((k) => !k.startsWith("ball")).length, `one shade draw a boat group, none for the balls (${m.shadeCalls})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=zephyr-cove&campos=12735,2.2,-6125&camlook=12865,0.6,-6100&camfov=40');
    check(levels(m, /-L0$/) === 0 && levels(m, /-L1$/) > 0, `Zephyr Cove: no L0, the near buoys at L1 (${JSON.stringify(m.groups)})`);
    check(m.shaded > 0 && m.shaded < m.shown, `Zephyr Cove's clear shallows: the near boats' shades on the sand, none for the balls or the far ones (${m.shaded} of ${m.shown})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=tahoe-city&campos=-2525,2.2,-24000&camlook=-2700,0.6,-24300&camfov=40');
    check(levels(m, /-L[01]$/) === 0 && levels(m, /-L[23]$/) > 0, `Tahoe City: the buoys beyond 300 m at L2 and L3 (${JSON.stringify(m.groups)})`);
    check(m.shaded === 0, `Tahoe City: no shade past 300 m (${m.shaded})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40&profile=form:phone');
    check(levels(m, /-L0$/) === 0 && levels(m, /-L1$/) > 0, `a phone: never L0, the near runabouts at L1 (${JSON.stringify(m?.groups)})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40&moored=0');
    check(!m.shown && !m.calls, `?moored=0: none drawn (${m.shown} shown, ${m.calls} draws)`);
    await page.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
