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
//   a low sun    the paddle-wheeler lying off Zephyr Cove at 19:24 (?paddle=x,z,heading,0), seen from her sunlit quarter 45 m off: of the
//                pixels she draws (the frame against the same frame with ?paddle=0), under 1 % are near white (luma 235 of 255 or more):
//                her white paint is a worked gelcoat in the evening sun, never a lamp
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/busyLake.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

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
    check(keys.every((k) => /^power:(bowrider|wake|classic|cruiser|pontoon)-L[0-3]$|^jetski-(near|far)$/.test(k)),
      'no old runabout mesh (the kits: bowrider, wake, classic, the charter cruiser, the pontoon)');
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
    const { page, errors, paddle } = await open('birth=zephyr-cove&campos=12735,2.5,-6125&camlook=13023.5,3,-5916.2&camfov=14', 10.75);
    check(!errors.length, `Zephyr Cove 10:45: no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(paddle?.home === true && paddle?.mode === 'stop' && Math.hypot(paddle.x - 13023.5, paddle.z + 5916.2) < 5, `Zephyr Cove 10:45: the paddle-wheeler alongside her pier head, boarding (${JSON.stringify(paddle && { home: paddle.home, x: paddle.x, z: paddle.z })})`);
    // The same timber piles seen across the cove and from alongside. Measure
    // the green-channel spread across each water row, ignoring the darkest
    // and brightest few pixels so a glint or a foam fleck cannot decide it.
    const pileContrast = async () => {
      const { data, width } = PNG.sync.read(await page.screenshot());
      const spread = [];
      for (let y = 216; y <= 223; y++) {
        const row = Array.from({ length: 108 }, (_, i) => data[4 * (y * width + 252 + i) + 1]).sort((a, b) => a - b);
        spread.push(row[94] - row[6]);
      }
      return spread.sort((a, b) => a - b)[4];
    };
    const far = await pileContrast();
    await page.evaluate(async () => {
      const v = window.__velia, eye = [13002, 2.5, -5932], ray = [21.5, -3.3, 15.8];
      for (let j = 0; j < 3; j++) {
        v.camera.eye[j] = eye[j];
        v.camera.fwd[j] = ray[j] / Math.hypot(...ray);
      }
      for (let i = 0; i < 4; i++) await v.renderOnce();
    });
    const near = await pileContrast();
    check(far < 20 && near > 32, `Zephyr pier: submerged piles recede across the cove and stay visible alongside (far ${far}, near ${near})`);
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
  {
    const at = [12850, -6050], hour = 19.4;
    const { page: p0 } = await open(`birth=zephyr-cove&paddle=${at[0]},${at[1]},0,0`, hour);
    const sun = await p0.evaluate(() => window.__velia.stats().sunAzimuthDeg); await p0.close();
    const az = ((sun - 30) * Math.PI) / 180, eye = [at[0] + 45 * Math.sin(az), 4, at[1] - 45 * Math.cos(az)];   // north is -z
    const cam = `camfov=40&campos=${eye.map((v) => v.toFixed(1)).join(',')}&camlook=${at[0]},3,${at[1]}`;
    const frame = async (q) => {
      const { page } = await open(`birth=zephyr-cove&${cam}&${q}`, hour);
      for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
      const png = PNG.sync.read(await page.screenshot()); await page.close(); return png.data;
    };
    const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    const on = await frame(`paddle=${at[0]},${at[1]},0,0`), off = await frame('paddle=0');
    let drawn = 0, white = 0;
    for (let i = 0; i < on.length; i += 4) if (Math.abs(luma(on, i) - luma(off, i)) > 12) { drawn++; if (luma(on, i) >= 235) white++; }
    const pc = (100 * white / Math.max(1, drawn)).toFixed(2);
    check(drawn > 5000 && white / drawn < 0.01, `the paddle-wheeler off Zephyr Cove at 19:24, from her sunlit quarter: ${pc} % of her ${drawn} pixels near white (under 1 %)`);
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
