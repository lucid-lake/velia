// Help › About on the real v2 page (2026-11-18: "Contact, Support and About should be consolidated into one page"). On a desktop at
// 1280 x 720 and 1280 x 650: Menu > Keys, then About in the Help nav; the nav holds Keys, Setup, What's new, Credits and About (the old guide,
// Contact and Support are gone), the address and the Ko-fi link are there, nothing scrolls, Send feedback sits under About and Esc steps back;
// About and Send feedback sit over the live lake as Setup does (ui/lakePage.js: no chart behind the card, the boat framed on the right).
// On a phone (844 x 390): About as two tabs, neither scrolls, the Help nav fits; Controls (the flat controls' picture) names the rings and
// the round key and fits with no scroll.
// Run by `npm run test:pages:v2 -- about`, or node v2/tests/pages/about.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { lakeBehind, beside, overLake } from './lakeBehind.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, hud: 'full' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PERSON = (s) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } };

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  for (const H of [720, 650]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: H } });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON, SEEN);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0&arrival=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await page.click('#lk-load .lk-link[data-go=keys]'); await wait(400);
    await page.click('#lk-load .hnav .hn[data-go=about]'); await wait(300);
    const ab = await page.evaluate(() => { const b = document.querySelector('#lk-load .pg.on .pg-b'); return { nav: [...document.querySelectorAll('#lk-load .hnav .hn')].map((n) => n.dataset.go), mail: document.querySelector('#lk-load .pg.on .mail')?.textContent,
      ko: document.querySelector('#lk-load .pg.on a[data-support]')?.dataset.support, over: b.scrollHeight - b.clientHeight, gone: !document.querySelector('#lk-load .pg[data-page=contact], #lk-load .pg[data-page=support]') }; });
    check(JSON.stringify(ab.nav) === JSON.stringify(['keys', 'settings', 'news', 'credits', 'about']) && ab.gone, `${H}: the Help nav (${ab.nav.join(' · ')}), no Contact or Support page`);
    check(ab.mail === 'contact@lucidlakelabs.com' && ab.ko === 'about', `${H}: About holds the address and the Ko-fi link (${ab.mail}, ${ab.ko})`);
    check(ab.over <= 1, `${H}: About fits, no scroll (${ab.over})`);
    await wait(1500); { const b = await lakeBehind(page); check(overLake(b) && beside(b), `${H}: About over the live lake, no chart, the boat right of the card (hull x ${b.boatX} px, card right ${b.right} px)`); }
    await page.click('#lk-load .pg.on [data-go=feedback]'); await wait(250);
    const fb = await page.evaluate(() => ({ page: document.querySelector('#lk-load .pg.on')?.dataset.page, lit: document.querySelector('#lk-load .hnav .hn[aria-current=page]')?.dataset.go }));
    check(fb.page === 'feedback' && fb.lit === 'about', `${H}: Send feedback sits under About (${JSON.stringify(fb)})`);
    check(overLake(await lakeBehind(page)), `${H}: Send feedback keeps the lake behind the card`);
    await page.keyboard.press('Escape'); await wait(250);
    check(await page.evaluate(() => document.querySelector('#lk-load .pg.on')?.dataset.page === 'about'), `${H}: Esc steps back to About`);
    check(errors.length === 0, `${H}: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await page.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON, SEEN);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front, null, { timeout: 240000 });
    await page.evaluate(() => document.querySelector('#lk-load .lk-pick[data-mode=sail]').click());
    await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 }); await wait(3000);
    await page.evaluate(() => window.__velia.m4.front.home.open()); await wait(800);
    for (const sel of ['#lk-load .lk-pmore', '#lk-load .lk-link[data-go=keys]', '#lk-load .hnav .hn[data-go=about]']) { await page.evaluate((q) => document.querySelector(q)?.click(), sel); await wait(400); }
    const ab = await page.evaluate(() => { const b = document.querySelector('#lk-load .pg.on .pg-b'), o = {}; o.velia = b.scrollHeight - b.clientHeight; const l = document.querySelector('#lk-load .hn-list'); o.nav = l.scrollHeight - l.clientHeight;
      o.tabs = [...document.querySelectorAll('#lk-load .pg.on [role=tab]')].filter((t) => t.getBoundingClientRect().width).length; return o; });
    await page.evaluate(() => document.querySelector('#lk-load .pg.on [data-tab=touch]')?.click()); await wait(250);
    const ab2 = await page.evaluate(() => { const b = document.querySelector('#lk-load .pg.on .pg-b'); return { touch: b.scrollHeight - b.clientHeight, mail: document.querySelector('#lk-load .pg.on .addr .mail')?.getBoundingClientRect().width > 0 }; });
    check(ab.tabs === 2 && ab.velia <= 1 && ab2.touch <= 1 && ab2.mail && ab.nav <= 1, `phone: About as two tabs, neither scrolls; the Help nav fits (${JSON.stringify({ ...ab, ...ab2 })})`);
    await page.evaluate(() => document.querySelector('#lk-load .hnav .hn[data-go=keys]')?.click()); await wait(400);
    const ctl = await page.evaluate(() => { const b = document.querySelector('#lk-load .pg.on .pg-b'); return { over: b.scrollHeight - b.clientHeight, text: [...document.querySelectorAll('#lk-load .pg.on .klegend li')].map((r) => r.innerText.replace(/\s+/g, ' ')).join(' | ') }; });
    check(ctl.over <= 1 && /steer ring/i.test(ctl.text) && /sheet ring/i.test(ctl.text) && /round key/i.test(ctl.text) && !/wheel|winch|lever/i.test(ctl.text), `phone: Controls names the phone's rings and round key, no scroll (${ctl.over}; ${ctl.text})`);
    check(errors.length === 0, `phone: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAIL` : 'all PASS');
process.exit(fails ? 1 : 0);
