// The assisted moor in real play (v2/sim/moorAssist.js), on the live Sail page:
//   - Zephyr Cove's buoy field (the moored fleet's empty balls are the tackle's): slow, 18 m from a free ball, the cockpit's MOOR switch
//     glows (the control hint); M has the crew bring her up to it and pick it up: moored, MOOR lit; M again lets go
//   - far from any ball or pier M says "Get closer to a ball or a pier"; too fast, "Too fast to pick up"
//   - Lakeside Marina: slow by a pier, MOOR (the switch) has the crew lay her alongside and make the lines fast
//   - a phone (844 × 390, touch): the flat controls' MOOR pill shows only by a ball or a pier, and a tap on it moors her
// --shots <dir>: the lit switch, the boat moored after the assist, the phone's MOOR pill (1280 × 720 and the phone's frame).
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
// a free ball in Zephyr Cove's field (v2/assets/towns/moored.json, an empty ball) and a start 28 m south of it (bow to ball; she closes as the page loads), heading for it
const BALL = [12904.25, -6088.75], ZEPHYR = 'start=12904,-6056&heading=0&windspeed=3&winddir=200';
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

try {
  // ---- Zephyr Cove: the lamp, M, moored, M lets go ----
  {
    const { ctx, page, errors } = await open(ZEPHYR);
    await slow(page);
    const near = await page.evaluate((b) => { const V = window.__velia, n = V.sea.tackle.nearestBall(V.boat.sim.phys.state); return { d: n?.d ?? null, fleet: !!n?.ball?.fleet, at: n ? [n.ball.x, n.ball.z] : null, balls: V.sea.tackle.balls.length, offer: V.sea.moorAssist?.offer() }; }, BALL);
    check(near.fleet && near.d < 25 && near.offer?.ok && near.offer.kind === 'ball', `Zephyr Cove: a free fleet ball in reach (${JSON.stringify(near)})`);
    check(await until(page, () => window.__velia.m4.ui.cockpitStates?.().cue.moor === true, 5000), 'the MOOR switch glows (the control hint)');
    if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/moor-lit-switch.png` }); }
    await page.keyboard.press('KeyM');
    check(await until(page, () => window.__velia.sea.moorAssist.running, 2000), `M: the crew brings her in (${await line(page)})`);
    check(await until(page, () => window.__velia.sea.state.mode === 'moored', 90000), `…and picks up the ball (${JSON.stringify(await page.evaluate(() => ({ st: window.__velia.sea.moorAssist.state, why: window.__velia.sea.moorAssist.why })))})`);
    check(await until(page, () => window.__velia.m4.ui.cockpitStates?.().toggles.moor === true, 3000), 'MOOR lit: moored');
    if (SHOTS) {   // lying to the ball: the view swung round to her bow to see the pennant, the cockpit up (a mouse move) with MOOR lit
      await page.waitForTimeout(8000);
      await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(980, 330, { steps: 20 }); await page.mouse.up();
      await page.waitForTimeout(1500); await page.mouse.move(700, 600, { steps: 5 }); await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/moor-moored.png` });
    }
    await page.keyboard.press('KeyM');
    check(await until(page, () => window.__velia.sea.state.mode === 'free', 3000), 'M again: let go');
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- the refusals: far and fast ----
  {
    const { ctx, page, errors } = await open('start=1200,-1050&heading=251&windspeed=3&winddir=160');
    await slow(page);
    await page.keyboard.press('KeyM');
    check(await until(page, () => /Get closer to a ball or a pier/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), 4000), `far: "Get closer to a ball or a pier" (${await line(page)})`);
    await ctx.close();
    const z = await open(ZEPHYR);
    await z.page.evaluate(() => { window.__velia.boat.sim.phys.state.u = 3; });
    await z.page.waitForTimeout(200);
    await z.page.keyboard.press('KeyM');
    check(await until(z.page, () => /Too fast to pick up/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), 4000), `fast: "Too fast to pick up" (${await line(z.page)})`);
    check(errors.length === 0 && z.errors.length === 0, 'no page errors');
    await z.ctx.close();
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
    let spot = null;
    for (const c of cands.slice(0, 40)) {
      await page.evaluate((q) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { x: q.x, z: q.z, heading: q.heading, u: 0.3, v: 0, yawRate: 0 }); }, c);
      await page.waitForTimeout(150);
      await page.evaluate((q) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { x: q.x, z: q.z, heading: q.heading, u: 0.3, v: 0, yawRate: 0 }); }, c);
      const o = await page.evaluate(() => window.__velia.sea.moorAssist.plan());
      if (o.ok && o.kind === 'pier') { spot = c; break; }
    }
    check(!!spot, `beside a Lakeside pier (${JSON.stringify(spot)})`);
    if (spot) {
      await page.waitForTimeout(300);
      await page.evaluate(() => document.querySelector('.lk-cp .c[data-id=moor]').click());
      const started = await until(page, () => window.__velia.sea.moorAssist.running || window.__velia.sea.state.mode === 'docked', 2000);
      check(started, `the MOOR switch: the crew brings her alongside (${await line(page)})`);
      check(await until(page, () => window.__velia.sea.state.mode === 'docked', 120000), `…and makes the lines fast (${JSON.stringify(await page.evaluate(() => ({ st: window.__velia.sea.moorAssist.state, why: window.__velia.sea.moorAssist.why, gap: window.__velia.sea.tackle.state.pierGap })))})`);
    }
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // ---- a phone: the MOOR pill only by a ball or a pier ----
  {
    const far = await open('start=1200,-1050&heading=251&windspeed=3&winddir=160', { phone: true });
    await slow(far.page); await far.page.waitForTimeout(800);
    check(await far.page.evaluate(() => getComputedStyle(document.querySelector('.lk-flat .moor')).display === 'none'), 'phone, far from any ball: no MOOR pill');
    await far.ctx.close();
    const { ctx, page, errors } = await open(ZEPHYR, { phone: true });
    await slow(page);
    check(await until(page, () => { const b = document.querySelector('.lk-flat .moor'); if (!b || getComputedStyle(b).display === 'none') return false; const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }, 5000), 'phone, by a ball: the MOOR pill shows, at least 44 px, and the finger reaches it');
    if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/moor-phone-pill.png` }); }
    const r = await page.evaluate(() => { const q = document.querySelector('.lk-flat .moor').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
    await page.touchscreen.tap(r.x, r.y);
    check(await until(page, () => window.__velia.sea.moorAssist.running || window.__velia.sea.state.mode === 'moored', 2000), 'a tap: the crew brings her in');
    check(await until(page, () => window.__velia.sea.state.mode === 'moored', 90000), '…moored');
    check(await page.evaluate(() => document.querySelector('.lk-flat .moor').classList.contains('lit')), 'the pill lit while moored (a tap lets go)');
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
