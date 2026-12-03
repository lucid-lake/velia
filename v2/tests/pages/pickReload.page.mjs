// A first card's pin on another detail level (v2/main.js: the pick handler, levelModes.handOff, PICK_KEY): a single click only
// selects it (no reload, she stays where she is); the start (Start here, a double click) reloads the page once, and the new load
// enters Sail at that pin at once, with no card and no second press:
//   saved Off Fannette (the bay), one click on Lakeside Marina   no reload (the same page); the pin selected, its card open with Sail
//                                                                 from here; then Start here: one reload onto South Lake's level,
//                                                                 sailing at once, tied up in the slip, no card; the card's hour
//                                                                 (Midday), weather (Clear) and wind (level 2) kept
//   saved Lakeside Marina, one click on The narrows, Start here   one reload onto the bay's level, under way off The narrows
//   saved Lakeside Marina, a double click on The narrows          the same: one reload, under way off The narrows with no further press
//   saved Lakeside Marina, Tessie picked, The narrows' Dive in here   one reload, and you are her off The narrows (not the boat)
//   site data blocked (a real profile), a first visit's click on Lakeside Marina, Start here   one reload, its address ?birth=harbour,
//                                                                 opening at The narrows on the bay's level; the new load drops ?birth=
// Run by `npm run test:pages:v2 -- pickReload` (LAKESHORE_BASE set), or node v2/tests/pages/pickReload.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
// the blocked profile's folder: inside the checkout (renders/ is git-ignored), never the system temp
const TMP = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'renders');
mkdirSync(TMP, { recursive: true });
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const DESK = { viewport: { width: 1280, height: 720 } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// a returning player whose last pick was `birth` (set once: the reload keeps what the page saved)
const SAVED = (birth) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, birthplace: birth })); } catch {} };
const ROW = { narrows: [800, -910], harbour: [12897.15, -552.81] };
const near = (b, [x, z], m = 90) => Math.hypot(b.x - x, b.z - z) < m;

async function open(birth) {
  const ctx = await browser.newContext(DESK);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const loads = []; page.on('framenavigated', (f) => { if (f === page.mainFrame()) loads.push(f.url()); });
  await page.addInitScript(PERSON); await page.addInitScript(SAVED, birth);
  await page.goto(`${BASE}/?seed=1&attract=0&music=0`, { waitUntil: 'load' });
  await home(page);
  return { ctx, page, errors, loads };
}
const home = (page) => page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.birthplaces && window.__velia?.terrainLevel && window.__velia.m4?.ui?.services?.get?.('liveChart') && document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000, polling: 200 }).then(() => page.waitForTimeout(1200));
const pinAt = (page, id) => page.evaluate((id) => { const r = window.__velia.birthplaces.list().find((q) => q.id === id); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); }, id);
const origin = (page) => page.evaluate(() => performance.timeOrigin);
const state = (page) => page.evaluate(() => {
  const v = window.__velia, s = v.boat.state, c = v.m4.ui.services.get('liveChart'), k = v.m4.ui.services.get('conditions');
  return { key: v.terrainLevel.key, current: v.birthplaces.current, chosen: v.birthplaces.chosen, selected: c.state.selected, card: c.state.card?.name ?? null,
    hour: v.clock.hour, weather: k?.weather?.current?.() ?? null, wind: k?.level?.() ?? null, x: s.x, z: s.z, sog: s.sog ?? null, berthed: !!v.sea?.berthed,
    mode: v.m4.front?.home?.mode ?? null, shell: window.__veliaLoading?.state, carried: v.pickCarried ?? null };
});
// the new load, sailing: the shell gone and the page ready (no press on it: the reload enters by itself)
const sailing = (page) => page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && window.__velia?.ready, null, { timeout: 240000, polling: 200 }).then(() => page.waitForTimeout(1500));
const reloaded = (page, t0) => page.waitForFunction((t0) => performance.timeOrigin !== t0, t0, { timeout: 60000, polling: 100 }).then(() => true, () => false);

// one click on the pin: selected, its card open, no reload (the same page instance, she has not moved)
async function selectAcross(page, id, name, b0, what) {
  const t0 = await origin(page), at = await pinAt(page, id);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(1500);   // past the old delayed reload (350 ms) and a double click's window
  const a = await state(page), same = (await origin(page)) === t0;
  check(same && a.key === b0.key, `${what}: one click, no reload (the same page; ${a.key})`);
  check(a.selected === `bp-${id}` && a.card === name && a.chosen === id && a.shell === 'home', `${what}: the pin selected, its card open (${JSON.stringify({ selected: a.selected, card: a.card, chosen: a.chosen })})`);
  const go = await page.evaluate(() => document.querySelector('.lk-livechart .lkc-card .go')?.textContent ?? '');
  check(/start here/i.test(go), `${what}: the card offers Start here (${go})`);
  const moved = Math.hypot(a.x - b0.x, a.z - b0.z);   // behind the card she drifts a little on open water; a move to the pick is kilometres
  check(a.current === b0.current && moved < 60 && !near(a, ROW[id], 500), `${what}: she stays where she was (${a.current}, ${moved.toFixed(1)} m)`);
  const voyage = await page.evaluate(() => document.querySelector('#lk-load .lk-row.lk-sum')?.textContent ?? '');
  check(voyage.includes(name), `${what}: the card's voyage line names the pick (${voyage.trim()})`);
}

try {
  {
    // saved Off Fannette; the card's Midday, Clear and wind level 2; one click on Lakeside Marina, then Start here
    const { ctx, page, errors, loads } = await open('fannette');
    await page.evaluate(() => { const k = window.__velia.m4.ui.services.get('conditions'); k.time.pick('midday'); k.weather.pick('clear'); k.setLevel(2); });
    await page.waitForFunction(() => window.__velia.clock.hour > 12.5 && window.__velia.clock.hour < 14, null, { timeout: 20000, polling: 100 });
    const b0 = await state(page);
    check(b0.key === 'bay' && b0.current === 'fannette', `fannette: the page opens on the bay's level at Off Fannette (${b0.key}, ${b0.current})`);
    await selectAcross(page, 'harbour', 'Lakeside Marina', b0, 'fannette → marina');
    const t0 = await origin(page);
    await page.click('.lk-livechart .lkc-card .go');
    check(await reloaded(page, t0), 'fannette → marina: Start here reloads');
    await sailing(page);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'south-lake', `fannette → marina: one reload onto South Lake's level (${loads.length} loads, ${s.key})`);
    check(s.shell === 'gone' && s.mode === 'sail' && s.carried?.go === 'sail' && s.selected == null && s.card == null, `fannette → marina: sailing at once, no card, no second press (${JSON.stringify({ shell: s.shell, mode: s.mode, selected: s.selected })})`);
    check(s.current === 'harbour' && near(s, ROW.harbour, 5) && s.berthed, `fannette → marina: tied up in the slip (${s.x.toFixed(1)}, ${s.z.toFixed(1)}, berthed ${s.berthed})`);
    check(Math.abs(s.hour - b0.hour) < 0.2 && s.weather === 'clear' && s.wind === 2, `fannette → marina: the card's hour, weather and wind kept (${b0.hour.toFixed(2)} → ${s.hour.toFixed(2)}, ${s.weather}, level ${s.wind})`);
    await page.waitForTimeout(2000);
    check(loads.length === 2, `fannette → marina: no further reload (${loads.length} loads)`);
    check(errors.length === 0, `fannette → marina: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // saved Lakeside Marina; one click on The narrows, then Start here
    const { ctx, page, errors, loads } = await open('harbour');
    const b0 = await state(page);
    check(b0.key === 'south-lake' && b0.current === 'harbour', `marina: the page opens on South Lake's level in the slip (${b0.key}, ${b0.current})`);
    await selectAcross(page, 'narrows', 'The narrows', b0, 'marina → The narrows');
    const t0 = await origin(page);
    await page.click('.lk-livechart .lkc-card .go');
    check(await reloaded(page, t0), 'marina → The narrows: Start here reloads');
    await sailing(page);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'bay' && s.current === 'narrows', `marina → The narrows: one reload onto the bay's level (${loads.length} loads, ${s.key}, ${s.current})`);
    check(s.shell === 'gone' && s.mode === 'sail' && s.card == null && near(s, ROW.narrows, 120) && !s.berthed && s.sog > 0.3, `marina → The narrows: under way off The narrows at once, no card (${Math.round(s.x)}, ${Math.round(s.z)}, sog ${s.sog?.toFixed(2)})`);
    await page.waitForTimeout(2000);
    check(loads.length === 2, `marina → The narrows: no further reload (${loads.length} loads)`);
    check(errors.length === 0, `marina → The narrows: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // saved Lakeside Marina; Tessie picked on the panel, then The narrows' Dive in here: the reload enters her there (not the boat)
    const { ctx, page, errors, loads } = await open('harbour');
    await page.click('#lk-load button[data-vb=tessie]'); await page.waitForTimeout(1500);
    const at = await pinAt(page, 'narrows');
    await page.mouse.click(at.x, at.y); await page.waitForTimeout(900);
    const go = await page.evaluate(() => document.querySelector('.lk-livechart .lkc-card .go')?.textContent ?? '');
    check(/dive in here/i.test(go), `marina → The narrows as Tessie: the card offers Dive in here (${go})`);
    const t0 = await origin(page);
    await page.click('.lk-livechart .lkc-card .go');
    check(await reloaded(page, t0), 'marina → The narrows as Tessie: Dive in here reloads');
    await sailing(page);
    const her = await page.waitForFunction(() => window.__velia.m4.ui.services.get('played')?.as === 'tessie', null, { timeout: 60000, polling: 200 }).then(() => true, () => false);
    const s = await state(page), n = await page.evaluate(() => window.__velia.tessie?.sim?.state?.nose ?? null);
    check(her && s.key === 'bay' && s.current === 'narrows' && n && near(n, ROW.narrows, 300), `marina → The narrows as Tessie: one reload, and you are her off The narrows (${her}, ${s.key}, ${n ? `${Math.round(n.x)}, ${Math.round(n.z)}` : 'no nose'})`);
    check(loads.length === 2 && errors.length === 0, `marina → The narrows as Tessie: no further reload, no page errors (${loads.length} loads; ${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // saved Lakeside Marina; a double click on The narrows (its Start here)
    const { ctx, page, errors, loads } = await open('harbour');
    const t0 = await origin(page), at = await pinAt(page, 'narrows');
    await page.mouse.click(at.x, at.y); await page.waitForTimeout(120); await page.mouse.click(at.x, at.y);
    check(await reloaded(page, t0), 'marina → The narrows, double click: reloads');
    await sailing(page);
    const s = await state(page);
    check(loads.length === 2 && s.key === 'bay' && s.current === 'narrows' && s.shell === 'gone' && s.mode === 'sail' && s.card == null && near(s, ROW.narrows, 120) && !s.berthed,
      `marina → The narrows, double click: one reload, under way off The narrows with no further press (${loads.length} loads, ${s.key}, ${Math.round(s.x)}, ${Math.round(s.z)})`);
    await page.waitForTimeout(2000);
    check(loads.length === 2, `marina → The narrows, double click: no further reload (${loads.length} loads)`);
    check(errors.length === 0, `marina → The narrows, double click: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // site data blocked (a real Chrome profile: Settings › Privacy › "Don't allow sites to save data"): the head's store in memory
    // stands in and the reload empties it, so the pick rides in the address (?birth=); the new load opens at it, and drops it
    const dir = mkdtempSync(resolve(TMP, 'blocked-'));
    mkdirSync(resolve(dir, 'Default'), { recursive: true });
    writeFileSync(resolve(dir, 'Default', 'Preferences'), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
    const ctx = await chromium.launchPersistentContext(dir, { ...DESK, executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
    try {
      const page = ctx.pages()[0] ?? await ctx.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
      // document loads only (the address's replaceState is a same-document navigation: no request)
      const loads = []; page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads.push(r.url()); });
      await page.addInitScript(PERSON);
      await page.goto(`${BASE}/?seed=1&attract=0&music=0`, { waitUntil: 'load' });
      const blocked = await page.evaluate(() => { try { return window.__veliaMemStore?.sessionStorage === true && !Object.getOwnPropertyDescriptor(window, 'sessionStorage')?.get; } catch { return false; } });
      check(blocked, 'blocked: the profile blocks site data (the head\'s store in memory stands in)');
      await home(page);
      const b0 = await state(page);
      check(b0.key === 'bay' && b0.current === 'fannette', `blocked: a first visit opens Off Fannette, in the bay (${b0.key}, ${b0.current})`);
      const t0 = await origin(page), at = await pinAt(page, 'harbour');
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(1500);
      check((await origin(page)) === t0 && (await state(page)).selected === 'bp-harbour', 'blocked: one click selects Lakeside Marina, no reload');
      await page.click('.lk-livechart .lkc-card .go');
      check(await reloaded(page, t0), 'blocked: Start here reloads');
      check(new URL(loads[1] ?? 'http://x/').searchParams.get('birth') === 'harbour', `blocked: the reload's address carries the pick (${loads[1]})`);
      await home(page).catch(() => sailing(page));
      const s = await state(page);
      check(loads.length === 2 && s.key === 'south-lake' && s.current === 'harbour' && near(s, ROW.harbour, 120), `blocked: one reload onto South Lake's level at Lakeside Marina (${loads.length} loads, ${s.key}, ${s.current}, ${Math.round(s.x)}, ${Math.round(s.z)})`);
      const href = await page.evaluate(() => location.href);
      check(!new URL(href).searchParams.has('birth') && new URL(href).searchParams.get('seed') === '1', `blocked: the new load drops ?birth= from the address, keeps the rest (${href})`);
      await page.waitForTimeout(2000);
      check(loads.length === 2, `blocked: no further reload (${loads.length} loads)`);
      check(errors.length === 0, `blocked: no page errors (${errors.slice(0, 2).join(' | ')})`);
    } finally {
      await ctx.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
