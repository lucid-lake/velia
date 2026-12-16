// The menu card's activity legend on the real page (v2/ui/chart/panelPlan.js; the markup's half: v2/tests/menu-legend.test.mjs):
//   desktop   Sail, Tessie, Glider in one column, 48 px rows; Sail's sub-modes sit right under Sail's row on the term column; a pick lights
//             one row, moves its caption under it (quieter ink, clear of the next rule), reads its go word, and the go button does not move; ↑ ↓ Home End walk the rows and Enter
//             picks; the paint loop keeps aria-checked true to the pick; no name or line is cut
//             (the glider's course row sits under its strip, above the start; it and the flights' line move the go button by their own
//             heights only); Sail's strip as tall as Tessie's caption (and its air) needs, no more: the glider's second line is not on it;
//             nothing on the card sits above its title with any row picked
//   6 rows    three rows appended to the activity table (page.route on engine/activities.js: no card code): the legend folds into two
//             columns, the chosen one's line in the caption under it, a new row's go word, and the go button stays high on a 1280 x 720 card
//   iPad      (its UA, a finger) rows of 44 px or more; Sail's strip as tight as on a desktop; the Glider's flights' line on the course row's rule, a desktop's pitch under its crafts; the four page links keep 12 px between words (the divider 6 px from each) in the column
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
// Sail's strip under its sub-modes: as tall as the tallest caption an offered row shows plus its 8 px of air (panelPlan.js CAP_AIR), or
// the sub-modes' own height, so the gap from the sub-modes' line to the next row is what that leaves and no more
const tightGap = (picksH, capH) => Math.max(picksH, capH + 8) - picksH;
const near = (a, b, tol = 3) => Math.abs(a - b) <= tol;
try {
  {
    const { ctx, page, errors } = await open();
    let L = await read(page);
    const ids = L.rows.map((r) => r.id).join();
    check(L.legend === '1' && ids === 'halcyon,tessie,glider', `one column, the table's order (${L.legend}: ${ids})`);
    check(L.rows.every((r) => r.h >= 44), `rows of 44 px or more (${L.rows.map((r) => r.h).join(', ')})`);
    check(L.rows.every((r) => !r.cut.length), `no name or line cut (${JSON.stringify(L.rows.flatMap((r) => r.cut))})`);
    const sail = L.rows[0];
    check(!!L.picks && near(L.strip.y, sail.b) && near(L.strip.x, sail.text.x) && L.go.word === 'Set sail',
      `Sail chosen: its sub-modes right under its row, on the term column (strip ${JSON.stringify(L.strip)}, Sail ${JSON.stringify(sail)}), Set sail`);
    const go0 = L.go.y, strip0 = L.strip.h, sailGap = L.rows[1].y - L.picks.b, picksH = L.picks.h;
    check(!L.above.length, `Sail: nothing above the title (${L.above.join(', ')})`);
    // the glider's strip holds its three crafts and under them its flights, Arcade · Sim (controls, full ink like Sail's sub-modes)
    // across the card's whole width; Tessie's her
    // caption on the term column
    for (const [id, word, said, next, quiet] of [['tessie', 'Dive in', /^Swims in water 10\sm deep or more\.$/, 'glider', true], ['glider', 'Launch', /^Hang glider\s*Paraglider\s*Sailplane\s*Arcade\s*Sim$/, null, false]]) {
      await page.click(`#lk-load .lk-ledger [data-vb=${id}]`); await page.waitForTimeout(400);
      L = await read(page);
      const r = L.rows.find((x) => x.id === id);
      check(L.rows.filter((x) => x.on).map((x) => x.id).join() === id && r.tab === 0, `${id}: the one lit row and the tab stop`);
      check(!L.picks && L.cap && near(L.cap.y, r.b) && near(L.cap.x, quiet ? r.text.x : r.x) && said.test(L.cap.text), `${id}: its caption under its row (${JSON.stringify(L.cap)}; row ${r.b})`);
      const below = next ? L.rows.find((x) => x.id === next).y : (L.course ?? L.place).y;
      check(L.cap.b + 6 <= below, `${id}: the caption's last line clears the next rule by 6 px or more (caption ends ${L.cap.b}, next at ${below})`);
      if (quiet) check(L.cap.ink <= 0.75, `${id}: the caption in a quieter ink than the row's line (${L.cap.ink})`);
      if (id === 'tessie') check(near(sailGap, tightGap(picksH, L.cap.h), 2) && L.strip.h === strip0,
        `Sail's rows tight: the sub-modes' line to Tessie's row ${sailGap} px (${tightGap(picksH, L.cap.h)} from Tessie's caption), her strip as Sail's (${L.strip.h}, ${strip0})`);
      check(!L.above.length, `${id}: nothing above the title (${L.above.join(', ')})`);
      // the glider adds its flights' line to its strip and its course row under it, above the start: the go button moves down by those
      // heights, no more
      const extra = id === 'glider' ? (L.course?.h ?? -1) + L.strip.h - strip0 : 0;
      if (id === 'glider') check(!!L.course && L.course.y >= L.cap.b && L.course.b <= L.place.y && L.course.y > L.rows.at(-1).b,
        `glider: its course row under its strip and above the start, not over the title (course ${JSON.stringify(L.course)}, strip ends ${L.cap.b}, start at ${L.place.y})`);
      else check(!L.course, `${id}: no course row`);
      check(L.go.word === word && L.go.y === go0 + extra, `${id}: the go button reads ${word} at y ${go0 + extra} (${L.go.word}, ${L.go.y})`);
    }
    await page.click('#lk-load .lk-ledger [data-vb=halcyon]'); await page.waitForTimeout(300);
    await page.focus('#lk-load .lk-ledger [data-vb=halcyon]');
    await page.keyboard.press('ArrowDown'); L = await read(page);
    check(L.focus === 'tessie' && L.rows.find((r) => r.id === 'halcyon').on, `↓ moves to Tessie without picking (${L.focus})`);
    await page.keyboard.press('End'); L = await read(page); const atEnd = L.focus;
    await page.keyboard.press('Enter'); await page.waitForTimeout(300); L = await read(page);
    check(atEnd === 'glider' && L.rows.find((r) => r.id === 'glider').on && L.go.word === 'Launch', `End: Glider; Enter picks it (${atEnd})`);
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
    check(L.go.y < 480, `the go button stays high (y ${L.go.y})`);
    await page.click('#lk-load .lk-ledger [data-vb=ski]'); await page.waitForTimeout(400); L = await read(page);
    check(L.go.word === 'Drop in' && /^Ski, the slopes above the lake$/.test(L.lgcap ?? '') && /Ski starts/.test(L.cap?.text ?? ''), `a new row's own go word, line and caption (${L.go.word}; ${L.lgcap}; ${L.cap?.text})`);
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ ipad: true });
    const L = await read(page);
    check(L.legend === '1' && L.rows.length === 3 && L.rows.every((r) => r.h >= 44), `iPad: three rows of 44 px or more (${L.rows.map((r) => r.h).join(', ')})`);
    await page.tap('#lk-load .lk-ledger [data-vb=tessie]'); await page.waitForTimeout(400);
    const T = await read(page), gap = L.rows[1].y - L.picks.b;
    check(near(gap, tightGap(L.picks.h, T.cap.h), 2), `iPad: Sail's rows tight, the sub-modes' line to Tessie's row ${gap} px (${tightGap(L.picks.h, T.cap.h)} from Tessie's caption)`);
    const links = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return [e.textContent.trim(), Math.round(b.left), Math.round(b.right)]; }));
    const gaps = links.slice(1).map((l, i) => l[1] - links[i][2]);
    // the Glider: its flights' 44 px line ends on the course row's rule (its own slack under the words is the air; no 30 px hole)
    await page.tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
    const G = await read(page), fms = await page.evaluate(() => Math.round(document.querySelector('#lk-load .lk-row.plan > .tcap.craft > .fms').getBoundingClientRect().bottom));
    check(G.course && G.course.y - fms >= 0 && G.course.y - fms <= 4, `iPad: the Glider's Arcade/Sim line ends on the course row (${G.course?.y - fms} px between)`);
    // its crafts' words and its flights' a desktop's line apart (36 px), not two 44 px lines
    const pitch = await page.evaluate(() => { const mid = (e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2; };
      return Math.round(mid(document.querySelector('#lk-load .lk-row.plan > .tcap.craft .lk-fm')) - mid(document.querySelector('#lk-load .lk-row.plan > .tcap.craft .lk-craft'))); });
    check(pitch >= 34 && pitch <= 38, `iPad: the Glider's crafts to Arcade ${pitch} px, a desktop's pitch`);
    check(links.length === 4 && gaps.every((g) => g >= 12) && links.at(-1)[2] <= L.place.x + L.place.w + 1, `iPad: the page links keep 12 px or more between words, inside the card's column (${links.map((l) => l[0]).join(' | ')}: ${gaps.join(', ')})`);
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${String(e).slice(0, 400)}`); fails++; }
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
