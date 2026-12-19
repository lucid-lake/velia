// The cards without the classic row and the in-play Menu card without a Resume step (owner, 2026-11-15; v2/ui/menuCard.js),
// on the real v2 page, at 1280 × 800 (mouse, keys) and 390 × 844 (touch; the landscape page turned on its side):
//   no "Play the classic version" row on the home card or the in-play Menu card (About has none either since 2026-11-19: launchGate.page.mjs)
//   the desktop panel (owner, 2026-11-18: "bring back the ENTER / RESUME button"): Set sail under the mode pill, a mode press selects,
//   Enter on a mode or Set sail starts it; in play Resume in the same place, the keyboard on it; the row SETUP KEYS PHOTOBOOK LOGBOOK
//   the phone card has no ENTER button; desktop: Sail is lit, arrows move the lit mode, Enter starts it; phone: no lit mode, Enter does nothing (owner 2026-11-17, desktop part of 2026-11-15's ruling reversed); the in-play Menu card shows no Resume pill, and a × at its top-right
//   desktop: one press on another mode enters it: the mode changes and the card closes; a phone plays Sail alone, so its Menu card
//   draws no Cruise or Regatta
//   a tap on the current mode, Esc, the × and a tap on the world outside the card each close it with the mode unchanged
//   the keyboard: the card opens on the lit mode; Enter on it closes the card, arrows + Enter on another mode enter it
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/menuCard.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  for (const [vn, opt] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
    const touch = !!opt.hasTouch;
    const ctx = await browser.newContext(opt);
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front, null, { timeout: 240000 });
    await page.waitForTimeout(800);
    const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
    const look = () => page.evaluate(() => {
      const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
      const root = document.getElementById('lk-load'), x = root.querySelector('.lk-x'), xr = x?.getBoundingClientRect(), cr = root.querySelector('.lk-card').getBoundingClientRect();
      return { state: root.dataset.state, open: window.__velia.m4.front.home.isOpen, mode: window.__velia.mode.now(),
        classic: [...root.querySelectorAll('.lk-sheet a, .lk-sheet button, .lk-links a, .lk-links button')].filter((el) => shown(el) && /classic/i.test(el.textContent)).length,
        go: shown(root.querySelector('.lk-go')), lit: [...root.querySelectorAll('.lk-pick[aria-checked=true]')].map((b) => b.dataset.mode).join(), x: shown(x), xCorner: !!xr && xr.right <= cr.right + 1 && xr.right > cr.right - 80 && xr.top >= cr.top - 1 && xr.top < cr.top + 60 };
    });
    const openMenu = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__velia.m4.front.home.isOpen, null, { timeout: 5000 }); await page.waitForTimeout(500); };
    const closed = () => page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 5000 }).then(() => true, () => false);

    // The full-screen chart supplies the desktop paper. The phone keeps its opaque cover and inset map.
    const cover = () => page.evaluate((phone) => {
      const card = document.querySelector('#lk-load .lk-card'), style = getComputedStyle(card);
      const title = card.querySelector('.lk-word'), ink = getComputedStyle(title).color;
      if (phone) return style.backgroundImage.includes('rgb(16, 28, 48)') && ink === 'rgb(244, 238, 223)'
        && title.getBoundingClientRect().bottom <= card.getBoundingClientRect().top + parseFloat(style.getPropertyValue('--mast'));
      const chart = document.querySelector('#lk-load > .lk-livechart:not([hidden])');
      if (!chart) return false;
      const wash = getComputedStyle(chart, '::after');
      return style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.boxShadow === 'none'
        && ink === 'rgb(23, 40, 68)' && wash.pointerEvents === 'none' && wash.backgroundImage.includes('linear-gradient')
        && parseFloat(wash.width) > card.offsetWidth;
    }, touch);
    check(await cover(), `${vn}: the title contrasts with the home chart`);
    const h = await look();
    check(h.state === 'home' && h.classic === 0 && h.go === !touch && h.lit === (touch ? '' : 'sail') && !h.x, `${vn}: the home card has no classic row, ${touch ? 'no ENTER button, no lit mode' : 'Set sail, Sail selected'}, no × (${JSON.stringify(h)})`);
    if (touch) { await page.tap('#lk-load .lk-pmore'); await page.waitForTimeout(250); }   // the phone card folds the row into its ⋯ menu (v2/ui/phoneCard.js)
    const row = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((b) => b.getClientRects().length && getComputedStyle(b).display !== 'none').map((b) => [b.getBoundingClientRect(), b.innerText.replace(/\s+/g, ' ').trim().toUpperCase()])
      .sort((p, q) => p[0].top - q[0].top || p[0].left - q[0].left).map((p) => p[1]).join(' '));
    check(row === (touch ? 'CHART LOGBOOK PHOTOBOOK CONTROLS SETUP' : 'SETUP KEYS PHOTOBOOK LOGBOOK'), `${vn}: the row is ${touch ? 'CHART LOGBOOK PHOTOBOOK CONTROLS SETUP' : 'SETUP KEYS PHOTOBOOK LOGBOOK (2026-11-18)'}, About is the foot link (${row})`);
    check(await page.evaluate(() => document.querySelector('#lk-load .lk-foot .lk-news')?.dataset.go === 'about' && /About/.test(document.querySelector('#lk-load .lk-foot .lk-news').textContent)), `${vn}: the foot's right link is About`);
    if (touch) {
      await page.tap('#lk-load .lk-pmore'); await page.waitForTimeout(200);   // the ⋯ menu closed again
      await page.keyboard.press('Enter'); await page.keyboard.press('Space'); await page.waitForTimeout(400);
      check((await look()).state === 'home', `${vn}: Enter and Space do not start a mode on a phone`);
      await press('#lk-load .lk-pick[data-mode=sail]');   // the home card: a tap on a mode enters it (home.js createEnter)
      check(await closed(), `${vn}: a tap on Sail on the home card enters it`);
    } else {
      const lit = async () => (await look()).lit;
      check(await page.evaluate(() => document.activeElement?.classList.contains('lk-go')), `${vn}: the keyboard starts on Set sail`);
      // the menu (2026-12-02): the activity row, then Just sail · Cruise · Regatta in drawn order, each sub-mode's plain line, one Tab
      // order down the panel; the go button names the pick in its own text (no CSS word)
      const menu = () => page.evaluate(() => {
        const R = document.getElementById('lk-load'), picks = [...R.querySelectorAll('.lk-ledger .lk-row.plan .lk-pick')];
        const tabs = [...R.querySelectorAll('.lk-ledger [data-vb][tabindex="0"], .lk-ledger .lk-pick, .lk-ledger [data-lr=place] [data-st][tabindex="0"], .lk-ledger [data-lr=cond]')].map((e) => (e.dataset.st ? 'place' : e.dataset.vb ?? e.dataset.mode ?? e.dataset.lr));
        return { picks: picks.map((b) => `${b.dataset.mode}:${b.textContent.trim()}`), titles: picks.map((b) => b.title || ''), desc: picks.map((b) => b.getAttribute('aria-description') || ''), order: tabs,
          go: R.querySelector('.lk-go .pq')?.textContent.trim(), goLabel: R.querySelector('.lk-go')?.getAttribute('aria-label'), after: getComputedStyle(R.querySelector('.lk-go .pq'), '::after').content,
          act: [...R.querySelectorAll('.lk-ledger [data-lr=vessel] [data-vb]')].map((b) => b.getAttribute('aria-label')).join('|'), group: R.querySelector('.lk-ledger [data-lr=vessel]')?.getAttribute('aria-label') };
      });
      const m0 = await menu();
      check(m0.picks.join() === 'sail:Just sail,cruise:Cruise,regatta:Regatta' && m0.order.join() === 'halcyon,sail,cruise,regatta,place,cond', `${vn}: the pill reads Just sail · Cruise · Regatta, after the activity row and before the start (${m0.picks.join()} / ${m0.order.join()})`);
      check(m0.titles.join('|') === '|Autopilot and music. Just watch.|Race other boats.' && m0.desc.join('|') === m0.titles.join('|'), `${vn}: Cruise and Regatta carry their plain line (${m0.titles.join(' | ')})`);
      check(m0.group === 'Activity' && m0.act === 'Sail, a 28 ft sloop|Tessie, the lake monster|Glider, silent flight over the lake', `${vn}: the activity row: Sail, a 28 ft sloop · Tessie, the lake monster · Glider, silent flight over the lake (${m0.group}: ${m0.act})`);
      check(/^set sail$/i.test(m0.go) && m0.goLabel === 'Set sail' && (m0.after === 'none' || m0.after === 'normal'), `${vn}: the go button reads Set sail in its own text (${m0.go}, ${m0.goLabel}, ::after ${m0.after})`);
      for (const [md, w] of [['cruise', 'Start cruise'], ['regatta', 'Start race'], ['sail', 'Set sail']]) {
        await press(`#lk-load .lk-pick[data-mode=${md}]`); await page.waitForTimeout(150);
        const g = await menu();
        check(g.go?.toLowerCase() === w.toLowerCase() && g.goLabel === w, `${vn}: ${md} picked, the go button reads ${w} (${g.go}, ${g.goLabel})`);
      }
      await press('#lk-load .lk-pick[data-mode=regatta]');
      check(await lit() === 'regatta' && (await look()).state === 'home', `${vn}: a press on Regatta selects it, still on the card (${await lit()})`);
      await page.focus('#lk-load .lk-pick[data-mode=cruise]'); await page.keyboard.press('Space'); await page.waitForTimeout(100);
      check(await lit() === 'cruise' && (await look()).state === 'home', `${vn}: Space on Cruise selects it (${await lit()})`);
      await page.focus('#lk-load .lk-pick[data-mode=sail]'); await page.keyboard.press('Enter');
      check(await closed() && (await look()).mode === 'sail', `${vn}: Enter on Sail selects and starts it`);
    }
    await page.waitForTimeout(1500);

    await openMenu();
    const m = await look();
    check(await cover(), `${vn}: the in-play chart keeps the same cover`);
    check(m.state === 'menu' && m.open && m.classic === 0 && m.go === !touch && m.x && m.xCorner, `${vn}: the Menu card: no classic row, ${touch ? 'no Resume' : 'Resume'}, a × at its top-right (${JSON.stringify(m)})`);
    if (!touch) check(/^resume$/i.test(await page.evaluate(() => document.querySelector('#lk-load .lk-go .pq')?.textContent.trim())), `${vn}: in play the go button reads Resume`);
    if (!touch) {
      // the sand rule: the go word is amber with navy ink in play, also under the keyboard's focus (data-kbd sits on #lk-load; its focus fill was navy with navy ink)
      const goInk = () => page.evaluate(() => { const cs = getComputedStyle(document.querySelector('#lk-load .lk-go')); return `${cs.backgroundColor}|${cs.color}`; });
      check(await goInk() === 'rgb(247, 192, 96)|rgb(28, 35, 64)', `${vn}: Resume is amber with navy ink (${await goInk()})`);
      await page.evaluate(() => { document.getElementById('lk-load').setAttribute('data-kbd', ''); document.querySelector('#lk-load .lk-go').focus(); }); await page.waitForTimeout(250);
      check(await goInk() === 'rgb(236, 174, 66)|rgb(28, 35, 64)', `${vn}: Resume under keyboard focus stays amber, not navy (${await goInk()})`);
      await page.evaluate(() => document.getElementById('lk-load').removeAttribute('data-kbd'));
    }
    if (!touch) { await press('#lk-load .lk-go'); check(await closed() && (await look()).mode === 'sail', `${vn}: Resume closes the card, still Sail`); await openMenu(); }

    // the current mode closes it, mode unchanged
    await press('#lk-load .lk-pick[data-mode=sail]');
    check(await closed() && (await look()).mode === 'sail', `${vn}: a tap on the current mode (Sail) closes the card, still Sail`);
    // Esc
    await openMenu(); await page.keyboard.press('Escape');
    check(await closed() && (await look()).mode === 'sail', `${vn}: Esc closes the card, still Sail`);
    // the ×
    await openMenu(); await press('#lk-load .lk-x');
    check(await closed() && (await look()).mode === 'sail', `${vn}: the × closes the card, still Sail`);
    // a tap on the world outside the card (the phone card fills the screen: nothing is outside it; the ×, Sail and Esc close it)
    if (!touch) {
    await openMenu();
    // 70 px below the middle of the free side: the map centres the boat there, and a press on the map's boat resumes (the same close as
    // Esc, feat(chart) 2026-11-25), so the press lands on the water beside her (sailHere.page.mjs: a click 70 px off opens the water card)
    const out = await page.evaluate(() => { const c = document.querySelector('#lk-load .lk-card').getBoundingClientRect(); return innerWidth - c.right > 80 ? { x: Math.round((c.right + innerWidth) / 2), y: Math.round(innerHeight / 2) + 70 } : { x: Math.round(innerWidth / 2), y: Math.max(20, Math.round(c.top / 2)) }; });
    // the point is in the page's layout frame; an upright phone shows it turned on its side (landscape-only phones, 2026-11-15)
    const [ox, oy] = await page.evaluate(([x, y]) => (window.__veliaTurn ? window.__veliaTurn.toScreen(x, y) : [x, y]), [out.x, out.y]);
    if (touch) await page.touchscreen.tap(ox, oy); else await page.mouse.click(ox, oy);
    await page.waitForTimeout(700);   // a single press waits out the double-press window before its card (sailHere.page.mjs waits the same)
    // the live map fills what the panel leaves: a press there is the map's (the water's card, the map features' ruling 2026-11-18), the menu stays
    const card = await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart')?.state.card ?? null);
    check(!(await closed()) && (await look()).open && !!card, `${vn}: a press on the map beside the panel (${out.x}, ${out.y}) opens the map's card and keeps the menu (${card?.name ?? card?.kind ?? 'none'})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250); await page.keyboard.press('Escape');
    check(await closed() && (await look()).mode === 'sail', `${vn}: Esc closes the map's card, then the menu, still Sail`);
    }

    if (touch) {
      // a phone plays Sail alone: its Menu card draws no other mode to tap
      await openMenu();
      const drawn = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-pick')].filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden').map((b) => b.dataset.mode).join());
      check(drawn === 'sail', `${vn}: the Menu card draws Sail alone, no Cruise or Regatta (${drawn})`);
      await press('#lk-load .lk-x');
      check(await closed() && (await look()).mode === 'sail', `${vn}: the × closes it, still Sail`);
    } else {
      // one press on another mode enters it at once
      await openMenu();
      await press('#lk-load .lk-pick[data-mode=cruise]');
      const c1 = await closed();
      await page.waitForFunction(() => window.__velia.mode.now() === 'cruise', null, { timeout: 15000 }).catch(() => {});
      check(c1 && (await look()).mode === 'cruise', `${vn}: one press on Cruise enters Cruise and closes the card (${JSON.stringify(await look())})`);
      await page.waitForTimeout(1200);

      // the keyboard: the lit mode first; Enter on it goes back; arrows + Enter on another mode enter it
      await openMenu(); await page.waitForTimeout(200);
      const f = await page.evaluate(() => document.activeElement?.dataset?.mode ?? document.activeElement?.className);
      check(/lk-go/.test(f), `${vn}: the Menu card opens with the keyboard on Resume (${f})`);
      await page.keyboard.press('Enter');
      check(await closed() && (await look()).mode === 'cruise', `${vn}: Enter on Resume closes the card, still Cruise`);
      await openMenu(); await page.waitForTimeout(200);
      await page.focus('#lk-load .lk-pick[data-mode=sail]'); await page.keyboard.press('Enter');
      const c2 = await closed();
      await page.waitForFunction(() => window.__velia.mode.now() === 'sail', null, { timeout: 15000 }).catch(() => {});
      check(c2 && (await look()).mode === 'sail', `${vn}: Enter on Sail enters it and closes the card`);
    }
    check(errors.length === 0, `${vn}: no page errors (${errors.slice(0, 3).join(' | ')})`);
    await ctx.close();
  }
  // the idle attract (45 s untouched; ?attractS=3 here): the world plays Cruise behind the card, which stays the regular card with its go
  // button (Set sail, amber), so a player who waited can start in one tap (it had no go button and a "Pick a mode." line)
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
    await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=1&attractS=3`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'attract', null, { timeout: 240000 });
    await page.waitForTimeout(3000);   // the card's slide-aside transition would have ended
    const a = await page.evaluate(() => {
      const R = document.getElementById('lk-load'), g = R.querySelector('.lk-go'), cs = getComputedStyle(g), r = g.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), inv = R.querySelector('.lk-invite');
      return { state: R.dataset.state, mode: window.__velia.mode.now(), vis: cs.visibility, op: cs.opacity, bg: cs.backgroundColor, ink: cs.color, word: g.textContent.trim(), hit: !!top?.closest('.lk-go'), line: !!inv && inv.getClientRects().length > 0 && /pick a mode/i.test(inv.textContent) };
    });
    check(a.state === 'attract' && a.mode === 'cruise', `idle: the attract is on and the world plays Cruise (${a.state}, ${a.mode})`);
    check(a.vis === 'visible' && +a.op === 1 && a.hit && /^set sail$/i.test(a.word), `idle: the card has its go button, Set sail, shown and reachable (${JSON.stringify(a)})`);
    check(a.bg === 'rgb(247, 192, 96)' && a.ink === 'rgb(28, 35, 64)' && !a.line, `idle: the go button is amber with navy ink, and no "Pick a mode." limbo line is shown`);
    await page.click('#lk-load .lk-go');
    const entered = await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 20000 }).then(() => true, () => false);
    check(entered && await page.evaluate(() => window.__velia.mode.now()) === 'sail', `idle: one tap on Set sail starts Sail (the picked mode, not the attract's Cruise)`);
    check(errors.length === 0, `idle: no page errors (${errors.slice(0, 3).join(' | ')})`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAIL` : 'all pass');
process.exit(fails ? 1 : 0);
