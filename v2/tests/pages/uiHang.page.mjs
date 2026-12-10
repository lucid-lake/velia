// The menu and the start screen stay responsive on a birthplace change (1728 x 1000 at 2x, a laptop's Retina window, mouse, the real v2 page):
//   start screen   after the first load, the first 12 s untouched, then a pick of two other pins on the start's level (UIHANG_LEVEL:
//                  south, Lakeside Marina (?birth=harbour), by default; bay, Off Fannette's): she moves behind the card
//   in play        Sail, Esc to the menu, a pin, "Start here"; then Esc again, the menu idle and the mouse over the map
// Each step records the long animation frames (PerformanceObserver 'long-animation-frame', with their scripts under --verbose),
// every frame interval and the map's ground redraws (liveChart stats().groundDraws). The work count gates always: more than
// GROUND_MAX ground redraws in a step after the first load fails it (the zoomed-in map's ground, redrawn with 'high' filtering for
// every mark update, held the GPU at about 70 ms a frame: clicks waited on it; that fault redraws it 6 to 15 times a step). The
// times are wall time, which a loaded Mac stretches (alone: the busiest frame's scripts 0 to 7 ms, the longest frame 67 to 124 ms;
// at load 60 to 110: the scripts 97 to 115 ms, the frame 103 to 131 ms), so they go through the harness
// (v2/tests/pages/lib/harness.mjs): the busiest frame's script work and the longest frame against LIMIT ms and the median interval
// against MEDIAN ms are budgets (reported; gated with --strict), and WALL_X times each is a ceiling, gated always.
// Run by `npm run test:pages:v2 -- uiHang` (LAKESHORE_BASE set), or node v2/tests/pages/uiHang.page.mjs --base http://127.0.0.1:<port> [--verbose]
import { harness } from './lib/harness.mjs';
import { pickMode } from './pick.mjs';

const VERBOSE = process.argv.includes('--verbose');
const LIMIT = Number(process.env.UIHANG_LIMIT ?? 100);   // ms: the longest frame (long-animation-frame) on a click path, and the scripts in it
const MEDIAN = Number(process.env.UIHANG_MEDIAN ?? 34);   // ms: the median frame interval (two 60 Hz frames): the GPU keeps up
const GROUND_MAX = 4;   // the ground's redraws in one step after the first load: a pick, a hover, a mark update draw none; Esc to the menu 1
const WALL_X = 4;   // the ceilings: WALL_X times each wall budget
const h = await harness();
const { check } = h;
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const WATCH = () => {
  const w = window.__uiHang = { frames: [], gaps: [], gap: 0, last: 0 };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.frames.push({ t: e.startTime, ms: e.duration, block: e.blockingDuration, work: Math.round((e.scripts ?? []).reduce((a, x) => a + x.duration, 0)), render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0, layout: e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : 0, scripts: (e.scripts ?? []).filter((s) => s.duration > 15).map((s) => ({ ms: Math.round(s.duration), inv: s.invoker, src: `${(s.sourceURL ?? '').replace(/^.*\/(?=[^/]+\/[^/]+$)/, '')}:${s.sourceFunctionName ?? ''}:${s.sourceCharPosition ?? ''}` })) }); }).observe({ type: 'long-animation-frame', buffered: false });
  } catch { /* no LoAF: the frame gaps alone */ }
  const tick = (t) => { if (w.last) { w.gap = Math.max(w.gap, t - w.last); w.gaps.push(t - w.last); } w.last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
};
const LEVELS = {   // a start on each detail level: [query, the two start-screen picks, the in-play pick]
  bay: ['&birth=fannette', ['narrows', 'fannette'], 'narrows'],
  south: ['&birth=harbour', ['ski-run', 'harbour'], 'ski-run'],
};
const LEVEL = process.env.UIHANG_LEVEL ?? 'south';
const [EXTRA, PICKS, PLAYPICK] = LEVELS[LEVEL];
const DESK = { viewport: { width: Number(process.env.UIHANG_W ?? 1728), height: Number(process.env.UIHANG_H ?? 1000) }, deviceScaleFactor: Number(process.env.UIHANG_DPR ?? 2) };
const ctx = await h.browser.newContext(DESK);
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(PERSON); await page.addInitScript(WELCOMED); await page.addInitScript(WATCH);
await page.goto(`${h.BASE}/?mode=sail&hour=15&seed=1&attract=0${EXTRA}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services.get('mapScreen'), null, { timeout: 240000 });
await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
await page.waitForTimeout(500);

const reset = () => page.evaluate(() => { const w = window.__uiHang; w.frames.length = 0; w.gaps.length = 0; w.gap = 0; w.last = 0; });
const groundDraws = () => page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').stats().groundDraws);
// wall: the longest frame's budget (Esc to the menu: none, its frame carries the play scene's last present, 92 to 172 ms; the
// ceiling still holds it). ground: the redraws' limit (the first 12 s: none, the ground is drawn once per raster as each arrives,
// 3 alone and 6 to 9 when a loaded machine spreads the arrivals over more frames)
async function measure(name, fn, settle = 2500, { wall = LIMIT, ground = GROUND_MAX } = {}) {
  const gd0 = await groundDraws();
  await reset();
  await fn();
  await page.waitForTimeout(settle);
  const r = await page.evaluate(() => window.__uiHang);
  const gd = (await groundDraws()) - gd0;
  const worst = r.frames.reduce((a, f) => (f.ms > (a?.ms ?? 0) ? f : a), null);
  const ms = Math.round(worst?.ms ?? 0);
  if (VERBOSE) for (const f of r.frames.filter((f) => f.ms > 60)) console.log(`  ${name}: frame ${Math.round(f.ms)} ms (render ${f.render}, layout ${f.layout})`, JSON.stringify(f.scripts));
  const g = r.gaps.slice().sort((a, b) => a - b), med = g.length ? g[g.length >> 1] : 0;
  const sum = Math.max(0, ...r.frames.map((f) => f.work));
  const X = WALL_X;
  check((ground == null || gd <= ground) && sum < LIMIT * X && ms < LIMIT * X && med < MEDIAN * X,
    `${name}: ground redraws ${gd} (limit ${ground ?? 'none: the first load'}); ceilings: the busiest frame's script work ${sum} ms` +
    ` and the longest frame ${ms} ms (${LIMIT * X}), the median frame ${med.toFixed(1)} ms (${MEDIAN * X};` +
    ` ${r.frames.length} long frames, longest gap ${Math.round(r.gap)} ms)`);
  h.budget(sum, LIMIT, `${name}: the busiest frame's script work`);
  if (wall) h.budget(ms, wall, `${name}: the longest frame`);
  h.budget(med, MEDIAN, `${name}: the median frame`);
}
const pinAt = (id) => page.evaluate((id) => { const S = window.__velia.m4.ui.services, r = S.get('birthplace').list().find((q) => q.id === id); S.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp: 3, animate: false }); return S.get('liveChart').toClient(r.x, r.z); }, id);
const current = () => page.evaluate(() => window.__velia.birthplaces.current);

await measure('start screen: the first 12 s after the card', async () => {}, 12000, { ground: null });
// the start screen: two picks on the bay's level
for (const id of PICKS) {
  const at = await pinAt(id); await page.waitForTimeout(800);
  await measure(`start screen: pick ${id}`, async () => {
    await page.mouse.move(at.x, at.y); await page.mouse.click(at.x, at.y);
    await page.waitForFunction((id) => window.__velia.birthplaces.current === id, id, { timeout: 30000 });
  }, 8000);
}
check(await current() === PICKS[1], `start screen: the picks moved her (${await current()})`);

// in play: Sail, Esc, a pin, Start here
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await pickMode(page, 'sail');
await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
await page.waitForTimeout(4000);
await measure('in play: Esc opens the menu', async () => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.state === 'menu', null, { timeout: 10000 });
}, 2500, { wall: null });
const vk = await pinAt(PLAYPICK); await page.waitForTimeout(600);
await measure('menu: hover and click a pin', async () => { await page.mouse.move(vk.x, vk.y); await page.waitForTimeout(200); await page.mouse.click(vk.x, vk.y); }, 1200);
await measure('menu: Start here', async () => {
  await page.click('.lk-livechart .lkc-card .go');
  await page.waitForFunction((id) => window.__velia.birthplaces.current === id, PLAYPICK, { timeout: 30000 });
}, 3500);
await page.keyboard.press('Escape');
await page.waitForFunction(() => document.getElementById('lk-load').dataset.state === 'menu', null, { timeout: 10000 });
await page.waitForTimeout(1500);
await measure('menu: idle 3 s', async () => {}, 3000);
await measure('menu: move the mouse over the map', async () => { for (let i = 0; i < 20; i++) { await page.mouse.move(500 + i * 25, 300 + (i % 5) * 20); await page.waitForTimeout(40); } }, 800);
check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
await ctx.close();
await h.done();
