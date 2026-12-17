// Hands off on the real page (live, not a capture): the launch's 2 min clearance over the trees the page draws.
//   Each craft's Launch waits for the forest's trees to be read back (sim/glider/canopyTop.js: the lidar's crowns, the rules' and the
//   yards'), so the ridge line's look-ahead reads the crowns a wing meets; then the flight is stepped 2 min hands off (the player's own
//   fixed ticks, run ahead of the frames) and its feet's least height over that surface is 15 m or more, with no crash.
//   Fannette Island at 15:00: the hang glider and the paraglider from the hill launch's ramp (sim/hillLaunch.js; the run down its deck
//   started, as a held W starts it), the sailplane as it launches; Sand Harbor at 15:00: the sailplane where the node runs' sailplane can take a ridge line (tools/glider/flightlog.mjs). Its
//   launch takes the ridge line only where the circling pilot climbs RIDGE.climbM from it in 2 min; there its 90 m circle in the young
//   column climbs about 50 to 65 m, so which start it takes turns on the wind's clock at the press (the page's load time): either the
//   ridge line, or the tow's release (LAUNCH.tow.upM over the lake), each flown 2 min hands off above the 15 m line.
//   A ramp's start is a foot launch: its lip stands a few metres over the slope, so its 15 m line is LLD-8's, over the trees and the
//   ground past the slot the forest keeps clear (sim/hillLaunch.js clearingOf), from the lip until it first reaches the lake. Then, low
//   over the bay with no lift, the arcade's guard (sim/glider/arcade.js) flies it on: over the lake ARC.guard.waterM up, over the shore's
//   and the island's pines short of crownM over them where a climb will not buy it; the line there is NEAR_M, never touching.
// Run by `npm run test:pages:v2 -- gliderHands` (LAKESHORE_BASE set), or node v2/tests/pages/gliderHands.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { LAUNCH } from '../../sim/glider/launch.js';
import { RIDGE } from '../../sim/glider/ridgeLine.js';
import { ARC } from '../../sim/glider/arcade.js';
import { gliderSitesOf } from '../../sim/regions.js';
import { clearingOf } from '../../sim/hillLaunch.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const CLEAR_M = RIDGE.clearM, LAKE_M = ARC.guard.waterM / 2, NEAR_M = 5;
const SLOTS = Object.fromEntries(gliderSitesOf(CURRENT_WATERS).hills.flatMap((h) => h.ramps.map((r) => [r.id, clearingOf(r)])));

// the craft aloft (the first from the menu card's Launch, the next by the end card's Launch in another craft), then 2 min hands off in
// the player's fixed ticks: the feet's least height over the surface
async function handsOff(page, craft, first) {
  if (first) {
    await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
    await page.click(`#lk-load .lk-craft[data-craft=${craft}]`); await page.waitForTimeout(300);
    await page.click('#lk-load .lk-links .lk-go');
  }
  return page.evaluate(async ([craft, first, SLOTS]) => {
    const V = window.__velia, frame = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 600 && !V.played.get?.('glider'); i++) await frame();
    const g = V.played.get('glider');
    if (!first) g.again(craft);
    const t0 = performance.now();
    for (;;) { await frame(); const s = g.stats(); if (s.state === 'stand') g.runNow(); if (V.played.as === 'glider' && s.active && s.state === 'aloft' && s.craftId === craft && performance.now() - t0 > 1500) break; if (performance.now() - t0 > 45000) return { err: `not aloft: ${JSON.stringify(g.stats().state)}` }; }
    const s0 = g.stats(), c = g.craft, foot = c.polar.footM, slot = SLOTS[s0.launch.ramp] ?? null;
    const segDist = (x, z, a, b) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
    };
    // min: the feet over the surface (a ramp's start: over the trees and the ground past its slot until it first reaches the lake);
    // lake: a ramp's start over the lake; near: a ramp's start over the land after it
    let min = Infinity, worst = null, lake = Infinity, near = Infinity, nearAt = null, wetOnce = false, crash = false;
    for (let i = 0; i < 120 * 60; i++) {
      g.step(1 / 60);
      const st = g.stats().state;
      if (st !== 'aloft' && st !== 'flare') { crash = st; break; }
      const over = c.p.y - foot - g.surface(c.p.x, c.p.z), wet = V.terrain.field.height(c.p.x, c.p.z) < 0;
      if (slot && wet) { lake = Math.min(lake, over); wetOnce = true; continue; }
      if (slot && segDist(c.p.x, c.p.z, slot.a, slot.b) <= slot.r) continue;
      if (slot && wetOnce) { if (over < near) { near = over; nearAt = { t: +(i / 60).toFixed(2), x: +c.p.x.toFixed(1), z: +c.p.z.toFixed(1) }; } continue; }
      if (over < min) { min = over; worst = { t: +(i / 60).toFixed(2), x: +c.p.x.toFixed(1), z: +c.p.z.toFixed(1), y: +c.p.y.toFixed(1) }; }
      if (i % 600 === 599) await frame();
    }
    return { ridge: s0.launch.ridge, ramp: s0.launch.ramp, lake: +lake.toFixed(1), near: +near.toFixed(1), nearAt, at: s0.launch.at,
      atOver: g.surface(s0.launch.at.x, s0.launch.at.z), trees: s0.trees, min: +min.toFixed(1), worst, crash };
  }, [craft, first, SLOTS]);
}

async function start(birth) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=${birth}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  return { ctx, page, errors };
}

try {
  // ramped: the crafts that must start on the hill launch's ramp; the sailplane's start is the ridge line or the tow's release
  for (const [birth, crafts, ramped] of [['fannette', ['hang', 'para', 'sailplane'], ['hang', 'para']], ['sand-harbor', ['sailplane'], []]]) {
    const { ctx, page, errors } = await start(birth);
    for (const [k, craft] of crafts.entries()) {
      const r = await handsOff(page, craft, k === 0);
      if (r.err) { check(false, `${birth} ${craft}: ${r.err}`); continue; }
      check(r.trees > 1000, `${birth} ${craft}: the launch read the drawn trees (${r.trees} crowns)`);
      if (ramped.includes(craft)) {
        check(!!r.ramp && !r.ridge && r.lake >= LAKE_M && r.near >= NEAR_M,
          `${birth} ${craft}: from the ${r.ramp} ramp, ${r.lake} m at the least over the lake, ${r.near} m over the land after it (${JSON.stringify(r.nearAt)})`);
      }
      else if (craft === 'sailplane') {
        const towed = r.at.y === LAUNCH.tow.upM && r.atOver === 0, where = r.ridge ? 'on the ridge line' : `the tow's release, ${LAUNCH.tow.upM} m over the lake`;
        check(r.ridge || towed, `${birth} sailplane: ${where} (${JSON.stringify(r.at)}, the surface ${r.atOver.toFixed(1)} m)`);
      }
      const how = r.ridge ? ' (ridge line)' : r.ramp ? ' (ramp, past its slot to the lake)' : '';
      check(!r.crash && r.min >= CLEAR_M, `${birth} ${craft}${how}: 2 min hands off, ${r.min} m at the least over the crowns, the ground${r.ramp ? '' : ' or the lake'} `
        + `(${JSON.stringify(r.worst)}${r.crash ? `, ended ${r.crash}` : ''})`);
    }
    check(errors.length === 0, `${birth}: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderHands: ${fails} failed` : 'gliderHands: all passed');
process.exit(fails ? 1 : 0);
