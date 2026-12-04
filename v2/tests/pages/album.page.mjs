// The Album on the real v2 page: the menu card's row, the book over the menu, the full-screen view, the downloads, the phone's list.
//   desktop 1280 x 720   the row reads SETUP KEYS ALBUM LOGBOOK; ALBUM opens the book over the menu (tabs Emerald Bay, After dark: places with no
//                        still have none); only the visible thumbs are requested; Enter opens a picture full screen, the arrow keys walk the
//                        pictures, Esc steps back to the book, Esc closes it to the menu (still open); the Desktop pill saves a file named with its size
//   phone 844 x 390      Album is in the ⋯ list after Logbook; it opens as one page at a time; a still with no phone file shows the Desktop pill only
// STILLS_SHOT_DIR: evidence stills (the book open, a picture full screen with its pills, the phone's list).
// Run by `npm run test:pages:v2 -- album`, or node v2/tests/pages/album.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SHOT = process.env.STILLS_SHOT_DIR ?? null; if (SHOT) mkdirSync(SHOT, { recursive: true });
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, hud: 'full' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PERSON = (s) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } };
const st = (page) => page.evaluate(() => { const a = document.querySelector('.lk-album'); return { state: a?.dataset.state, section: a?.dataset.section, full: a?.hasAttribute('data-full'), form: a?.dataset.form, skin: a?.dataset.skin,
  tabs: [...(a?.querySelectorAll('[role=tab]') ?? [])].map((t) => t.dataset.tab), mounts: [...(a?.querySelectorAll('[data-pic]') ?? [])].map((m) => m.dataset.pic),
  menu: window.__velia?.m4?.front?.home?.state, shown: document.querySelector('.lk-album .al-img')?.getAttribute('src') ?? '', geo: document.querySelector('.lk-album .al-geoline')?.innerText ?? '',
  pills: [...(a?.querySelectorAll('.al-pill') ?? [])].map((p) => [p.dataset.dl, p.getAttribute('download'), p.getAttribute('aria-label')]) }; });
const row = (page, touch) => page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length && getComputedStyle(b).display !== 'none').map((b) => [b.getBoundingClientRect(), b.innerText.replace(/\s+/g, ' ').trim().toUpperCase()])
  .sort((p, q) => p[0].top - q[0].top || p[0].left - q[0].left).map((p) => p[1]).join(' '));

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [], thumbs = [];
    page.on('pageerror', (e) => errors.push(String(e))); page.on('request', (r) => { if (/\/brand\/album\//.test(r.url())) thumbs.push(r.url().split('/').pop()); });
    await page.addInitScript(PERSON, SEEN);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0&arrival=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await wait(1500);
    check(thumbs.length === 0, `desktop: no thumb is fetched before the Album opens (${thumbs.length})`);
    check((await row(page)) === 'SETUP KEYS ALBUM LOGBOOK', `desktop: the row is SETUP KEYS ALBUM LOGBOOK (${await row(page)})`);
    await page.click('#lk-load .lk-link[data-go=album]');
    await page.waitForFunction(() => document.querySelector('.lk-album')?.dataset.state === 'open', null, { timeout: 15000 });
    await wait(500);
    let s = await st(page);
    check(JSON.stringify(s.tabs) === JSON.stringify(['emerald', 'dark']), `desktop: the tabs are Emerald Bay and After dark (${s.tabs})`);
    check(s.menu === 'home' && s.skin === 'sand' && s.form === 'spread', `desktop: the book is open over the menu, sand paper, a spread (${JSON.stringify({ m: s.menu, k: s.skin, f: s.form })})`);
    check(s.mounts.join() === 'emerald,tessie,rainbow' && thumbs.length === 3, `desktop: Emerald Bay's three pictures, signature first, and only their three thumbs requested (${s.mounts}; ${thumbs})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/album-open.png` });
    await page.keyboard.press('ArrowDown'); await wait(250);
    s = await st(page);
    check(s.section === 'dark' && s.mounts.join() === 'fireworks,glassboat,milkyway', `desktop: ↓ walks to After dark (${s.section}; ${s.mounts})`);
    await page.keyboard.press('ArrowUp'); await wait(250);
    await page.focus('.lk-album [data-pic=emerald]'); await page.keyboard.press('Enter'); await wait(500);
    s = await st(page);
    check(s.full && /emerald/.test(s.shown) && /EMERALD BAY/i.test(s.geo) && /38°57′ N 120°06′ W/.test(s.geo), `desktop: Enter opens Emerald Bay full screen with its place and coordinates (${s.shown}; ${s.geo.replace(/\s+/g, ' ')})`);
    check(s.pills.length === 1 && s.pills[0][0] === 'desktop' && /^velia-emerald-bay-fannette-\d+x\d+\.(webp|jpg)$/.test(s.pills[0][1]) && /^Download .*desktop wallpaper, \d+ by \d+$/.test(s.pills[0][2]), `desktop: one Desktop pill, named with its size, with an aria-label (${JSON.stringify(s.pills)})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/album-full.png` });
    const dl = page.waitForEvent('download', { timeout: 10000 }); await page.click('.lk-album .al-pill[data-dl=desktop]');
    const d = await dl; check(/^velia-emerald-bay-fannette-\d+x\d+\.(webp|jpg)$/.test(d.suggestedFilename()), `desktop: the Desktop pill saves ${d.suggestedFilename()}`);
    await page.keyboard.press('ArrowRight'); await wait(300);
    s = await st(page); check(/tessie/.test(s.shown), `desktop: → shows the next picture (${s.shown})`);
    await page.keyboard.press('Escape'); await wait(400);
    s = await st(page); check(!s.full && s.state === 'open', `desktop: Esc steps back to the book (${s.state}, full ${s.full})`);
    await page.keyboard.press('Escape'); await wait(600);
    s = await st(page); check(s.state === 'closed' && s.menu === 'home', `desktop: Esc closes the book to the menu, which stays (${s.state}, menu ${s.menu})`);
    check(errors.length === 0, `desktop: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON, SEEN);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await wait(3000);
    await page.tap('#lk-load .lk-pmore'); await wait(800);
    const r = await row(page, true);
    check(r === 'CHART LOGBOOK ALBUM CONTROLS SETUP', `phone: the ⋯ list reads ${r}`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/album-phone-list.png` });
    await page.tap('#lk-load .lk-link[data-go=album]');
    await page.waitForFunction(() => document.querySelector('.lk-album')?.dataset.state === 'open', null, { timeout: 15000 });
    await wait(500);
    let s = await st(page);
    check(s.form === 'one' && s.tabs.length === 2 && s.mounts.length === 2, `phone: the Album is one page at a time, two pictures (${s.form}; ${s.mounts})`);
    await page.tap('.lk-album [data-pic=emerald]'); await wait(500);
    s = await st(page); check(s.full && s.pills.length === 1 && s.pills[0][0] === 'desktop', `phone: a still with no phone file shows the Desktop pill only (${JSON.stringify(s.pills)})`);
    check(errors.length === 0, `phone: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
