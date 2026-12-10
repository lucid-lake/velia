// The moored fleet's runabouts on a live headless page (render/mooredCraft.js, render/runaboutMesh.js), what the node tests cannot reach.
//   Lakeside     at the berth, looking at the wall row: the runabouts within 60 m draw at L0 (at most six); every group a kit and
//                level (no near/far runabout left); one contact draw a group after the water; no page error, 0 pipelines late
//   a step back  the eye moved from 50 to 75 m off a wall-row runabout: her L0 cross-fades into L1 over half a second (both drawn, the
//                L0s within the cap), then only L1
//   Zephyr Cove  the nearest boat 129 m off: no L0, the buoy field at L1 and beyond
//   Tahoe City   the buoys 350 m and more off: L2 and L3 only
//   a phone      ?profile=form:phone at the berth: never L0, no contact pass
//   off          ?moored=0: none drawn
//   a low sun    Tahoe City's marina facing west (into the sun at 19:24 and at 20:15) and the same at noon: of the pixels the fleet draws (the frame
//                against the same frame with ?moored=0), under 1 % are near white (luma 235 of 255 or more): a back-lit hull is in
//                its own shade, never a lamp
//   her shade    a covered runabout broadside at noon, her flared side away from the high sun: it reads lighter than the lake behind her
//                (at least 1.25 × the same pixels with ?moored=0), a white gelcoat in shade, never near black
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/mooredFleet.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const KEY = /^((bowrider|covered|wake|cruiser)-L[0-3]|(pontoon|sloop|ball)-(near|far))$/;
const open = async (q, hour = 13) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&hour=${hour}&seed=1&traffic=0&power=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
  const s = await page.evaluate(() => { const st = window.__velia.stats(); return { m: st.moored, pipelines: st.pipelines, errors: window.__velia.errors.slice(0, 3) }; });
  return { page, errors: errors.concat(s.errors), m: s.m, pipelines: s.pipelines };
};
const levels = (m, re) => Object.entries(m?.groups ?? {}).filter(([k]) => re.test(k)).reduce((n, [, c]) => n + c, 0);
try {
  {
    const { page, errors, m, pipelines } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(pipelines.afterFirstFrame === 0, `0 pipelines after the first frame (${pipelines.total} in all)`);
    const keys = Object.keys(m.groups);
    check(keys.length > 0 && keys.every((k) => KEY.test(k)), `every group a kit and level (${keys.join(' ')})`);
    const l0 = levels(m, /-L0$/);
    check(l0 >= 1 && l0 <= 6 && m.l0 === l0, `the wall row's runabouts at L0, at most six (${l0}; stats ${m.l0})`);
    check(m.triangles > 0 && m.calls === keys.length, `one draw a group (${m.calls} draws, ${m.triangles} triangles)`);
    check(m.shadeCalls === keys.filter((k) => !k.startsWith("ball")).length, `one shade draw a boat group, none for the balls (${m.shadeCalls})`);
    check(m.contactCalls === keys.length, `one contact draw a group, after the water (${m.contactCalls})`);
    check(m.fading === 0, `a still camera: no boat mid cross-fade (${m.fading})`);
    const f = await page.evaluate(() => {
      const M = window.__velia.moored, row = M.fleet.rows.find((q) => q.kind === 'bowrider' && Math.hypot(q.x - 12870, q.z + 542.8) < 40);
      const at = (d, t) => { M.update({ eye: [row.x - d, 3, row.z], t, dt: 0.016 }); return { l0: M.stats.l0, fading: M.stats.fading }; };
      return [at(50, 100), at(50, 100.016), at(75, 100.032), at(75, 100.3), at(75, 100.6)];
    });
    check(f[1].fading === 0 && f[2].fading > 0 && f[3].fading === f[2].fading && f[2].l0 <= 6, `a step back: the L0s cross-fade into L1, within the cap (${JSON.stringify(f.slice(1, 4))})`);
    check(f[4].fading === 0 && f[4].l0 === 0, `half a second later: only L1 (${JSON.stringify(f[4])})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=zephyr-cove&campos=12735,2.2,-6125&camlook=12865,0.6,-6100&camfov=40');
    check(levels(m, /-L0$/) === 0 && levels(m, /-L1$/) > 0, `Zephyr Cove: no L0, the near buoys at L1 (${JSON.stringify(m.groups)})`);
    check(m.shaded > 0 && m.shaded < m.shown, `Zephyr Cove's clear shallows: the near boats' shades on the sand, none for the balls or the far ones (${m.shaded} of ${m.shown})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=tahoe-city&campos=-2525,2.2,-24000&camlook=-2700,0.6,-24300&camfov=40');
    check(levels(m, /-L[01]$/) === 0 && levels(m, /-L[23]$/) > 0, `Tahoe City: the buoys beyond 300 m at L2 and L3 (${JSON.stringify(m.groups)})`);
    check(m.shaded === 0, `Tahoe City: no shade past 300 m (${m.shaded})`);
    await page.close();
  }
  {
    const { page, m } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40&profile=form:phone');
    check(levels(m, /-L0$/) === 0 && levels(m, /-L1$/) > 0, `a phone: never L0, the near runabouts at L1 (${JSON.stringify(m?.groups)})`);
    check(!m.contactCalls, `a phone: no contact pass (${m.contactCalls})`);
    await page.close();
  }
  {
    const at = 'birth=tahoe-city&campos=-2960,3.5,-24060&camlook=-3110,0.5,-24115&camfov=40&windspeed=8.75&winddir=180';
    const frame = async (q, hour) => {
      const { page } = await open(q, hour);
      for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
      const png = PNG.sync.read(await page.screenshot()); await page.close(); return png.data;
    };
    const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    for (const hour of [19.4, 20.25, 12.5]) {
      const on = await frame(at, hour), off = await frame(`${at}&moored=0`, hour);
      let drawn = 0, white = 0;
      for (let i = 0; i < on.length; i += 4) if (Math.abs(luma(on, i) - luma(off, i)) > 12) { drawn++; if (luma(on, i) >= 235) white++; }
      check(drawn > 5000 && white / drawn < 0.01, `the marina facing west at ${hour} h: ${(100 * white / Math.max(1, drawn)).toFixed(2)} % of the fleet's ${drawn} pixels near white (under 1 %)`);
    }
    // her own shade at noon: a covered runabout lying to the south wind, seen broadside from 7 m off her east side (the sun high in the
    // south-southeast: her flared topsides take no sun on either side). Her white gelcoat reflects at least half the light it gets
    // (0.5 to 0.62 linear, chalked); the lake behind her, seen at a grazing 85°, mirrors the horizon sky at the water's Fresnel (0.1 to
    // 0.3) over the deep's own light, a fifth of what the sky gives at most; the sky and the lake light her about as much as the sky the
    // lake mirrors. So her shaded side reads lighter than the lake behind it: the mean luma of a box at her mid topsides at least 1.25 ×
    // the same box with ?moored=0 (a hull at 0.32 reads 1.0, near black on the bright lake; the old mirror of the sky 3.3)
    const RB = [-2976.65, -24063.54], base = 'birth=tahoe-city&windspeed=8.75&winddir=180&camfov=40';
    const { page: pp } = await open(`${base}&campos=${RB[0] + 12},1.2,${RB[1] - 6}&camlook=${RB[0]},0.4,${RB[1] - 6}`, 12.5);
    const P = await pp.evaluate((R) => {
      const F = window.__velia.moored.fleet, i = F.rows.findIndex((q) => q.kind === 'covered' && Math.hypot(q.x - R[0], q.z - R[1]) < 1);
      if (i < 0) return null;
      const p = F.pose(i, () => 0); return { x: p.x, z: p.z, hd: -p.yaw };
    }, RB);
    await pp.close();
    if (!P) check(false, 'her own shade at noon: the covered runabout east of the marina is in the fleet');
    else {
      const k = Math.cos(P.hd) > 0 ? 1 : -1, bx = k * Math.cos(P.hd), bz = k * Math.sin(P.hd);   // her beam toward her east side
      const side = `${base}&campos=${(P.x + bx * 7).toFixed(2)},1.2,${(P.z + bz * 7).toFixed(2)}&camlook=${(P.x + bx * 0.9).toFixed(2)},0.42,${(P.z + bz * 0.9).toFixed(2)}`;
      const box = (d) => { let s = 0, n = 0; for (let y = 193; y < 207; y++) for (let x = 290; x < 350; x++) { s += luma(d, 4 * (y * 640 + x)); n++; } return s / n; };
      const hull = box(await frame(side, 12.5)), lake = box(await frame(`${side}&moored=0`, 12.5));
      check(hull >= 1.25 * lake, `her own shade at noon: her east side's luma ${hull.toFixed(1)} against the lake behind her ${lake.toFixed(1)} (${(hull / lake).toFixed(2)} ×, at least 1.25 ×)`);
    }
  }
  {
    const { page, m } = await open('birth=harbour&campos=12870.0,3.4,-542.8&camlook=12875.6,0.55,-535.6&camfov=40&moored=0');
    check(!m.shown && !m.calls, `?moored=0: none drawn (${m.shown} shown, ${m.calls} draws)`);
    await page.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
