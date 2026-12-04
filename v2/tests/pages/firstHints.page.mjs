// The first sail's new lines in play (v2/ui/firstHints.js, wired in v2/ui/sail.js), on the real v2 page with a keyboard hand:
//   H3  head to wind for 4 s (placed there at rest): "In irons. Press Space (FREE), or bear away." (the round key's word by then) in the hint row, once ever
//       (the lean store remembers it; she bears away and stalls again: no second line)
//   H2  after 90 s of her own steering in open water with no mark: "Tired of steering? Click NAV on the wheel and she holds her course."
//       and NAV's crescent glows faintly amber while the line is up; the glow goes with the line; the line is said once ever
//   H1  the first sail's intro on a keyboard: "Steer with A and D. W and S trim; the crew trims for you." (firstSail.page.mjs)
// Run by `npm run test:pages:v2 -- firstHints` (LAKESHORE_BASE set), or node v2/tests/pages/firstHints.page.mjs --base http://127.0.0.1:<port>
// FIRSTHINTS_SHOT=<dir> saves the H2 frame (the line and the glow).
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const SHOT = process.env.FIRSTHINTS_SHOT ?? null;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
// a New player whose intro and the other once-ever lines are already said (introShown, the lean store), so the first lines are the new ones; the 20 s gap between lines would else hold H3 until she has drifted out of irons
const NEW = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, profile: 'new', crewTrim: true, pilot: true, shoalAssist: true, autoReef: true, hints: true, words: 'both', proMode: false, introShown: true, goalDone: true, proOffered: true, cruiseOffered: true })); localStorage.setItem('lakeshore.calm.v1', '{"told":true}'); localStorage.setItem('lakeshore.v2.tips.v1', JSON.stringify(['first', 'tip.logbook', 'tip.helm.halcyon', 'tip.calm', 'tip.helm', 'tip.plan', 'hint.pull', 'hint.ease', 'hint.irons', 'hint.tack', 'hint.gybe', 'hint.heavy', 'hint.gusts', 'hint.chart'])); sessionStorage.setItem('seeded', '1'); } } catch {} };
const H3 = 'In irons. Press Space (FREE), or bear away.';
const H2 = 'Tired of steering? Click NAV on the wheel and she holds her course.';
const hint = (page) => page.evaluate(() => { const h = window.__velia.m4.ui.hint; return { cur: h.current, txt: h.current === 'none' ? '' : h.el.textContent }; });   // the row keeps its last words when it is hidden
const tips = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lakeshore.v2.tips.v1') ?? '[]'));
const glow = (page) => page.evaluate(() => { const pp = document.querySelector('.lk-helm .rd.ap .pp'); const g = pp?.querySelector('.mglow'); return { cls: !!pp?.classList.contains('navh'), op: g ? +getComputedStyle(g).opacity : null, fill: g ? getComputedStyle(g).fill : null }; });

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(NEW);
  await page.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0&arrival=0&sailout=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.firstSail && window.__velia.m4.front, null, { timeout: 240000 });
  await page.waitForTimeout(2500);
  await pickMode(page, 'sail');
  await page.waitForTimeout(2500);
  // ---- H3: the first stall ----
  await page.evaluate(() => { const B = window.__velia.boat.sim, s = B.phys.state, from = s.heading + (s.trueWind?.angle ?? 0); B.place({ x: s.x, z: s.z, headingDeg: (from - 0.06) * 180 / Math.PI, speed: 0 }); });
  let h = await hint(page), at = null;
  const tPlaced = Date.now();
  for (let i = 0; i < 400 && at == null; i++) { await page.waitForTimeout(100); h = await hint(page); if (h.txt.includes(H3)) at = (Date.now() - tPlaced) / 1000; }   
  check(at != null && at >= 4, `H3: the irons line comes after the 4 s stall, not before (${at != null ? `${at.toFixed(1)} s` : 'never'}: "${h.txt}")`);
  check((await tips(page)).includes('tip.first.irons'), 'H3: remembered once ever (the lean store)');
  // she bears away, then stalls again (the line must not come back)
  await page.evaluate(() => { const B = window.__velia.boat.sim, s = B.phys.state; B.place({ x: s.x, z: s.z, headingDeg: (s.heading + s.trueWind.angle + 1.5) * 180 / Math.PI, speed: 3 }); });
  await page.waitForTimeout(9000);
  await page.evaluate(() => { const B = window.__velia.boat.sim, s = B.phys.state, from = s.heading + (s.trueWind?.angle ?? 0); B.place({ x: s.x, z: s.z, headingDeg: (from - 0.06) * 180 / Math.PI, speed: 0 }); });
  let again = false;
  for (let i = 0; i < 90 && !again; i++) { await page.waitForTimeout(200); again = (await hint(page)).txt.includes(H3); }
  check(!again, 'H3: a second stall says nothing (once per browser)');
  // out of irons, onto a reach, for H2
  await page.evaluate(() => { const B = window.__velia.boat.sim, s = B.phys.state; B.place({ x: s.x, z: s.z, headingDeg: (s.heading + s.trueWind.angle + 1.6) * 180 / Math.PI, speed: 3 }); });
  // ---- H2: 90 s of her own steering, alternating A and D so she stays near the bay ----
  const t0 = Date.now(); let line = null, g = null;
  while (Date.now() - t0 < 160000 && !line) {
    for (const k of ['KeyA', 'KeyD']) {
      await page.keyboard.down(k); await page.waitForTimeout(1500); await page.keyboard.up(k);
      const x = await hint(page); if (x.txt.includes(H2)) { line = { wall: (Date.now() - t0) / 1000 }; break; }
    }
  }
  check(!!line && line.wall > 80, `H2: the NAV line after about 90 s of steering (${line ? line.wall.toFixed(0) : 'never'} s)`);
  if (line) {
    await page.waitForTimeout(1200);
    g = await glow(page);
    check(g.cls && g.op > 0.3 && /^rgb\(2\d\d, 1\d\d, \d+/.test(g.fill ?? ''), `H2: NAV's crescent glows faintly amber while the line is up (${JSON.stringify(g)})`);
    if (SHOT) await page.screenshot({ path: `${SHOT}/hint-nav-line.png` });
    check((await tips(page)).includes('tip.first.nav'), 'H2: remembered once ever (the lean store)');
    await page.waitForFunction(() => window.__velia.m4.ui.hint.current !== 'flash', null, { timeout: 15000, polling: 200 }).catch(() => {});
    await page.waitForTimeout(600);
    g = await glow(page);
    check(!g.cls, `H2: the glow goes with the line (${JSON.stringify(g)})`);
  }
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  await page.close();
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
