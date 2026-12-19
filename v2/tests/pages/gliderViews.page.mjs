// The glider's craft choice and cameras on the real page (live, not a capture):
//   desktop   Glider picked: its three crafts on one segmented line right under the activities' row, across the card's text column; Paraglider draws the canopy in
//             the Glider cartouche; Launch flies it; the top bar's camera ▾ lists the paraglider's four views; C walks them in order
//             (each under the dip) back to the chase; down in the lake the end card offers the other two crafts beside Launch, and the
//             hang glider's press flies it (saved, the card's strip lit on it), the view kept
//   iPad      the crafts on one line of 44 px buttons under the Glider row, none cut
// Run by `npm run test:pages:v2 -- gliderViews` (LAKESHORE_BASE set), or node v2/tests/pages/gliderViews.page.mjs --base http://127.0.0.1:<port>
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
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  const tap = (sel) => (ipad ? page.tap(sel) : page.click(sel));
  await tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(500);
  return { ctx, page, errors, tap };
}
// the strip as laid out under the Glider row: each craft's box, cut or not, lit or not
const strip = (page) => page.evaluate(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), h: Math.round(b.height), b: Math.round(b.bottom), r: Math.round(b.right) }; };
  const row = document.querySelector('#lk-load .lk-ledger [data-vb=glider]');
  const cs = [...document.querySelectorAll('#lk-load .lk-row.plan .lk-craft')].filter((b) => b.getClientRects().length);
  // lines: the craft's word's lines (its icon stands over it); edge: the card's text column (the title's box)
  const word = (b) => { const r = document.createRange(); r.selectNodeContents(b.querySelector('span') ?? b); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; };
  // The gap ends at the strip's outer border. The three button hit boxes start inside that border.
  const stripTop = cs[0] && box(cs[0].closest('.crs')).y;
  return { stripTop, row: box(row), card: box(document.querySelector('#lk-load .lk-card')), edge: box(document.querySelector('#lk-load .lk-word')), art: row.querySelector('svg.vg')?.dataset.craft ?? null,
    crafts: cs.map((b) => ({ id: b.dataset.craft, on: b.getAttribute('aria-checked') === 'true', lines: word(b), ...box(b) })) };
});
const flying = (page, craft) => page.waitForFunction((c) => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft' && g.craftId === c; }, craft, { timeout: 45000, polling: 16 });
const view = (page) => page.evaluate(() => window.__velia.played.get('glider').stats().view);
try {
  {
    const { ctx, page, errors, tap } = await open();
    let s = await strip(page);
    check(s.crafts.map((c) => `${c.id}:${c.on}`).join() === lit('sailplane'), `the sailplane lit on a first visit (${s.crafts.map((c) => `${c.id}:${c.on}`).join()})`);
    // the option row (ui/chart/panelPlan.js): one segmented row under the activities' row, its caption's air (8 px) between them
    const gap = s.stripTop - s.row.b;
    check(gap >= 0 && gap <= 8 && s.crafts.length === 3 && s.crafts.every(c => Math.abs(c.y - s.crafts[0].y) <= 1
      && c.y >= s.stripTop && c.y <= s.stripTop + 1 && c.h >= 36 && c.lines === 1),
      `the crafts on one line right under the Glider row (${JSON.stringify(s.crafts)}, strip gap ${gap})`);
    check(Math.abs(s.crafts[0].x - s.edge.x) <= 4 && Math.abs(s.crafts.at(-1).r - s.edge.r) <= 4 && s.crafts.at(-1).r <= s.card.r && s.crafts.every((c) => c.lines === 1),
      `across the card's text column, inside the card, no word wrapped (first at ${s.crafts[0].x}, last ends ${s.crafts.at(-1).r}, the column ${s.edge.x} to ${s.edge.r}, card ends ${s.card.r})`);
    await tap('#lk-load .lk-craft[data-craft=para]'); await page.waitForTimeout(400);
    s = await strip(page);
    check(s.art === 'para' && s.crafts.find((c) => c.id === 'para').on, `Paraglider: lit, the canopy drawn in the Glider cartouche (${s.art})`);
    await tap('#lk-load .lk-links .lk-go'); await flying(page, 'para'); await page.waitForTimeout(1200);
    const menu = await page.evaluate(() => { const b = document.querySelector('.xt[data-x=views]'); b?.click(); const rows = [...document.querySelectorAll('[role=menuitemradio][data-id]')].filter((r) => r.getClientRects().length).map((r) => r.textContent.trim()); b?.click(); return rows; });
    check(menu.join() === 'Chase,Wingtip,Front,Side', `the camera ▾ lists the paraglider's views (${menu.join()})`);
    const seen = [];
    await page.locator('canvas').first().click({ position: { x: 300, y: 300 } }).catch(() => {});
    for (let i = 0; i < 4; i++) { await page.keyboard.press('c'); await page.waitForTimeout(700); seen.push(await view(page)); }
    check(seen.join() === 'tip,front,side,chase', `C walks the views and wraps (${seen.join()})`);
    await page.keyboard.press('c'); await page.waitForTimeout(700);   // the wingtip, kept into the next flight
    // down in the lake by the boat (touching within its 30 m: a calm end, never a crash): the end card offers the hang glider
    // placed 6 m over the lake at its trim speed with its big ears out (Space): the ground guard lands it (the launch thermal's column lifts a wing left alone)
    await page.evaluate(() => { const b = window.__velia.boat.state, G = window.__velia.played.get('glider'); G.place({ x: b.x + 10, y: 6, z: b.z, heading: 0, speed: 10 }); G.hold(['Space']); });
    await page.waitForFunction(() => document.getElementById('lk-end')?.dataset.on != null, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    const btns = await page.evaluate(() => [...document.querySelectorAll('#lk-end .bt button')].map((b) => b.textContent.trim()));
    check(btns.join() === 'Launch,Hang glider,Sailplane,Menu', `the end card: Launch, the other crafts, Menu (${btns.join()})`);
    await page.click('#lk-end .bt [data-other=hang]'); await flying(page, 'hang'); await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').glider, view: window.__velia.played.get('glider').stats().view }));
    check(after.saved === 'hang' && after.view === 'tip', `its press flies the hang glider, saved, the wingtip kept (${JSON.stringify(after)})`);
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(true);
    const s = await strip(page);
    check(s.crafts.length === 3 && s.crafts.every((c) => Math.abs(c.y - s.crafts[0].y) <= 1 && c.h >= 44 && c.lines === 1), `iPad: the crafts on one line of 44 px buttons, none wrapped (${JSON.stringify(s.crafts)})`);
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderViews: ${fails} failed` : 'gliderViews: all passed');
process.exit(fails ? 1 : 0);
