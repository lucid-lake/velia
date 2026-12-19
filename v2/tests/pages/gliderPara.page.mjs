// The paraglider on the real page (live, not a capture): the menu card's craft row and the flight it picks.
//   desktop   the Glider tab shows HANG GLIDER · SAILPLANE · PARAGLIDER (ui/crafts.js) in the pill's row (the sailplane lit on a first visit); a press on
//             Paraglider lights it and saves it; Launch flies the paraglider: its canopy drawn at the near level with its 198 lines, the
//             dial's face to 50 kn with the canopy's mark on the map; a reload keeps the pick; the end card's Launch re-flies it
//   iPad      the same row and the paraglider flies (a tablet stacks the dials)
// Run by `npm run test:pages:v2 -- gliderPara` (LAKESHORE_BASE set), or node v2/tests/pages/gliderPara.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { CRAFTS } from '../../ui/crafts.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const lit = (on) => CRAFTS.map(([id]) => `${id}:${id === on}`).join();   // the row in the menu's order (ui/crafts.js), the one lit
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const home = async (page) => {
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
};
const row = (page) => page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-row.plan .lk-craft')].filter((b) => b.getClientRects().length).map((b) => `${b.dataset.craft}:${b.getAttribute('aria-checked')}`).join());
const flying = (page) => page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 45000, polling: 16 });
async function open(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await home(page);
  return { ctx, page, errors };
}
try {
  {
    const { ctx, page, errors } = await open();
    check((await row(page)) === lit('sailplane'), `the Glider tab: the craft row, the sailplane lit on a first visit (${await row(page)})`);
    await page.click('#lk-load .lk-craft[data-craft=para]'); await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').glider);
    check((await row(page)) === lit('para') && saved === 'para', `Paraglider lit and saved (${await row(page)}, ${saved})`);
    check((await page.evaluate(() => document.querySelector('#lk-load .lk-links .lk-go')?.textContent.trim())) === 'Launch', 'the go word stays Launch');
    await page.click('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(1500);
    const s = await page.evaluate(() => { const g = window.__velia.stats().glider ?? null; return { craft: g?.craftId, render: g?.render ? { craft: g.render.craft, lod: g.render.lod, wires: g.render.wires, pilot: g.render.pilot?.drawn } : null,
      face: [...document.querySelectorAll('#lk-fly .fd-air text')].map((t) => t.textContent).filter((t) => /^\d+$/.test(t)).map(Number).filter((n) => n < 200), mark: document.querySelector('#lk-fly .fd-map .me path')?.getAttribute('d') ?? '' }; });
    check(s.craft === 'para', `Launch flies the paraglider (${s.craft})`);
    check(s.render?.craft === 'para' && s.render.lod === 'near' && s.render.wires === 198 && s.render.pilot, `its canopy at the near level with its 198 lines and the seated pilot (${JSON.stringify(s.render)})`);
    check(Math.max(...s.face) === 50 && /^M3 10.5/.test(s.mark), `the dial's face to 50 kn (its spiral on it), the canopy's mark on the map (${s.face.join(' ')})`);
    // the end card's Launch re-flies the same craft
    const again = await page.evaluate(async () => { const g = window.__velia.played.get('glider'); g.again(); for (let i = 0; i < 90; i++) await new Promise((r) => requestAnimationFrame(r)); return g.stats().craftId; });
    check(again === 'para', `the end card's Launch re-flies the paraglider (${again})`);
    await home(page);
    check((await row(page)) === lit('para'), `a reload keeps the pick (${await row(page)})`);
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(true);
    await page.tap('#lk-load .lk-craft[data-craft=para]'); await page.waitForTimeout(300);
    check((await row(page)) === lit('para'), `iPad: the craft row picks with a tap (${await row(page)})`);
    await page.tap('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(800);
    check((await page.evaluate(() => window.__velia.stats().glider?.craftId)) === 'para', 'iPad: the paraglider flies');
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderPara: ${fails} failed` : 'gliderPara: all passed');
process.exit(fails ? 1 : 0);
