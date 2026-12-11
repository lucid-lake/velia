// The keys panel on the real v2 page (v2/ui/keyHelp.js; H a global of src/ui/focusStack.js):
//   - the first card and loading: no panel, no tab; in play on a first visit: open, the boat's rows
//   - H closes it to the tab and opens it again; the tab stands in the same spot in both states; a reload keeps it closed; a click on
//     the tab opens it; the tab never takes the focus, so Space still tacks
//   - independent of the cockpit: the fold tab, Clear and the helm view leave it as it was
//   - the rows follow the top layer: the binoculars, the Menu's map; a book over the live lake keeps the panel out of the boat's way, H over
//     it changes nothing (the panel is out of the way) and the book stays; S in the book turns to its next section and the map does not move; Esc closes the layer,
//     never the panel
//   - a page over the live lake (Setup, Keys, the Logbook): out of the way, then back as it was
//   - reduced motion: no transform; a finger-only phone (?profile=input:touch,form:phone): no plate, no tab in the DOM (a tablet keeps the desktop's: tabletCockpit.page.mjs)
// Stills (KEYHELP_STILLS=<dir>): the panel open in Sail, closed to its tab, the Logbook over the live lake, each 1280 x 720.
// Run by `npm run test:pages:v2 -- keyHelp`, or node v2/tests/pages/keyHelp.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const STILLS = process.env.KEYHELP_STILLS ?? null;
if (STILLS) mkdirSync(STILLS, { recursive: true });
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, autoReef: false })); localStorage.removeItem('lakeshore.keyhelp.v1'); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } };
const wait = (page, ms) => page.waitForTimeout(ms);
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const snap = (page) => page.evaluate(() => {
  const el = document.getElementById('lk-help'), tab = document.querySelector('button.lk-help-tab:not(.st)');
  const shown = (e) => !!e && !e.classList.contains('gone') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  const b = tab?.getBoundingClientRect();
  const H = window.__velia.m4?.ui?.keyHelp;
  return { el: !!el, tab: !!tab, plate: shown(el) && !el.hidden, tabShown: shown(tab), open: H?.isOpen, ctx: H?.context, rows: el ? [...el.querySelectorAll('dt')].map((d) => d.dataset.row).join(' ') : '',
    tabBox: b ? [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] : null, glyph: tab?.querySelector('path')?.getAttribute('d') ?? null, label: tab?.getAttribute('aria-label'),
    stack: window.__velia.focus.stack().join(' > '), load: window.__veliaLoading?.state, book: document.querySelector('.lk-log')?.dataset.state, folded: !!window.__velia.m4?.ui?.services?.get('calm')?.folded,
    plateBox: el ? (() => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.right), Math.round(r.bottom)]; })() : null };
});
const shot = async (page, name) => { if (STILLS) await page.screenshot({ path: join(STILLS, `${name}.png`) }); };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(PERSON); await ctx.addInitScript(SEEN);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0&kayaks=0&birth=fannette`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.keyHelp && window.__velia.m4.front, null, { timeout: 240000 });
  await wait(page, 800);
  let s = await snap(page);
  check(!s.plate && !s.tabShown, `the first card: no panel, no tab (${JSON.stringify({ plate: s.plate, tab: s.tabShown, load: s.load })})`);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 20000 });
  await wait(page, 2500);
  s = await snap(page);
  check(s.plate && s.tabShown && s.open === true && s.ctx === 'boat', `in play, first visit: open, the boat's rows (${s.ctx}: ${s.rows})`);
  check(s.rows === 'steer main jib furl tack view throttle nav anchor moor mark', `the rows: STEER MAIN JIB SAILS UP TACK/GYBE VIEW THROTTLE NAV ANCHOR MOOR TARGET (${s.rows})`);
  { const r = await page.evaluate(() => { const el = document.getElementById('lk-help'), tab = document.querySelector('button.lk-help-tab:not(.st)'), st = document.querySelector('button.lk-help-tab.st');
    return { title: tab?.hasAttribute('title') || st?.hasAttribute('title'), tag: /PRO/.test(el.textContent) }; });
    check(!r.title && !r.tag, `no browser title on the two buttons (the page's pill names them), no PRO tag (${JSON.stringify(r)})`);
    const tb = await page.evaluate(() => { const b = document.querySelector('button.lk-help-tab:not(.st)').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await page.mouse.move(tb[0], tb[1]); await wait(page, 500);
    const pill = await page.evaluate(() => { const t = document.querySelector('.lk-ntag'); return t && !t.hidden ? t.textContent : null; });
    check(pill === 'Keys · H', `a hover on the H button: the pill "Keys · H" (${pill})`);
    await page.mouse.move(640, 300); await wait(page, 200); }
  const tgt = await page.evaluate(() => { const dt = document.querySelector('#lk-help dt[data-row="mark"]'), dd = dt?.nextElementSibling; return dt ? { word: dt.textContent, cap: dd.textContent, mouse: !!dd.querySelector('kbd svg.ms'), tt: getComputedStyle(dt).textTransform } : null; });
  check(!!tgt && tgt.word === 'target' && tgt.tt === 'uppercase' && tgt.cap === '2×' && tgt.mouse, `TARGET: a mouse cap "2×" (${JSON.stringify(tgt)})`);
  check(/M2\.5 2\.5/.test(s.glyph ?? '') && s.label === 'Close the keys panel (H)', `the tab reads × while open ("${s.label}")`);
  const geo = () => page.evaluate(() => {
    const W = innerWidth, pr = document.createElement('i'); pr.style.cssText = 'position:fixed;right:var(--lk-mx);top:0;width:1px;height:1px'; document.body.append(pr); const mx = W - pr.getBoundingClientRect().right; pr.remove();
    const pl = document.getElementById('lk-help'), tb = document.querySelector('button.lk-help-tab:not(.st)');
    const rc = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
    const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
    const dials = [...document.querySelectorAll('.lk-puck, .lk-windpick, .lk-wind, .lk-dial, .lk-edgepair.right, .lk-view, .lk-calm-mark')].filter(vis).map((e) => ({ ...rc(e), n: e.className }));
    return { W, mx, plate: pl && vis(pl) ? rc(pl) : null, tab: rc(tb), dials };
  });
  const hit = (a, b) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
  for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(page, 700);
    const g = await geo();
    const edge = g.W - g.tab.r, same = g.plate && Math.abs(g.plate.r - g.W) < 0.5 && Math.abs(g.tab.r - g.W) < 0.5, gap = g.plate ? g.plate.y - g.tab.b : null;
    const caps = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#lk-help kbd')].map((k) => k.getBoundingClientRect().right)));
    check(Math.abs(caps - (g.W - g.mx)) <= 2, `${w} x ${h}: the caps' right edge is where the old legend's was, ${g.mx} px in (${(g.W - caps).toFixed(1)})`);
    const clash = g.dials.some((d) => hit(d, g.tab) || (g.plate && hit(d, g.plate)));
    check(g.plate && same && Math.abs(edge) < 0.5 && gap >= 6 && gap <= 8 && !clash, `${w} x ${h}: the plate and the button flush to the screen's right edge (${edge} px in), the button ${gap} px above the plate, no overlap with the dials (${JSON.stringify({ plate: g.plate, tab: g.tab, hits: g.dials.filter((d) => hit(d, g.tab) || (g.plate && hit(d, g.plate))) })})`);
  }
  await page.setViewportSize({ width: 1280, height: 720 }); await wait(page, 600);
  s = await snap(page);
  check(s.tabBox && s.tabBox[2] === 36 && s.tabBox[3] === 36, `the button is 36 x 36 (${s.tabBox})`);
  const ink = await page.evaluate(() => { const dt = document.querySelector('#lk-help dt'), kbd = document.querySelector('#lk-help kbd'); return { dt: getComputedStyle(dt).color, kbd: getComputedStyle(kbd).color, fs: parseFloat(getComputedStyle(dt).fontSize), bg: getComputedStyle(document.getElementById('lk-help')).backgroundColor }; });
  check(ink.fs >= 15 && /0\.84\)$/.test(ink.dt) && /0\.94\)$/.test(ink.kbd) && /0\.3\d*\)$/.test(ink.bg), `legible: 15 px words at 84 % ink, caps at 94 %, on the 35 % navy glass (${JSON.stringify(ink)})`);
  await shot(page, '1-open-sail');
  const tab0 = s.tabBox;

  // H closes it to the tab, and opens it again; the tab never moves
  await page.keyboard.press('KeyH'); await wait(page, 400);
  s = await snap(page);
  check(!s.plate && s.tabShown && s.open === false && /M3 2v8/.test(s.glyph ?? '') && s.label === 'Open the keys panel (H)', `H: closed to the tab, which reads H (${s.label})`);
  check(JSON.stringify(s.tabBox) === JSON.stringify(tab0), `the tab in the same spot in both states (${tab0} | ${s.tabBox})`);
  await shot(page, '2-closed-tab');
  check(!s.folded, 'H never folds the cockpit');
  await page.keyboard.press('KeyH'); await wait(page, 400);
  check((await snap(page)).open === true, 'H again: open');

  // a click on the tab closes it; the tab takes no focus, so Space still tacks (the round key)
  await page.click('button.lk-help-tab:not(.st)'); await wait(page, 400);
  s = await snap(page);
  const focus = await page.evaluate(() => document.activeElement?.className ?? '');
  check(s.open === false && !/lk-help-tab/.test(focus), `a click on the tab closes it and leaves no focus on it (${focus || 'body'})`);
  const tack0 = await page.evaluate(() => window.__velia.m4.ui.assist?.state?.kind ?? null);
  await page.keyboard.press('Space'); await wait(page, 150);
  const tack1 = await page.evaluate(() => ({ open: window.__velia.m4.ui.keyHelp.isOpen, kind: window.__velia.m4.ui.assist?.state?.kind ?? null }));
  check(tack1.open === false, `Space after the click is the game's, not the tab's (panel still closed; assist ${tack0} → ${tack1.kind})`);
  await page.click('button.lk-help-tab:not(.st)'); await wait(page, 400);
  check((await snap(page)).open === true, 'a click opens it again');

  // independent of the cockpit: the fold, Clear and the helm view leave it as it was
  await page.evaluate(() => window.__velia.m4.ui.station.foldTab.click()); await wait(page, 900);
  s = await snap(page); check(s.folded && s.plate, `the cockpit folded: the panel stays open (${s.folded}, ${s.plate})`);
  await page.evaluate(() => window.__velia.m4.ui.station.foldTab.click()); await wait(page, 900);
  await page.evaluate(() => window.__velia.m4.ui.calm.setPreset('clear')); await wait(page, 700);
  s = await snap(page); check(s.plate, 'Clear: the panel stays');
  await page.evaluate(() => window.__velia.m4.ui.calm.setPreset('full')); await wait(page, 500);
  await page.evaluate(() => window.__velia.m4.ui.views.set('helm')); await wait(page, 1200);
  s = await snap(page); check(s.plate && s.ctx === 'boat', 'the helm view: the panel stays, the same rows');
  await page.evaluate(() => window.__velia.m4.ui.views.set('follow')); await wait(page, 1000);

  // the binoculars
  await page.keyboard.press('KeyB'); await wait(page, 900);
  s = await snap(page);
  check(s.ctx === 'bino' && s.rows === 'bino', `the binoculars: lower B, no Esc row (Esc closes every card) (${s.ctx}: ${s.rows}; ${s.stack})`);
  await page.keyboard.press('Escape'); await wait(page, 900);
  s = await snap(page);
  check(s.ctx === 'boat' && s.open === true && s.load === 'gone', `Esc lowers them; the panel stays open on the boat's rows (${s.ctx}, ${s.load})`);

  // the Menu's map, a book over it
  await page.keyboard.press('Escape'); await wait(page, 900);
  s = await snap(page);
  check(s.load === 'menu' && s.ctx === 'map' && s.rows === 'map-move map-zoom' && s.plate, `the Menu: the map's rows over the card, no Esc row (${s.ctx}: ${s.rows}; ${s.stack})`);
  const map0 = await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return c ? [c.state.view.cx, c.state.view.cz] : null; });
  await page.click('#lk-load .lk-link[data-go=logbook]').catch(() => page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.open()));
  await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'open', null, { timeout: 8000 }).catch(() => {});
  await wait(page, 600);
  s = await snap(page);
  const lakeBook = await page.evaluate(() => document.documentElement.hasAttribute('data-lake-page'));
  if (lakeBook) check(s.book === 'open' && !s.plate && !s.tabShown, `a book over the live lake: the panel out of the way of the boat (${s.stack})`);
  else check(s.book === 'open' && s.ctx === 'book' && s.rows === 'book-page book-tab menu', `a book: page, tab, close (${s.ctx}: ${s.rows}; ${s.stack})`);
  await shot(page, '3-logbook');
  const o0 = s.open;
  await page.keyboard.press('KeyH'); await wait(page, 400);
  s = await snap(page);
  if (lakeBook) check(s.open === o0 && s.book === 'open', `H over the book (the panel out of the way) changes nothing; the book stays (${o0} → ${s.open}, ${s.book})`);
  else { check(s.open === !o0 && s.book === 'open', `H over the book toggles the panel and the book stays (${o0} → ${s.open}, ${s.book})`); await page.keyboard.press('KeyH'); await wait(page, 300); }
  const sp0 = await page.evaluate(() => document.querySelector('.lk-log')?.dataset.section ?? null);
  await page.keyboard.press('KeyS'); await wait(page, 500);
  const sp1 = await page.evaluate(() => document.querySelector('.lk-log')?.dataset.section ?? null);
  const map1 = await page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return c ? [c.state.view.cx, c.state.view.cz] : null; });
  check(sp1 !== sp0 && (!map0 || (Math.abs(map1[0] - map0[0]) < 0.5 && Math.abs(map1[1] - map0[1]) < 0.5)), `S turns the book to its next section; the map does not move (${sp0} → ${sp1}; ${JSON.stringify([map0, map1])})`);
  await page.keyboard.press('Escape'); await wait(page, 700);
  s = await snap(page);
  check(s.book !== 'open' && s.open === true && s.load === 'menu', `Esc closes the book, never the panel (${s.book}, ${s.open}, ${s.load})`);

  // a page over the live lake: out of the way, then back as it was
  await page.click('#lk-load .lk-link[data-go=settings]').catch(() => {});
  await wait(page, 900);
  const lake = await page.evaluate(() => document.documentElement.hasAttribute('data-lake-page'));
  s = await snap(page);
  if (lake) check(!s.plate && !s.tabShown, `Setup over the live lake: no panel over the boat (${s.plate}, ${s.tabShown})`);
  else console.log('SKIP  Setup over the live lake: not on this page');
  await page.keyboard.press('Escape'); await wait(page, 600); await page.keyboard.press('Escape'); await wait(page, 900);
  s = await snap(page);
  check(s.load === 'gone' && s.plate && s.open === true && s.ctx === 'boat', `back in play: the panel as it was (${s.load}, ${s.ctx})`);

  // a reload keeps it closed
  await page.keyboard.press('KeyH'); await wait(page, 300);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.keyHelp, null, { timeout: 240000 });
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 20000 });
  await wait(page, 1500);
  s = await snap(page);
  check(s.open === false && !s.plate && s.tabShown, `a reload keeps it closed, the tab there (${s.open})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();

  // reduced motion: no transform on the plate
  {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
    await c2.addInitScript(PERSON); await c2.addInitScript(SEEN);
    const p2 = await c2.newPage();
    await p2.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0&kayaks=0&noload=1&keyhelp=1`, { waitUntil: 'load' });
    await p2.waitForFunction(() => window.__velia?.m4?.ui?.keyHelp?.el, null, { timeout: 240000 });
    await p2.keyboard.press('KeyH'); await wait(p2, 300);
    const r = await p2.evaluate(() => { const cs = getComputedStyle(document.getElementById('lk-help')); return { t: cs.transform, tr: cs.transitionProperty }; });
    check((r.t === 'none' || r.t === '') && !/transform/.test(r.tr), `reduced motion: opacity only (${JSON.stringify(r)})`);
    await c2.close();
  }
  // a finger-only device: nothing in the DOM
  {
    const c3 = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    await c3.addInitScript(PERSON); await c3.addInitScript(SEEN);
    const p3 = await c3.newPage();
    const e3 = []; p3.on('pageerror', (e) => e3.push(String(e)));
    await p3.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0&kayaks=0&noload=1&profile=input:touch,form:phone`, { waitUntil: 'load' });
    await p3.waitForFunction(() => window.__velia?.m4?.ui?.keyHelp && window.__velia.boat?.sim?.t > 1, null, { timeout: 240000 });
    await wait(p3, 800);
    await p3.keyboard.press('KeyH'); await wait(p3, 300);
    const n = await p3.evaluate(() => document.querySelectorAll('#lk-help, button.lk-help-tab').length);
    check(n === 0 && e3.length === 0, `?profile=input:touch,form:phone: no plate, no tab in the DOM, H does nothing (${n}; ${e3.join(' | ') || 'no errors'})`);
    await c3.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
