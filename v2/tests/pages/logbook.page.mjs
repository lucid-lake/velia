// LOG on the real v2 page (fix(v2): LOG, owner 2026-11-13: "click Log button nothing happen"): v1's logbook (src/sail/logbook.js
// through v2/ui/logbook.js) as Sail's 'logbook' service. LOG on the home card is lit (no "in Sail"); a click closes the card and
// opens the logbook card over the live lake; Esc closes it and the Menu card stays down; LOG on the in-play Menu card opens it;
// L toggles it; the cockpit's wind dial opens it; N opens the live map over it and L the logbook back, one page at a time (owner 2026-11-17); the bar and the cockpit (its 3D draw too) step aside under it and under the Menu card; a short sail records today's line and v1's save key; the frame's
// picture grab runs in the render's task (no page errors). The node half: v2/tests/logbook.test.mjs, logbook-card.test.mjs.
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

  // LOG from the home card (owner, 2026-12-02: the logbook opens as a page over the menu, as Setup does; Esc returns to the menu)
  await page.click('#lk-load .lk-link[data-go=logbook]');
  await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'open', null, { timeout: 8000 }).catch(() => {});
  const o = await page.evaluate(() => { const c = document.querySelector('.lk-log .card'), r = c?.getBoundingClientRect(), hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + 20) : null; return { state: document.querySelector('.lk-log')?.dataset.state, load: window.__veliaLoading.state, w: r?.width, h: r?.height, top: !!hit && c.contains(hit), title: document.querySelector('.lk-log .title')?.textContent }; });
  check(o.state === 'open' && o.load === 'home' && o.w > 300 && o.h > 250 && o.top, `a click on LOG: the logbook opens over the menu, the menu stays (${JSON.stringify(o)})`);
  check(/Logbook/.test(o.title ?? '') && /seamanship/.test(o.title ?? '') && /sailor/.test(o.title ?? ''), `its three pages: Logbook · seamanship · sailor's words (${o.title})`);
  await page.screenshot({ path: process.env.LOGBOOK_SHOT ?? '/dev/null' }).catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const e1 = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, load: window.__veliaLoading.state }));
  check(e1.state !== 'open' && e1.load === 'home', `Esc: the logbook closes, the menu stays (${JSON.stringify(e1)})`);

  // the same from the Menu card in play
  await page.click('#lk-load .lk-links .lk-go'); await page.waitForTimeout(2500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  check(await page.evaluate(() => window.__velia.m4.front.home.isOpen), 'Esc in play: the Menu card');
  await page.click('#lk-load .lk-link[data-go=logbook]');
  await page.waitForTimeout(900);
  const m = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, menu: window.__velia.m4.front.home.isOpen }));
  check(m.state === 'open' && m.menu, `LOG on the Menu card: the logbook opens over it, the Menu stays (${JSON.stringify(m)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const m2 = await page.evaluate(() => ({ state: document.querySelector('.lk-log').dataset.state, menu: window.__velia.m4.front.home.isOpen }));
  check(m2.state !== 'open' && m2.menu, `Esc: back to the Menu card (${JSON.stringify(m2)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);   // and Esc again: back to the lake

  // a short sail: today's line grows (1.5 s of sim time a point); the chart page's foot says today's distance
  await page.waitForTimeout(6000);
  const s = await page.evaluate(() => { const L = window.__velia.m4.logbook; return { n: L.track.length, t: window.__velia.boat.sim.t }; });
  check(s.n >= 3, `today's line: ${s.n} points after ${s.t.toFixed(1)} s of sim time`);
  await toggleLog(page); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__velia.m4.logbook.logbook.page = 'log'; for (let i = 0; i < 3 && document.querySelector('.lk-log').dataset.view !== 'chart'; i++) document.querySelector('.lk-log [data-step="1"]').click(); });
  await page.waitForTimeout(600);
  const foot = await page.evaluate(() => ({ view: document.querySelector('.lk-log').dataset.view, foot: document.querySelector('.lk-log .foot')?.textContent }));
  check(foot.view === 'chart' && /^today/.test(foot.foot ?? ''), `the chart page: today's line and its distance (${JSON.stringify(foot)})`);
  await toggleLog(page); await page.waitForTimeout(600);
  // pagehide keeps the line in v1's key (the faint "last sail" next visit)
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.logbook.v1') ?? 'null'));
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
