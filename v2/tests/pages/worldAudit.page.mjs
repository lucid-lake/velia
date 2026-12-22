// The world audit's S2 rows on the live v2 page (2026-11-14): the wiring the node tests cannot
// see. Three loads at 1280 × 720:
//   storm (10:00, stormt=150, birds on): the birds shelter (L1: shelter 1, no airborne bird left after 10 s of their film
//     clock; before the fix shelter 0 and 15 in the air), the kayak fleet wants v1's 2 (L2; before: 5), the landmarks and
//     the lawn's flag in (no burgee on a pier), flying downwind of the local wind (G1, G2; before: none), Vikingsholm's trees in the
//     forest's yard and its fine detail drawn
//   a phone (forced, 10:00): Vikingsholm without its fine parts, its trees still round it
//   night (21:30 on July 4th, the deck pose): the red bow light's halo at v1's size (A1: ≥ 40 red pixels; before: 5), the
//     show's props solid (L3; before: no solids), and moored to a ball the pennant drawn (A2; before: none)
// The page starts at Emerald Bay (?birth=fannette, pinned; the first visit's start too), among the bay's birds, kayaks and buoys
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/worldAudit.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
// the trees and shrubs round Vikingsholm the bake wrote (tools/vikingsholm.mjs vikingsholmTrees)
const YARD = JSON.parse(readFileSync(new URL('../../assets/towns/landmarks.json', import.meta.url), 'utf8')).trees.length;
const FANNETTE = 10;   // fixed saplings added in createLandmarks only on the full path
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&seed=1&hud=0&headless=1&birth=fannette`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  return { page, errors };
}
try {
  {
    const { page, errors } = await open('mode=sail&hour=10&weather=storm&stormt=150&birds=1&regionkayaks=0')   // L2 checks v1's day fleet; the region kayaks (2026-11-19) replace it on a desktop and go home in a storm;
    const r = await page.evaluate(async () => {
      const h = window.__velia;
      for (let i = 0; i < 4; i++) await h.renderOnce();
      const s = h._stats(), F = h.landmarks.flags, W = h.boat.wind;
      const flags = h.landmarks.sites.map((site, i) => { const f = F.flight(i), w = W.sample(site.x, site.z, h.clock.t); return { name: site.name, dot: f.fx * w.vx / w.speed + f.fz * w.vz / w.speed }; });
      const out = { want: s.kayaks.want, landmarks: s.landmarks, yard: s.forest?.yard ?? 0, shelter0: h.birds.sim.shelter, flags };
      for (let i = 0; i < 600; i++) await h.birds.frame(1 / 60);
      out.shelter = h.birds.sim.shelter;
      out.airborne = h.birds.sim.birds.filter((b) => b.fade > 0.02 && b.mode !== 'perch' && b.mode !== 'raft').length;
      return out;
    });
    await page.close();
    check(!errors.length, `storm: no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(r.shelter0 === 1 && r.shelter === 1, `L1: the birds shelter in the storm's rain (shelter ${r.shelter0} → ${r.shelter}; before 0)`);
    check(r.airborne === 0, `L1: no bird left in the air after 10 s (${r.airborne}; before 15)`);
    check(r.want === 2, `L2: the kayak fleet wants v1's 2 at 10:00 in the storm (${r.want}; before 5)`);
    check(r.landmarks.ready && r.landmarks.parts.solid > 300 && r.landmarks.parts.blend > 40, `G1: the ruin, the house and the waterfall drawn (${JSON.stringify(r.landmarks.parts)})`);
    check(r.landmarks.trees === YARD + FANNETTE && r.yard >= r.landmarks.trees && r.landmarks.lite === false,
      `G1: Vikingsholm's ${YARD} trees and shrubs plus ${FANNETTE} Fannette saplings in the forest's yard (${r.landmarks.trees} of ${r.yard}), its fine detail on a desktop (lite ${r.landmarks.lite})`);
    check(r.flags.length === 1 && r.flags[0].name === 'stone-house-lawn' && r.flags.every((f) => f.dot > 0.95), `G2: the lawn's flag alone (no burgee on a pier), flown downwind of its local wind (${r.flags.map((f) => f.dot.toFixed(3)).join(', ')})`);
  }
  {   // a phone (forced): Vikingsholm without its fine parts (src/core/features.js landmarkDetail), the trees still round it
    const { page, errors } = await open('mode=sail&hour=10&profile=form:phone');
    const L = await page.evaluate(async () => { const h = window.__velia; await h.renderOnce(); return h._stats().landmarks; });
    await page.close();
    check(!errors.length && L.ready && L.lite === true && L.parts.solid < 3000 && L.trees === YARD,
      `G1: a phone draws Vikingsholm without its fine parts (${L.parts?.solid} solid triangles, lite ${L.lite}, ${L.trees} trees and shrubs)`);
  }
  {
    const { page, errors } = await open('mode=sail&hour=21.5&settle=5&camyaw=135&camdist=3&timerate=0');
    const r = await page.evaluate(async () => {
      const h = window.__velia;
      for (let i = 0; i < 40; i++) await h.renderOnce();
      return { fw: h.fireworks?.stats?.() ?? null, solids: h.fireworks?.solids?.bodies?.filter((b) => b.on).length ?? 0, sites: h.fireworks?.sites?.length ?? 0, barges: h.fireworks?.sites?.reduce((n, q) => n + (q.barges?.length ?? 0), 0) ?? 0 };
    });
    const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
    let red = 0;
    for (let y = 300; y < 650; y++) for (let x = 300; x < 900; x++) { const i = (y * png.width + x) * 4, R = png.data[i], G = png.data[i + 1], B = png.data[i + 2]; if (R > G + 40 && R > B + 20) red++; }
    const m = await page.evaluate(async () => {
      const h = window.__velia, S = h.sea, st = h.boat.state, tk = S.tackle, b = tk.bow(st);
      const ball = { x: b[0] + Math.sin(st.heading) * 2.5, z: b[1] - Math.cos(st.heading) * 2.5 };
      S.setPiers(tk.piers, [ball]); st.u = 0; st.v = 0; st.sog = 0;
      const ok = S.tackle.moor(st).ok;
      for (let i = 0; i < 10; i++) await h.renderOnce();
      return { ok, pennant: h.boat.sim.pose.pennant?.length ?? 0 };
    });
    await page.close();
    check(!errors.length, `night: no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(red >= 40, `A1: the red bow light's halo at v1's size (${red} red pixels; v1 148, before 5)`);
    // three bodies a barge (sim/solids.js propBodies: the barge with its pushboat, two patrol boats): the mouth's and Stateline's
    // shows two barges each, the north shore's one each (sim/fireworksSite.js northSite), in the map since the chart became the
    // whole lake (feat(map) fd038fcd: Tahoe City and Incline Village) — four shows, 18 bodies, not six a show
    check(r.fw?.solid === true && r.sites >= 1 && r.barges >= r.sites && r.solids === 3 * r.barges, `L3: the barges, tugs and patrol boats solid in their evening, three a barge (${r.solids} bodies on, ${r.barges} barges over ${r.sites} shows, solid ${r.fw?.solid})`);
    check(m.ok && m.pennant === 8, `A2: moored, the pennant's 8 points drawn (${m.pennant})`);
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
