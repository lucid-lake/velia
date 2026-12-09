// The runabouts under way on a live headless page (v2/living/powerTraffic.js through render/smallCraft.js and render/runaboutMesh.js),
// and the lake's timetabled craft on their day (v2/sim/lakeLife.js).
//   South Lake   at the Ski Run start at 13:00 the runabouts draw as the runabout's kits and levels, the jet ski as its own; no old
//                runabout mesh; no page error
//   Tahoe City   the region's wake boat (its row's kit) draws as the wake kit
//   a phone      ?profile=form:phone: no power craft (the phone is a demo of the sailing)
//   lake life    the craft keep their cast rows' day (v2/sim/lakeLife.js): Zephyr Cove at 10:45 the paddle-wheeler at her pier boarding,
//                at 18:45 (the default hour) out on her dinner run with the cove's power craft out; Ski Run at 23:00 the paddle-wheeler
//                home at Zephyr Cove's pier and Velia Travel at her Keys berth, no power craft out; Tahoe City at 18:45 its own
//                paddle-wheeler under way on her evening run 450-650 m off the start, and no glass boat; at 13:05 she is on her way
//                home from Emerald Bay
//   small craft  Sand Harbor at 12:00: the day boats anchored off the coves (runabouts and a pontoon drawn); Zephyr Cove at 13:15: a rental
//                pontoon out from the pier; Ski Run at 22:00: the jet ski drawn at her dock, none out; a place race (Tea House Run): its three
//                spectator boats drawn, nothing else of the power craft
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/busyLake.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const open = async (q, hour = 13) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&hour=${hour}&seed=1&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
  const p = await page.evaluate(() => ({ s: window.__velia.power?.stats?.() ?? null, paddle: window.__velia.paddle?.stats?.() ?? null, tour: window.__velia.tour?.stats?.() ?? null, errors: window.__velia.errors.slice(0, 3) }));
  return { page, errors: errors.concat(p.errors), s: p.s, paddle: p.paddle, tour: p.tour };
};
try {
  {
    const { page, errors, s } = await open('birth=ski-run&power=full');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    const keys = Object.keys(s?.render?.groups ?? {});
    check(keys.some((k) => /^power:bowrider-L[0-3]$/.test(k)), `South Lake's runabouts draw as the runabout's kit and levels (${keys.join(' ')})`);
    check(keys.every((k) => /^power:(bowrider|wake|cruiser|pontoon)-L[0-3]$|^jetski-(near|far)$/.test(k)), 'no old runabout mesh (the kits: bowrider, wake, the charter cruiser, the pontoon)');
    check((s?.live ?? 0) >= 2, `the traffic out at 13:00 (${s?.live} live)`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=tahoe-city&power=full');
    const keys = Object.keys(s?.render?.groups ?? {});
    check(keys.some((k) => /^power:wake-L[0-3]$/.test(k)), `Tahoe City's wake boat draws as the wake kit (${keys.join(' ')})`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=ski-run&profile=form:phone');
    const keys = Object.keys(s?.render?.groups ?? {});
    check(!s && !keys.length, `a phone: no power craft at all, not made (${keys.join(' ') || 'none'})`);
    await page.close();
  }
  {
    const { page, errors, paddle } = await open('birth=zephyr-cove', 10.75);
    check(!errors.length, `Zephyr Cove 10:45: no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(paddle?.home === true && paddle?.mode === 'stop' && Math.hypot(paddle.x - 13023.5, paddle.z + 5916.2) < 5, `Zephyr Cove 10:45: the paddle-wheeler alongside her pier head, boarding (${JSON.stringify(paddle && { home: paddle.home, x: paddle.x, z: paddle.z })})`);
    await page.close();
  }
  {
    const { page, s, paddle } = await open('birth=zephyr-cove&power=full', 18.75);
    check(paddle?.home === false && paddle?.lap === 'dinner', `Zephyr Cove 18:45: the paddle-wheeler out on her dinner run (${paddle?.lap}, home ${paddle?.home})`);
    check((s?.live ?? 0) >= 2, `Zephyr Cove 18:45: the cove's power craft out at dusk (${s?.live} live)`);
    await page.close();
  }
  {
    const { page, s, paddle, tour } = await open('birth=ski-run&power=full', 23);
    check(paddle?.home === true && Math.hypot(paddle.x - 13023.5, paddle.z + 5916.2) < 5, `Ski Run 23:00: the lake's paddle-wheeler home at Zephyr Cove's pier (Ski Run has none of its own) (${JSON.stringify(paddle && { home: paddle.home, x: paddle.x, z: paddle.z })})`);
    check(tour?.home === true && tour?.stop === 'keys', `Ski Run 23:00: Velia Travel at her Keys berth (${JSON.stringify(tour && { home: tour.home, stop: tour.stop })})`);
    check((s?.live ?? 0) === 0, `Ski Run 23:00: no power craft out (${s?.live} live)`);
    await page.close();
  }
  {
    const { page, errors, paddle, tour } = await open('birth=tahoe-city', 18.75);
    check(!errors.length, `Tahoe City 18:45: no page errors (${errors.slice(0, 2).join(' | ')})`);
    const d = paddle ? Math.hypot(paddle.x + 2525, paddle.z + 24000) : null;
    check(paddle?.home === false && paddle?.lap === 'fireworks' && paddle?.v > 1 && d >= 450 && d <= 650, `Tahoe City 18:45: her own paddle-wheeler under way on her evening run, ${d?.toFixed(0)} m off (${JSON.stringify(paddle && { home: paddle.home, lap: paddle.lap, x: paddle.x, z: paddle.z, v: paddle.v })})`);
    check(tour == null, 'Tahoe City: no glass boat (her laps never come near)');
    await page.close();
  }
  {
    const { page, paddle } = await open('birth=tahoe-city', 13.08);
    check(paddle?.home === false && paddle?.lap === 'main' && Math.hypot(paddle.x + 2963.8, paddle.z + 24275.2) < 2500, `Tahoe City 13:05: on her way home from Emerald Bay (${JSON.stringify(paddle && { home: paddle.home, lap: paddle.lap, x: paddle.x, z: paddle.z })})`);
    await page.close();
  }
  {
    const { page, errors, s } = await open('birth=sand-harbor&power=full', 12);
    check(!errors.length, `Sand Harbor 12:00: no page errors (${errors.slice(0, 2).join(' | ')})`);
    const anc = (s?.boats ?? []).filter((b) => b.phase === 'anchored'), keys = Object.keys(s?.render?.groups ?? {});
    check(anc.length >= 4, `Sand Harbor 12:00: the day boats anchored off the coves (${anc.length}: ${anc.map((b) => b.id).join(' ')})`);
    check(keys.some((k) => /^power:pontoon-L[0-3]$/.test(k)) && keys.some((k) => /^power:(bowrider|wake)-L[0-3]$/.test(k)), `Sand Harbor 12:00: runabouts and a pontoon drawn (${keys.join(' ')})`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=zephyr-cove&power=full', 13.25);
    const p = (s?.boats ?? []).filter((b) => /^pontoon-zephyr/.test(b.id) && b.live);
    check(p.length >= 1, `Zephyr Cove 13:15: a rental pontoon out (${p.map((b) => `${b.id} ${b.phase}`).join(' ')})`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=ski-run&power=full', 22);
    const j = (s?.boats ?? []).find((b) => b.id === 'jetski');
    check(j?.docked === true && j?.live === false && (s?.render?.shown ?? 0) >= 1, `Ski Run 22:00: the jet ski made fast at her dock, drawn (${JSON.stringify(j && { docked: j.docked, live: j.live, shown: s?.render?.shown })})`);
    await page.close();
  }
  {
    const { page, errors, s } = await open('mode=regatta&course=tea-house-run', 15);
    check(!errors.length, `Tea House Run: no page errors (${errors.slice(0, 2).join(' | ')})`);
    const keys = Object.keys(s?.render?.groups ?? {}), n = Object.values(s?.render?.groups ?? {}).reduce((a, b) => a + b, 0);
    check(n === 3 && keys.some((k) => /pontoon/.test(k)), `Tea House Run: its three spectator boats drawn, no traffic (${n}: ${keys.join(' ')})`);
    await page.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
