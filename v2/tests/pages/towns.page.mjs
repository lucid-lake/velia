// 10a: the towns on a live headless page, the GPU side the node tests cannot reach.
//   loaded        the shore and the ground's marks in before the first frame (a capture), no page error, 0 pipelines late
//   no trees on the runs, Hwy 89 or its cut   the forest's instance buffer read back (__velia.forest.readInst): no lidar
//                 crown, shrub or rules tree the GPU kept stands where the JS twin (v2/towns/format.js keepOutR) clearly
//                 keeps it out (0.05 past v1's thresholds: f32 against f64 at the edge), and the keep-out did drop some
//   the shore     drawn beside Camp Richardson's piers: its draws and instances in view
//   no white box  the Boat Camp's pier from v1's pier pose (campos 398,3,-622, 13:00, 1280 × 720): the shore's file holds no
//                 instance there, the emerald place's piers are built and drawn, and no pale panel stands where v1's
//                 hashed boathouse showed its cream lake door (the frame's patch there no lighter than the shore round it)
//   #41c the mirror  the shore's mirror read back (__velia.towns.readMirror) beside Camp Richardson's 213 m pier (campos
//                 5310,3,1640): the column toward its deck covered over the deck's elevations from the mirror point, nothing
//                 3 m over it; the map's count word 0 with the mirror off
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/towns.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { decodeMask, maskAt, KEEP } from '../../towns/format.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const M = decodeMask(gunzipSync(readFileSync(resolve(ROOT, 'v2/assets/towns/mask.vtm.gz'))));
// clearly kept out: the marks past the thresholds by 0.05 at the trunk, or (road, cut) at the crown's four reach points
const clearlyOut = (x, z, r) => {
  const over = (m, centre) => (centre && m.ski > KEEP.ski + 0.05) || m.road > KEEP.road + 0.05 || m.cut > KEEP.cut + 0.05;
  if (over(maskAt(M, x, z), true)) return true;
  for (let k = 0; k < 4; k++) { const a = k * 1.5707963, d = r * KEEP.reach; if (over(maskAt(M, x + Math.cos(a) * d, z + Math.sin(a) * d), false)) return true; }
  return false;
};
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?start=1200,-1050&heading=251&hour=13&cam=A&seed=1&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.__velia.renderOnce());
  const s = await page.evaluate(() => { const st = window.__velia.stats(); return { towns: st.towns, pipelines: st.pipelines, errors: window.__velia.errors.slice(0, 3), forest: { trees: st.forest.trees, shrubs: st.forest.shrubs } }; });
  check(!errors.length && !s.errors.length, `no page errors (${errors.concat(s.errors).slice(0, 2).join(' | ')})`);
  check(s.towns.ready && s.towns.maskReady, `the shore (${s.towns.instances} instances) and the marks (${s.towns.maskGpuBytes} B) in before the first frame`);
  check(s.pipelines.afterFirstFrame === 0, `0 pipelines after the first frame (${s.pipelines.total} in all)`);
  const parts = await page.evaluate(async () => {
    const F = window.__velia.forest, n = F.stats;
    const R = (first, count) => F.readInst(first, count);
    return { trees: await R(F.OFF.trees, n.trees), shrubs: await R(F.OFF.shrubs, n.shrubs ?? 0), region: await R(F.OFF.region, F.regionSlots) };
  });
  const u32 = new Uint32Array(1), f32 = new Float32Array(u32.buffer);
  const bits = (w) => { f32[0] = w; return u32[0]; };
  for (const [name, a] of Object.entries(parts)) {
    let kept = 0, wrong = 0, dropped = 0;
    for (let i = 0; i < a.length; i += 4) {
      const p = bits(a[i + 3]); if (!p && name === 'region') continue;
      const r = ((p >>> 10) & 255) / 10, valid = (p >>> 23) & 1, out = clearlyOut(a[i], a[i + 1], r);
      if (valid) { kept++; if (out) wrong++; } else if (out) dropped++;
    }
    check(wrong === 0, `${name}: none of the ${kept} kept stands on a run, Hwy 89 or its cut (${wrong} do)`);
    if (name !== 'region') check(dropped > 0, `${name}: the keep-out dropped ${dropped} on the road and its cut`);
  }
  // the Boat Camp's pier from v1's pier pose: its plain timber walk (the emerald place), no boathouse and its cream door
  const pier = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await pier.goto(`${BASE}/?start=1200,-1050&heading=251&hour=13&campos=398,3,-622&camlook=371,4,-589&seed=1&headless=1`, { waitUntil: 'load' });
  await pier.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 8; i++) await pier.evaluate(() => window.__velia.renderOnce());
  const pl = await pier.evaluate(() => window.__velia.harbour?.stats?.places?.places?.emerald ?? null);
  check(pl && pl.triangles > 5000, `the emerald place's piers built (${pl?.triangles} triangles)`);
  const { PNG } = await import('pngjs');
  const img = PNG.sync.read(await pier.screenshot({ type: 'png' }));
  const lumAt = (i, j) => { const o = (j * img.width + i) * 4; return 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2]; };
  const p95 = (x, y, w, h) => { const v = []; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) v.push(lumAt(i, j)); v.sort((a, b) => a - b); return v[Math.floor(v.length * 0.95)]; };
  // v1's boathouse filled x 560-680, y 300-390 at this pose (its wall 35,43,52, its roof 170,169,163, the door's cream over the deck)
  const at = p95(560, 300, 120, 90), round = Math.max(p95(300, 300, 120, 90), p95(820, 300, 120, 90));
  check(at <= round + 25, `no pale box where v1's boathouse stood: the patch's bright end ${at.toFixed(0)} against the shore round it ${round.toFixed(0)}`);
  // #41c: beside Camp Richardson's long pier (its deck's centre 5294.3, −1626.8 ... 1.4 m up, 0.3 m thick, 2.5 m wide)
  const lp = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await lp.goto(`${BASE}/?start=1200,-1050&heading=251&hour=13&campos=5310,3,1640&camlook=5294,1.4,1627&seed=1&headless=1`, { waitUntil: 'load' });
  await lp.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 6; i++) await lp.evaluate(() => window.__velia.renderOnce());
  const lt = await lp.evaluate(() => window.__velia.stats().towns);
  check(lt.draws > 0 && lt.drawn > 0, `the shore drawn by Camp Richardson's piers: ${lt.draws} draws, ${lt.drawn} instances`);
  const M2 = await lp.evaluate(async () => { const r = await window.__velia.towns.readMirror(); const az = Math.atan2(1626.8 - 1640, 5294.3 - 5310); const x = Math.floor((az / (2 * Math.PI) + 0.5) * 1024);
    const col = []; for (let b = 0; b < 128; b++) col.push(r.at(x, b)); return { count: r.count, x, top: r.tops[x], col }; });
  const binOf = (eDeg) => Math.round(Math.sqrt(eDeg / 60) * 127);
  const D = Math.hypot(5294.3 - 5310, 1626.8 - 1640), elev = (h, d) => Math.atan2(h + 3, d) * 180 / Math.PI;
  const deckBins = [binOf(elev(1.25, D + 1.5)), binOf(elev(1.55, D - 1.5))], over = binOf(elev(4.5, D - 1.5));
  const deckA = Math.max(...M2.col.slice(deckBins[0], deckBins[1] + 1).map((t) => t[3]));
  check(M2.count > 0 && deckA > 0.5, `the mirror's column ${M2.x} toward the deck covered over its bins ${deckBins.join('–')} (alpha up to ${deckA.toFixed(2)})`);
  check(M2.col.slice(over).every((t) => t[3] === 0), `nothing 3 m over the deck (column top ${M2.top}, bin ${over})`);
  await lp.evaluate(async () => { window.__velia.setTownsMirror(false); for (let i = 0; i < 2; i++) await window.__velia.renderOnce(); });
  const off = await lp.evaluate(async () => (await window.__velia.towns.readMirror()).count);
  check(off === 0, `the mirror off: its count word ${off} (the water skips the read)`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
