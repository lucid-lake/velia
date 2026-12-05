// A storm builds where she is (fix, 2026-12-01): Storm picked from the Weather menu in Emerald Bay keeps the boat off Fannette;
// the storm's cell, the dark sky and the rain come over her there, and the live map still draws her. Before the fix the pick moved
// her 22 km to the open lake, north of the chart's paper, and the map drew no boat.
//   headless  the bay pick: she stays; the cell starts over her; the rain on; the sky over her darker than the clear frame
//   live      the bay pick, then the map: her glyph inside the map; a boat placed north of the paper is drawn at its edge
// Run by `npm run test:pages:v2 -- stormHere` (LAKESHORE_BASE set), or node v2/tests/pages/stormHere.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { enterFromCard, openMap, closeMap } from './liveMap.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 640, H = 360;
const SKY = [0.05, 0.02, 0.95, 0.25];
const lumOf = (png, [x0, y0, x1, y1]) => { let s = 0, n = 0; for (let y = Math.floor(y0 * H); y < y1 * H; y++) for (let x = Math.floor(x0 * W); x < x1 * W; x++) { const i = (y * W + x) * 4; s += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]; n++; } return s / n; };
const STEPS = 3000;   // 25 s of scene time after the pick: the arc past its gust front, the rain in
const BAY = { x: 1200, z: -1050 };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?hour=15&wind=3&start=${BAY.x},${BAY.z}&heading=290&seed=1&hud=0&birds=0&kayaks=0&weather=fair&headless=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
    const r0 = await page.evaluate(async () => { const V = window.__velia; for (let i = 0; i < 10; i++) await V.renderOnce(); return { x: V.boat.state.x, z: V.boat.state.z }; });
    const clear = PNG.sync.read(await page.screenshot({ type: 'png' }));
    const r = await page.evaluate(async (n) => {
      const V = window.__velia;
      V.weatherMenu.pick('storm');
      await V.renderOnce();
      const x1 = V.boat.state.x, z1 = V.boat.state.z;
      for (let i = 0; i < n; i++) await V.renderOnce();
      const s = V.boat.state, st = V.storm.state, w = V.storm.weather;
      return { x1, z1, x: s.x, z: s.z, ref: st?.ref ? [...st.ref] : null, on: w.on, rain: w.rain };
    }, STEPS);
    const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
    await page.close();
    const jump = Math.hypot(r.x1 - r0.x, r.z1 - r0.z), d = r.ref ? Math.hypot(r.ref[0] - r.x, r.ref[1] - r.z) : Infinity;
    const skyClear = lumOf(clear, SKY), sky = lumOf(png, SKY);
    console.log(`bay pick: ${JSON.stringify({ r0, ...r, skyClear: +skyClear.toFixed(1), sky: +sky.toFixed(1), errors: errors.length })}`);
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(jump < 20, `the Storm pick in the bay did not move her (${jump.toFixed(1)} m in the pick's frame)`);
    check(Math.hypot(r.x - BAY.x, r.z - BAY.z) < 500, `she is still in Emerald Bay 25 s on (${r.x.toFixed(0)}, ${r.z.toFixed(0)})`);
    check(d < 500, `the storm's cell over her (${d.toFixed(0)} m off)`);
    check(r.on === 1 && r.rain > 0.3, `the storm runs over her in the bay, the rain on (rain ${r.rain.toFixed(2)})`);
    check(sky < 0.8 * skyClear, `the sky over her darkened (luma ${skyClear.toFixed(1)} → ${sky.toFixed(1)})`);
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&chartground=webp&wind=3&weather=fair`, { waitUntil: 'load' });
    await enterFromCard(page, 'sail', { place: { x: BAY.x, z: BAY.z, headingDeg: 290 } });
    const at0 = await page.evaluate(() => ({ x: window.__velia.boat.state.x, z: window.__velia.boat.state.z }));
    await page.evaluate(() => window.__velia.weatherMenu.pick('storm'));
    await page.waitForTimeout(1500);
    const glyph = () => page.evaluate(() => {
      const c = window.__velia.m4.ui.services.get('liveChart'), s = window.__velia.boat.state, m = c.boatMark ? c.boatMark(s) : s;
      const q = c.toClient(m.x, m.z), r = c.el.getBoundingClientRect();
      return { x: s.x, z: s.z, far: !!m.far, inside: q.x >= r.left && q.x <= r.right && q.y >= r.top && q.y <= r.bottom, q: [Math.round(q.x), Math.round(q.y)] };
    });
    await openMap(page);
    const g1 = await glyph();
    console.log(`map after the bay pick: ${JSON.stringify(g1)}`);
    check(Math.hypot(g1.x - at0.x, g1.z - at0.z) < 200, `live: the Storm pick kept her in the bay (${at0.x.toFixed(0)}, ${at0.z.toFixed(0)} → ${g1.x.toFixed(0)}, ${g1.z.toFixed(0)})`);
    check(g1.inside && !g1.far, 'live: the map draws her where she is');
    await closeMap(page);
    // 0.8 km north of the paper's edge (ui/chart/ground.js EXTENT: z from -35,200 since feat(map) fd038fcd made the chart the
    // whole lake; -25,000 is now off Tahoe City, on the paper, and drew her in the middle)
    await page.evaluate(() => window.__velia.boat.sim.place({ x: 3000, z: -36000, headingDeg: 0, speed: 2 }));
    await page.waitForTimeout(800);
    await openMap(page);
    const g2 = await glyph();
    console.log(`map with her north of the paper: ${JSON.stringify(g2)}`);
    check(g2.far && g2.inside, 'live: a boat north of the paper is drawn at its edge, inside the map');
    check(!errors.length, `live: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
