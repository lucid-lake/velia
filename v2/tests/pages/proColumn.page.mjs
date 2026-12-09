// A phone has no Pro (src/core/features.js pro). With Pro asked for (?pro=1 and Setup's proMode saved) at a sideways and a turned
// upright phone size: Pro stays off; no pro trim panel (.lk-tp), no left-edge column, no Pro instruments panel; the flat controls'
// ⋯ drawer has no Pro row and no Pro panel.
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/proColumn.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, proMode: true };
const SIZES = [['390x844 upright', 390, 844], ['852x393 sideways', 852, 393]];

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  for (const [name, w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
    await page.goto(`${BASE}/?start=1200,-1050&heading=251&mode=sail&hour=13&seed=1&once=0&noload=1&fv=1&quality=1&diag=1&pro=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.ready && (window.__velia.m4?.ui?.station || window.__velia.m4?.ui?.flat?.shown) && window.__velia.boat?.sim?.t > 1, null, { timeout: 240000 });   // a phone has the flat controls, no station
    await page.waitForTimeout(2500);
    const L = await page.evaluate(() => {
      const seen = (e) => { if (!e || e.hidden) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
      const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
      const all = (sel) => [...document.querySelectorAll(sel)].filter(seen).map((e) => ({ sel, ...box(e) }));
      const tp = document.querySelector('.lk-tp');
      return {
        pro: !!window.__velia.m4.ui.pro,
        tp: tp && tp.classList.contains('in') && seen(tp) ? box(tp) : null,
        nav: !!document.querySelector('.lk-nav'), proi: [...document.querySelectorAll('.lk-proi')].some(seen),
        bar: all('.lk-view'),
      };
    });
    check(!L.pro, `${name}: Pro stays off on a phone, asked or not`);
    check(L.bar.length > 0, `${name}: the top bar is drawn`);
    check(!L.tp && !L.nav && !L.proi, `${name}: no pro trim panel, no left-edge column, no Pro instruments panel (tp ${!!L.tp}, nav ${L.nav}, panel ${L.proi})`);
    const fp = await page.evaluate(() => {
      const f = window.__velia.m4.ui.flat; if (!f?.on) return null;
      f.open(true); const out = { row: !!f.el.querySelector('.row[data-row=pro]'), panel: !!f.el.querySelector('.sheet.pro') }; f.open(false);
      return out;
    });
    check(fp && !fp.row && !fp.panel, `${name}: the flat controls' drawer has no Pro row or panel (${JSON.stringify(fp)})`);
    check(errors.length === 0, `${name}: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `proColumn: ${fails} FAIL` : 'proColumn: all PASS');
process.exit(fails ? 1 : 0);
