// The activity wheel on the real page (v2/ui/activityWheel.js, held T in v2/engine/activitySwitch.js):
//   held T opens it centred on the screen, 280–440 px across at 1280 × 720, Sail, Tessie and the glider with their numbers, Sail marked
//   now, two quiet free slots; the mouse's direction lights a slot (amber) without moving the view; letting T go picks it; let go with nothing
//   lit, or Esc, cancels (Esc opens no menu); a tap on T stays the quick switch; a phone has no wheel
//   the top bar's activity control (the camera ▾'s kind): its menu lists every activity, a row picks; the keyboard opens, moves and picks;
//   a phone has no control (Sail alone)
// Run by `npm run test:pages:v2 -- activityWheel`, or node v2/tests/pages/activityWheel.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const Q = 'mode=sail&seed=1&wind=3&noload=1&attract=0&fv=1&once=0&hm=0&chatter=0&hour=13&stage=off&cinema=0&birth=fannette&tessie=1';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
async function open(q, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.evaluate(() => { const hm = window.__velia.m4?.front?.home; if (hm?.isOpen) hm.close(); });
  await page.waitForFunction(() => { const el = document.getElementById('lk-load'); return !el || el.dataset.state === 'gone' || el.hasAttribute('data-off'); }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const wheel = (page) => page.evaluate(() => { const w = document.querySelector('.lk-awheel'); const aw = w?.querySelector('.aw'); if (!w || w.hidden || !aw) return null; const b = aw.getBoundingClientRect();
  return { on: w.classList.contains('on'), cx: Math.round(b.left + b.width / 2), cy: Math.round(b.top + b.height / 2), d: Math.round(b.width),
    labels: [...w.querySelectorAll('.lb')].map((l) => ({ i: +l.dataset.i, t: l.textContent.replace(/\s+/g, ' ').trim(), lit: l.classList.contains('lit') })),
    free: w.querySelectorAll('.sl.free').length, lit: [...w.querySelectorAll('.sl.lit')].map((s) => +s.dataset.i), fill: (() => { const s = w.querySelector('.sl.lit'); return s ? getComputedStyle(s).fill : null; })() }; });
const as = (page) => page.evaluate(() => window.__velia.played.as);
try {
  const { ctx, page, errors } = await open(Q);
  // held: the wheel, centred
  await page.mouse.move(640, 360);
  await page.keyboard.down('KeyT');
  const w0 = await page.waitForFunction(() => document.querySelector('.lk-awheel.on') ? true : null, null, { timeout: 3000 }).then(() => page.waitForTimeout(300)).then(() => wheel(page), () => null);
  check(!!w0 && Math.abs(w0.cx - 640) <= 2 && Math.abs(w0.cy - 360) <= 2 && w0.d >= 280 && w0.d <= 440, `held T: the wheel centred, ${w0?.d} px across (${JSON.stringify(w0 && { cx: w0.cx, cy: w0.cy })})`);
  check(!!w0 && w0.labels.length === 3 && /^Sail ?1 ?now$/.test(w0.labels[0].t) && w0.labels[0].i === 0 && /^Tessie ?2$/.test(w0.labels[1].t) && w0.labels[1].i === 1 && /^Glider ?3$/.test(w0.labels[2].t) && w0.labels[2].i === 2 && w0.free === 2, `slots: Sail 1 (now), Tessie 2, Glider 3, two quiet free slots (${JSON.stringify(w0?.labels)}, free ${w0?.free})`);
  check(!!w0 && w0.lit.length === 0, 'nothing lit with the mouse at the centre');
  // the mouse's direction: up-right is slot 2 (Tessie), lit amber; the view does not move
  await page.mouse.move(640 + 110, 360 - 40, { steps: 4 }); await page.waitForTimeout(150);
  const w1 = await wheel(page);
  check(!!w1 && w1.lit.join() === '1' && w1.labels[1].lit && /247, 192, 96/.test(w1.fill ?? ''), `the mouse to the right lights Tessie, amber (${JSON.stringify(w1 && { lit: w1.lit, fill: w1.fill })})`);
  const top = await page.evaluate(() => [[750, 320], [80, 80], [1200, 650]].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest?.('.lk-awheel')));
  check(top.every(Boolean), `the wheel's layer takes the pointer over the whole view, so a drag or click never looks or bites (${top})`);
  await page.keyboard.up('KeyT');
  const picked = await page.waitForFunction(() => window.__velia.played.as === 'tessie', null, { timeout: 15000 }).then(() => true, () => false);
  const gone = await page.waitForFunction(() => document.querySelector('.lk-awheel')?.hidden, null, { timeout: 2000 }).then(() => true, () => false);
  check(picked && gone, 'let go on the lit slot: you are Tessie, the wheel gone');
  // held again, Sail lit, Esc: cancelled, no menu
  await page.mouse.move(640, 360);
  await page.keyboard.down('KeyT'); await page.waitForTimeout(400);
  const w2 = await wheel(page);
  check(!!w2 && /Tessie ?2 ?now/.test(w2.labels[1]?.t ?? ''), `as her the wheel marks Tessie now (${JSON.stringify(w2?.labels)})`);
  await page.mouse.move(640, 360 - 120, { steps: 3 }); await page.waitForTimeout(120);
  check(((await wheel(page))?.lit ?? []).join() === '0', 'up lights Sail');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  const esc = await page.evaluate(() => ({ hidden: !!document.querySelector('.lk-awheel')?.hidden || !document.querySelector('.lk-awheel.on'), menu: ['home', 'menu'].includes(document.getElementById('lk-load')?.dataset.state) && !document.getElementById('lk-load')?.hasAttribute('data-off') }));
  const asEsc = await as(page);
  await page.keyboard.up('KeyT'); await page.waitForTimeout(600);
  const asUp = await as(page), lg = await page.evaluate(() => ({ log: window.__velia.activities.stats().log, tp: window.__velia.tessiePlay?.stats?.()?.log?.swaps }));
  check(esc.hidden && !esc.menu && asUp === 'tessie', `Esc cancels: the wheel goes, no menu, still Tessie (${JSON.stringify(esc)}, ${asEsc} → ${asUp}, ${JSON.stringify(lg)})`);
  // held and let go at the centre: nothing
  await page.mouse.move(640, 360);
  await page.keyboard.down('KeyT'); await page.waitForTimeout(400); const w3 = await wheel(page); await page.keyboard.up('KeyT'); await page.waitForTimeout(800);
  const a3 = await as(page);
  check(a3 === 'tessie' && w3?.on, `let go with nothing lit: nothing (${a3}, ${JSON.stringify(w3 && { on: w3.on, lit: w3.lit })}, ${JSON.stringify(await page.evaluate(() => window.__velia.activities.stats().log.enters.slice(-3)))})`);
  // a tap: the quick switch, no wheel
  await page.keyboard.down('KeyT'); await page.waitForTimeout(40); const tapW = await wheel(page); await page.keyboard.up('KeyT');
  const back = await page.waitForFunction(() => window.__velia.played.as === 'boat', null, { timeout: 8000 }).then(() => true, () => false);
  check(back && !tapW?.on, 'a tap on T: back to the boat, no wheel');
  // the top bar's activity control (every activity), the camera ▾'s kind: Sail's mark, its name on the pill, a ▾; a click opens its menu under
  // it (the camera menu's rows: every activity this desktop offers, the current lit), a row picks, a click outside closes it; as her it reads
  // Tessie; Enter on it opens the menu with the focus on the lit row, the arrows move, Enter picks, Esc closes it
  const btn = () => page.evaluate(() => { const b = document.querySelector('.lk-view:not(.off) .xt[data-x=act]'); if (!b || !b.getClientRects().length) return null; const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, open: b.getAttribute('aria-expanded') }; });
  const menu = () => page.evaluate(() => { const m = [...document.querySelectorAll('.lk-timepick[aria-label=Activity]')].find((x) => !x.hidden && x.checkVisibility()); if (!m) return null;
    return { rows: [...m.querySelectorAll('button')].map((b) => b.dataset.id), lit: [...m.querySelectorAll('button.on')].map((b) => b.dataset.id), focus: document.activeElement?.closest?.('.lk-timepick') === m ? document.activeElement.dataset.id : null }; });
  await page.waitForTimeout(800);   // the bar re-laid for Sail (its mode and view buttons back)
  const b0 = await btn();
  check(b0?.t === 'Sail▾', `the bar's activity control reads Sail ▾ (${JSON.stringify(b0)})`);
  await page.mouse.click(b0.x, b0.y); await page.waitForTimeout(400);
  const m0 = await menu();
  check(m0?.rows.join() === 'sail,tessie,glider' && m0.lit.join() === 'sail' && (await btn()).open === 'true' && !(await wheel(page))?.on, `a click opens its menu: every activity, Sail lit, no wheel (${JSON.stringify(m0)})`);
  await page.mouse.click(40, 680); await page.waitForTimeout(400);
  check(!(await menu()) && (await as(page)) === 'boat', 'a click outside: closed, nothing picked');
  const b0b = await btn(); await page.mouse.click(b0b.x, b0b.y); await page.waitForTimeout(400);
  await page.click('.lk-timepick[aria-label=Activity] button[data-id=tessie]');
  const byClick = await page.waitForFunction(() => window.__velia.played.as === 'tessie', null, { timeout: 15000 }).then(() => true, () => false);
  await page.waitForFunction(() => { const b = document.querySelector('.lk-view:not(.off) .xt[data-x=act]'); return b && b.getClientRects().length && b.textContent.trim() === 'Tessie▾'; }, null, { timeout: 5000 }).catch(() => {});
  const b1 = await btn();
  check(byClick && b1?.t === 'Tessie▾' && !(await menu()), `the Tessie row: you are her; the control reads Tessie, the menu closed (${b1?.t}, ${byClick})`);
  await page.focus('.lk-view:not(.off) .xt[data-x=act]'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const k0 = await menu();
  await page.keyboard.press('ArrowUp'); const k1 = await menu();
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const kFocus = await page.evaluate(() => document.activeElement?.dataset?.x ?? null);
  check(k0?.focus === 'tessie' && k1?.focus === 'sail' && !(await menu()) && kFocus === 'act' && (await as(page)) === 'tessie', `Enter opens it on the lit row, the arrows move, Esc closes it back to the control (${JSON.stringify({ k0, k1, kFocus })})`);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  const byKey = await page.waitForFunction(() => window.__velia.played.as === 'boat', null, { timeout: 15000 }).then(() => true, () => false);
  check(byKey && !(await menu()), 'Enter on the Sail row: back to the boat');
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
  // a phone: no wheel (Sail alone)
  const ph = await open('seed=1&birth=fannette', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IPHONE });
  await ph.page.keyboard.down('KeyT'); await ph.page.waitForTimeout(500);
  check(!(await wheel(ph.page))?.on, 'a phone: no wheel');
  check(!(await ph.page.evaluate(() => [...document.querySelectorAll('.lk-view .xt[data-x=act]')].some((b) => b.getClientRects().length))), 'a phone: no activity control (Sail alone)');
  await ph.page.keyboard.up('KeyT');
  await ph.ctx.close();
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
