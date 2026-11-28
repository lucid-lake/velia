// The two-boats cues (owner, 2026-11-27: "how can we visually not confuse ppl there are two boats and you are actually control the boat
// in front of you") on live pages:
//   cause and effect   a drag on the cockpit's wheel moves the rudder, and in the same frame the boat ahead's rudder and wheel (her
//                      render pose) take that rudder, the cockpit's wheel at wheelAngle(rudder); a winch's scroll sheets her main in
//                      (the sheet and her boom move); she turns
//   one name           the Halcyon nameplate on the console (the PRO cover), gone while PRO opens; her transom's own name is the model's
//   the line           "That's her ahead — the Halcyon. You're at her helm." shows once, and never again on the next visit
//   ?boatcam=close     the eye within 16 m of her (her transom 300 px or more at 1280 x 720), clear of the console and the dials
// Run by `npm run test:pages:v2 -- twoBoats`, or node v2/tests/pages/twoBoats.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { wheelAngle, HELM_IN } from '../../../src/stations/sloop/helmInput.js';
import { HELM_LINE } from '../../ui/sail.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, profile: 'new' };
const Q = 'mode=sail&hour=13&seed=1&noload=1&quality=1&kayaks=0&chatter=0&attract=0&fv=1&hm=0&mute=1&hud=full&winddir=180';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
async function open(q, { w = 1280, h = 720, reducedMotion = 'no-preference', storage = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion });
  await ctx.addInitScript(([s, st]) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); if (st) localStorage.setItem('lakeshore.v2.tips.v1', st); } catch { /* blocked */ } }, [SEEN, storage]);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.station?.rects?.wheel, null, { timeout: 240000 });
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
}
const read = (page) => page.evaluate(() => { const s = window.__velia.m4.ui.services.get('player').phys.state, cf = window.__velia.boat.render.crewFrame, rig = window.__velia.m4.cockpit.rig;
  return { rud: s.rudderAngle, her: cf?.rudder ?? null, boomHer: cf?.boom ?? null, ckWheel: rig.drawn.wheel, sheet: s.mainSheet, heading: s.heading, heel: s.heel }; });

try {
  {
    const { ctx, page, errors } = await open(`${Q}&wind=3&heading=280`);
    const R = await page.evaluate(() => { const r = window.__velia.m4.ui.station.rects; return { wheel: r.wheel, main: r.main }; });
    const r0 = await read(page);
    const c = { x: R.wheel.x + R.wheel.w / 2, y: R.wheel.y + R.wheel.h / 2 }, rr = R.wheel.w * 0.42;
    await page.mouse.move(c.x, c.y - rr); await page.mouse.down();
    for (let k = 1; k <= 10; k++) { const a = -Math.PI / 2 + k * 0.08; await page.mouse.move(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr); await page.waitForTimeout(30); }
    await page.waitForTimeout(300);
    const r1 = await read(page);
    await page.mouse.up();
    check(r1.rud > r0.rud + 0.05, `the cockpit wheel's drag moves the rudder (${(r0.rud * 57.3).toFixed(1)}° → ${(r1.rud * 57.3).toFixed(1)}°)`);
    check(r1.her != null && Math.abs(r1.her - r1.rud) < 0.02, `the boat ahead's rudder takes it in step (her ${(r1.her * 57.3).toFixed(1)}° vs ${(r1.rud * 57.3).toFixed(1)}°; her wheel turns ${HELM_IN.wheelPerRudder ? '' : ''}4 x it)`);
    check(Math.abs(r1.ckWheel - wheelAngle(r1.rud)) < 0.05, `the cockpit's wheel at the same rudder (${r1.ckWheel.toFixed(2)} vs ${wheelAngle(r1.rud).toFixed(2)} rad)`);
    await page.waitForTimeout(1500);
    const r2 = await read(page);
    check(Math.abs(Math.atan2(Math.sin(r2.heading - r0.heading), Math.cos(r2.heading - r0.heading))) > 0.02, `she turns (heading ${(r0.heading * 57.3).toFixed(1)}° → ${(r2.heading * 57.3).toFixed(1)}°)`);
    const w = { x: R.main.x + R.main.w / 2, y: R.main.y + R.main.h / 2 };
    await page.mouse.move(w.x, w.y);
    const s0 = await read(page);
    for (let k = 0; k < 15; k++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); }
    await page.waitForTimeout(1500);
    const s1 = await read(page);
    check(s1.sheet < s0.sheet - 0.2 && Math.abs(s1.boomHer) < Math.abs(s0.boomHer) - 0.1, `the main winch sheets her main in: sheet ${(s0.sheet * 57.3).toFixed(0)}° → ${(s1.sheet * 57.3).toFixed(0)}°, her boom ${(s0.boomHer * 57.3).toFixed(0)}° → ${(s1.boomHer * 57.3).toFixed(0)}°`);
    const pl = await page.evaluate(() => { const r = window.__velia.m4.cockpit.rig, P = r.json.plate; return P ? { vis: r.nodes[P.node].visible !== false, mat: r.json.materials.some((m) => m.name === 'ck_nameplate') } : null; });
    check(!!pl && pl.vis && pl.mat, `the Halcyon nameplate on the console (${JSON.stringify(pl)})`);
    await page.evaluate(() => window.__velia.m4.ui.setPro(true)); await page.waitForTimeout(1500);
    check(!(await page.evaluate(() => { const r = window.__velia.m4.cockpit.rig; return r.nodes[r.json.plate.node].visible !== false; })), 'the plate leaves while PRO opens (it rides the closed cover)');
    check(!errors.length, `no page errors (${errors.join(' | ').slice(0, 200) || 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${Q}&wind=2&heading=232&boatcam=close`);
    const m = await page.evaluate(() => { const v = window.__velia; const c = v.m4?.cockpit?.rig; return { top: c ? Math.round(c.project('capMid').y) : null, ws: document.querySelector('.lk-cv').getBoundingClientRect(), cs: document.querySelector('.lk-chart .small').getBoundingClientRect() }; });
    // her size: the eye's distance to her (the stats' eye and her position): about 1.15 hull lengths astern with the lead, so her
    // transom spans 300 px or more (measured by eye on the stills: 335 px; the page reads the distance, not the pixels)
    const d = await page.evaluate(() => { const st = window.__velia.stats(), s = window.__velia.m4.ui.services.get('player').phys.state; return { dist: Math.hypot(st.eye[0] - s.x, st.eye[2] - s.z), fov: st.fovDeg }; });
    check(d.dist < 16 && d.fov < 60, `?boatcam=close: the eye ${d.dist.toFixed(1)} m from her (today's about 36 m), lens ${d.fov.toFixed(0)}°`);
    check(m.top == null || m.top > 560, `?boatcam=close: the console stays at the foot (its cap at ${m.top} px), the dials in the sky (${Math.round(m.cs.top)}, ${Math.round(m.ws.top)})`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`${Q}&wind=2&heading=232`);
    const shown = await page.waitForFunction((line) => document.querySelector('.lk-hint')?.textContent?.includes(line), HELM_LINE, { timeout: 60000 }).then(() => true).catch(() => false);
    const stored = await page.evaluate(() => localStorage.getItem('lakeshore.v2.tips.v1'));
    check(shown && /tip\.helm\.halcyon/.test(stored ?? ''), `the line shows once ("${HELM_LINE}") and is remembered`);
    await ctx.close();
    const again = await open(`${Q}&wind=2&heading=232`, { storage: stored });
    const twice = await again.page.waitForFunction((line) => document.querySelector('.lk-hint')?.textContent?.includes(line), HELM_LINE, { timeout: 30000 }).then(() => true).catch(() => false);
    check(!twice, 'the next visit: never again');
    await again.ctx.close();
  }
  {
    // Sail here home: the harbour pilot drives her, so the line waits; it shows once the pilot lets go (the lean skipper's rules then place it)
    const { ctx, page } = await open(`${Q}&birth=ski-run&windspeed=3&winddir=250&speed=4`);
    await page.waitForFunction(() => window.__velia.sailHomeStart && window.__velia.sailHome, null, { timeout: 60000 });
    const r = await page.evaluate(() => window.__velia.sailHomeStart());
    const onRow = (line) => page.evaluate((l) => !!document.querySelector('.lk-hint')?.textContent?.includes(l), line);
    let early = false, ran = 0;
    for (let i = 0; i < 160 && !early; i++) { await page.waitForTimeout(250); if (await page.evaluate(() => !!window.__velia.sailHome()?.running)) ran++; if (await onRow(HELM_LINE)) early = true; }
    check(r.ok && ran > 40 && !early, `the pilot drives her home (${JSON.stringify(r)}, ran ${ran} samples): the two-boats line waits`);
    await page.evaluate(() => window.__velia.sailHome().stop('hand'));
    const after = await page.waitForFunction((line) => document.querySelector('.lk-hint')?.textContent?.includes(line), HELM_LINE, { timeout: 60000 }).then(() => true).catch(() => false);
    check(after, 'the pilot let go: the line shows');
    await ctx.close();
  }
} catch (e) {
  check(false, `the run: ${String(e).split('\n')[0]}`);
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
