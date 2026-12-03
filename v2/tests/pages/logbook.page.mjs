// LOG on the real v2 page (the bound book since 2026-12-02: v2/ui/book.js): v1's logbook records (src/sail/logbook.js
// through v2/ui/logbook.js) as Sail's 'logbook' service, drawn as the bound book. LOG on the home card is lit; a click opens the
// book over the menu in its sand skin with the boat's sections then the common ones; Tab turns to the next section; Esc closes it
// back to the menu; the same from the in-play Menu card; in play it opens navy and the bar steps aside; The lake draws today's line;
// a resize to 800 x 600 shows one page inside the window and back; a short sail records today's line and v1's save key; no page
// errors. The node half: v2/tests/book.test.mjs, logbook.test.mjs, logbook-card.test.mjs.
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/logbook.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const toggleLog = (page) => page.evaluate(() => window.__velia.m4.ui.services.get('dock').run('logbook'));   // the key L went: the dock's Logbook row, as the Menu card's
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); sessionStorage.setItem('seeded', '1'); } } catch {} };

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.logbook && window.__velia.m4.front, null, { timeout: 240000 });
  await page.waitForTimeout(400);
  const btn = await page.evaluate(() => { const b = document.querySelector('#lk-load .lk-link[data-go=logbook]'); return { text: b.textContent, dis: b.getAttribute('aria-disabled'), title: b.title, italic: b.style.fontStyle }; });
  check(btn.dis === 'false' && btn.title === '' && btn.italic === '', `LOG on the card is lit, no "in Sail" (${JSON.stringify(btn)})`);
  check(await page.evaluate(() => !!window.__velia.m4.ui.services.get('logbook')), 'the logbook is Sail\'s \'logbook\' service');

  // LOG from the home card (the logbook opens as a page over the menu, as Setup does; Esc returns to the menu):
  // the book, in its sand skin over the card, the Sail book's tabs (never Tessie's own)
  await page.click('#lk-load .lk-link[data-go=logbook]');
  await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'open', null, { timeout: 8000 }).catch(() => {});
  const o = await page.evaluate(() => { const b = document.querySelector('.lk-log .lb-book'), r = b?.getBoundingClientRect(), hit = r ? document.elementFromPoint(r.left + r.width * 0.75, r.top + 40) : null;
    return { state: document.querySelector('.lk-log')?.dataset.state, skin: document.querySelector('.lk-log')?.dataset.skin, load: window.__veliaLoading.state, w: r?.width, h: r?.height, top: !!hit && b.contains(hit),
      tabs: [...document.querySelectorAll('.lk-log [role=tab]')].map((t) => t.dataset.tab), title: b?.getAttribute('aria-label') }; });
  check(o.state === 'open' && o.load === 'home' && o.w > 500 && o.h > 300 && o.top, `a click on LOG: the book opens over the menu, the menu stays (${JSON.stringify(o)})`);
  check(o.skin === 'sand', `over the menu: the sand skin (${o.skin})`);
  check(/The Log of Halcyon/.test(o.title ?? '') && o.tabs.join() === 'voyages,moments,seamanship,words,places,corners,lake', `the Sail book: its own sections, then the common ones (${o.tabs.join()})`);
  await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  check(await page.evaluate(() => document.querySelector('.lk-log').dataset.section) === 'moments', 'Tab over the menu turns to the next section');
  await page.screenshot({ path: process.env.LOGBOOK_SHOT ?? '/dev/null' }).catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const e1 = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, load: window.__veliaLoading.state }));
  check(e1.state !== 'open' && e1.load === 'home', `Esc: the book closes, the menu stays (${JSON.stringify(e1)})`);

  // the same from the Menu card in play
  await page.click('#lk-load .lk-links .lk-go'); await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  check(await page.evaluate(() => window.__velia.m4.front.home.isOpen), 'Esc in play: the Menu card');
  await page.click('#lk-load .lk-link[data-go=logbook]');
  await page.waitForTimeout(900);
  const m = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, skin: document.querySelector('.lk-log').dataset.skin, menu: window.__velia.m4.front.home.isOpen }));
  check(m.state === 'open' && m.menu && m.skin === 'sand', `LOG on the Menu card: the book opens over it in sand, the Menu stays (${JSON.stringify(m)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const m2 = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, menu: window.__velia.m4.front.home.isOpen }));
  check(m2.state !== 'open' && m2.menu, `Esc: back to the Menu card (${JSON.stringify(m2)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);   // and Esc again: back to the lake

  // a short sail: today's line grows (1.5 s of sim time a point); in play the book is navy, the bar steps aside; The lake draws the line
  await page.waitForTimeout(6000);
  const s = await page.evaluate(() => { const L = window.__velia.m4.logbook; return { n: L.track.length, t: window.__velia.boat.sim.t }; });
  check(s.n >= 3, `today's line: ${s.n} points after ${s.t.toFixed(1)} s of sim time`);
  await toggleLog(page); await page.waitForTimeout(1400);
  const p = await page.evaluate(() => { const bar = document.querySelector('.lk-view'), cs = bar && getComputedStyle(bar); return { skin: document.querySelector('.lk-log').dataset.skin, bar: cs ? `${cs.visibility} ${(+cs.opacity).toFixed(2)}` : 'none', focus: !!document.activeElement?.closest?.('.lk-log') }; });
  const [vis, op] = p.bar.split(' ');
  check(p.skin === 'navy' && (p.bar === 'none' || vis === 'hidden' || +op < 0.05), `in play: the navy skin, the bar steps aside (${JSON.stringify(p)})`);
  // the voyage log: the voyage under way, written by itself (cast off with the place and the wind), on the open voyage's table
  const vy = await page.evaluate(() => { const v = window.__velia.m4.logbook.voyages.list().at(-1); return { live: !!v?.live, first: v?.rows?.[0] ?? null, section: document.querySelector('.lk-log').dataset.section,
    td: [...document.querySelectorAll('.lk-log table.lb-log tbody td.rm')].map((t) => t.textContent).filter(Boolean)[0] ?? null, foot: document.querySelector('.lk-log .lb-page.left .lb-foot span')?.textContent }; });
  check(vy.live && vy.first?.rm === 'Cast off.' && vy.first.place && Number.isFinite(vy.first.kn) && vy.section === 'voyages' && vy.td === 'Cast off.' && /nm/.test(vy.foot ?? ''),
    `the voyage log: cast off written, on the open table, the summary in the foot (${JSON.stringify(vy)})`);
  await page.evaluate(() => window.__velia.m4.logbook.logbook.show('lake')); await page.waitForTimeout(600);
  const lake = await page.evaluate(() => ({ section: document.querySelector('.lk-log').dataset.section, trk: document.querySelectorAll('.lk-log .lb-sketch path.trk').length }));
  check(lake.section === 'lake' && lake.trk >= 1, `The lake: your lines on the chart (${JSON.stringify(lake)})`);
  // a window resized: the book reflows (one page when narrow), never a page scroll
  await page.setViewportSize({ width: 800, height: 600 }); await page.waitForTimeout(500);
  const rz = await page.evaluate(() => { const r = document.querySelector('.lk-log .lb-book').getBoundingClientRect(); return { form: document.querySelector('.lk-log').dataset.form, r: [r.left, r.top, r.right, r.bottom].map(Math.round), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }; });
  check(rz.form === 'one' && rz.r[0] >= 0 && rz.r[2] <= 800 && rz.r[3] <= 600 && rz.sw <= 800 && rz.sh <= 600, `resized to 800 × 600: one page, inside the window (${JSON.stringify(rz)})`);
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(500);
  check(await page.evaluate(() => document.querySelector('.lk-log').dataset.form) === 'spread', 'back to 1280 × 720: the spread');
  await toggleLog(page); await page.waitForTimeout(600);
  // pagehide keeps the line in v1's key (the faint "last sail" next visit)
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.logbook.v1') ?? 'null'));
  check(save?.data?.voyages?.v === 1 && save.data.voyages.list.length >= 1 && save.data.voyages.list.at(-1).rows[0].rm === 'Cast off.', `the voyage kept in the same save, versioned (${JSON.stringify(save?.data?.voyages?.list?.map((v) => v.rows.length))})`);
  check(save?.v === 1 && Array.isArray(save.lastTrack) && save.lastTrack.length >= 3, `v1's save, 'lakeshore.logbook.v1', with the last sail (${save ? `${save.lastTrack?.length} points, entries ${Object.keys(save.entries)}` : 'none'})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  await page.close();

  // a headless capture never builds it (v1's rule: captures and goldens hold)
  const cap = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await cap.goto(`${BASE}/?hour=15&seed=1&headless=1`, { waitUntil: 'load' });
  await cap.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await cap.waitForTimeout(500);
  check(await cap.evaluate(() => !window.__velia.m4?.logbook && !document.querySelector('.lk-log')), 'headless: no logbook');
  await cap.close();
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all pass');
process.exit(fails ? 1 : 0);
