// The Boat camera on the live v2 page (sim/camTilt.js boatCamMode, ui/boatCamRow.js, main.js B.setBoatCam):
//   - the default Boat view is the close chase: the eye within 16 m of her, about 2.7 m up
//   - Setup › Screen › chase camera: close lit by default; far switches the view at once (the eye about 36 m off) and survives a reload
//   - ?boatcam=far gives the far view on a fresh profile, ?boatcam=close the close one over a stored far; the row lights the URL's
//   - the marina start (tied up in the slip, the full HUD): the marina view (sim/camTilt.js BOAT_MARINA: within 16 m, on her side of the walls), the crew drawn; her
//     transom's lowest pixel sits above the console's top edge, with margin
// Run by `npm run test:pages:v2 -- boatCam`, or node v2/tests/pages/boatCam.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'new' };
const Q = 'mode=sail&hour=13&seed=1&noload=1&quality=1&kayaks=0&chatter=0&attract=0&fv=1&hm=0&mute=1&hud=full&arrival=0&wind=2&heading=232&start=1200,-1050';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const ready = async (page) => { await page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.station, null, { timeout: 240000 }); await page.waitForTimeout(2500); };
const eye = (page) => page.evaluate(() => { const st = window.__velia.stats(), s = window.__velia.m4.ui.services.get('player').phys.state; return { d: Math.hypot(st.eye[0] - s.x, st.eye[2] - s.z), y: st.eye[1] }; });
const row = (page) => page.evaluate(() => { const r = document.querySelector('#tp-set-screen [data-set="boatcam"]'); if (!r) return null; return { k: r.querySelector('.k')?.textContent, lit: r.querySelector('[aria-checked="true"]')?.dataset.bc ?? null, n: r.querySelectorAll('[data-bc]').length }; });
const fmt = (e) => `${e.d.toFixed(1)} m off, eye ${e.y.toFixed(1)} m`;

try {
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch {} }, SEEN);
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' }); await ready(page);
    const e0 = await eye(page), r0 = await row(page);
    check(e0.d < 16 && e0.y < 5, `the default Boat view is the close chase (${fmt(e0)})`);
    check(!!r0 && r0.k === 'chase camera' && r0.n === 2 && r0.lit === 'close', `Setup › Screen › chase camera: close · far, close lit (${JSON.stringify(r0)})`);
    await page.evaluate(() => document.querySelector('#tp-set-screen [data-bc="far"]').click()); await page.waitForTimeout(2500);
    const e1 = await eye(page), r1 = await row(page);
    check(e1.d > 25 && e1.y > 5 && r1.lit === 'far', `far: the view before, at once (${fmt(e1)}, lit ${r1.lit})`);
    check((await page.evaluate(() => localStorage.getItem('lakeshore.v2.boatcam'))) === '{"cam":"far"}', 'far is stored');
    await page.reload({ waitUntil: 'load' }); await ready(page);
    const e2 = await eye(page), r2 = await row(page);
    check(e2.d > 25 && r2.lit === 'far', `remembered across a reload (${fmt(e2)}, lit ${r2.lit})`);
    await page.goto(`${BASE}/?${Q}&boatcam=close`, { waitUntil: 'load' }); await ready(page);
    const e3 = await eye(page), r3 = await row(page);
    check(e3.d < 16 && r3.lit === 'close', `?boatcam=close over a stored far (${fmt(e3)}, lit ${r3.lit})`);
    await page.evaluate(() => document.querySelector('#tp-set-screen [data-bc="close"]').click()); await page.waitForTimeout(300);
    check(!errors.length, `no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch {} }, SEEN);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?${Q}&boatcam=far`, { waitUntil: 'load' }); await ready(page);
    const e = await eye(page), r = await row(page);
    check(e.d > 25 && r.lit === 'far', `?boatcam=far on a fresh profile (${fmt(e)}, lit ${r.lit})`);
    check((await page.evaluate(() => localStorage.getItem('lakeshore.v2.boatcam'))) === null, 'the URL stores nothing');
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch {} }, SEEN);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?mode=sail&hour=13&seed=1&noload=1&quality=1&kayaks=0&chatter=0&attract=0&fv=1&hm=0&mute=1&hud=full&arrival=0&once=0&birth=harbour`, { waitUntil: 'load' });   // the marina picked (was the default start): the marina's slip
    await ready(page); await page.waitForTimeout(2500);
    const m = await page.evaluate(() => { const V = window.__velia, st = V.stats(); return { berthed: !!V.sea?.berthed, k: V.boat.sim.marinaK, tr: V.transomLowPx(), cap: V.m4.cockpit.rig.project('capMid').y, cam: V.boat.sim.boatCam, fair: !!V.boat.sim.marinaView?.ok, hid: st.crew?.hidden ?? null }; });
    const me = await eye(page);
    check(m.berthed && m.k === 1 && m.cam === 'close' && me.d > 11 && me.d < 16 && m.fair, `the marina start: tied up, the marina view over the close setting (${JSON.stringify({ berthed: m.berthed, k: m.k, cam: m.cam })}, ${fmt(me)})`);
    check(m.hid !== 'on board', `the crew not cut as on board at the slip (${m.hid ?? 'no crew on this page'})`);
    check(m.tr != null && m.tr < m.cap - 20, `her transom's lowest pixel (${m.tr?.toFixed(0)} px) sits above the console's top edge (${m.cap.toFixed(0)} px) by 20 px or more`);
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
