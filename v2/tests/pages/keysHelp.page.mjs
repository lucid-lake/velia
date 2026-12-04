// The desktop key help on the LEAN key set on the real v2 page: Menu › Keys has the tabs Sail · Tessie · On screen; Sail lists the lean
// keys (Pro trim under Sails, Cruise's two keys, the foot), no scroll at 1280 × 720 on any tab; On screen is the cockpit still with its five
// dots, each still on its live control (the manifest's box against the control's rect now), and the stills load only when the tab
// opens. H is a tap that folds the cockpit on key-down and holds no list; Shift+C steps the cameras back; the removed keys do nothing
// (K: the REEF switch is the reef's, with the sails down it still says nothing on the skipper's line; L, O, `, 1–4, U, G, N, ?); the
// crew's net has its Setup button; Shift+F has no v2 handler (the top bar's Full button is full screen); the live chart's focus never
// double-fires a key. Keys sits over the live lake as Setup does (ui/lakePage.js): no chart behind the card, the boat framed on the right.
// A sideways phone's Keys page is its flat controls' picture alone: no tabs, no caps, four dots, no scroll.
// Run by `npm run test:pages:v2 -- keysHelp`.
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';
import { lakeBehind, beside, overLake } from './lakeBehind.mjs';
import { KEY_SCREEN } from '../../ui/keyMap.js';
import { CONTROL_TIPS } from '../../ui/controlTips.js';
import SHOTS from '../../assets/keys/manifest.json' with { type: 'json' };

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const stills = []; page.on('request', (r) => { if (/\/assets\/keys\/[^/]+\.webp/.test(r.url())) stills.push(r.url()); });
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    // Shift+F probe: count every requestFullscreen the page makes
    window.__fsCalls = 0; const orig = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (...a) { window.__fsCalls++; try { return orig?.apply(this, a); } catch { return Promise.resolve(); } };
    try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, autoReef: false })); } catch {} });
  await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&kayaks=0&wind=1&birth=fannette`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front, null, { timeout: 240000 });
  await pickMode(page, 'sail');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 20000 });
  await page.waitForTimeout(2000);
  const folded = () => page.evaluate(() => !!window.__velia.m4.ui.services.get('calm')?.folded);

  // H: no list (held for a second shows nothing), and a tap folds the cockpit on key-down, again unfolds
  await page.keyboard.down('KeyH'); await page.waitForTimeout(1000);
  const h = await page.evaluate(() => { const U = window.__velia.m4.ui.hint; return { cur: U.current, caps: U.el.querySelectorAll('.list .cap').length }; });
  check(h.cur !== 'keys' && h.caps === 0, `H held 1 s: no key list (hint ${h.cur}, ${h.caps} caps)`);
  await page.keyboard.up('KeyH'); await page.waitForTimeout(300);
  await page.keyboard.press('KeyH'); await page.waitForTimeout(150);
  const f1 = await folded();
  await page.keyboard.down('KeyH'); await page.waitForTimeout(60);
  const f2 = await folded();   // the fold is on key-down: before the key is up
  await page.keyboard.up('KeyH'); await page.waitForTimeout(500);
  const f3 = await folded();
  check(f2 !== f1 && f3 === f2, `H folds on key-down, once per press (${f1} → ${f2} → ${f3} after the key came up)`);
  if (f3) { await page.keyboard.press('KeyH'); await page.waitForTimeout(500); }

  // the key legend: the lean rows, no R F in basic
  const leg = await page.evaluate(() => [...document.querySelectorAll('.lk-keys:not(.tp-keys) .kl:not(.off):not(.fade)')].sort((a, b) => +a.style.order - +b.style.order).map((r) => r.dataset.id));
  check(leg.join(' ') === 'main tack view bino engine anchor', `legend (basic): W S, Space, C, B, I, J (${leg.join(' ')})`);
  await page.evaluate(() => window.__velia.m4.ui.setPro(true)); await page.waitForTimeout(400);
  const legP = await page.evaluate(() => [...document.querySelectorAll('.lk-keys:not(.tp-keys) .kl:not(.off):not(.fade)')].sort((a, b) => +a.style.order - +b.style.order).map((r) => r.dataset.id));
  check(legP.join(' ') === 'main jib tack view engine anchor', `legend (Pro): R F takes B's place after W S, still six rows (${legP.join(' ')})`);
  await page.evaluate(() => window.__velia.m4.ui.setPro(false)); await page.waitForTimeout(300);

  // Shift+F: no v2 handler; the top bar's Full button is the way (and the probe sees it)
  await page.keyboard.press('Shift+KeyF'); await page.waitForTimeout(300);
  const fs0 = await page.evaluate(() => window.__fsCalls);
  const fsLabel = await page.evaluate(() => document.querySelector('.lk-view .xt[data-x=fullscreen]')?.getAttribute('aria-label') ?? null);
  check(fs0 === 0, `Shift+F does nothing on v2 (${fs0} requestFullscreen calls)`);
  check(fsLabel != null && !/Shift/.test(fsLabel), `the Full button's label has no Shift+F (${fsLabel})`);
  await page.click('.lk-view .xt[data-x=fullscreen]'); await page.waitForTimeout(300);
  check((await page.evaluate(() => window.__fsCalls)) >= 1, 'the Full button does ask for full screen (the probe works)');
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen?.()); await page.waitForTimeout(300);

  // the removed keys do nothing
  const snap = () => page.evaluate(() => { const V = window.__velia, B = V.boat.sim, U = V.m4.ui; return { reef: B.reefSel, level: V.boat.wind?.level ?? null, wing: !!B.ctl.jibSide, view: U.views?.view, log: !!U.services.get('logbook')?.logbook?.isOpen, ch: U.services.get('captainTools')?.channel ?? null, muted: !!window.__velia.music?.core?.muted, mode: document.querySelector('.lk-view .xt[data-x=mode] .w')?.textContent ?? null, lines: V.boat.sim.sea?.tackle?.mode ?? null, chase: !!B.follow?.chase }; });
  const s0 = await snap();
  for (const code of ['KeyK', 'KeyG', 'KeyN', 'KeyL', 'KeyO', 'KeyU', 'Digit1', 'Digit4', 'Backquote', 'Shift+Slash']) { await page.keyboard.press(code); await page.waitForTimeout(150); }
  await page.waitForTimeout(500);
  const s1 = await snap();
  check(JSON.stringify(s0) === JSON.stringify(s1), `K G N L O U 1 4 \` ?: nothing changes (${JSON.stringify(s0)} → ${JSON.stringify(s1)})`);
  // C the next camera, Shift+C the last: one step each way comes back to the camera it left
  const v0 = await page.evaluate(() => window.__velia.m4.ui.views.view);
  await page.keyboard.press('KeyC'); await page.waitForTimeout(300);
  const v1 = await page.evaluate(() => window.__velia.m4.ui.views.view);
  await page.keyboard.press('Shift+KeyC'); await page.waitForTimeout(300);
  const v2 = await page.evaluate(() => window.__velia.m4.ui.views.view);
  check(v1 !== v0 && v2 === v0, `C next camera, Shift+C back (${v0} → ${v1} → ${v2})`);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => document.querySelectorAll('.lk-hint .list').length === 0 && !document.querySelector('.lk-load[data-state=menu]')), '? shows nothing');

  // the cockpit's controls now, for the picture's dots (css px), before the menu covers the station: the pointer on the dashboard
  // wakes it (the Calm HUD sinks it when idle), then the rects are read until two reads 300 ms apart agree (a fold or a view move settles)
  await page.mouse.move(640, 690); await page.waitForTimeout(900);
  const rects = () => page.evaluate((list) => Object.fromEntries(list.map(([id, sels]) => {
    const rs = sels.flatMap((q) => [...document.querySelectorAll(q)]).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1);
    return [id, rs.length ? [Math.min(...rs.map((r) => r.x)), Math.min(...rs.map((r) => r.y)), Math.max(...rs.map((r) => r.right)), Math.max(...rs.map((r) => r.bottom))] : null];
  })), KEY_SCREEN.map((c) => [c.id, c.sel ? [c.sel] : c.tip.map((t) => CONTROL_TIPS.find((r) => r.id === t).sel)]));
  let live = await rects();
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(300); const again = await rects(); if (JSON.stringify(again) === JSON.stringify(live)) break; live = again; }

  // Menu › Keys
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#lk-load .lk-link[data-go=keys]'); await page.waitForTimeout(400);
  const fit = (tab) => page.evaluate((tab) => { const pg = document.querySelector('#lk-load .pg.on'); const b = pg.querySelector('.pg-b') ?? pg; const tp = pg.querySelector(`#tp-keys-${tab}`);
    const foot = tp?.querySelector('.kfoot')?.getBoundingClientRect(), c = b.getBoundingClientRect();
    return { tabs: [...pg.querySelectorAll('[role=tab]')].map((t) => t.dataset.tab), rows: [...(tp ?? pg).querySelectorAll('[data-row]')].map((r) => r.dataset.row),
      over: b.scrollHeight - b.clientHeight, tpOver: tp ? tp.scrollHeight - tp.clientHeight : 0, footIn: !foot || foot.bottom <= c.bottom + 1, h: Math.round(tp?.scrollHeight ?? 0), lines: Math.round((tp?.scrollHeight ?? 0) / (parseFloat(getComputedStyle(tp).fontSize) * 1.6)) }; }, tab);
  const k = await fit('keys');
  check(JSON.stringify(k.tabs) === JSON.stringify(['keys', 'tessie', 'screen']), `Keys: Sail · Tessie · On screen, Tessie's on a desktop (playTessie) (${k.tabs.join(' ')})`);
  check(['steer', 'tack', 'points', 'sheets', 'furl', 'jib', 'trav', 'twist', 'backstay', 'engine', 'throttle', 'neutral', 'anchor', 'moor', 'view', 'photo', 'bino', 'c-play', 'c-next', 'menu', 'switch'].every((r) => k.rows.includes(r)),
    `Sail: the lean rows, Pro trim under Sails, Cruise's two keys, M the moor, T in the foot (${k.rows.join(' ')})`);
  check(!['gybe', 'chart', 'fold', 'auto', 'c-cam', 'c-photo', 'c-helm', 'c-back', 'look', 'zoom', 'mark', 'reef', 'wind', 'log', 'sound'].some((r) => k.rows.includes(r)), 'Sail: none of the removed rows');
  check(k.over <= 1 && k.tpOver <= 1 && k.footIn, `Sail: no scroll at 1280 × 720, the foot inside the card (${JSON.stringify({ over: k.over, tp: k.tpOver, footIn: k.footIn, h: k.h, lines: k.lines })})`);
  const leak = await page.evaluate(() => { const pg = document.querySelector('#lk-load .pg.on .keys'); return { text: /[{}|]|">/.test(pg.innerText), terms: [...pg.querySelectorAll('.term')].map((t) => t.closest('.kpro-g') ? 1 : 0) }; });
  check(!leak.text && leak.terms.length === 3 && leak.terms.every(Boolean), `Sail: no markup leaks into the text, underlines only on the three Pro words (${JSON.stringify(leak)})`);
  await page.click('#lk-load .pg.on [data-tab=tessie]'); await page.waitForTimeout(200);
  const ts = await fit('tessie');
  check(['t-swim', 't-dash', 't-bite', 't-updown', 't-view', 'menu', 'switch'].every((r) => ts.rows.includes(r)) && ts.over <= 1 && ts.tpOver <= 1, `Tessie: her keys and the foot, no scroll (${ts.rows.join(' ')}, over ${ts.over}/${ts.tpOver})`);
  const biteCaps = await page.evaluate(() => [...document.querySelectorAll('#lk-load .pg.on [data-row=t-bite] .cap')].filter((c) => c.getClientRects().length).map((c) => c.textContent.trim()));
  check(biteCaps.join('|') === 'Space|click', `Tessie: bite is Space or click, no F (${biteCaps.join(' ')})`);
  check(stills.length === 0, `the stills wait for On screen (${stills.length} requested before)`);
  await page.click('#lk-load .pg.on [data-tab=screen]');
  await page.waitForFunction(() => [...document.querySelectorAll('#lk-load .pg.on #tp-keys-screen img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 10000 }).catch(() => {});
  const sc = await fit('screen');
  check(stills.some((u) => /cockpit\.webp/.test(u)) && sc.over <= 1 && sc.tpOver <= 1, `On screen: the cockpit still loads when the tab opens, no scroll (${stills.map((u) => u.split('/').pop()).join(' ')}; over ${sc.over}/${sc.tpOver})`);
  await page.waitForTimeout(1500);   // the chart's fade, the camera's turn eased in
  { const b = await lakeBehind(page); check(overLake(b) && beside(b), `On screen: over the live lake, no chart, the boat right of the card (hull x ${b.boatX} px, card right ${b.right} px; ${JSON.stringify(b)})`); }
  const pic = await page.evaluate(() => { const f = document.querySelector('#lk-load .pg.on .kshot'); const r = f.getBoundingClientRect();
    return { w: r.width, dots: [...f.querySelectorAll('.kdot')].map((d) => { const b = d.getBoundingClientRect(); return { id: d.dataset.callout, x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; }),
      caps: document.querySelectorAll('#lk-load .pg.on .klegend .cap').length, legend: [...document.querySelectorAll('#lk-load .pg.on .klegend li')].map((l) => l.dataset.callout) }; });
  check(pic.dots.length === 5 && pic.legend.join() === 'assist,nav,winch,switches,lever' && pic.caps >= 3, `On screen: five dots, the legend in order, a keyboard sees the caps (${pic.dots.length} dots, ${pic.legend.join()}, ${pic.caps} caps)`);
  const apart = pic.dots.every((a, i) => pic.dots.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 4));
  check(apart, `On screen: the dots stand at least 4 px apart (${JSON.stringify(pic.dots.map((d) => [d.id, Math.round(d.x), Math.round(d.y)]))})`);
  // each callout's box in the still, mapped back to the page it was shot on, still covers its control: a control moved by CSS or a rebake fails here
  const C = SHOTS.desktop.crop, moved = [];
  for (const c of KEY_SCREEN) {
    const [x, y, w, h] = SHOTS.desktop.boxes[c.id], cx = C.x + (x + w / 2) * C.w, cy = C.y + (y + h / 2) * C.h, L = live[c.id];
    if (!L || cx < L[0] || cx > L[2] || cy < L[1] || cy > L[3]) moved.push(`${c.id} (${Math.round(cx)},${Math.round(cy)} vs ${L?.map(Math.round)})`);
  }
  check(moved.length === 0, `On screen: every dot's box still lies on its live control (${moved.join('; ') || 'all'})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(700);

  // Setup › Aids: the crew's net, a button that steps auto · 12 s · 25 s · off
  const net = await page.evaluate(() => { const b = document.querySelector('#lk-load [data-net=cycle]'); return b ? { text: b.textContent, in: !!b.closest('#tp-set-aids') } : null; });
  check(net && net.in && /^crew’s net: auto/.test(net.text), `Setup › Aids has the crew's net button (${JSON.stringify(net)})`);
  const netStep = await page.evaluate(() => { const b = document.querySelector('#lk-load [data-net=cycle]'); const sk = window.__velia.m4.ui.skills; const seen = [sk.net]; for (let i = 0; i < 4; i++) { b.click(); seen.push(sk.net); } return { seen, text: b.textContent }; });
  check(JSON.stringify(netStep.seen) === JSON.stringify(['auto', 12, 25, 'off', 'auto']), `the net button steps the skill model auto → 12 → 25 → off → auto (${JSON.stringify(netStep.seen)})`);

  // the reef with the sails down: REEF is the switch (K is no key)
  await page.evaluate(() => window.__velia.boat.sim.sea.actions.sails()); await page.waitForTimeout(12000);
  const reefClick = () => page.evaluate(() => document.querySelector('.lk-cp .c[data-id=reef]')?.click());
  await reefClick(); await page.waitForTimeout(600);
  const r1 = await page.evaluate(() => { const U = window.__velia.m4.ui; return { line: U.hint.el.innerText, reef: window.__velia.boat.state.reef, sel: window.__velia.boat.sim.reefSel, lever: U.cockpitStates?.().toggles.reef }; });
  check(r1.sel !== 0, `sails down, REEF clicked: the selector stepped (${JSON.stringify(r1)})`);
  check(!/Reef in|Reefing/.test(r1.line), `…and no status line on the skipper's row (${JSON.stringify(r1.line.slice(0, 80))})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);

  // the audit's open check: the live chart's focus never double-fires a key
  await page.evaluate(() => window.__velia.boat.sim.sea.actions.sails()); await page.waitForTimeout(500);
  await page.evaluate(() => { const t = window.__velia.m4.ui.chart.chart.toggle; t.shown = true; t.pin(); });   // the chart dial's pin (no N key on v2)
  await page.waitForFunction(() => { const l = window.__velia.m4.ui.services.get('liveChart'); return l?.shown && l.state.mode === 'play'; }, null, { timeout: 30000 });
  await page.focus('.lk-livechart'); await page.waitForTimeout(400);
  const c0 = await page.evaluate(() => { const B = window.__velia.boat.sim, e = B.sea.engine; return { rudder: B.ctl.rudder, sheet: B.hand.sheet, lever: e.lever, on: e.on, view: window.__velia.m4.ui.services.get('liveChart').state.view }; });
  // the heading hold moves the rudder on its own by up to ~0.06 over these 2 s; a steering key would take it past 0.5
  for (const code of ['ArrowLeft', 'ArrowUp', 'Equal', 'Minus']) { await page.keyboard.down(code); await page.waitForTimeout(500); await page.keyboard.up(code); }
  await page.keyboard.press('Digit2'); await page.waitForTimeout(500);
  const c1 = await page.evaluate(() => { const B = window.__velia.boat.sim, e = B.sea.engine; return { rudder: B.ctl.rudder, sheet: B.hand.sheet, lever: e.lever, on: e.on, view: window.__velia.m4.ui.services.get('liveChart').state.view }; });
  check(Math.abs(c1.rudder - c0.rudder) < 0.2 && Math.abs(c1.sheet - c0.sheet) < 0.01 && c1.lever === c0.lever && c1.on === c0.on, `chart focused: arrows, + and − trim and steer nothing (${JSON.stringify({ c0: { r: c0.rudder, s: c0.sheet, l: c0.lever }, c1: { r: c1.rudder, s: c1.sheet, l: c1.lever } })})`);
  check(Math.abs(c1.view.cx - c0.view.cx) + Math.abs(c1.view.cz - c0.view.cz) > 1 || c1.view.mpp !== c0.view.mpp, 'chart focused: the keys panned and zoomed the chart');
  check(errors.length === 0, `no page errors at the end (${errors.slice(0, 2).join(' | ')})`);

  // a sideways phone: Menu › ⋯ › Keys is its flat controls' picture alone
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  const ph = await ctx.newPage(); const perr = []; ph.on('pageerror', (e) => perr.push(String(e)));
  await ph.addInitScript(() => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} });
  await ph.goto(`${BASE}/?mode=sail&seed=1&attract=0&kayaks=0&once=0&noload=1&birth=fannette`, { waitUntil: 'load' });
  await ph.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.flat?.shown && window.__velia.m4.front, null, { timeout: 240000 });
  await ph.waitForTimeout(1500);
  const tapOn = async (q, text = null) => { const p = await ph.evaluate(([q, t]) => { const e = [...document.querySelectorAll(q)].find((x) => !t || x.textContent.includes(t)); const r = e?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, [q, text]);
    if (p) { await ph.touchscreen.tap(p[0], p[1]); await ph.waitForTimeout(800); } return !!p; };
  await tapOn('.lk-view button', 'Menu'); await tapOn('#lk-load .lk-pmore'); await tapOn('#lk-load [data-go=keys]');
  const pk = await ph.evaluate(() => { const k = document.querySelector('#lk-load .pg.on .keys'), b = document.querySelector('#lk-load .pg.on .pg-b'); return k ? { tabs: k.querySelectorAll('[role=tab]').length, caps: k.querySelectorAll('.cap').length, dots: k.querySelectorAll('.kdot').length, flat: !!k.querySelector('.kscreen.flat'), tap: /Double-tap/.test(k.innerText), over: b.scrollHeight - b.clientHeight } : null; });
  check(pk && pk.tabs === 0 && pk.caps === 0 && pk.dots === 4 && pk.flat && pk.tap && pk.over <= 1, `phone: Keys is the flat controls' picture, no tabs, no caps, four dots, the double-tap, no scroll (${JSON.stringify(pk)})`);
  check(perr.length === 0, `phone: no page errors (${perr.slice(0, 2).join(' | ')})`);
  await ctx.close();
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
