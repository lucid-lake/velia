// The iPad runs the desktop's cockpit and help (not a strip of its own), with Battery as its default quality.
// An iPad (its UA, a finger only) at 1180 x 820 and 1366 x 1024:
//   the cockpit is up (v2/ui/station.js form 'cockpit'), no helm strip or IN / EASE buttons (#hands is gone)
//   a finger dragged on the wheel steers; a finger dragged down on a winch pulls its sheet in; a tap on a winch's step trims
//   the keys panel and its H tab (src/core/features.js keyHelp), a tap on the tab closes and opens it
//   the desk's trim rates (deskTrim) and Battery by default (qualityDefault: Setup's row reads 'low', the level starts at L2)
// Run by `npm run test:pages:v2 -- tabletCockpit`, or node v2/tests/pages/tabletCockpit.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { HELM_IN } from '../../../src/stations/sloop/helmInput.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const Q = 'mode=sail&hour=15&seed=1&noload=1&hud=full&kayaks=0&chatter=0&attract=0&fv=1&hm=0&mute=1&birth=lake';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });

// a finger's drag on an element, from its centre by (dx, dy) in `n` moves (synthetic pointer events: playwright's touchscreen only taps)
const drag = (page, sel, dx, dy, n = 12) => page.evaluate(async ([s, x1, y1, k]) => {
  const el = document.querySelector(s); if (!el) return false;
  const r = el.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, id = 41;
  const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }));
  ev('pointerdown', x0, y0);
  for (let i = 1; i <= k; i++) { ev('pointermove', x0 + x1 * i / k, y0 + y1 * i / k); await new Promise((ok) => requestAnimationFrame(ok)); }
  return { x0, y0 };
}, [sel, dx, dy, n]);
const lift = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); el?.dispatchEvent(new PointerEvent('pointerup', { pointerId: 41, pointerType: 'touch', isPrimary: true, bubbles: true })); }, sel);

// A second finger lands on the same pad during the first finger's drag.
const interrupt = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s), r = el.getBoundingClientRect();
  for (const type of ['pointerdown', 'pointerup']) {
    el.dispatchEvent(new PointerEvent(type, {
      pointerId: 42, pointerType: 'touch', bubbles: true, cancelable: true,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    }));
  }
  return el.classList.contains('held');
}, sel);

try {
  for (const [w, h] of [[1180, 820], [1366, 1024]]) {
    const name = `iPad ${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IPAD });
    await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready && window.__velia.m4?.ui?.station?.form === 'cockpit' && window.__velia.m4.ui.station.screen?.wheel, null, { timeout: 240000 });
    await page.waitForTimeout(2500);
    const st = await page.evaluate(() => { const de = document.documentElement, q = window.__velia.quality.state;
      return { form: de.dataset.form, input: de.dataset.input, cockpit: de.classList.contains('lk-cockpit'), hands: !!document.getElementById('hands'), trim: de.dataset.fDeskTrim, help: de.dataset.fKeyHelp,
        def: de.dataset.fQualityDefault, level: q.level, source: q.source, tab: !!document.querySelector('button.lk-help-tab'), plate: !!document.querySelector('.lk-help:not([hidden])') }; });
    check(st.form === 'tablet' && st.input === 'touch', `${name}: a finger-only tablet (${st.form}, ${st.input})`);
    check(st.cockpit && !st.hands, `${name}: the desktop's cockpit, no helm strip or IN / EASE buttons (${JSON.stringify({ cockpit: st.cockpit, hands: st.hands })})`);
    check(st.trim === 'on' && st.help === 'on' && st.tab, `${name}: the desk's trim rates and the keys panel with its H tab (${JSON.stringify({ trim: st.trim, help: st.help, tab: st.tab })})`);
    check(st.def === 'low' && st.level === 2 && st.source === 'setup', `${name}: Battery by default (L2 from Setup's row: ${JSON.stringify({ def: st.def, level: st.level, source: st.source })})`);
    // the H tab by a tap: closes the open panel, a second tap opens it
    const tabAt = await page.evaluate(() => { const b = document.querySelector('button.lk-help-tab'), r = b.getBoundingClientRect(), hit = (x, y) => document.elementFromPoint(x, y)?.closest?.('button.lk-help-tab') === b;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, finger: hit(r.left - 6, r.top + r.height / 2) && hit(r.left + r.width / 2, r.top - 3) && hit(r.left + r.width / 2, r.bottom + 3) }; });
    check(tabAt.finger, `${name}: the H tab takes a finger 44 px wide and tall (its ${tabAt.w}x${tabAt.h} face, a hit area round it)`);
    const open0 = st.plate;
    await page.touchscreen.tap(tabAt.x, tabAt.y); await page.waitForTimeout(500);
    const open1 = await page.evaluate(() => !!document.querySelector('.lk-help:not([hidden])'));
    await page.touchscreen.tap(tabAt.x, tabAt.y); await page.waitForTimeout(500);
    const open2 = await page.evaluate(() => !!document.querySelector('.lk-help:not([hidden])'));
    check(open1 !== open0 && open2 === open0, `${name}: a tap on the H tab (${tabAt.w}x${tabAt.h}) toggles the keys panel (${open0} → ${open1} → ${open2})`);
    // the wheel by a finger
    await drag(page, '.lk-helm .pad.wheel', 70, 0);
    const steer = await page.evaluate(() => window.__velia.m4.ui.station.steer);
    check(await interrupt(page, '.lk-helm .pad.wheel'), `${name}: another finger cannot take the wheel mid-drag`);
    await lift(page, '.lk-helm .pad.wheel');
    check(await page.evaluate(() => window.__velia.m4.ui.station.steer === null), `${name}: lifting the first finger releases the helm`);
    check(steer != null && Math.abs(steer) > 0.05, `${name}: a finger dragged on the wheel steers (command ${steer?.toFixed?.(2)})`);
    // the main winch by a finger: a drag down pulls the sheet in
    const s0 = await page.evaluate(() => window.__velia.boat.state.mainSheet);
    const mainPad = '.lk-helm .pad.winch[data-w=main]';
    await drag(page, mainPad, 0, 90, 18);
    check(await interrupt(page, mainPad), `${name}: a second finger cannot interrupt the main winch`);
    await lift(page, mainPad);
    await page.waitForTimeout(400);
    const readout = side => page.evaluate(s => window.__velia.m4.ui.station.readout[s], side);
    check(/^MAIN in · \d+°$/.test(await readout('main')), `${name}: dragging down shows main trim and angle`);
    const s1 = await page.evaluate(() => window.__velia.boat.state.mainSheet);
    check(Number.isFinite(s0) && Number.isFinite(s1) && Math.abs(s1 - s0) > 0.005, `${name}: a finger dragged on the main winch trims (sheet ${s0?.toFixed?.(3)} → ${s1?.toFixed?.(3)})`);
    // a winch's step by a tap (the 44 px row a finger keeps: station.js TOUCH_STEPS_CSS)
    const stp = await page.evaluate(() => { const b = document.querySelector('.lk-helm .stp[data-w=jib] button'); if (!b) return null; const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, op: +getComputedStyle(b.parentElement).opacity, pe: cs.pointerEvents }; });
    check(!!stp && stp.w >= 44 && stp.h >= 44 && stp.op > 0.9 && stp.pe !== 'none', `${name}: the jib's steps stand up for a finger, 44 px or more (${JSON.stringify(stp)})`);
    const labels = await page.locator('.lk-helm .stp[data-w=jib] button').allTextContents();
    check(labels.join(' ') === 'EASE IN', `${name}: the two jib steps name their actions`);
    if (stp) {
      const j0 = await page.evaluate(() => window.__velia.boat.state.jibSheet);
      const taken = () => page.evaluate(() => window.__velia.m4.ui.station.taken.jib);
      const before = await taken();
      for (let i = 0; i < 4; i++) { await page.touchscreen.tap(stp.x, stp.y); await page.waitForTimeout(150); }
      await page.waitForTimeout(500);
      check(Math.abs(await taken() - before + 4 * HELM_IN.step) < 1e-6, `${name}: four finger taps give exactly four steps`);
      check(/^JIB out · \d+°$/.test(await readout('jib')), `${name}: easing shows jib trim and angle`);
      const j1 = await page.evaluate(() => window.__velia.boat.state.jibSheet);
      check(Math.abs(j1 - j0) > 0.003, `${name}: taps on the jib's step trim it (sheet ${j0?.toFixed?.(3)} → ${j1?.toFixed?.(3)})`);
      const button = page.locator('.lk-helm .stp[data-w=jib] button[data-d="1"]');
      for (const key of ['Enter', 'Space']) {
        const start = await taken();
        await button.press(key);
        await page.waitForFunction(x => window.__velia.m4.ui.station.taken.jib !== x, start, { timeout: 3000 });
        check(Math.abs(await taken() - start - HELM_IN.step) < 1e-6, `${name}: ${key} activates the focused step once`);
      }
      check(/^JIB in · \d+°$/.test(await readout('jib')), `${name}: pulling in reverses jib feedback`);
      await page.waitForFunction(() => !window.__velia.m4.ui.station.readout.jib, null, { timeout: 4000 });
    }
    const fly = await page.evaluate(() => {
      const el = document.querySelector('.lk-helm .pad.winch[data-w=jib]');
      return [false, true].map(repeat => {
        el.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', repeat, bubbles: true, cancelable: true }));
        return window.__velia.m4.ui.station.takeFly('jib');
      });
    });
    check(fly[0] && !fly[1], `${name}: holding Enter sends only one let-fly command`);
    const ve = await page.evaluate(() => window.__velia.errors.slice());
    check(!errors.length && !ve.length, `${name}: no page errors (${[...errors, ...ve].join(' | ').slice(0, 300) || 'none'})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
