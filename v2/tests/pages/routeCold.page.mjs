// The route check (the Photobook replaced the old how-to page's route rows): a first-time player, fresh storage, nothing dismissed, opens the map from the
// card, plans a route of two stops and sails it using only the words the cards print (Plan route, Make this the destination, Sail route).
// Pass: the route is sailing within 4 actions, an action being one tap on the water and one press of the card's word (or one press of the pill).
// Run by `npm run test:pages:v2 -- routeCold`, or node v2/tests/pages/routeCold.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { enterFromCard, openMap, mapSpot, live } from './liveMap.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const WORDS = ['Plan route', 'Make this the destination', 'Sail route'];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); try { localStorage.clear(); sessionStorage.clear(); } catch { /* blocked */ } });   // fresh: no setting, no hint dismissed
  await page.goto(`${BASE}/?mode=sail&hour=15&wind=2&seed=1&attract=0&kayaks=0&hm=0&chatter=0&start=-350,150&heading=20`, { waitUntil: 'load' });
  await enterFromCard(page, 'sail', { place: { x: -350, z: 150, headingDeg: 20, speed: 0.5 } });
  await page.evaluate(() => { void window.__velia.m4.ui.chart.planReady; });
  await page.waitForFunction(() => window.__velia.m4.ui.chart.planner, null, { timeout: 240000 });
  await openMap(page);
  let actions = 0;
  // a button is found by the words it prints, as a player reads them
  const press = async (word) => {
    const at = await page.evaluate((w) => { const b = [...document.querySelectorAll('.lk-livechart button')].find((x) => !x.hidden && x.getClientRects().length && ((x.innerText || '').trim() === w || x.getAttribute('aria-label') === w)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, word);
    if (!at) return false;
    await page.mouse.click(at.x, at.y); await page.waitForTimeout(900); return true;
  };
  const tapWater = async (x, z) => { const p = await mapSpot(page, x, z); await page.waitForTimeout(250); await page.mouse.click(p.x, p.y); await page.waitForFunction(() => !!window.__velia.m4.ui.services.get('liveChart').state.card, null, { timeout: 4000 }).catch(() => {}); };
  const printed = [];
  // action 1: a tap on the water, then Plan route
  await tapWater(300, -300); printed.push(await press(WORDS[0])); actions++;
  // action 2: a tap on the water, then Make this the destination
  await tapWater(900, -800); printed.push(await press(WORDS[1])); actions++;
  const R = await page.evaluate(() => { const c = window.__velia.m4.ui.chart; return { n: c.course?.route.length ?? 0, legs: c.planner?.plan?.legs?.length ?? 0 }; });
  check(printed[0] && printed[1], `the card printed Plan route and Make this the destination (${printed})`);
  check(R.n === 2, `the route has 2 stops (${R.n} waypoints, ${R.legs} legs)`);
  // action 3: the pill's Sail route
  printed.push(await press(WORDS[2])); actions++;
  await page.waitForTimeout(800);
  const sailing = await page.evaluate(() => { const t = window.__velia.m4.ui.services.get('passage')?.sync()?.target; return t?.kind === 'route'; });
  check(printed[2] && sailing, `Sail route: the course is set and the route is sailing (${printed[2]}, ${sailing})`);
  check(actions <= 4, `sailing within 4 actions (${actions})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  await page.close();
} finally { await browser.close(); }
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
