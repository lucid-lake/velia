// The glider on the real page (living/gliderPlayer.js through the activity switch), live (not a capture):
//   the default page lists the glider (a desktop) and fetches no glider file before its first pick; held T opens the wheel with Glider
//   in its third slot; 3 while T is held launches: aloft within seconds, over 150 m up, the boat handed to the skipper's shuttle; D held
//   1.5 s banks the wing past 10° and the turn holds when let go; C steps to the pilot's eye, then the wingtip; a tap on T is the boat again,
//   the shuttle gone, no page error
// Run by `npm run test:pages:v2 -- gliderSwap` (LAKESHORE_BASE set), or node v2/tests/pages/gliderSwap.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
// a wait that may run out: it logs a WARN, named, and the checks after it judge the state
const maybe = async (page, fn, ms, what) => { try { await page.waitForFunction(fn, null, { timeout: ms }); } catch { console.log(`WARN  ${what}: not within ${ms} ms`); } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const Q = 'mode=sail&seed=1&wind=3&noload=1&attract=0&fv=1&once=0&hm=0&chatter=0&hour=15&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required'] });
async function open(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [], fetched = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => fetched.push(r.url()));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.evaluate(() => { const hm = window.__velia.m4?.front?.home; if (hm?.isOpen) hm.close(); });
  await maybe(page, () => { const el = document.getElementById('lk-load'); return !el || el.dataset.state === 'gone' || el.hasAttribute('data-off'); }, 30000, 'the loading veil gone');
  await page.waitForTimeout(1500);
  return { ctx, page, errors, fetched };
}
// the glider's own files (the chunk and what only it imports; the resident row's wiring is not among them)
const GLIDER_FILE = /glider(Play|Player|Pilot|Cam|Mesh|Input|Mix)\b|render\/glider\.js|sim\/glider\/|cover\.json/;
const G = (page) => page.evaluate(() => window.__velia.played.get('glider')?.stats?.() ?? null);
try {
  const { ctx, page, errors, fetched } = await open(Q);
  const listed = await page.evaluate(() => window.__velia.activities.list().map((r) => r.id));
  check(listed.includes('glider'), `the default page lists the glider (${listed.join(', ')})`);
  check(!fetched.some((u) => GLIDER_FILE.test(u)), `no glider file fetched before the first pick (${fetched.filter((u) => GLIDER_FILE.test(u)).slice(0, 2).join(', ') || 'none'})`);
  await page.mouse.move(640, 360);
  await page.keyboard.down('KeyT');
  await maybe(page, () => !!document.querySelector('.lk-awheel.on'), 3000, 'the wheel open');
  const labels = await page.evaluate(() => [...document.querySelectorAll('.lk-awheel .lb')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  check(labels.some((t) => /Glider/.test(t)), `the wheel lists Glider (${labels.join(' | ')})`);
  const t0 = Date.now();
  await page.keyboard.press('Digit3');
  await page.keyboard.up('KeyT');
  // the glider played, and aloft once its launch is searched under the veil
  await maybe(page, () => window.__velia.played.as === 'glider' && window.__velia.played.get('glider').stats().state === 'aloft', 15000, 'the glider aloft');
  const ms = Date.now() - t0;
  let s = await G(page);
  check(s?.active === true && s.state === 'aloft', `3 with T held launches: aloft (${s?.state}) in ${ms} ms`);
  // launched 150 m or more over the ground, or on the ridge line 60 m or more over the crowns (sim/glider/ridgeLine.js)
  const up = await page.evaluate(() => { const G = window.__velia.played.get('glider'), g = G.craft.p, foot = G.craft.polar.footM;
    return { ground: g.y - Math.max(0, window.__velia.terrain.field.height(g.x, g.z)), crowns: g.y - foot - G.surface(g.x, g.z), ridge: G.stats().launch.ridge }; });
  check(up.ground > 150 || (up.ridge && up.crowns >= 60), `launched ${up.ground.toFixed(0)} m over the ground, ${up.crowns.toFixed(0)} m over the crowns (ridge line ${up.ridge})`);
  check(!!s?.loop && (s.loop.drift || s.loop.legM > 0), `the boat is the skipper's: a shuttle (${JSON.stringify(s?.loop)})`);
  await page.waitForTimeout(800);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); await page.keyboard.up('KeyD');   // (she starts on the core's circle: its lift on the inner tip resists the roll)
  await page.waitForTimeout(1200);
  s = await G(page);
  const bank1 = s.craft.bank;
  await page.waitForTimeout(2500);
  s = await G(page);
  check(bank1 > 10 && s.craft.bank > 10, `D held 1.5 s banks the wing (${bank1}°) and the turn holds when let go (${s.craft.bank}° 2.5 s later)`);
  await page.keyboard.press('KeyC'); await page.waitForTimeout(900);
  const v1 = (await G(page)).view;
  await page.keyboard.press('KeyC'); await page.waitForTimeout(900);
  const v2 = (await G(page)).view;
  check(v1 === 'eye' && v2 === 'tip', `C: the pilot's eye (${v1}), then the wingtip (${v2})`);
  await page.keyboard.press('KeyT');
  await maybe(page, () => window.__velia.played.as === 'boat', 5000, 'the boat played again');
  s = await G(page);
  const driven = await page.evaluate(() => !!window.__velia.boat?.driven);
  check((await page.evaluate(() => window.__velia.played.as)) === 'boat' && s.active === false && s.loop === null && !driven, `a tap on T: the boat again, the shuttle gone (driven ${driven})`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
