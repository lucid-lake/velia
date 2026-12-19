// The menu card's activity legend on the real page (v2/ui/chart/panelPlan.js; the markup's half: v2/tests/menu-legend.test.mjs):
//   desktop   Sail, Tessie, Glider in one row of three equal columns (cartouche over name, 44 px or more), no name cut; the chosen
//             one's strip under the whole row: Sail's sub-modes, Tessie's caption (quieter ink, clear of the next rule), the glider's
//             crafts (Hang glider, Sailplane, Paraglider) with its course list under them and above the start; a pick lights one
//             column and reads its go word (Set sail, Dive in, Launch); the options read as the chosen
//             activity's (one segmented row, a caret under its column) and the starts are those the activity and mode can use; the arrows, Home and End walk the columns and Enter or Space picks; the paint loop keeps aria-checked
//             true to the pick; nothing on the card sits above its title with any column picked
//   6 rows    three rows appended to the activity table (page.route on engine/activities.js: no card code): the legend folds into two
//             columns, the chosen one's line in the caption under it, a new row's go word, and the go button stays high on a 1280 x 720 card
//   iPad      (its UA, a finger) columns of 44 px or more; the Glider's course tiles 44 px or more; the four page links
//             keep 12 px between words (the divider 6 px from each) in the column
// Run by `npm run test:pages:v2 -- menuLegend` (LAKESHORE_BASE set), or node v2/tests/pages/menuLegend.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const FAKE = `
for (const [id, label, sub, go] of [['kayak', 'Kayak', 'paddle the clear shallows', 'Paddle out'], ['helicopter', 'Helicopter', 'the whole lake from above', 'Lift off'], ['ski', 'Ski', 'the slopes above the lake', 'Drop in']])
  addActivity({ id, label, sub, caption: label + ' starts at your start.', go, feature: null, chunk: null, played: 'fake-' + id, under: 'sail' });`;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open({ ipad = false, fake = false } = {}) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  if (fake) await page.route(/\/engine\/activities\.js(\?.*)?$/, async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: `${await r.text()}\n${FAKE}` }); });
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
// the legend as laid out: each shown row's id, box and state; the strip (the pill's row), its words; the go button
const read = (page) => page.evaluate(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), b: Math.round(b.bottom) }; };
  const rows = [...document.querySelectorAll('#lk-load .lk-ledger [data-vb]')].filter((b) => b.getClientRects().length).map((b) => ({ id: b.dataset.vb, on: b.getAttribute('aria-checked') === 'true', tab: b.tabIndex, ...box(b),
    text: box(b.querySelector('.nm')), cut: [...b.querySelectorAll('.nm b, .nm i')].filter((t) => t.getClientRects().length && t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent) }));
  const strip = document.querySelector('#lk-load .lk-row.plan'), picks = strip?.querySelector('.v.picks'), cap = strip?.querySelector('.tcap');
  const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const go = document.querySelector('#lk-load .lk-links .lk-go');
  return { legend: document.querySelector('#lk-load .lk-plan')?.dataset.legend, rows, strip: strip ? box(strip) : null, picks: shown(picks) ? box(picks) : null,
    cap: shown(cap) ? { ...box(cap), text: cap.textContent, ink: +getComputedStyle(cap).opacity } : null,
    place: (() => { const p = document.querySelector('#lk-load .lk-ledger [data-lr=place]'); return p ? box(p) : null; })(),
    course: (() => { const p = document.querySelector('#lk-load .lk-ledger [data-lr=course]');
      return p && !p.hidden && p.getClientRects().length ? box(p) : null; })(), lgcap: (() => { const c = document.querySelector('#lk-load .lk-ledger .lgcap'); return shown(c) ? c.textContent : null; })(),
    go: go ? { ...box(go), word: go.textContent.trim() } : null, focus: document.activeElement?.dataset?.vb ?? null,
    // whatever is drawn on the card higher than its title (VELIA), the title's own boxes aside
    above: (() => { const card = document.querySelector('#lk-load .lk-card'), t = card?.querySelector('.lk-word'); if (!t) return ['no title'];
      const top = t.getBoundingClientRect().top;
      return [...card.querySelectorAll('*')].filter((e) => !e.contains(t) && shown(e) && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().top < top - 1)
        .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}${e.dataset.lr ? `[${e.dataset.lr}]` : ''}`); })() };
});
const near = (a, b, tol = 3) => Math.abs(a - b) <= tol;
// the glider's course list as laid out: its tiles' heights, the tiles' ids and any cut word
const courses = (page) => page.evaluate(() => { const l = document.querySelector('#lk-load .lk-ledger [data-lr=course]'); if (!l || l.hidden) return null;
  const tiles = [...l.querySelectorAll('[data-cs]')];
  return { flightSwitch: !!l.querySelector('.fms'), tiles: tiles.map((b) => Math.round(b.getBoundingClientRect().height)), ids: tiles.map((b) => b.dataset.cs),
    cut: tiles.flatMap((b) => [...b.querySelectorAll('.nm b, .nm i')].filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent)) }; });
async function checkCourses(page, touch = false) {
  for (const [index, [id, ids]] of [
    ['sailplane', 'free'],
    ['hang', 'narrows,pine-skim,tea-time,runway-18,free'],
    ['para', 'narrows,tea-time,runway-18,free'],
    ['sailplane', 'free'],
  ].entries()) {
    if (index > 0) {
      const button = page.locator('#lk-load .lk-craft[data-craft=' + id + ']');
      if (touch) await button.tap();
      else await button.click();
      await page.waitForTimeout(400);
    }
    const C = await courses(page);
    check(C?.ids.join() === ids && !C.flightSwitch && !C.cut.length && (!touch || C.tiles.every(h => h >= 44)),
      `${touch ? 'iPad' : 'desktop'} ${id} shows only compatible courses with readable labels (${JSON.stringify(C)})`);
  }
}

try {
  {
    const { ctx, page, errors } = await open();
    let L = await read(page);
    const ids = L.rows.map((r) => r.id).join();
    check(L.legend === '1' && ids === 'halcyon,tessie,glider', `one row, the table's order (${L.legend}: ${ids})`);
    check(L.rows.every((r) => r.y === L.rows[0].y) && L.rows.every((r) => near(r.w, L.rows[0].w, 2)) && L.rows.every((r, i) => !i || r.x >= L.rows[i - 1].x + L.rows[i - 1].w - 1),
      `three equal columns side by side (${L.rows.map((r) => `${r.x}+${r.w}@${r.y}`).join(', ')})`);
    check(L.rows.every((r) => r.h >= 44), `columns of 44 px or more (${L.rows.map((r) => r.h).join(', ')})`);
    check(L.rows.every((r) => !r.cut.length), `no name cut (${JSON.stringify(L.rows.flatMap((r) => r.cut))})`);
    const legendB = Math.max(...L.rows.map((r) => r.b));
    check(!!L.picks && L.strip.y >= legendB && near(L.strip.x, L.rows[0].x) && L.go.word === 'Set sail',
      `Sail chosen: its sub-modes under the row of columns (strip ${JSON.stringify(L.strip)}, legend ends ${legendB}), Set sail`);
    const go0 = L.go.y, strip0 = L.strip.h;
    // the second level reads as Sail's options, not more activities: one segmented row (three cells, each a small icon, no cartouche),
    // a caret on its top edge under Sail's column; the starts under it are those the mode can use (Cruise: no berth; Regatta: one fixed line)
    const opts = () => page.evaluate(() => { const plan = document.querySelector('#lk-load .lk-plan'), row = document.querySelector('#lk-load .lk-row.plan');
      return { on: plan.hasAttribute('data-opts'), caret: getComputedStyle(row, '::after').content !== 'none' && plan.hasAttribute('data-opts'), notch: plan.style.getPropertyValue('--lk-notch'),
        icons: document.querySelectorAll('#lk-load .lk-row.plan .lk-pick svg.op').length, carts: document.querySelectorAll('#lk-load .lk-row.plan .vg .cart').length,
        sts: [...document.querySelectorAll('#lk-load .sl [data-st]')].filter((b) => b.getClientRects().length).map((b) => b.dataset.st).join(), fixed: document.querySelector('#lk-load .sl .sfx')?.textContent ?? '' }; });
    let O = await opts();
    check(O.on && O.caret && O.notch === '16.67%' && O.icons === 3 && !O.carts && O.sts.split(',').length === 7,
      `Sail: its modes one segmented row of icons (no cartouche), the caret under Sail, every start (${JSON.stringify(O)})`);
    await page.click('#lk-load .lk-pick[data-mode=cruise]'); await page.waitForTimeout(400); O = await opts();
    check(O.sts && !O.sts.split(',').includes('harbour') && O.sts.split(',').length === 6, `Cruise: every start but the harbour's slip (${O.sts})`);
    await page.click('#lk-load .lk-pick[data-mode=regatta]'); await page.waitForTimeout(400); O = await opts();
    check(!O.sts && /race/i.test(O.fixed), `Regatta: no start to pick, one fixed line (${O.fixed})`);
    await page.click('#lk-load .lk-pick[data-mode=sail]'); await page.waitForTimeout(400);
    L = await read(page);
    check(!L.above.length, `Sail: nothing above the title (${L.above.join(', ')})`);
    for (const [id, word, said, quiet] of [['tessie', 'Dive in', /^Swims in water 10\sm deep or more\.$/, true], ['glider', 'Launch', /^Hang glider\s*Sailplane\s*Paraglider$/, false]]) {
      await page.click(`#lk-load .lk-ledger [data-vb=${id}]`); await page.waitForTimeout(400);
      L = await read(page);
      const r = L.rows.find((x) => x.id === id);
      check(L.rows.filter((x) => x.on).map((x) => x.id).join() === id && r.tab === 0, `${id}: the one lit column and the tab stop`);
      check(!L.picks && L.cap && L.cap.y >= legendB && near(L.cap.x, L.rows[0].x) && said.test(L.cap.text), `${id}: its strip under the row (${JSON.stringify(L.cap)}; legend ends ${legendB})`);
      const below = (L.course ?? L.place).y;
      check(L.cap.b + 6 <= below || !quiet, `${id}: the caption's last line clears the next rule by 6 px or more (caption ends ${L.cap.b}, next at ${below})`);
      if (quiet) check(L.cap.ink <= 0.75, `${id}: the caption in a quieter ink than the column's name (${L.cap.ink})`);
      check(!L.above.length, `${id}: nothing above the title (${L.above.join(', ')})`);
      const O2 = await opts();
      if (id === 'tessie') check(!O2.on && O2.sts && !O2.sts.split(',').includes('harbour') && !O2.sts.split(',').includes('tahoe-city'), `tessie: no option row, only her deep starts (${O2.sts})`);
      else check(O2.on && O2.notch === '83.33%', `glider: its crafts' row, the caret under Glider (${O2.notch})`);
      if (id === 'glider') {
        check(!!L.course && L.course.y >= L.cap.b - 1 && L.course.b <= L.go.y && L.place.h > 0,
          'Sailplane course list below the aircraft with the start row visible');
        await checkCourses(page);
      } else check(!L.course && L.strip.h === strip0, `${id}: no course list; its strip as tall as Sail's (${L.strip.h}, ${strip0})`);
      check(L.go.word.toLowerCase() === word.toLowerCase() && (id === 'glider' ? L.go.y > L.course.b : L.go.b <= 720), `${id}: the go button reads ${word}, on screen (${L.go.word}, y ${L.go.y}; Sail's ${go0})`);
    }
    await page.click('#lk-load .lk-ledger [data-vb=halcyon]'); await page.waitForTimeout(300);
    await page.focus('#lk-load .lk-ledger [data-vb=halcyon]');
    await page.keyboard.press('ArrowRight'); L = await read(page);
    check(L.focus === 'tessie' && L.rows.find((r) => r.id === 'halcyon').on, `→ moves to Tessie without picking (${L.focus})`);
    await page.keyboard.press('End'); L = await read(page); const atEnd = L.focus;
    await page.keyboard.press('Enter'); await page.waitForTimeout(300); L = await read(page);
    check(atEnd === 'glider' && L.rows.find((r) => r.id === 'glider').on && /^Launch$/i.test(L.go.word), `End: Glider; Enter picks it (${atEnd}, ${L.go.word})`);
    await page.keyboard.press('Home'); await page.keyboard.press('Space'); await page.waitForTimeout(300); L = await read(page);
    check(L.focus === 'halcyon' && L.rows[0].on, `Home and Space: Sail picked again (${L.focus})`);
    await page.evaluate(() => document.querySelector('#lk-load .lk-ledger [data-vb=tessie]').setAttribute('aria-checked', 'true'));
    await page.waitForTimeout(1300); L = await read(page);
    check(L.rows.filter((r) => r.on).map((r) => r.id).join() === 'halcyon', 'the paint loop keeps aria-checked true to the pick');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ fake: true });
    let L = await read(page);
    const ids = L.rows.map((r) => r.id).join();
    check(L.legend === '2' && ids === 'halcyon,tessie,glider,kayak,helicopter,ski', `six rows: two columns, appended in order (${L.legend}: ${ids})`);
    check(/^Sail, a 28 ft sloop$/.test(L.lgcap ?? '') && !!L.picks, `Sail's line in the caption, its sub-modes under the legend (${L.lgcap})`);
    check(L.rows.every((r) => !r.cut.length && r.h >= 42), `every name whole, rows of 42 px or more (${JSON.stringify(L.rows.flatMap((r) => r.cut))})`);
    check(L.go.b + 60 <= 720, `the go button and the page links under it on screen (the button ends at ${L.go.b})`);
    await page.click('#lk-load .lk-ledger [data-vb=ski]'); await page.waitForTimeout(400); L = await read(page);
    check(L.go.word === 'Drop in' && /^Ski, the slopes above the lake$/.test(L.lgcap ?? '') && /Ski starts/.test(L.cap?.text ?? ''), `a new row's own go word, line and caption (${L.go.word}; ${L.lgcap}; ${L.cap?.text})`);
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ ipad: true });
    const L = await read(page);
    check(L.legend === '1' && L.rows.length === 3 && L.rows.every((r) => r.h >= 44), `iPad: three columns of 44 px or more (${L.rows.map((r) => r.h).join(', ')})`);
    const links = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return [e.textContent.trim(), Math.round(b.left), Math.round(b.right)]; }));
    const gaps = links.slice(1).map((l, i) => l[1] - links[i][2]);
    await page.tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
    await checkCourses(page, true);
    check(links.length === 4 && gaps.every((g) => g >= 12) && links.at(-1)[2] <= L.place.x + L.place.w + 1, `iPad: the page links keep 12 px or more between words, inside the card's column (${links.map((l) => l[0]).join(' | ')}: ${gaps.join(', ')})`);
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${String(e).slice(0, 400)}`); fails++; }
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
