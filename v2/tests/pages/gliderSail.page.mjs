// The sailplane on the real page (live, not a capture): the menu card's second craft and the flight it picks.
//   desktop   the Glider tab's row holds three words, each inside its own place (HANG GLIDER · SAILPLANE · PARAGLIDER, ui/crafts.js); a press on
//             Sailplane lights it and saves it; Launch flies the sailplane from the tow's release over the lake at 700 m (or along the ridge
//             line low over the trees, where its circling pilot would still climb): drawn at the near
//             level with its pilot under the glass, the dial's face to 140 kn with the sailplane's mark on the map; the first view is the
//             cockpit, where the cockpit model (fetched only then) is drawn in the inside's place; the end card's Launch re-flies it
//   iPad      the same row and the sailplane flies (a tablet stacks the dials)
// Run by `npm run test:pages:v2 -- gliderSail` (LAKESHORE_BASE set), or node v2/tests/pages/gliderSail.page.mjs --base http://127.0.0.1:<port>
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
// each word inside its button and the buttons apart (the three on one row, none clipped or touching)
const fits = (page) => page.evaluate(() => {
  const bs = [...document.querySelectorAll('#lk-load .lk-row.plan .lk-craft')].filter((b) => b.getClientRects().length);
  const words = bs.map((b) => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), o = b.getBoundingClientRect(); return { l: t.left, r: t.right, in: t.left >= o.left - 0.5 && t.right <= o.right + 0.5, top: Math.round(o.top) }; });
  return { n: bs.length, inside: words.every((w) => w.in), oneRow: new Set(words.map((w) => w.top)).size === 1, gaps: words.slice(1).map((w, i) => +(w.l - words[i].r).toFixed(1)) };
});
const flying = (page) => page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 45000, polling: 16 });
async function open(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [], cockpitAt = [];
  page.on('request', (r) => { if (/sailplane-cockpit[^/]*\.glb/.test(r.url())) cockpitAt.push(Date.now()); });
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await home(page);
  return { ctx, page, errors, cockpitAt };
}
try {
  {
    const { ctx, page, errors, cockpitAt } = await open();
    const f = await fits(page);
    check(f.n === 3 && f.inside && f.oneRow && f.gaps.every((g) => g >= 6), `three words on one row, each inside its place, apart (${JSON.stringify(f)})`);
    await page.click('#lk-load .lk-craft[data-craft=sailplane]'); await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').glider);
    check((await row(page)) === lit('sailplane') && saved === 'sailplane', `Sailplane lit and saved (${await row(page)}, ${saved})`);
    check(cockpitAt.length === 0, 'selecting the sailplane does not fetch the cockpit before Launch');
    await page.click('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(1500);
    const s = await page.evaluate(() => { const V = window.__velia, g = V.stats().glider ?? null, at = g?.launch?.at;
      return { craft: g?.craftId, ridge: !!g?.launch?.ridge, at: at ? { y: at.y, ground: V.terrain.field.height(at.x, at.z) } : null, render: g?.render ? { craft: g.render.craft, lod: g.render.lod, pilot: g.render.pilot?.drawn, calls: g.render.calls, cockpit: g.render.cockpit } : null,
        face: [...document.querySelectorAll('#lk-fly .fd-air text.sl')].map((t) => +t.textContent), mark: document.querySelector('#lk-fly .fd-map .me path')?.getAttribute('d') ?? '' }; });
    check(s.craft === 'sailplane', `Launch flies the sailplane (${s.craft})`);
    // released by the tow over the lake at 700 m, or along the ridge line low over the trees (sim/glider/ridgeLine.js), 60 m or more over the ground
    check((s.at?.y === 700 && s.at.ground < 0) || (s.ridge && s.at.y - Math.max(0, s.at.ground) >= 60), `from the tow's release over the lake at 700 m, or on the ridge line (${JSON.stringify(s.at)}, ridge ${s.ridge})`);
    check(s.render?.craft === 'sailplane' && s.render.lod === 'near' && s.render.pilot, `drawn at the near level with its pilot (${JSON.stringify(s.render)})`);
    check(Math.max(...s.face) === 140 && /^M1.5 10.6/.test(s.mark), `the dial's face to 140 kn, the sailplane's mark on the map (${s.face.join(' ')})`);
    const eye = await page.evaluate(async () => { const g = window.__velia.played.get('glider'); for (let i = 0; i < 40; i++) await new Promise((r) => requestAnimationFrame(r)); return { view: g.stats().view, near: window.__velia.stats().glider?.render?.lod, gear: window.__velia.stats().glider?.render?.gear, cockpit: window.__velia.stats().glider?.render?.cockpit }; });
    check(eye.view === 'eye' && eye.near === 'near', `the pilot's view: the eye in the cockpit (${JSON.stringify(eye)})`);
    check(eye.cockpit === true && cockpitAt.length === 1, `in the cockpit the cockpit model is fetched once and drawn (${eye.cockpit}, ${cockpitAt.length} fetches)`);
    check(eye.gear === 0, `aloft over the lake its wheels drawn retracted (${eye.gear})`);
    await page.evaluate(() => window.__velia.played.get('glider').setView('chase'));
    await page.waitForFunction(() => window.__velia.stats().glider?.view === 'chase' && !window.__velia.stats().glider?.render?.cockpit);
    check(cockpitAt.length === 1, 'switching to chase hides the cockpit without fetching it again');
    const again = await page.evaluate(async () => { const g = window.__velia.played.get('glider'); g.again(); for (let i = 0; i < 90; i++) await new Promise((r) => requestAnimationFrame(r)); return g.stats().craftId; });
    check(again === 'sailplane', `the end card's Launch re-flies the sailplane (${again})`);
    check((await page.evaluate(() => window.__velia.stats().glider?.view)) === 'chase', 'relaunch keeps the chosen camera');
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(true);
    await page.tap('#lk-load .lk-craft[data-craft=sailplane]'); await page.waitForTimeout(300);
    check((await row(page)) === lit('sailplane'), `iPad: the craft row picks with a tap (${await row(page)})`);
    await page.tap('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(800);
    check((await page.evaluate(() => window.__velia.stats().glider?.craftId)) === 'sailplane', 'iPad: the sailplane flies');
    check((await page.evaluate(() => window.__velia.stats().glider?.view)) === 'eye', 'iPad: sailplane starts in the cockpit');
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderSail: ${fails} failed` : 'gliderSail: all passed');
process.exit(fails ? 1 : 0);
