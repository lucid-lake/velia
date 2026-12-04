// Every cockpit control's pill (v2/ui/controlTips.js CONTROL_TIPS): on the desktop cockpit at 1280 x 720 with PRO open, each row's
// control is hovered with the mouse and the page's one pill (.lk-ntag) must read the row's name and the key from the keys table
// (v2/ui/keyMap.js KEY_ROWS, read here in node: the Keys page's caps joined " / "), or the name alone for a keyless row. A row's
// control must be on screen (but the small MOOR push, only near a mooring). The winches' pills name their keys (Main · W / S, Jib ·
// R / F); NAV names N; PRO reads its state; the MOOR switch's label carries M; no table control carries a browser title.
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/controlTips.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { KEY_ROWS } from '../../ui/keyMap.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const Q = 'mode=sail&hour=15&seed=1&noload=1&hud=full&pro=1&mute=1&birth=fannette';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;   // a folder: a still of the pill on REEF and on the binoculars

// the expected pill, from the keys table directly (not through the module under test)
const keyCaps = (id) => { if (!id) return ''; const r = KEY_ROWS.find((x) => x.id === id); return r ? r.k.join(' / ') : `<no key row ${id}>`; };
const OPTIONAL = new Set(['moor']);   // the grid's and the phone's small MOOR push: hidden on the desktop cockpit (its MOOR is the switch)
const want = (row, label, pressed) => { const name = row.live ? (() => { const t = label.replace(/\s*\([^()]*\)\s*$/, '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; })()
  : row.nameFn ? `PRO: ${pressed ? 'on' : 'off'}` : row.name;
  const k = keyCaps(row.key); return k ? `${name} · ${k}` : name; };

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch {} }, SEEN);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.boat?.sim?.t > 1 && !!window.__velia.m4?.ui?.station?.rects?.jib && !!window.__velia.m4.ui.station.cockpit?.parts?.pro, null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  const rows = await page.evaluate(async () => (await import('/ui/controlTips.js')).CONTROL_TIPS.map((r) => ({ ...r, nameFn: typeof r.name === 'function' })));
  check(rows.length >= 15, `the table holds ${rows.length} rows`);
  // a point inside a selector's first visible element that the pointer reaches (elementFromPoint), its label, its title
  const spot = (sel) => {
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || e.hidden) continue;
      const pts = [[0.5, 0.5]]; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) pts.push([i / 8, j / 8]);
      for (const [fx, fy] of pts) {
        const x = r.left + fx * r.width, y = r.top + fy * r.height; if (x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) continue;
        const h = document.elementFromPoint(x, y); if (h && (h === e || e.contains(h))) return { x, y, title: e.getAttribute('title') };
      }
    }
    return null;
  };
  const pill = () => { const t = document.querySelector('.lk-ntag'); return t && !t.hidden ? t.textContent : null; };
  const label = (sel) => { for (const e of document.querySelectorAll(sel)) if (!e.hidden && e.getBoundingClientRect().width > 1) return e.getAttribute('aria-label') ?? ''; return ''; };
  const pressed = (sel) => { for (const e of document.querySelectorAll(sel)) if (!e.hidden && e.getBoundingClientRect().width > 1) return e.getAttribute('aria-pressed') === 'true'; return false; };
  const hover = async (p) => { await page.mouse.move(640, 300, { steps: 2 }); await page.waitForTimeout(150); await page.mouse.move(p.x, p.y, { steps: 3 }); await page.waitForTimeout(400); };
  for (const row of rows) {
    const p = await page.evaluate(spot, row.sel);
    if (!p) { check(OPTIONAL.has(row.id), `${row.id}: ${OPTIONAL.has(row.id) ? 'not in reach now (only near a mooring)' : 'its control is on screen'}`); continue; }
    await hover(p);
    const got = await page.evaluate(pill), exp = want(row, await page.evaluate(label, row.sel), await page.evaluate(pressed, row.sel));
    check(got === exp, `${row.id}: the pill reads "${got}" (want "${exp}")`);
    check(!p.title, `${row.id}: no browser title`);
    if (SHOTS && (row.id === 'reef' || row.id === 'binoculars')) await page.screenshot({ path: `${SHOTS}/pill-${row.id}.png` });
  }
  // the winches and NAV name their keys; the MOOR switch's own label carries M (read aloud, and the grid form's pill)
  for (const [sel, text] of [['.lk-helm .pad.winch[data-w=main]', 'Main · W / S'], ['.lk-helm .pad.winch[data-w=jib]', 'Jib · R / F'], ['.lk-pro .c[data-id=jibLead]', 'Jib lead · ⇧R / ⇧F']]) {
    const p = await page.evaluate(spot, sel);
    check(!!p, `${text.split(' · ')[0]}: on screen`); if (!p) continue;
    await hover(p); check((await page.evaluate(pill)) === text, `${text.split(' · ')[0]}: the pill reads "${await page.evaluate(pill)}" (want "${text}")`);
  }
  { const p = await page.evaluate(spot, '.lk-helm .ap button.moon'); if (p) { await hover(p); check(/ · N$/.test(await page.evaluate(pill) ?? ''), `NAV: the pill names N (${await page.evaluate(pill)})`); } }
  check(/\(M\)$/.test(await page.evaluate(label, '.lk-cp .c[data-id=moor]')), `the MOOR switch's label ends "(M)" (${await page.evaluate(label, '.lk-cp .c[data-id=moor]')})`);
  const ve = await page.evaluate(() => window.__velia.errors.slice());
  check(!errors.length && !ve.length, `no page error (${[...errors, ...ve].join('; ').slice(0, 200) || 'none'})`);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAIL` : '\nall PASS');
process.exit(fails ? 1 : 0);
