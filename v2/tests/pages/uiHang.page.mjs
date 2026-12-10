// The menu and the start screen stay responsive on a birthplace change (1728 x 1000 at 2x, a laptop's Retina window, mouse, the real v2 page):
//   start screen   after the first load, the first 12 s untouched, then a pick of two other pins on the start's level (UIHANG_LEVEL:
//                  south, Lakeside Marina (?birth=harbour), by default; bay, Off Fannette's): she moves behind the card
//   in play        Sail, Esc to the menu, a pin, "Start here"; then Esc again, the menu idle and the mouse over the map
// Each step records the long animation frames (PerformanceObserver 'long-animation-frame', with their scripts under --verbose),
// every frame interval and the map's work counts (liveChart stats(): ground redraws, redraws, name layouts, name and row builds).
// The work counts gate always, each against its own limit per step (WORK): the zoomed-in map's ground, redrawn with 'high'
// filtering for every mark update, held the GPU at about 70 ms a frame and clicks waited on it; a rebuild or relayout on every
// frame is the same kind of hang. The times are wall time, which a loaded Mac stretches, so they go through the harness
// (v2/tests/pages/lib/harness.mjs): the busiest frame's script work and the longest frame against LIMIT ms and the median interval
// against MEDIAN ms are budgets (reported; gated with --strict); WALL_X times LIMIT is a ceiling for each of the two, and
// MEDIAN_MAX a ceiling for the median, gated always. Load stretches the longest frame, not the median: a median past MEDIAN_MAX
// means the page itself ran slow on most frames.
// Run by `npm run test:pages:v2 -- uiHang` (LAKESHORE_BASE set), or node v2/tests/pages/uiHang.page.mjs --base http://127.0.0.1:<port> [--verbose]
import { harness } from './lib/harness.mjs';
import { pickMode } from './pick.mjs';

const VERBOSE = process.argv.includes('--verbose');
const LIMIT = Number(process.env.UIHANG_LIMIT ?? 100);   // ms: the longest frame (long-animation-frame) on a click path, and the scripts in it
const MEDIAN = Number(process.env.UIHANG_MEDIAN ?? 34);   // ms: the median frame interval (two 60 Hz frames): the GPU keeps up
// ms: the median interval's ceiling. Intervals come in whole 60 Hz frames, so it sits between three (50 ms, a loaded machine) and
// four (66.7 ms: the ground redrawn on every frame held frames at about 70 ms)
const MEDIAN_MAX = 60;
const WALL_X = 2;   // the frame and script ceilings: WALL_X times LIMIT
// the map's work in one step, as limits on each stats() count's delta. The ground, the names' layout and the rows and names are
// rebuilt on an event (a pick, a mark update, Esc to the menu: one or two each), never a frame. The chart redraws while a mark or a
// name fades or the view moves, so its redraws are limited to a share of the step's frames (DRAW_SHARE): a redraw on every frame is 1
const WORK = { groundDraws: 4, layouts: 4, nameBuilds: 4, rowBuilds: 4 };
const DRAW_SHARE = 0.5;
// the first 12 s after the card: the ground and the names are redone as each raster arrives, more often when a loaded machine
// spreads the arrivals over more frames; a redraw on every frame would be hundreds
const FIRST = { groundDraws: 20, layouts: 20, nameBuilds: 20, rowBuilds: 20 };
const COUNTS = ['draws', ...Object.keys(WORK)];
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
const work = () => page.evaluate((keys) => { const s = window.__velia.m4.ui.services.get('liveChart').stats(); return Object.fromEntries(keys.map((k) => [k, s[k]])); }, COUNTS);
// wall: the longest frame's budget and frame: its ceiling (Esc to the menu: no budget and a higher ceiling, its frame carries the
// play scene's last present)
async function measure(name, fn, settle = 2500, { wall = LIMIT, frame = LIMIT * WALL_X, limits = WORK } = {}) {
  const w0 = await work();
  await reset();
  await fn();
  await page.waitForTimeout(settle);
  const r = await page.evaluate(() => window.__uiHang);
  const w1 = await work();
  const d = Object.fromEntries(COUNTS.map((k) => [k, w1[k] - w0[k]]));
  const worst = r.frames.reduce((a, f) => (f.ms > (a?.ms ?? 0) ? f : a), null);
  const ms = Math.round(worst?.ms ?? 0);
  if (VERBOSE) for (const f of r.frames.filter((f) => f.ms > 60)) console.log(`  ${name}: frame ${Math.round(f.ms)} ms (render ${f.render}, layout ${f.layout})`, JSON.stringify(f.scripts));
  const g = r.gaps.slice().sort((a, b) => a - b), med = g.length ? g[g.length >> 1] : 0;
  const sum = Math.max(0, ...r.frames.map((f) => f.work));
  const lim = { ...limits, draws: Math.floor((r.gaps.length + 1) * DRAW_SHARE) };
  check(COUNTS.every((k) => d[k] <= lim[k]), `${name}: the map's work ${COUNTS.map((k) => `${k} ${d[k]} (limit ${lim[k]})`).join(', ')}; ${r.gaps.length + 1} frames`);
  h.ceiling(sum, LIMIT * WALL_X, `${name}: the busiest frame's script work`);
  h.ceiling(ms, frame, `${name}: the longest frame (${r.frames.length} long frames, longest gap ${Math.round(r.gap)} ms)`);
  h.ceiling(med, MEDIAN_MAX, `${name}: the median frame`);
  h.budget(sum, LIMIT, `${name}: the busiest frame's script work`);
  if (wall) h.budget(ms, wall, `${name}: the longest frame`);
  h.budget(med, MEDIAN, `${name}: the median frame`);
}
const pinAt = (id) => page.evaluate((id) => { const S = window.__velia.m4.ui.services, r = S.get('birthplace').list().find((q) => q.id === id); S.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp: 3, animate: false }); return S.get('liveChart').toClient(r.x, r.z); }, id);
const current = () => page.evaluate(() => window.__velia.birthplaces.current);

await measure('start screen: the first 12 s after the card', async () => {}, 12000, { limits: FIRST });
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
}, 2500, { wall: null, frame: LIMIT * 3 });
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
