// A move in play to a start on another detail level (the menu's pin, Start here) gives what a fresh load there gives. The page
// holds only its start's level, and its forest box, rocks, shore field, ground photo, place parts, granite, traffic and their
// sounds are chosen at boot from it, so the move reloads the page into the pick (main.js farMove), sailing there at once.
//   Zephyr Cove → Sand Harbor     the region set after the move equals a fresh Sand Harbor load's (level, forest box, rocks box, shore
//                                 tiles, pier sets, building sets, granite, place meshes, power traffic, ground photo); the VHF's
//                                 forecast on air before the move is off after it (channel 16, no job, nothing playing); Sail entered
//   six moves                     Zephyr Cove ↔ Sand Harbor, six times: the JS heap, the pipelines and the terrain's grids at each
//                                 destination stay flat (each move lets the old start's world go whole)
//   the same level                Off Fannette → The narrows stays an in-place move (no reload); the time to playable of both logged
// Run by `npm run test:pages:v2 -- regionMove`, or node v2/tests/pages/regionMove.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const DESK = { viewport: { width: 1280, height: 720 } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const Q = 'mode=sail&hour=15&seed=1&attract=0&music=0&chartground=webp&arrival=0';

async function open(ctx, birth) {
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  let navs = 0; page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/?${Q}&birth=${birth}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front?.birthplaceCard && window.__velia.m4.ui.services.get('mapScreen'), null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000 });
  await page.waitForTimeout(800);
  return { page, errors, navs: () => navs };
}
async function sail(page) {
  await pickMode(page, 'sail');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 60000 });
}
// the region set: what the page loaded for its start
const regionSet = (page) => page.evaluate(() => {
  const v = window.__velia, s = v._stats();
  return { level: v.terrainLevel?.key, forest: s.forest?.region ?? null, rocks: s.rocks?.box ?? null, shore: s.shore?.tiles ?? null, piers: s.towns?.sets ?? null,
    buildings: v.buildings?.stats?.sets ?? null, granite: !!v.granite, places: Object.keys(v.harbour?.stats?.places?.places ?? {}), power: !!v.power, photo: v.ground?.stats?.region ?? null };
});
// read once the pipelines stop building (the same count for 3 s) and after a full GC, so the heap is what the page holds
async function counters(page) {
  let last = -1, same = 0;
  for (let i = 0; i < 60 && same < 6; i++) { await page.waitForTimeout(500); const n = await page.evaluate(() => window.__velia._stats().pipelines.total); same = n === last ? same + 1 : 0; last = n; }
  await page.evaluate(() => { window.gc?.(); window.gc?.(); });
  return read(page);
}
const read = (page) => page.evaluate(() => { const v = window.__velia, s = v._stats(); return { heap: performance.memory?.usedJSHeapSize ?? 0, pipelines: s.pipelines.total, grids: s.terrain.grids, bytes: s.terrain.bytes }; });
const settled = (page) => page.waitForFunction(() => window.__velia.ground?.stats?.done === true && (window.__velia.terrainLevel?.key !== 'sand-harbor' || !!window.__velia.granite), null, { timeout: 120000, polling: 250 }).catch(() => {});
// the menu's pin, then Start here; returns the ms from the press to playable (in play at the pin, the world's first view in)
async function startHere(page, id) {
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  await page.evaluate((id) => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id); window.__velia.m4.ui.services.get('liveChart').setView({ center: { x: r.x, z: r.z }, mpp: 3, animate: false }); }, id);
  await page.waitForTimeout(400);
  const at = await page.evaluate((id) => { const r = window.__velia.m4.ui.services.get('birthplace').list().find((q) => q.id === id); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); }, id);
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(400);
  const t0 = Date.now();
  await page.click('.lk-livechart .lkc-card .go');
  for (let i = 0; i < 2400; i++) {
    await page.waitForTimeout(100);
    try { if (await page.evaluate((id) => window.__velia?.birthplaces?.current === id && window.__veliaLoading?.state === 'gone' && !!window.__velia?.m4?.ui && !window.__velia.birthplaces.moving, id)) break; } catch { /* the reload */ }
  }
  return Date.now() - t0;
}

try {
  // ---- Zephyr Cove → Sand Harbor, against a fresh Sand Harbor load ----
  const ctx = await browser.newContext(DESK);
  const fresh = await open(ctx, 'sand-harbor');
  await sail(fresh.page); await settled(fresh.page); await fresh.page.waitForTimeout(3000);
  const want = await regionSet(fresh.page);
  await fresh.page.close();

  const { page, errors, navs } = await open(ctx, 'zephyr-cove');
  await sail(page); await page.waitForTimeout(2500);
  check((await regionSet(page)).level === 'zephyr-cove', 'Zephyr Cove start: the page holds its level');
  await page.evaluate(() => window.__velia.m4.captain?.listen?.());   // the forecast on the VHF, as 20 s into a sail
  await page.waitForTimeout(300);
  const air = await page.evaluate(() => window.__velia.m4.captain?.row?.() ?? null);
  check(air?.channel === 'WX 1', `before the move: the VHF's forecast on air (${JSON.stringify(air)})`);
  const nav0 = navs();
  const ms = await startHere(page, 'sand-harbor');
  await settled(page); await page.waitForTimeout(3000);
  const got = await regionSet(page);
  check(navs() > nav0, 'the move to another level reloads into the pick');
  check(JSON.stringify(got) === JSON.stringify(want), `after the move the region set equals a fresh Sand Harbor load (${JSON.stringify(got)} vs ${JSON.stringify(want)})`);
  const radio = await page.evaluate(() => ({ row: window.__velia.m4.captain?.row?.() ?? null, job: !!window.__velia.m4.captain?.job }));
  check(radio.row && radio.row.channel === '16' && !radio.row.playing && !radio.row.chatter && !radio.job, `after the move the VHF is off the air (${JSON.stringify(radio)})`);
  check(await page.evaluate(() => window.__velia.birthplaces.current === 'sand-harbor' && window.__veliaLoading.state === 'gone'), 'after the move she sails at Sand Harbor, in play (no card)');
  console.log(`time: Start here to playable, another level (reload, warm cache): ${ms} ms`);

  // ---- six moves: the counters stay flat ----
  const rows = [];
  const trip = ['zephyr-cove', 'sand-harbor', 'zephyr-cove', 'sand-harbor', 'zephyr-cove', 'sand-harbor'];
  for (const id of trip) {
    const t = await startHere(page, id);
    await settled(page); await page.waitForTimeout(2500);
    rows.push({ id, ms: t, ...(await counters(page)) });
  }
  for (const r of rows) console.log(`move ${r.id}: ${r.ms} ms, heap ${(r.heap / 1e6).toFixed(1)} MB, pipelines ${r.pipelines}, grids ${r.grids}, terrain ${(r.bytes / 1e6).toFixed(2)} MB`);
  const by = (id) => rows.filter((r) => r.id === id);
  for (const id of ['zephyr-cove', 'sand-harbor']) {
    const [a, , c] = by(id);
    check(c.heap <= a.heap * 1.15 && c.pipelines === a.pipelines && JSON.stringify(c.grids) === JSON.stringify(a.grids), `six moves: ${id}'s heap ${(a.heap / 1e6).toFixed(1)} → ${(c.heap / 1e6).toFixed(1)} MB (at most +15 %), pipelines ${a.pipelines} → ${c.pipelines}, grids ${JSON.stringify(a.grids)} → ${JSON.stringify(c.grids)}`);
  }
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();

  // ---- the same level: in place ----
  const ctx2 = await browser.newContext(DESK);
  const b = await open(ctx2, 'fannette');
  await sail(b.page); await b.page.waitForTimeout(2000);
  const n0 = b.navs();
  const ms2 = await startHere(b.page, 'narrows');
  check(b.navs() === n0 && await b.page.evaluate(() => window.__velia.birthplaces.current === 'narrows' && window.__velia.terrainLevel.key === 'bay'), 'the same level: Off Fannette → The narrows moves in place (no reload)');
  console.log(`time: Start here to playable, the same level (in place, the veil): ${ms2} ms`);
  check(b.errors.length === 0, `same level: no page errors (${b.errors.slice(0, 2).join(' | ')})`);
  await ctx2.close();
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nregionMove: all pass');
process.exit(fails ? 1 : 0);
