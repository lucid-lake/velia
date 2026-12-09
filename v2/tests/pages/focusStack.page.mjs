// The input focus stack on the real v2 page (src/ui/focusStack.js): one layer has each key.
//   - the entrance: the map behind the panel is the top layer over the menu; D pans it
//   - a radiogroup keeps its arrows only where the markup says so (data-own-keys)
//   - the book over the chart: the arrows and W A S D turn the book, the map does not move, nothing else hears them; Esc closes the
//     book only (the menu stays), then the map pans again
//   - in play: the boat is the base; the book open in play swallows Space and the arrows (the rudder stays); Esc closes it
//   - the T wheel: a held T opens it as the top layer; Esc closes it and the Menu stays shut
//   - Esc with nothing above the boat opens the Menu; Esc again closes it
// The node half: v2/tests/focusStack.test.mjs (the matrix).
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/focusStack.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const wait = (page, ms) => page.waitForTimeout(ms);

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.logbook && window.__velia.m4.front && window.__velia.m4.ui?.services?.get('liveChart'), null, { timeout: 240000 });
  await wait(page, 1200);
  const snap = () => page.evaluate(() => {
    const c = window.__velia.m4.ui.services.get('liveChart'), B = window.__velia.boat?.sim, L = document.querySelector('.lk-log'), F = window.__velia.focus;
    return { cx: c.state.view.cx, cz: c.state.view.cz, rudder: B?.ctl?.rudder ?? 0, sheet: B?.hand?.sheet ?? 0, top: F.top(), stack: F.stack(), book: L?.dataset.state, section: L?.dataset.section, spread: L?.dataset.spread, load: window.__veliaLoading.state };
  });
  const hold = async (code, ms = 500) => { await page.keyboard.down(code); await wait(page, ms); await page.keyboard.up(code); };

  // the entrance: the map over the menu
  let a = await snap();
  check(a.top === 'map' && a.stack.includes('menu'), `the entrance: the map is the top layer over the menu (${a.stack.join(' > ')})`);
  const groups = await page.evaluate(() => [...document.querySelectorAll('[role=radiogroup]')].map((g) => g.getAttribute('data-own-keys')));
  const silent = groups.filter((k) => !(k ?? '').split(/\s+/).includes('arrows'));   // a group may keep more keys beside its arrows (the stats panel's quality strip: Space, Enter, Home, End)
  check(groups.length > 0 && silent.length === 0, `every radiogroup on the page says it keeps its arrows (${groups.length} groups, ${silent.length} without the word: opt-in, never implied by the role)`);
  await hold('KeyD'); let b = await snap();
  check(b.cx - a.cx > 30, `D pans the map east (${(b.cx - a.cx).toFixed(1)} m)`);

  // the book over the chart
  await page.click('#lk-load .lk-link[data-go=logbook]');
  await page.waitForFunction(() => document.querySelector('.lk-log')?.dataset.state === 'open', null, { timeout: 8000 }).catch(() => {});
  await wait(page, 400);
  a = await snap();
  check(a.book === 'open' && a.top === 'book', `the book opens over the chart as the top layer (${a.stack.join(' > ')})`);
  await page.evaluate(() => { window.__heard = 0; window.__hl = (e) => { if (/^(Key[WASD]|Arrow|Space)/.test(e.code)) window.__heard++; }; addEventListener('keydown', window.__hl); });
  const sections = [a.section];
  for (const code of ['ArrowDown', 'KeyS', 'ArrowUp', 'KeyW', 'ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA']) { await hold(code, 250); sections.push((await snap()).section); }
  b = await snap();
  const heard = await page.evaluate(() => window.__heard);
  check(Math.abs(b.cx - a.cx) < 0.5 && Math.abs(b.cz - a.cz) < 0.5, `the map does not move under the book (${(b.cx - a.cx).toFixed(2)}, ${(b.cz - a.cz).toFixed(2)} m)`);
  check(sections[1] !== sections[0] && sections[2] !== sections[1] && sections[3] === sections[1] && sections[4] === sections[0], `↓ and S turn to the next section, ↑ and W back (${sections.slice(0, 5).join(' → ')})`);
  check(heard === 0, `no other listener hears the book's keys (${heard})`);
  await page.keyboard.press('Escape'); await wait(page, 600);
  a = await snap();
  check(a.book !== 'open' && a.load === 'home' && a.top === 'map', `Esc: the book closes, the menu stays, the map is on top again (${a.book}, ${a.load}, ${a.stack.join(' > ')})`);
  await hold('KeyA'); b = await snap();
  check(a.cx - b.cx > 30, `after the book, A pans the map west again (${(a.cx - b.cx).toFixed(1)} m)`);

  // in play
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 20000 });
  await wait(page, 2500);
  a = await snap();
  check(a.top === 'menu-open' || a.stack.every((id) => ['menu-open', 'switchKey', 'tessie'].includes(id)), `in play: only base layers (${a.stack.join(' > ')})`);
  await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.open()); await wait(page, 500);
  a = await snap();
  await page.keyboard.down('ArrowLeft'); await page.keyboard.press('Space'); await wait(page, 400); await page.keyboard.up('ArrowLeft');
  b = await snap();
  check(a.top === 'book' && Math.abs(b.rudder - a.rudder) < 0.05, `the book in play: the arrows and Space are the book's, the rudder stays (${a.rudder.toFixed(3)} → ${b.rudder.toFixed(3)})`);
  await page.keyboard.press('Escape'); await wait(page, 500);
  a = await snap();
  check(a.book !== 'open' && a.load === 'gone', `Esc closes the book only; the Menu stays shut (${a.book}, ${a.load})`);
  await page.keyboard.down('KeyA'); await wait(page, 400); b = await snap(); await page.keyboard.up('KeyA');
  check(Math.abs(b.rudder - a.rudder) > 0.02, `the helm answers A again at once (${a.rudder.toFixed(3)} → ${b.rudder.toFixed(3)})`);

  // the T wheel
  const listed = await page.evaluate(() => window.__velia.m4.ui.services.get('activities')?.stats?.().listed?.length ?? 0);
  if (listed >= 2) {
    await page.keyboard.down('KeyT'); await wait(page, 400);
    a = await snap();
    check(a.top === 'switch', `a held T: the wheel is the top layer (${a.stack.join(' > ')})`);
    await page.keyboard.press('Escape'); await page.keyboard.up('KeyT'); await wait(page, 400);
    b = await snap();
    check(b.top !== 'switch' && b.load === 'gone', `Esc closes the wheel; the Menu stays shut (${b.stack.join(' > ')}, ${b.load})`);
  } else console.log('SKIP  the T wheel: one activity listed here');

  // Esc opens the Menu, Esc closes it
  await page.keyboard.press('Escape'); await wait(page, 700);
  a = await snap();
  check(a.load === 'menu' && a.stack.includes('menu'), `Esc in play: the Menu card, a layer of the stack (${a.load}, ${a.stack.join(' > ')})`);
  await page.keyboard.press('Escape'); await wait(page, 300);
  b = await snap();
  check(!b.stack.includes('menu'), `Esc: the Menu closes and leaves the stack as its fade starts (${b.stack.join(' > ')})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
