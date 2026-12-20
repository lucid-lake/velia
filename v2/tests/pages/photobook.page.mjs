// The Photobook on the real v2 page: the menu card's row, the book over the menu, the full-screen view, the downloads, the phone's list.
//   desktop 1280 x 720   the row reads SETUP KEYS PHOTOBOOK LOGBOOK; PHOTOBOOK opens the book in Setup's place, on the left, using the height, with the
//                        live lake on the right (the chart out, the Menu card aside) and the boat framed beside it; tabs Emerald Bay, South
//                        Lake, Zephyr Cove, Sand Harbor, Tahoe City, After dark (a place with no still has none); a place's three pictures on one full page (Zephyr Cove; Emerald Bay's four go two to a page): a large print on top, a pair
//                        beneath, each tilted a little with its caption beneath; no header (the tab names the place); only the visible
//                        prints are requested; Enter opens a picture full screen, the arrow keys walk the pictures, Esc steps
//                        back to the book, Esc closes it to the menu (still open, the chart back); the Desktop pill saves a file named with its size
//   phone 844 x 390      Photobook is in the ⋯ list after Logbook; it opens full screen, one large print a page; a still with no phone file shows
//                        the Desktop pill only
// STILLS_SHOT_DIR: evidence stills (the book open, a picture full screen with its pills, the phone's list, the phone's page).
// Run by `npm run test:pages:v2 -- photobook`, or node v2/tests/pages/photobook.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { lakeBehind, beside } from './lakeBehind.mjs';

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
const st = (page) => page.evaluate(() => { const a = document.querySelector('.lk-photobook'); return { state: a?.dataset.state, section: a?.dataset.section, full: a?.hasAttribute('data-full'), form: a?.dataset.form, scene: document.documentElement.hasAttribute('data-lake-page'), over: document.getElementById('lk-load')?.dataset.over ?? '',
  book: (() => { const r = a?.querySelector('.lb-book')?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null; })(), card: (() => { const c = document.querySelector('#lk-load .lk-card'); return c ? +getComputedStyle(c).opacity : null; })(),
  prints: [...(a?.querySelectorAll('.pb-print') ?? [])].map((p) => { const r = p.getBoundingClientRect(), m = getComputedStyle(p).transform; return { w: p.offsetWidth, h: p.offsetHeight, x: r.left, y: r.top, rot: m === 'none' ? 0 : Math.atan2(new DOMMatrix(m).b, new DOMMatrix(m).a) * 180 / Math.PI }; }),
  tabs: [...(a?.querySelectorAll('[role=tab]') ?? [])].map((t) => t.dataset.tab), mounts: [...(a?.querySelectorAll('[data-pic]') ?? [])].map((m) => m.dataset.pic),
  menu: window.__velia?.m4?.front?.home?.state, shown: document.querySelector('.lk-photobook .pb-img')?.getAttribute('src') ?? '', geo: document.querySelector('.lk-photobook .pb-geoline')?.innerText ?? '',
  pills: [...(a?.querySelectorAll('.pb-pill') ?? [])].map((p) => [p.dataset.dl, p.getAttribute('download'), p.getAttribute('aria-label')]) }; });
const row = (page, touch) => page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length && getComputedStyle(b).display !== 'none').map((b) => [b.getBoundingClientRect(), b.innerText.replace(/\s+/g, ' ').trim().toUpperCase()])
  .sort((p, q) => p[0].top - q[0].top || p[0].left - q[0].left).map((p) => p[1]).join(' '));

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [], thumbs = [];
    page.on('pageerror', (e) => errors.push(String(e))); page.on('request', (r) => { if (/\/brand\/photobook\//.test(r.url())) thumbs.push(r.url().split('/').pop()); });
    await page.addInitScript(PERSON, SEEN);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0&arrival=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await wait(1500);
    check(thumbs.length === 0, `desktop: no thumb is fetched before the Photobook opens (${thumbs.length})`);
    check((await row(page)) === 'SETUP KEYS PHOTOBOOK LOGBOOK', `desktop: the row is SETUP KEYS PHOTOBOOK LOGBOOK (${await row(page)})`);
    await page.click('#lk-load .lk-link[data-go=photobook]');
    await page.waitForFunction(() => document.querySelector('.lk-photobook')?.dataset.state === 'open', null, { timeout: 15000 });
    await wait(500);
    let s = await st(page);
    check(JSON.stringify(s.tabs) === JSON.stringify(['emerald', 'south', 'zephyr', 'sand', 'tahoe', 'dark']), `desktop: a tab for every place with a still: Emerald Bay, South Lake, Zephyr Cove, Sand Harbor, Tahoe City, After dark (${s.tabs})`);
    check(s.menu === 'home' && s.form === 'page' && s.scene && s.over === 'photobook' && s.card === 0, `desktop: the book is open from the menu over the live lake, the chart out and the Menu card aside (${JSON.stringify({ m: s.menu, f: s.form, scene: s.scene, over: s.over, card: s.card })})`);
    await wait(1500); { const b = await lakeBehind(page); check(beside(b), `desktop: the boat framed right of the book (hull x ${b.boatX} px, book right ${b.right} px)`); }   // the camera's turn eased in
    const [bl, bt, br, bb] = s.book ?? [0, 0, 1280, 0];
    check(bl > 20 && bl < 90 && br <= 1280 * 0.58 && bt < 60 && bb > 690, `desktop: the book sits in Setup's place, left, the whole height, the right ${Math.round(100 - br / 12.8)} % of the screen left to the lake (${s.book?.map(Math.round)})`);
    const loaded = await page.evaluate(() => [...document.querySelectorAll('.lk-photobook .pb-print img')].map((i) => i.complete && i.naturalWidth > 0));
    const others = thumbs.filter((f) => !/thumb-(emerald|tessie|rainbow)\./.test(f));
    const pager = await page.evaluate(() => document.querySelectorAll('.lk-photobook .lb-pg').length);
    check(s.mounts.join() === 'emerald,tessie,rainbow' && loaded.length === 3 && loaded.every(Boolean) && others.length === 0 && pager > 0, `desktop: Emerald Bay's seven pictures over three pages, the first page's three loaded with a pager, and no other picture's print requested (${s.mounts}; ${loaded}; ${others}; pager ${pager})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/photobook-open.png` });
    await page.keyboard.press('ArrowDown'); await wait(250);
    s = await st(page);
    check(s.section === 'south' && s.mounts.join() === 'skirun,lakeside', 'South Lake opens on its two signatures');
    await page.keyboard.press('ArrowRight'); await wait(400);
    s = await st(page);
    check(s.mounts.join() === 'glidepara,skylift', 'the paraglider and dawn balloon share the second page');
    await page.keyboard.press('ArrowDown'); await wait(400);
    s = await st(page);
    check(s.section === 'zephyr' && s.mounts.join() === 'zephyr,glidecove,skycross', 'Zephyr Cove has three prints');
    const [hero, pa, pb] = s.prints;
    check(s.prints.length === 3 && hero.w >= 420 && pa.w >= 250 && pb.w >= 250 && hero.w > pa.w && hero.y < pa.y - 150 && Math.abs(pa.y - pb.y) < 12 && pb.x - pa.x > 200 && s.prints.every((p) => Math.abs(p.rot) > 0.05 && Math.abs(p.rot) <= 1.5), `desktop: a large print on top, a pair beneath it, each tilted at most 1.5° (${JSON.stringify(s.prints.map((p) => [p.w, Math.round(p.x), Math.round(p.y), +p.rot.toFixed(2)]))})`);
    const fill = await page.evaluate(() => { const b = document.querySelector('.lk-photobook .lb-body').getBoundingClientRect(), last = [...document.querySelectorAll('.lk-photobook .pb-words')].reduce((m, w) => Math.max(m, w.getBoundingClientRect().bottom), 0), first = document.querySelector('.lk-photobook .pb-print').getBoundingClientRect().top; return { gap: Math.round(b.bottom - last + first - b.top), head: document.querySelectorAll('.lk-photobook .lb-ph').length, pager: document.querySelectorAll('.lk-photobook .lb-pg').length }; });
    check(fill.gap <= 60 && fill.head === 0 && fill.pager === 0, `desktop: the page is full, with no header and no pager on a one-page place (${JSON.stringify(fill)} px of bare paper above and below)`);
    const zf = await page.evaluate(() => ({ head: document.querySelectorAll('.lk-photobook .lb-ph').length, pager: document.querySelectorAll('.lk-photobook .lb-pg').length }));
    check(zf.head === 0 && zf.pager === 0, `desktop: no header and no pager on Zephyr Cove's one page (${JSON.stringify(zf)})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/photobook-zephyr.png` });
    await page.keyboard.press('ArrowUp'); await wait(250); await page.keyboard.press('ArrowUp'); await wait(250);
    await page.focus('.lk-photobook [data-pic=emerald]'); await page.keyboard.press('Enter'); await wait(500);
    s = await st(page);
    check(s.full && /emerald/.test(s.shown) && /EMERALD BAY/i.test(s.geo) && /38°57′ N 120°06′ W/.test(s.geo), `desktop: Enter opens Emerald Bay full screen with its place and coordinates (${s.shown}; ${s.geo.replace(/\s+/g, ' ')})`);
    check(s.pills.length === 1 && s.pills[0][0] === 'desktop' && /^velia-emerald-bay-fannette-\d+x\d+\.(webp|jpg)$/.test(s.pills[0][1]) && /^Download .*desktop wallpaper, \d+ by \d+$/.test(s.pills[0][2]), `desktop: one Desktop pill, named with its size, with an aria-label (${JSON.stringify(s.pills)})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/photobook-full.png` });
    const dl = page.waitForEvent('download', { timeout: 10000 }); await page.click('.lk-photobook .pb-pill[data-dl=desktop]');
    const d = await dl; check(/^velia-emerald-bay-fannette-\d+x\d+\.(webp|jpg)$/.test(d.suggestedFilename()), `desktop: the Desktop pill saves ${d.suggestedFilename()}`);
    await page.keyboard.press('ArrowRight'); await wait(300);
    s = await st(page); check(/tessie/.test(s.shown), `desktop: → shows the next picture (${s.shown})`);
    await page.keyboard.press('Escape'); await wait(400);
    s = await st(page); check(!s.full && s.state === 'open', `desktop: Esc steps back to the book (${s.state}, full ${s.full})`);
    await page.keyboard.press('Escape'); await wait(600);
    s = await st(page); check(s.state === 'closed' && s.menu === 'home' && !s.over, `desktop: Esc closes the book to the menu, which stays (${s.state}, menu ${s.menu}, over '${s.over}')`);
    await wait(500); s = await st(page); check(!s.scene && s.card === 1, `desktop: the chart and the Menu card are back (scene ${s.scene}, card ${s.card})`);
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
    check(r === 'CHART LOGBOOK PHOTOBOOK CONTROLS SETUP', `phone: the ⋯ list reads ${r}`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/photobook-phone-list.png` });
    await page.tap('#lk-load .lk-link[data-go=photobook]');
    await page.waitForFunction(() => document.querySelector('.lk-photobook')?.dataset.state === 'open', null, { timeout: 15000 });
    await wait(500);
    let s = await st(page);
    check(s.form === 'one' && s.tabs.length === 6 && s.mounts.length === 1 && s.prints[0]?.h >= 230, `phone: the Photobook is one large print a page (${s.form}; ${s.mounts}; ${s.prints.map((p) => `${p.w}x${p.h}`)})`);
    check(s.book && s.book[0] >= 0 && s.book[2] <= 844 && s.book[3] <= 390 && s.book[2] - s.book[0] > 780, `phone: the book fills the screen (${s.book?.map(Math.round)})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/photobook-phone.png` });
    const swipe = (sel, dx, dy = 0) => page.evaluate(([q, x, y]) => {   // one finger down at (400, 200), up at (400 + x, 200 + y)
      const n = document.querySelector(q);
      const send = (type, cx, cy) => {
        const t = new Touch({ identifier: 1, target: n, clientX: cx, clientY: cy });
        n.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] }));
      };
      send('touchstart', 400, 200); send('touchend', 400 + x, 200 + y);
    }, [sel, dx, dy]);
    await swipe('.lk-photobook .lb-spread', -120); await wait(500);
    s = await st(page); check(s.mounts.join() === 'tessie', `phone: a swipe left turns to the next page (${s.mounts})`);
    await swipe('.lk-photobook .lb-spread', 20, 150); await wait(300);
    s = await st(page); check(s.mounts.join() === 'tessie', `phone: a vertical drag turns nothing (${s.mounts})`);
    await swipe('.lk-photobook .lb-spread', 120); await wait(500);
    s = await st(page); check(s.mounts.join() === 'emerald', `phone: a swipe right turns back (${s.mounts})`);
    await page.tap('.lk-photobook [data-pic=emerald]'); await wait(500);
    s = await st(page); check(s.full && s.pills.length === 1 && s.pills[0][0] === 'desktop', `phone: a still with no phone file shows the Desktop pill only (${JSON.stringify(s.pills)})`);
    await swipe('.lk-photobook .pb-full', -120); await wait(500);
    s = await st(page); check(/tessie/.test(s.shown), `phone: a swipe left in the full-screen view shows the next picture (${s.shown})`);
    check(errors.length === 0, `phone: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
