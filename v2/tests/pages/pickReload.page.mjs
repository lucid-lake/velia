// A first card's pick on another detail level (v2/main.js: the pick handler, PICK_KEY): the page reloads onto the pick's level once,
// and the new load carries on as if the pick had worked in place, with no second pick:
//   saved Off Fannette (the bay), one click on Lakeside Marina   one reload onto South Lake's level; the pin selected with its card
//                                                                 open, as a pick in place leaves it; she lies in the slip; the card's
//                                                                 hour (Midday), weather (Clear) and wind (level 2) kept; Set sail then
//                                                                 starts her tied up in the slip, with no further reload
//   saved Lakeside Marina, one click on Vikingsholm               one reload onto the bay's level, the pin selected, she is there; Set
//                                                                 sail starts there
//   saved Lakeside Marina, a double click on Vikingsholm          the pin's Sail from here rides across the one reload: she sails from
//                                                                 Vikingsholm with no further press
// Run by `npm run test:pages:v2 -- pickReload` (LAKESHORE_BASE set), or node v2/tests/pages/pickReload.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const DESK = { viewport: { width: 1280, height: 720 } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// a returning player whose last pick was `birth` (set once: the reload keeps what the page saved)
const SAVED = (birth) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, birthplace: birth })); } catch {} };
const ROW = { vikingsholm: [-220, 220], harbour: [12897.15, -552.81] };
const near = (b, [x, z], m = 90) => Math.hypot(b.x - x, b.z - z) < m;

async function open(birth) {
  const ctx = await browser.newContext(DESK);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const loads = []; page.on('framenavigated', (f) => { if (f === page.mainFrame()) loads.push(f.url()); });
  await page.addInitScript(PERSON); await page.addInitScript(SAVED, birth);
  await page.goto(`${BASE}/?seed=1&attract=0&music=0`, { waitUntil: 'load' });
  await home(page);
  return { ctx, page, errors, loads };
}
const home = (page) => page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.birthplaces && window.__velia?.terrainLevel && window.__velia.m4?.ui?.services?.get?.('liveChart') && document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000, polling: 200 }).then(() => page.waitForTimeout(1200));
const pinAt = (page, id) => page.evaluate((id) => { const r = window.__velia.birthplaces.list().find((q) => q.id === id); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); }, id);
const state = (page) => page.evaluate(() => {
  const v = window.__velia, s = v.boat.state, c = v.m4.ui.services.get('liveChart'), k = v.m4.ui.services.get('conditions');
  return { key: v.terrainLevel.key, current: v.birthplaces.current, chosen: v.birthplaces.chosen, selected: c.state.selected, card: c.state.card?.name ?? null,
    hour: v.clock.hour, weather: k?.weather?.current?.() ?? null, wind: k?.level?.() ?? null, x: s.x, z: s.z, berthed: !!v.sea?.berthed, shell: window.__veliaLoading?.state };
});
// one press on the pin (a click, or a double click) and the one reload it causes
async function pickAcross(page, id, { twice = false } = {}) {
  const at = await pinAt(page, id), n = await page.evaluate(() => performance.timeOrigin);
  await page.mouse.click(at.x, at.y, twice ? { clickCount: 1 } : undefined);
  if (twice) { await page.waitForTimeout(120); await page.mouse.click(at.x, at.y); }
  await page.waitForFunction((t0) => performance.timeOrigin !== t0, n, { timeout: 60000, polling: 100 }).catch(() => {});
}

try {
  {
    // saved Off Fannette; the card's Midday, Clear and wind level 2; one click on Lakeside Marina
    const { ctx, page, errors, loads } = await open('fannette');
    await page.evaluate(() => { const k = window.__velia.m4.ui.services.get('conditions'); k.time.pick('midday'); k.weather.pick('clear'); k.setLevel(2); });
    await page.waitForFunction(() => window.__velia.clock.hour > 12.5 && window.__velia.clock.hour < 14, null, { timeout: 20000, polling: 100 });
    const b0 = await state(page);
    await pickAcross(page, 'harbour');
    await home(page);
    await page.waitForFunction(() => window.__velia.m4.ui.services.get('liveChart').state.selected === 'bp-harbour', null, { timeout: 20000, polling: 100 }).catch(() => {});
    const a = await state(page);
    check(b0.key === 'bay' && b0.current === 'fannette' && a.key === 'south-lake' && loads.length === 2, `fannette → marina: one reload onto South Lake's level (${b0.key} → ${a.key}, ${loads.length} loads)`);
    check(a.current === 'harbour' && a.chosen === 'harbour' && a.selected === 'bp-harbour' && a.card === 'Lakeside Marina' && a.shell === 'home', `fannette → marina: the pin selected with its card open, as a pick in place, no second pick (${JSON.stringify({ current: a.current, selected: a.selected, card: a.card })})`);
    check(near(a, ROW.harbour, 5) && a.berthed, `fannette → marina: she lies in the slip (${a.x.toFixed(1)}, ${a.z.toFixed(1)}, berthed ${a.berthed})`);
    check(Math.abs(a.hour - b0.hour) < 0.2 && a.weather === 'clear' && a.wind === 2, `fannette → marina: the card's hour, weather and wind kept (${b0.hour.toFixed(2)} → ${a.hour.toFixed(2)}, ${a.weather}, level ${a.wind})`);
    await pickMode(page, 'sail');
    await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'south-lake' && near(s, ROW.harbour, 5) && s.berthed, `fannette → marina: Set sail starts her tied up in the slip, no further reload (${loads.length} loads, berthed ${s.berthed})`);
    check(errors.length === 0, `fannette → marina: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // saved Lakeside Marina; one click on Vikingsholm
    const { ctx, page, errors, loads } = await open('harbour');
    const b0 = await state(page);
    await pickAcross(page, 'vikingsholm');
    await home(page);
    await page.waitForFunction(() => window.__velia.m4.ui.services.get('liveChart').state.selected === 'bp-vikingsholm', null, { timeout: 20000, polling: 100 }).catch(() => {});
    const a = await state(page);
    check(b0.key === 'south-lake' && b0.current === 'harbour' && a.key === 'bay' && loads.length === 2, `marina → Vikingsholm: one reload onto the bay's level (${b0.key} → ${a.key}, ${loads.length} loads)`);
    check(a.current === 'vikingsholm' && a.selected === 'bp-vikingsholm' && a.card === 'Vikingsholm' && near(a, ROW.vikingsholm), `marina → Vikingsholm: the pin selected with its card, she is there (${JSON.stringify({ current: a.current, selected: a.selected, x: Math.round(a.x), z: Math.round(a.z) })})`);
    await pickMode(page, 'sail');
    await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'bay' && near(s, ROW.vikingsholm, 120), `marina → Vikingsholm: Set sail starts there, no further reload (${loads.length} loads, ${Math.round(s.x)}, ${Math.round(s.z)})`);
    check(errors.length === 0, `marina → Vikingsholm: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // saved Lakeside Marina; a double click on Vikingsholm (its Sail from here)
    const { ctx, page, errors, loads } = await open('harbour');
    await pickAcross(page, 'vikingsholm', { twice: true });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && window.__velia?.ready, null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(1500);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'bay' && s.current === 'vikingsholm' && near(s, ROW.vikingsholm, 120), `marina → Vikingsholm, double click: one reload, she sails from Vikingsholm with no further press (${loads.length} loads, ${s.key}, ${Math.round(s.x)}, ${Math.round(s.z)})`);
    check(errors.length === 0, `marina → Vikingsholm, double click: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
