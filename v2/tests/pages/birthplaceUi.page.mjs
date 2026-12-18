// The birthplaces' UI on the real v2 page (Phase 1b, on the live map since Phase 2b; v2/ui/chart/mapScreen.js, liveChart.js, phoneCard.js):
//   1280 × 720, mouse   the live map behind the panel opens on the whole lake: every start is a pin (seven or more) and no Surprise me, the first visit's
//                       Off Fannette lit (the float plan's start row names it, she is there on open water), Tessie's small mark on Off Fannette's pin; then on a bay
//                       page (?birth=fannette: a pick on another detail level reloads the page) hover lifts the name; a click picks Off Fannette (the start row
//                       updates, she is there at once) and opens its card, Sail enters and she starts at that birthplace
//   in play             Esc: the same screen: the pins, a click opens the small card, "Start here" moves her under the veil, the menu
//                       closes, the logbook has "Moved to The narrows"; Esc closes the card first
//   a race              the menu in a race: Start here shows the refusal in plain words and does not move her
//   844 × 390, touch    the phone card (layout A) with the map in its left box: every target and Sail 44 px or more, the ⋯ menu holds the
//                       links, the first visit is one tap (Sail), a pin then Sail is two; in play a pin shows its card, then "Start here"
// Run by `npm run test:pages:v2 -- birthplaceUi` (LAKESHORE_BASE set), or node v2/tests/pages/birthplaceUi.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const DESK = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });

async function open(opt, query = '?mode=sail&hour=15&seed=1&attract=0&chartground=webp', init = WELCOMED) {
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(init);
  await page.goto(`${BASE}/${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front?.birthplaceCard && window.__velia.m4.ui.services.get('mapScreen'), null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
  // the home card fades in after the first-paint wash (about 5 s on a cold page); a tap on it before that makes the page scroll to the button
  await page.waitForFunction(() => { const c = document.querySelector('#lk-load .lk-card'); return !!c && +getComputedStyle(c).opacity >= 0.99; }, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const boat = (page) => page.evaluate(() => { const s = window.__velia.boat.state; return { x: s.x, z: s.z }; });
// the desktop panel (owner, 2026-11-18): a mode press selects, Set sail enters; the start is the float plan's third row
const enter = (page, mode) => pickMode(page, mode);
// the lit start tile's name (its words, not Tessie's mark's title)
const startRow = (page) => page.evaluate(() => { const b = document.querySelector('#lk-load .lk-ledger [data-lr=place] [aria-checked=true] .nm b');
  return b ? [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : null; });
const voyage = (page) => page.evaluate(() => document.querySelector('#lk-load .lk-sum').innerText.replace(/\s+/g, ' ').replace(/^Lake and boat: /, '').trim());
const ROW = { fannette: [210, 50], narrows: [800, -910], harbour: [12897.15, -552.81] };
const near = (b, [x, z], m = 60) => Math.hypot(b.x - x, b.z - z) < m;
const chartState = (page) => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return { ...c.state, shown: c.shown }; });
const pinAt = (page, id) => page.evaluate((id) => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); }, id);
const showPin = (page, id, mpp = 3.5) => page.evaluate(({ id, mpp }) => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id); window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp, animate: false }); }, { id, mpp });

// ---------------- 1280 × 720 ----------------
{
  const { ctx, page, errors } = await open(DESK);
  const s0 = await chartState(page);
  const pins = s0.pois.filter((p) => p.kind === 'birthplace');   // the desktop map opens on the whole lake: every start is in the first view
  const starts = await page.evaluate(() => window.__velia.m4.ui.services.get('birthplace').list().map((r) => r.id));
  const sur = await page.evaluate(() => document.querySelectorAll('.lk-livechart .lkc-surprise, .lk-bp [data-id=random]').length + ([...document.querySelectorAll('#lk-load button')].filter((b) => /surprise/i.test(b.textContent + b.getAttribute('aria-label'))).length));
  check(starts.length >= 7 && starts.every((id) => pins.some((p) => p.id === `bp-${id}`)) && pins.length === starts.length && sur === 0, `desk: every start is a pin on the map's first view (${starts.length} starts) and no Surprise me (${pins.map((p) => p.id).join(', ')}; ${sur})`);
  check(await page.evaluate(() => window.__velia.birthplaces.current === 'fannette'), `desk: the first visit's Off Fannette is the lit pin (${await page.evaluate(() => window.__velia.birthplaces.current)})`);
  check(await startRow(page) === 'Off Fannette', `desk: the float plan's start row (${await startRow(page)})`);
  check(near(await boat(page), ROW.fannette) && !(await page.evaluate(() => !!window.__velia.sea?.berthed)), `desk: she is Off Fannette on open water, not tied up (${JSON.stringify(await boat(page))})`);
  check(pins.filter((p) => p.mark).map((p) => `${p.id}:${p.mark}`).join() === 'bp-fannette:Tessie', `desk: Tessie's small mark rides on the Off Fannette pin alone (${pins.filter((p) => p.mark).map((p) => p.id + ':' + p.mark)})`);
  check(errors.length === 0, `desk first visit: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}
{
  const { ctx, page, errors } = await open(DESK, '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&birth=fannette&arrival=0');   // arrival=0: the hero glance itself (the short arrival, on a live page, takes the start's camera instead: arrival.page.mjs)
  const at = await pinAt(page, 'fannette');
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(450);
  const hs = await chartState(page), nm = hs.labels.find((l) => l.id === 'n-bp-fannette');
  check(hs.hover === 'bp-fannette' && nm?.alpha > 0.9, `desk: hover rings the pin and lifts its name (${hs.hover}, ${nm?.alpha})`);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
  const sel = await chartState(page);
  check(sel.selected === 'bp-fannette' && sel.card?.name === 'Off Fannette' && sel.card?.action === 'Start here', `desk: a click picks Off Fannette and opens its card (${JSON.stringify(sel.card)})`);
  check(await startRow(page) === 'Off Fannette', `desk: the float plan's start row follows (${await startRow(page)})`);
  check(await page.evaluate(() => window.__velia.birthplaces.chosen === 'fannette' && window.__velia.birthplaces.current === 'fannette'), 'desk: chosen and current are Off Fannette (picked on the first card: no veil)');
  check(near(await boat(page), ROW.fannette), `desk: she is at Off Fannette before Sail (${JSON.stringify(await boat(page))})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await enter(page, 'sail');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  check(near(await boat(page), ROW.fannette, 90), `desk: Sail starts at Off Fannette (${JSON.stringify(await boat(page))})`);
  const camAim = await page.evaluate(() => { const B = window.__velia.boat.sim, s = B.state; const t = Math.atan2(0 - s.x, -(0 - s.z)) * 180 / Math.PI; return { yaw: B.follow.yaw * 180 / Math.PI, toIsland: (t + 360) % 360 }; });
  check(Math.abs((((camAim.yaw - camAim.toIsland) % 360) + 540) % 360 - 180) < 22, `desk: the opening camera is turned to Fannette Island, easing back to the follow view (${camAim.yaw.toFixed(0)} deg, the island at ${camAim.toIsland.toFixed(0)} deg)`);

  // in play: Esc opens the same screen; the pin; Start here
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  check((await chartState(page)).shown && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'menu'), 'menu: Esc opens the map with the panel');
  await showPin(page, 'narrows', 3); await page.waitForTimeout(300);
  const vk = await pinAt(page, 'narrows');
  check(!!vk && vk.x > 340 && vk.x < 1280, `menu: the pins are on the map (The narrows at ${vk?.x | 0}, ${vk?.y | 0})`);
  await page.mouse.move(vk.x, vk.y); await page.waitForTimeout(300);
  await page.mouse.click(vk.x, vk.y); await page.waitForTimeout(400);
  const card = (await chartState(page)).card;
  check(card?.name === 'The narrows' && card.action === 'Start here', `menu: a click opens the pin's card with one action (${JSON.stringify(card)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check((await chartState(page)).card === null && await page.evaluate(() => document.getElementById('lk-load').dataset.state === 'menu'), 'menu: Esc closes the card first, the menu stays');
  await page.mouse.click(vk.x, vk.y); await page.waitForTimeout(300);
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction(() => window.__velia.birthplaces.current === 'narrows', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  check(near(await boat(page), ROW.narrows, 120), `menu: Start here moves her to The narrows (${JSON.stringify(await boat(page))})`);
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.state === 'gone', null, { timeout: 5000 });
  check(true, 'menu: the menu closes so the move is seen');
  const lines = await page.evaluate(() => window.__velia.m4.ui.services.get('logbook').logbook.lines);
  check(lines.includes('Moved to The narrows'), `logbook: the line "Moved to The narrows" (${JSON.stringify(lines)})`);
  await page.evaluate(() => window.__velia.m4.ui.services.get('dock').run('logbook')); await page.waitForTimeout(700);   // the Logbook button (the key L went)
  await page.evaluate(() => { window.__velia.m4.ui.services.get('logbook').logbook.page = 'voyages'; });
  const shown = await page.evaluate(() => document.querySelector('.lk-log .lb-moved')?.textContent ?? null);
  check(/Moved to The narrows/.test(shown ?? ''), `logbook: today's chart page shows it (${shown})`);
  check(errors.length === 0, `desk: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- a race refuses ----------------
{
  const { ctx, page, errors } = await open(DESK, '?mode=regatta&once=0&seed=1&handseed=7&autoplay=1&autotier=medium&chartground=webp');
  await page.waitForFunction(() => window.__velia.regatta?.r?.on, null, { timeout: 120000 });
  await enter(page, 'regatta');   // into the race, then its Menu card
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__velia.m4.front.home.open(); });
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.state === 'menu', null, { timeout: 10000 });
  await page.waitForTimeout(800);
  const before = await boat(page);
  await showPin(page, 'narrows');
  await page.waitForTimeout(300);
  const at = await pinAt(page, 'narrows');
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(400);
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForTimeout(600);
  const say = (await chartState(page)).card?.say ?? '';
  check(/Not during a race/.test(say), `race: Start here shows the reason in plain words (${say})`);
  const after = await boat(page);
  check(Math.hypot(after.x - before.x, after.z - before.z) < 80, 'race: she did not move');
  check(errors.length === 0, `race: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------- 844 × 390, touch (a bay page: a pick on another detail level reloads it) ----------------
{
  const { ctx, page, errors } = await open(PHONE, '?mode=sail&hour=15&seed=1&attract=0&chartground=webp&birth=fannette');
  const m = await page.evaluate(() => {
    const q = (s) => [...document.querySelectorAll(s)].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.id ?? b.dataset.mode ?? b.className, Math.round(r.width), Math.round(r.height), r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight]; });
    return { sur: [...document.querySelectorAll('#lk-load button')].filter((b) => /surprise/i.test(b.textContent + b.getAttribute('aria-label'))).length, modes: q('#lk-load .lk-pick'), more: q('#lk-load .lk-pmore'), phone: document.documentElement.dataset.fPhoneCard };
  });
  const s0 = await chartState(page);
  check(m.phone === 'on', 'phone: the phone card is on (feature phoneCard)');
  check(s0.pois.filter((p) => p.kind === 'birthplace' && !p.id.startsWith('bp-zephyr')).length === 4 && m.sur === 0, `phone: the four near pins on the map and no Surprise me (${m.sur})`);
  const shownModes = m.modes.filter(([, w, h]) => w > 0 && h > 0);   // a phone plays Sail alone: Cruise and Regatta are not drawn on its card
  check(shownModes.length === 1 && shownModes[0][0] === 'sail' && shownModes.every(([, w, h, ins]) => w >= 44 && h >= 44 && h <= 56 && ins), `phone: Sail is the one mode on the card, a compact pill (44 to 56 px) inside the screen (${JSON.stringify(m.modes)})`);
  const links = await page.evaluate(() => getComputedStyle(document.querySelector('#lk-load .lk-links')).display);
  check(links === 'none', 'phone: Chart, Log, Controls, Setup, About and Support are folded away');
  await page.tap('#lk-load .lk-pmore'); await page.waitForTimeout(300);
  const menu = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-links .lk-link, #lk-load .lk-links .lk-sup, #lk-load .lk-links .lk-news')].filter((b) => b.getClientRects().length).map((b) => [b.innerText.replace(/\s+/g, ' ').trim(), Math.round(b.getBoundingClientRect().height)]));
  check(menu.length >= 6 && menu.every(([, h]) => h >= 44), `phone: the ⋯ menu lists the links, each 44 px or more (${JSON.stringify(menu)})`);
  await page.tap('#lk-load .lk-pmore'); await page.waitForTimeout(200);
  // a tap on a pin picks it (the first card); a tap on Sail is the second tap
  const nt = await pinAt(page, 'narrows');
  await page.touchscreen.tap(nt.x, nt.y); await page.waitForTimeout(500);
  check(await page.evaluate(() => window.__velia.birthplaces.chosen === 'narrows') && /narrows/i.test(await voyage(page)), `phone: one tap on a pin picks it, the voyage line follows (${await voyage(page)})`);
  const card0 = (await chartState(page)).card;
  check(card0?.name === 'The narrows' && /channel buoys/.test(await page.evaluate(() => document.querySelector('.lk-livechart .lkc-card .w').textContent)), `phone: the tap shows the name and its line, no hover needed (${JSON.stringify(card0)})`);
  await page.tap('#lk-load .lk-pick[data-mode=sail]');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  check(Math.hypot((await boat(page)).x - 800, (await boat(page)).z + 910) < 90, `phone: Sail (the second tap) starts at The narrows (${JSON.stringify(await boat(page))})`);
  // in play: a pin shows its card, then "Start here" moves her
  await page.evaluate(() => window.__velia.m4.front.home.open()); await page.waitForTimeout(900);
  await showPin(page, 'fannette', 4);
  await page.waitForTimeout(300);
  const tt = await pinAt(page, 'fannette');
  await page.touchscreen.tap(tt.x, tt.y); await page.waitForTimeout(400);
  const go = await page.evaluate(() => { const b = document.querySelector('.lk-livechart .lkc-card .go'); const r = b?.getBoundingClientRect(); return b && r.width ? { l: r.left, t: r.top, w: r.width, h: r.height } : null; });
  check(await page.evaluate(() => window.__velia.birthplaces.current === 'narrows') && !!go && go.h >= 44, `phone: in play the first tap shows the place and offers "Start here" (44 px: ${go?.h})`);
  await page.touchscreen.tap(go.l + go.w / 2, go.t + go.h / 2);
  await page.waitForFunction(() => window.__velia.birthplaces.current === 'fannette', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  check(Math.hypot((await boat(page)).x - 210, (await boat(page)).z - 50) < 120, `phone: "Start here" moves her Off Fannette (${JSON.stringify(await boat(page))})`);
  check(errors.length === 0, `phone: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// the entrance's anchorages (no boat yet): quieter than the starts; their card offers one action, Start nearby and sail here: the nearest
// start, then Sail here to the anchorage once she is in play; an anchorage picked first, then a start chosen by hand, carries over too
// welcomed once (a start on another level reloads, and the reload keeps what the page saved)
const WELCOMED_ONCE = () => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch { /* blocked */ } };
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : process.env.LAKESHORE_SHOTS ?? null;
const anRow = (page) => page.evaluate(() => { const c = window.__velia.m4.ui.services.get('liveChart'); return c.state.pois.find((p) => p.kind === 'anchorage' && /vikingsholm/i.test(p.id + '')) ?? c.state.pois.find((p) => p.kind === 'anchorage'); });
const sailedTo = (page) => page.evaluate(() => ({ mark: window.__velia.beacon.mark.mark, pilot: window.__velia.m4.ui.services.get('pilot')?.state?.target ?? null }));
const anXZ = (id) => { const m = /^an-(-?\d+)-(-?\d+)$/.exec(id); return m ? { x: +m[1], z: +m[2] } : null; };
{
  const { ctx, page, errors } = await open(DESK, undefined, WELCOMED_ONCE);
  // the first view (every start) shows the starts and no anchorage (owner 2026-12-01: they arrive at the middle zoom); zoomed in, one shows
  const a0 = await anRow(page);
  check(!a0, `entrance: no anchorage at the first view (${a0?.id})`);
  await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: -300, z: 200 }, mpp: 4, animate: false })); await page.waitForTimeout(700);
  const a = await anRow(page);
  check(!!a, `entrance: an anchorage shows at the middle zoom (${a?.id})`);
  await page.evaluate((id) => window.__velia.m4.ui.services.get('liveChart').select(id), a.id); await page.waitForTimeout(400);
  const st = await chartState(page);
  const more = await page.evaluate(() => document.querySelectorAll('.lk-livechart .lkc-card .more button').length);
  check(st.card?.action === 'Start nearby and sail here' && more === 0 && st.pendingDest?.id === a.id, `entrance: the anchorage's card has one action, Start nearby and sail here (${JSON.stringify(st.card)}, ${more} more)`);
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/entrance-start-nearby.png` }); }
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && !!window.__velia?.m4?.ui, null, { timeout: 240000 });   // a start on another level reloads once
  await page.waitForTimeout(2500);
  const at = anXZ(a.id), tg = await sailedTo(page), cur = await page.evaluate(() => window.__velia.birthplaces.current);
  check(!!at && tg.mark && Math.hypot(tg.mark.x - at.x, tg.mark.z - at.z) < 40 && !!tg.pilot, `entrance: Start nearby starts at ${cur} and sails to the anchorage (mark ${JSON.stringify(tg.mark)}, NAV ${!!tg.pilot})`);
  check(errors.length === 0, `entrance: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}
{
  const { ctx, page, errors } = await open(DESK, undefined, WELCOMED_ONCE);
  await page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: -300, z: 200 }, mpp: 4, animate: false })); await page.waitForTimeout(700);   // the anchorages' zoom
  const a = await anRow(page);
  await page.evaluate((id) => window.__velia.m4.ui.services.get('liveChart').select(id), a.id); await page.waitForTimeout(300);
  const fn = await pinAt(page, 'fannette');
  await page.mouse.click(fn.x, fn.y); await page.waitForTimeout(400);
  const st = await chartState(page);
  check(st.selected === 'bp-fannette' && st.pendingDest?.id === a.id, `entrance: a start picked after the anchorage keeps it as the destination (${st.selected}, ${st.pendingDest?.id})`);
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && !!window.__velia?.m4?.ui, null, { timeout: 240000 });   // a start on another level reloads once
  await page.waitForTimeout(2500);
  const at = anXZ(a.id), tg = await sailedTo(page);
  check(near(await boat(page), ROW.fannette, 120) && tg.mark && Math.hypot(tg.mark.x - at.x, tg.mark.z - at.z) < 40 && !!tg.pilot, `entrance: she starts Off Fannette and sails to the anchorage picked first (mark ${JSON.stringify(tg.mark)})`);
  // in play: the anchorage's glyph answers only on itself; a click near but off it (14 px) is the water's card
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  await page.evaluate((p) => window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: p.x, z: p.z + 120 }, mpp: 2, animate: false }), at); await page.waitForTimeout(600);
  const q = await page.evaluate((p) => window.__velia.m4.ui.services.get('liveChart').toClient(p.x, p.z), at);
  await page.mouse.click(q.x + 14, q.y); await page.waitForTimeout(900);
  const w = await chartState(page);
  check(w.selected !== a.id && !!w.water, `play: a click 14 px off the anchor opens the water card, not the anchorage (${w.selected}, water ${!!w.water})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.mouse.click(q.x + 2, q.y + 1); await page.waitForTimeout(500);
  check((await chartState(page)).selected === a.id, 'play: a click on the anchor opens its card');
  check(errors.length === 0, `entrance carry: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nbirthplaceUi: all pass');
process.exit(fails ? 1 : 0);
