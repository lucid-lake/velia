// The system stats on the live v2 page (v2/ui/perfHud.js, its button and plate in v2/ui/keyHelp.js, the numbers from v2/main.js):
//   - the stats button directly above the keys panel's H button, the same 36 x 36 glass, flush to the screen's right edge, "System
//     stats"; a click opens the stats in the keys panel's place and glass (flush right, rounded left), rows like the keys panel's: FPS,
//     Frame, Worst, (GPU time), Quality, Draws, Triangles, Memory, Device; the text 2-4 times a second; its own cost
//   - one panel at a time: the stats close the keys and H closes the stats; the open panel's button shows ×, the other its icon; both
//     closed, both icons; the area is remembered across a reload; no key opens the stats
//   - closed, nothing is sampled (the meter's frames stop); open, it is
//   - at 1280 x 720, 1440 x 900 and 1920 x 1080: flush right, clear of the wind dial, the Chart, the top bar and the cockpit's controls
//   - the colours: normal play at 13:00 reads all cream; a lowered render scale reads amber with its ▲
//   - a phone, a finger-only device and a capture: no stats button, no keys panel
// Stills (STATS_STILLS=<dir>): the keys panel open (with TARGET), the stats open, both closed, each 1280 x 720.
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/perfHud.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const STILLS = process.env.STATS_STILLS ?? null;
if (STILLS) mkdirSync(STILLS, { recursive: true });
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const seen = (s) => { try { const k = 'lakeshore.settings.v1', o = JSON.parse(localStorage.getItem(k) ?? '{}'); Object.assign(o, s); localStorage.setItem(k, JSON.stringify(o)); if (!sessionStorage.getItem('fresh')) { localStorage.removeItem('lakeshore.keyhelp.v1'); sessionStorage.setItem('fresh', '1'); } } catch {} };
const Q = 'mode=sail&hour=15&seed=1&noload=1&hud=full&arrival=0&once=0&fv=1&hm=0&chatter=0';

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const ready = (page) => page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.keyHelp?.statsTab && window.__velia.m4.ui.station?.shown, null, { timeout: 240000 });
const state = (page) => page.evaluate(() => {
  const K = window.__velia.m4.ui.keyHelp, shown = (e) => !!e && !e.classList.contains('gone') && !e.hidden && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
  const d = (b) => b?.querySelector('path')?.getAttribute('d') ?? null;
  return { panel: K.panel, keys: shown(K.el), stats: shown(K.statsEl), hGlyph: d(K.tab), sGlyph: d(K.statsTab), label: K.statsTab?.getAttribute('aria-label'), expanded: K.statsTab?.getAttribute('aria-expanded'),
    ticks: window.__velia.perfHud?.state.ticks ?? null, sampling: !!window.__velia.perfHud?.shown };
});
const X = /^M2\.5 2\.5/, BARS = /^M2\.5 10V7\.5/, H = /^M3 2v8/;
const geo = (page) => page.evaluate(() => {
  const K = window.__velia.m4.ui.keyHelp, rc = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  const others = [...document.querySelectorAll('.lk-cv, .lk-chart .small, .nb .isl, .lk-thr, .lk-ftab, .lk-helm .pad, .lk-sw, .lk-assist, .lk-nav, .lk-view')].filter(vis).map((e) => ({ ...rc(e), n: e.className.baseVal ?? e.className }));
  const cs = getComputedStyle(K.statsEl);
  return { W: innerWidth, plate: rc(K.statsEl), sTab: rc(K.statsTab), hTab: rc(K.tab), others, radius: [cs.borderTopLeftRadius, cs.borderTopRightRadius], bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter };
});
const rectHit = (a, b) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
// a round dial (the Coach, the Chart: .lk-cv, .lk-chart .small) against a box: its face and a 5 px rim; anything else by its box
const hit = (o, b) => { if (!/lk-cv|small/.test(o.n)) return rectHit(o, b); const cx = (o.x + o.r) / 2, cy = (o.y + o.b) / 2, r = o.w / 2 + 5;
  return Math.hypot(Math.max(b.x, Math.min(cx, b.r)) - cx, Math.max(b.y, Math.min(cy, b.b)) - cy) < r; };
const shot = async (page, name) => { if (STILLS) await page.screenshot({ path: join(STILLS, `${name}.png`) }); };
const open = async (url, { viewport = { width: 1280, height: 720 }, ...o } = {}) => {
  const ctx = await browser.newContext({ viewport, ...o });
  await ctx.addInitScript(seen, SEEN);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${url}`, { waitUntil: 'load' });
  return { ctx, page, errors };
};
try {
  // ---------------- 1280 x 720: the button, the panel, one at a time, the sampling ----------------
  {
    const { ctx, page, errors } = await open(Q);
    await ready(page); await page.waitForTimeout(2500);
    let s = await state(page);
    check(s.panel === 'help' && s.keys && !s.stats && X.test(s.hGlyph ?? '') && BARS.test(s.sGlyph ?? '') && s.label === 'System stats' && s.expanded === 'false',
      `a first visit: the keys panel open (H shows ×), the stats button its bar chart, "${s.label}" (${JSON.stringify(s)})`);
    const t0 = s.ticks; await page.waitForTimeout(1500); s = await state(page);
    check(!s.sampling && s.ticks === t0, `the stats closed: nothing sampled (${t0} → ${s.ticks} frames)`);
    await page.mouse.move(640, 300); await page.waitForTimeout(400);
    await shot(page, '1-help-open');
    // the stats button: above H, the same size, flush right; a click opens the stats in the keys panel's place
    let g = await geo(page);
    check(Math.abs(g.sTab.r - g.W) < 0.5 && Math.abs(g.hTab.r - g.W) < 0.5 && g.sTab.w === 36 && g.sTab.h === 36 && g.sTab.w === g.hTab.w && Math.abs(g.sTab.x - g.hTab.x) < 0.5 && g.hTab.y - g.sTab.b >= 6 && g.hTab.y - g.sTab.b <= 8,
      `the stats button: 36 x 36, flush right, directly above H (${JSON.stringify({ s: g.sTab, h: g.hTab })})`);
    const keysBox = await page.evaluate(() => { const r = window.__velia.m4.ui.keyHelp.el.getBoundingClientRect(); return { y: r.y, r: r.right }; });
    await page.click('button.lk-help-tab.st'); await page.waitForTimeout(600);
    s = await state(page);
    const focus = await page.evaluate(() => document.activeElement?.className ?? '');
    check(s.panel === 'stats' && s.stats && !s.keys && X.test(s.sGlyph ?? '') && H.test(s.hGlyph ?? '') && s.expanded === 'true' && !/lk-help-tab/.test(focus),
      `a click: the stats open and the keys panel closes; the stats button shows ×, H its H; no focus left on it (${JSON.stringify(s)}, focus ${focus || 'body'})`);
    g = await geo(page);
    check(Math.abs(g.plate.y - keysBox.y) < 0.5 && Math.abs(g.plate.r - g.W) < 0.5 && g.radius[1] === '0px' && parseFloat(g.radius[0]) > 0 && /blur/.test(g.blur ?? ''),
      `the keys panel's place and glass: the same top (${g.plate.y} vs ${keysBox.y}), flush right, rounded left and square right, blurred (${JSON.stringify({ r: g.radius, bg: g.bg })})`);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => window.__velia.perfHud.state);
    const lines = st.lines?.map(([k, v, l]) => [k, v.replace(/^▲ /, ''), l]) ?? [];   // the load's own hitch may mark a row amber: read the values
    const labels = lines.map((l) => l[0]).filter((k) => k !== 'GPU time').join();
    const val = (k) => lines.find((l) => l[0] === k)?.[1] ?? '';
    check(labels === 'FPS,Frame,Worst,Quality,Draws,Triangles,Memory,Device', `the rows: ${lines.map((l) => l[0]).join(', ')}`);
    check(/^\d+$/.test(val('FPS')) && /^\d+\.\d ms$/.test(val('Frame')) && /^L\d · \d\.\d\d×$/.test(val('Quality')) && /^\d+$/.test(val('Draws')) && /^[\d.]+[kM]?$/.test(val('Triangles')) && /^\d+ MB$/.test(val('Memory')) && val('Device').length > 2
      && (!lines.some((l) => l[0] === 'GPU time') || /^\d+\.\d ms$/.test(val('GPU time'))), `the readings: ${JSON.stringify(lines.map((l) => l[1]))}`);
    const look = await page.evaluate(() => { const K = window.__velia.m4.ui.keyHelp.statsEl, dt = K.querySelector('dt'), kb = K.querySelector('kbd'), r = [...K.querySelectorAll('dt')].map((e) => e.getBoundingClientRect().height);
      const pitch = parseFloat(getComputedStyle(window.__velia.m4.ui.keyHelp.el).getPropertyValue('--lk-help-row')) || 36;
      const cs = (e) => getComputedStyle(e); return { fs: parseFloat(cs(dt).fontSize), tt: cs(dt).textTransform, num: cs(kb).fontVariantNumeric, border: cs(kb).borderTopStyle, rows: r, pitch, widths: [...K.querySelectorAll('kbd')].map((k) => Math.round(k.getBoundingClientRect().width)) }; });
    check(look.fs >= 15 && look.tt === 'uppercase' && /tabular-nums/.test(look.num) && look.border === 'solid' && look.rows.every((h) => Math.abs(h - look.pitch) < 0.5) && new Set(look.widths).size === 1,
      `rows like the keys panel's: 15 px uppercase labels, the keys panel's row pitch, the values in caps of one width, tabular (${JSON.stringify(look)})`);
    const a = await page.evaluate(() => window.__velia.perfHud.state); await page.waitForTimeout(3000); const b = await page.evaluate(() => window.__velia.perfHud.state);
    const hz = (b.paints - a.paints) / 3, fps = (b.ticks - a.ticks) / 3;
    check(hz >= 2 && hz <= 4 && fps > hz * 3, `open: the text at ${hz.toFixed(1)} Hz, the meter at ${fps.toFixed(0)} frames a second (not a paint each frame)`);
    console.log(`INFO  the stats' cost: ${b.msPerTick.toFixed(4)} ms an open frame (meter + paint share), ${b.msPerPaint.toFixed(3)} ms a paint`);
    check(b.msPerTick < 0.1, `its own cost under 0.1 ms a frame (${b.msPerTick.toFixed(4)})`);
    await page.mouse.move(640, 300); await page.waitForTimeout(400);
    await shot(page, '2-stats-open');
    // the layout at three sizes: flush right, clear of the dials, the bar and the cockpit's controls
    for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(800);
      g = await geo(page);
      const hits = g.others.filter((o) => hit(o, g.plate) || hit(o, g.sTab) || hit(o, g.hTab)).map((o) => o.n);
      check(Math.abs(g.plate.r - g.W) < 0.5 && Math.abs(g.sTab.r - g.W) < 0.5 && g.sTab.y >= 0 && g.plate.b <= h && !hits.length,
        `${w} x ${h}: the stats and both buttons flush right, nothing overlaps (${hits.join(', ') || `plate ${Math.round(g.plate.x)},${Math.round(g.plate.y)} ${Math.round(g.plate.w)}x${Math.round(g.plate.h)}`})`);
    }
    await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(600);
    // H opens the keys and closes the stats; the sampling stops
    await page.keyboard.press('KeyH'); await page.waitForTimeout(500);
    s = await state(page);
    check(s.panel === 'help' && s.keys && !s.stats && !s.sampling && X.test(s.hGlyph ?? '') && BARS.test(s.sGlyph ?? ''), `H: the keys open, the stats close (${JSON.stringify(s)})`);
    const t1 = s.ticks; await page.waitForTimeout(1500);
    check((await state(page)).ticks === t1, 'closed again: the sampling stopped');
    // both closed: both icons
    await page.click('button.lk-help-tab:not(.st)'); await page.waitForTimeout(500);
    s = await state(page);
    check(s.panel === null && !s.keys && !s.stats && H.test(s.hGlyph ?? '') && BARS.test(s.sGlyph ?? ''), `both closed: H and the bar chart stacked (${JSON.stringify(s)})`);
    await page.mouse.move(640, 300); await page.waitForTimeout(400);
    await shot(page, '3-both-closed');
    // no key opens the stats (every letter and digit, plain and with Shift)
    const letters = [...'ABDEFGIJKLMNOQRSUVXYZ'].map((c) => `Key${c}`).concat(['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Backquote', 'Slash']);
    for (const k of letters) { await page.keyboard.press(k); await page.keyboard.press(`Shift+${k}`); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    check((await state(page)).panel !== 'stats', `no key opens the stats (${(await state(page)).panel})`);
    // the stats again, then a reload: remembered
    await page.evaluate(() => window.__velia.m4.front?.home?.close?.());
    await page.click('button.lk-help-tab.st'); await page.waitForTimeout(400);
    check((await state(page)).panel === 'stats', 'the stats open again');
    await page.reload({ waitUntil: 'load' }); await ready(page); await page.waitForTimeout(2000);
    s = await state(page);
    check(s.panel === 'stats' && s.stats && !s.keys && s.sampling, `a reload: the stats as left (${JSON.stringify(s)})`);
    await page.click('button.lk-help-tab.st'); await page.waitForTimeout(400);
    check((await state(page)).panel === null, 'its × closes it');
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ') || 'none'})`);
    await ctx.close();
  }
  // ---------------- the colours: normal play at 13:00 reads all cream; the governor's lower scale reads amber with its ▲ ----------------
  {
    const statsOn = (page) => page.evaluate(() => window.__velia.m4.ui.keyHelp.openStats());
    const { ctx, page, errors } = await open('mode=sail&hour=13&seed=1&noload=1&hud=full&arrival=0&once=0&fv=1&hm=0&chatter=0');
    await ready(page); await statsOn(page);
    const cells = () => page.evaluate(() => [...document.querySelectorAll('#lk-stats dt')].map((d) => { const v = d.nextElementSibling.querySelector('kbd'); return { k: d.textContent, t: v.textContent, lv: v.dataset.level ?? '', c: getComputedStyle(v).color }; }));
    const cream = await page.waitForFunction(() => { const v = [...document.querySelectorAll('#lk-stats kbd')]; return v.length >= 8 && v.every((e) => !e.dataset.level && !e.textContent.startsWith('▲')); }, null, { timeout: 45000, polling: 500 }).then(() => true, () => false);
    const c0 = await cells();
    check(cream, `Sail at 13:00, loaded: every row cream, no ▲ (${c0.map((c) => `${c.k} ${c.t}${c.lv ? ` [${c.lv}]` : ''}`).join(' | ')})`);
    check(errors.length === 0, `13:00: no page errors (${errors.slice(0, 2).join(' | ') || 'none'})`);
    await page.goto(`${BASE}/?mode=sail&hour=13&seed=1&noload=1&hud=full&arrival=0&once=0&fv=1&hm=0&chatter=0&scale=0.85&gov=0`, { waitUntil: 'load' });
    await ready(page); await statsOn(page);
    const amber = await page.waitForFunction(() => [...document.querySelectorAll('#lk-stats dt')].some((d) => d.textContent === 'Quality' && d.nextElementSibling.querySelector('kbd').dataset.level === 'amber'), null, { timeout: 20000, polling: 250 }).then(() => true, () => false);
    const c1 = await cells(), q = c1.find((c) => c.k === 'Quality'), m = c1.find((c) => c.k === 'Memory');
    check(amber && q?.t === '▲ L0 · 0.85×' && q.c === 'rgb(247, 192, 96)' && m?.lv === '' && !m.t.startsWith('▲'), `?scale=0.85: Quality amber with its ▲ (${q?.t}, ${q?.c}); Memory stays cream (${m?.t})`);
    await ctx.close();
  }
  // ---------------- a phone, a finger-only device, a capture: neither button ----------------
  for (const [label, url, o] of [['a phone', `${Q}&profile=form:phone`, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
    ['a finger-only device', `${Q}&profile=input:touch`, { viewport: { width: 1180, height: 820 }, hasTouch: true }]]) {
    const { ctx, page } = await open(url, o);
    await page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui, null, { timeout: 240000 }); await page.waitForTimeout(2000);
    check(await page.evaluate(() => !document.querySelector('button.lk-help-tab, #lk-stats, #lk-help')), `${label}: no stats button, no keys panel`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open('hour=15&cam=A&seed=1&headless=1');
    await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
    check(await page.evaluate(() => (window.__velia.perfHud ?? null) === null && !document.querySelector('#lk-stats, button.lk-help-tab')), 'a capture (?headless=1): no stats');
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
