// The crew's MOOR in real play (v2/sim/seaCrew.js, v2/sim/moorAssist.js), on the live Sail page:
//   - Zephyr Cove's buoy field (the moored fleet's empty balls, laid in the world's ball registry): sailing at 3 m/s, 30 m from a free
//     ball, no MOOR lamp asks for a press and the crew's module is not loaded; M loads it, the crew drops the sails, slows her and picks
//     the ball up: moored, MOOR lit; M again lets go
//   - about 390 m off the field M names the nearest free ball by distance and bearing; in the open lake far from any, "No free ball in sight"
//   - Lakeside Marina: slow by a pier, MOOR (the switch) has the crew lay her alongside and make the lines fast
//   - a phone (844 × 390, touch): the flat controls' MOOR pill is always there, as the anchor's; a tap on it by the field moors her
// --shots <dir>: the skipper's line on a far press, the boat moored at Zephyr Cove from a sailing-speed press, the phone's controls.
// Run by `npm run test:pages:v2 -- moorAssist`, or node v2/tests/pages/moorAssist.page.mjs --base http://127.0.0.1:<port> [--shots <dir>]
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
// a free ball in Zephyr Cove's field (v2/assets/towns/moored.json, an empty ball) and a start 28 m south of it, heading for it; a start
// about 390 m west of the field (in sight, out of the crew's reach)
const BALL = [12904.25, -6088.75], ZEPHYR = 'start=12904,-6056&heading=0&windspeed=3&winddir=200', OFF_ZEPHYR = 'start=12500,-6100&heading=90&windspeed=3&winddir=200';
const until = (page, fn, ms, arg) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });

async function open(q, { phone = false } = {}) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); localStorage.removeItem('lakeshore.logbook.v1'); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${q}&mode=sail&hour=13&seed=1&noload=1&chatter=0&kayaks=0`, { waitUntil: 'load' });
  await page.waitForFunction((p) => window.__velia?.ready && window.__velia.sea && (p ? window.__velia.m4?.ui?.flat?.shown : window.__velia.m4?.ui?.station?.cockpit) && window.__velia.boat?.sim?.t > 1, phone, { timeout: 240000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const line = (page) => page.evaluate(() => window.__velia.m4.ui.hint.el?.textContent ?? '');
const slow = async (page) => { await page.evaluate(() => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { u: 0.4, v: 0, yawRate: 0 }); }); await page.waitForTimeout(300); };
const sailing = async (page) => { await page.evaluate(() => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { u: 3, v: 0, yawRate: 0 }); }); await page.waitForTimeout(200); };
const crewLoaded = (page) => page.evaluate(() => performance.getEntriesByType('resource').some((e) => /seaCrew/.test(e.name)) || !!window.__velia.sea.crew);

try {
  // ---- Zephyr Cove: no lamp, no module while she sails; M from sailing speed, moored, M lets go ----
  {
    const { ctx, page, errors } = await open(ZEPHYR);
    await sailing(page);
    const near = await page.evaluate((b) => { const V = window.__velia, s = V.boat.sim.phys.state, n = V.sea.balls.nearest(...V.sea.tackle.bow(s), 60); return { d: n?.d ?? null, fleet: !!n?.ball?.fleet, sog: s.sog, balls: V.sea.balls.size }; }, BALL);
    check(near.fleet && near.d < 40 && near.sog > 1.6, `Zephyr Cove: a free fleet ball 40 m off at sailing speed (${JSON.stringify(near)})`);
    check(await page.evaluate(() => !window.__velia.m4.ui.cockpitStates?.().cue.moor), 'no MOOR lamp asks for a press');
    check(!(await crewLoaded(page)), 'the crew\'s module is not loaded while she sails');
    await page.keyboard.press('KeyM');
    check(await until(page, () => window.__velia.sea.moorAssist?.running, 4000), `M: the crew brings her in (${await line(page)})`);
    check(await crewLoaded(page), 'the crew\'s module loaded on the press');
    check(await until(page, () => window.__velia.sea.state.mode === 'moored', 150000), `…slows her and picks up the ball (${JSON.stringify(await page.evaluate(() => ({ st: window.__velia.sea.moorAssist.state, why: window.__velia.sea.moorAssist.why })))})`);
    check(await until(page, () => window.__velia.m4.ui.cockpitStates?.().toggles.moor === true, 3000), 'MOOR lit: moored');
    if (SHOTS) {   // lying to the ball: the view swung round to her bow to see the pennant, the cockpit up (a mouse move) with MOOR lit
      await page.waitForTimeout(8000);
      await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(980, 330, { steps: 20 }); await page.mouse.up();
      await page.waitForTimeout(1500); await page.mouse.move(700, 600, { steps: 5 }); await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/moor-zephyr-moored.png` });
    }
    await page.keyboard.press('KeyM');
    check(await until(page, () => window.__velia.sea.state.mode === 'free', 3000), 'M again: let go');
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- a far press names the nearest free ball; none in sight says so ----
  {
    const { ctx, page, errors } = await open(OFF_ZEPHYR);
    await sailing(page);
    await page.keyboard.press('KeyM');
    check(await until(page, () => /^Nearest free ball \d+ m (ahead|astern|to (port|starboard)|off the (port|starboard) (bow|quarter)): .+, then Moor again$/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), 5000), `far: the skipper names the nearest free ball (${await line(page)})`);
    check(await page.evaluate(() => window.__velia.sea.state.mode === 'free' && !window.__velia.sea.moorAssist?.running), 'nothing moves her: the crew stands by');
    if (SHOTS) { await page.mouse.move(700, 600, { steps: 5 }); await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/moor-far-line.png` }); }
    await ctx.close();
    const o = await open('start=6000,-14000&heading=0&windspeed=3&winddir=200');   // mid-lake, kilometres from any ball
    await o.page.keyboard.press('KeyM');
    check(await until(o.page, () => /No free ball in sight/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), 5000), `open lake: "No free ball in sight" (${await line(o.page)})`);
    check(errors.length === 0 && o.errors.length === 0, 'no page errors');
    await o.ctx.close();
  }
  // ---- Lakeside Marina: alongside a pier with the MOOR switch ----
  {
    const { ctx, page, errors } = await open('start=12880,-620&heading=340&windspeed=3&winddir=160');
    // a clear pier side near the marina: candidate spots off each pier (6 to 12 m off, at either end, heading along it, in 2.5 m of water or
    // more); each placed, a few frames run (the tackle's pier gap), then the assist's dry run
    const cands = await page.evaluate(() => {
      const V = window.__velia, tk = V.sea.tackle, s = V.boat.sim.phys.state, H = (x, z) => V.terrain.field.height(x, z), out = [];
      for (const p of tk.piers) {
        if (p.kind === 'breakwater' || p.kind === 'gangway' || Math.hypot((p.a[0] + p.b[0]) / 2 - s.x, (p.a[1] + p.b[1]) / 2 - s.z) > 400) continue;
        const ex = p.b[0] - p.a[0], ez = p.b[1] - p.a[1], L = Math.hypot(ex, ez); if (L < 20) continue;
        const ux = ex / L, uz = ez / L;
        for (const side of [1, -1]) for (const off of [6, 10]) for (const sgn of [1, -1]) {
          const nx = -uz * side, nz = ux * side, a0 = sgn > 0 ? 3 : L - 3, x = p.a[0] + ux * a0 + nx * (p.half + off), z = p.a[1] + uz * a0 + nz * (p.half + off);
          if (H(x, z) < -2.5) out.push({ x, z, heading: Math.atan2(ux * sgn, -uz * sgn), kind: p.kind, L: Math.round(L) });
        }
      }
      return out;
    });
    // each candidate: a press (the crew's look); the one where the crew comes alongside is the spot (pressed again: they let it be)
    let spot = null;
    for (const c of cands.slice(0, 40)) {
      const place = (q) => page.evaluate((p) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { x: p.x, z: p.z, heading: p.heading, u: 0.3, v: 0, yawRate: 0 }); }, q);
      await place(c); await page.waitForTimeout(150); await place(c);
      await page.evaluate(() => window.__velia.sea.actions.lines());
      await page.waitForTimeout(300);
      const k = await page.evaluate(() => { const A = window.__velia.sea.moorAssist, ok = !!A?.running && A.kind === 'pier'; if (A?.running) window.__velia.sea.actions.lines(); return ok; });
      if (k) { spot = c; await place(c); break; }
    }
    check(!!spot, `beside a Lakeside pier (${JSON.stringify(spot)})`);
    if (spot) {
      await page.waitForTimeout(300);
      await page.evaluate(() => document.querySelector('.lk-cp .c[data-id=moor]').click());
      const started = await until(page, () => window.__velia.sea.moorAssist?.running || window.__velia.sea.state.mode === 'docked', 2000);
      check(started, `the MOOR switch: the crew brings her alongside (${await line(page)})`);
      check(await until(page, () => window.__velia.sea.state.mode === 'docked', 120000), `…and makes the lines fast (${JSON.stringify(await page.evaluate(() => ({ st: window.__velia.sea.moorAssist.state, why: window.__velia.sea.moorAssist.why, gap: window.__velia.sea.tackle.state.pierGap })))})`);
    }
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- a phone: the MOOR pill always there ----
  {
    const far = await open('start=1200,-1050&heading=251&windspeed=3&winddir=160', { phone: true });
    await slow(far.page); await far.page.waitForTimeout(800);
    check(await far.page.evaluate(() => getComputedStyle(document.querySelector('.lk-flat .moor')).display !== 'none'), 'phone, far from any ball: the MOOR pill is there, as the anchor\'s');
    await far.ctx.close();
    const { ctx, page, errors } = await open(ZEPHYR, { phone: true });
    await sailing(page);
    check(await until(page, () => { const b = document.querySelector('.lk-flat .moor'); if (!b || getComputedStyle(b).display === 'none') return false; const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }, 5000), 'phone, by a ball: the MOOR pill, at least 44 px, and the finger reaches it');
    if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/moor-phone-controls.png` }); }
    const r = await page.evaluate(() => { const q = document.querySelector('.lk-flat .moor').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
    await page.touchscreen.tap(r.x, r.y);
    check(await until(page, () => window.__velia.sea.moorAssist?.running || window.__velia.sea.state.mode === 'moored', 4000), 'a tap: the crew brings her in');
    check(await until(page, () => window.__velia.sea.state.mode === 'moored', 150000), '…moored');
    check(await page.evaluate(() => document.querySelector('.lk-flat .moor').classList.contains('lit')), 'the pill lit while moored (a tap lets go)');
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
