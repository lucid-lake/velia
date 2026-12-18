// The glider reached from every surface and flown by every hand, on the real page (live, not a capture):
//   desktop   the menu card's activity row shows Glider; its tab reads Launch with its caption; Launch puts you aloft within 3 s (a budget, gated with --strict; 15 s always); the top
//             bar drops Cruise and its camera ▾ lists Chase · Pilot · Wingtip · Side · Ground (a pick steps the view); the H panel shows the glider's rows; Menu ›
//             Keys opens on the Glider tab
//   gamepad   (a stubbed standard pad) the left stick banks the wing, Y steps the view, d-pad up (T's tap) takes you back to the boat
//   iPad      (its UA, a finger) a finger on the right half flies the bar: the wing banks and a ring shows under it while it is down; a
//             finger on the left half never flies
// Run by `npm run test:pages:v2 -- gliderReach` (LAKESHORE_BASE set), or node v2/tests/pages/gliderReach.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { CRAFTS } from '../../ui/crafts.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
// a wall-clock time (the module fetches, the pipelines, the trees' read-back): gated only on a quiet machine (--strict, as the page
// harness's budget()), else reported; ceiling: a coarse bound gated always, many times the budget, so a loaded machine still meets it
const STRICT = process.env.LAKESHORE_STRICT === '1';
const budget = (v, limit, what) => { if (STRICT) check(v < limit, `${what}: ${v} ms (budget ${limit} ms)`); else console.log(`${v < limit ? 'time' : 'over budget, not gated (--strict on a quiet machine)'}: ${what}: ${v} ms (budget ${limit} ms)`); };
const maybe = async (page, fn, ms, what, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 16 }); return true; } catch { console.log(`WARN  ${what}: not within ${ms} ms`); return false; } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, glider: 'hang', gliderCourse: '' })); } catch {} };
// a standard-mapping gamepad the test moves: window.__pad.axes, window.__pad.down (a Set of button indices)
const PAD = () => {
  const pad = { axes: [0, 0, 0, 0], down: new Set() };
  window.__pad = pad;
  navigator.getGamepads = () => [{ id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [...pad.axes],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.down.has(i), value: pad.down.has(i) ? 1 : 0 })) }];
};
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
async function open({ ipad = false, pad = false } = {}) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(SEEN); if (pad) await page.addInitScript(PAD);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const G = (page) => page.evaluate(() => window.__velia.played.get('glider')?.stats?.() ?? null);
const ALOFT = () => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && !!g?.active && g.state === 'aloft'; };
// the menu card's Glider tab, then Launch: press to the first aloft frame (ms)
async function launchFromCard(page) {
  await page.click('#lk-load .lk-ledger [data-vb=glider]');
  await page.waitForTimeout(400);
  const t0 = Date.now();
  await page.click('#lk-load .lk-links .lk-go');
  await maybe(page, ALOFT, 15000, 'aloft after Launch');
  return Date.now() - t0;
}
try {
  {
    const { ctx, page, errors } = await open();
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#lk-load .lk-ledger [data-vb]')].filter((b) => b.getClientRects().length).map((b) => b.dataset.vb));
    check(tabs.join() === 'halcyon,tessie,glider', `the menu card's activity row: Sail, Tessie, Glider (${tabs.join(', ')})`);
    await page.click('#lk-load .lk-ledger [data-vb=glider]');
    await page.waitForTimeout(400);
    const card = await page.evaluate(() => ({ go: document.querySelector('#lk-load .lk-links .lk-go')?.textContent.trim(), cap: [...document.querySelectorAll('.lk-sheet .lk-row.plan .tcap')].find((e) => e.getClientRects().length)?.textContent ?? null }));
    check(card.go === 'Launch' && (card.cap ?? '').replace(/\s+/g, '') === CRAFTS.map(([, w]) => w.replace(/\s+/g, '')).join(''), `picked: the go button reads Launch, its crafts in the option row in the menu's order (${JSON.stringify(card)})`);
    await page.click('#lk-load .lk-ledger [data-vb=halcyon]'); await page.waitForTimeout(300);
    check((await page.evaluate(() => document.querySelector('#lk-load .lk-links .lk-go')?.textContent.trim())) === 'Set sail', 'Sail again: Set sail');
    const ms = await launchFromCard(page);
    budget(ms, 3000, 'Launch to the first aloft frame');
    check(ms < 15000, `Launch to the first aloft frame in ${ms} ms (the ceiling 15 s)`);
    await page.waitForTimeout(1200);
    const bar = await page.evaluate(() => ({ cruise: !!document.querySelector('.lk-view .xt[data-x=mode]')?.getClientRects().length, act: document.querySelector('.lk-view .xt[data-x=act] .w')?.textContent }));
    check(!bar.cruise && bar.act === 'Glider', `the top bar: no Cruise toggle, the activity button says Glider (${JSON.stringify(bar)})`);
    await page.click('.lk-view .xt[data-x=views]'); await page.waitForTimeout(300);
    const rows = await page.evaluate(() => [...document.querySelectorAll('.lk-timepick[aria-label=View] button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    check(rows.join() === 'Chase,Pilot,Wingtip,Side', `the camera ▾ lists the hang glider's views (${rows.join(', ')})`);
    await page.click('.lk-timepick[aria-label=View] button[data-id=eye]');
    await maybe(page, () => window.__velia.played.get('glider').stats().view === 'eye' && document.querySelector('.lk-view .xt[data-x=views] .w')?.textContent === 'Pilot', 3000, 'the pilot\'s eye, the button repainted');
    const pv = { view: (await G(page)).view, word: await page.evaluate(() => document.querySelector('.lk-view .xt[data-x=views] .w')?.textContent) };
    check(pv.view === 'eye' && pv.word === 'Pilot', `a pick of Pilot: the pilot's eye, the button says Pilot (${JSON.stringify(pv)})`);
    const help = await page.evaluate(() => [...document.querySelectorAll('.lk-help dt:not(.tip)')].map((d) => d.textContent.trim().toLowerCase()));
    check(help.join('|') === 'bank|dive, climb|drogue|view|try again|back to the boat', `the H panel: the glider's rows (${help.join(', ')})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(700);
    await page.click('#lk-load .lk-links [data-go=keys]'); await page.waitForTimeout(700);
    const sel = await page.evaluate(() => document.querySelector('#lk-load .tabs .tab[aria-selected=true]')?.dataset.tab);
    check(sel === 'glider', `Menu › Keys while flying opens on the Glider tab (${sel})`);
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ pad: true });
    await launchFromCard(page);
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.__pad.axes[0] = 1; });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__pad.axes[0] = 0; });
    const s = await G(page);
    check(s.craft.bank > 10, `the pad's left stick banks the wing (${s.craft.bank}°)`);
    await page.evaluate(() => window.__pad.down.add(3)); await page.waitForTimeout(150); await page.evaluate(() => window.__pad.down.delete(3));
    await maybe(page, () => window.__velia.played.get('glider').stats().view === 'eye', 3000, 'Y: the pilot\'s eye');
    check((await G(page)).view === 'eye', 'Y steps the view');
    await page.evaluate(() => window.__pad.down.add(12)); await page.waitForTimeout(60); await page.evaluate(() => window.__pad.down.delete(12));
    await maybe(page, () => window.__velia.played.as === 'boat', 5000, 'd-pad up: the boat');
    check((await page.evaluate(() => window.__velia.played.as)) === 'boat', 'd-pad up tapped (T\'s tap): back to the boat');
    check(errors.length === 0, `gamepad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ ipad: true });
    const ms = await launchFromCard(page);
    check(await page.evaluate(ALOFT), `iPad: the Glider tab and Launch: aloft in ${ms} ms`);
    await page.waitForTimeout(1200);
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    // the left half: the look, never the wing
    await touch('touchStart', 300, 500);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', 300 + i * 15, 500); await page.waitForTimeout(30); }
    const left = await page.evaluate(() => window.__velia.played.get('glider').hands);
    await touch('touchEnd', 0, 0);
    check(!left.finger && left.roll === 0, `a finger on the left half never flies (${JSON.stringify(left)})`);
    await page.waitForTimeout(300);
    const b0 = (await G(page)).craft.bank;
    await touch('touchStart', 850, 500);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', 850 + i * 14, 500); await page.waitForTimeout(30); }
    await page.waitForTimeout(1500);
    const mid = await page.evaluate(() => ({ hands: window.__velia.played.get('glider').hands, ring: !!document.querySelector('#lk-gfly[data-on]') }));
    const b1 = (await G(page)).craft.bank;
    check(mid.hands.finger && mid.hands.roll > 0.5 && mid.ring, `a finger on the right half flies: roll ${mid.hands.roll}, the ring under it ${mid.ring}`);
    check(b1 - b0 > 5, `the wing banks with it (${b0}° → ${b1}°)`);
    await touch('touchEnd', 0, 0); await page.waitForTimeout(400);
    const up = await page.evaluate(() => ({ hands: window.__velia.played.get('glider').hands, ring: !!document.querySelector('#lk-gfly[data-on]') }));
    check(!up.hands.finger && up.hands.roll === 0 && !up.ring, 'lifted: hands off the bar, no ring');
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
