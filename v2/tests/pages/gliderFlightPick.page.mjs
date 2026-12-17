// The glider's flight pick, Arcade · Sim (v2/ui/chart/panelPlan.js the menu card's courses' switch, v2/ui/topBar.js the craft menu, Setup's proMode
// the one setting, read at each launch and retry: v2/living/gliderPlayer.js), on the real page:
//   desktop   the card's Glider courses: the Arcade | Sim switch at their head, Arcade lit on a fresh page; Sim picked: saved as proMode and the boat's
//             PRO on with it; Launch flies the real polar. The top bar's craft menu: the crafts, then Arcade · Sim, the craft flown and the
//             flight picked lit; Arcade picked in the air: saved, the boat's PRO off, said once on the skipper's line, flown on as it was
//             until Try again, which flies the arcade. The keyboard reaches the menu's flights (Enter, the arrows, Enter). A reload keeps
//             the pick; the boat's PRO recess flips it back, and the card's switch follows
//   iPad      a tap on the card's Sim, Launch flies the real polar; a tap on the craft menu's Arcade saves it
// Run by `npm run test:pages:v2 -- gliderFlightPick` (LAKESHORE_BASE set), or node v2/tests/pages/gliderFlightPick.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const home = async (page) => {
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home' && !!window.__velia.m4?.ui, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
};
async function open(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' }); await home(page);
  const tap = (sel) => (ipad ? page.tap(sel) : page.click(sel));
  await tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
  return { ctx, page, errors, tap };
}
// the card's flights (shown, lit), the saved pick, the boat's PRO, the flight flown
const state = (page) => page.evaluate(() => {
  const fm = [...document.querySelectorAll('#lk-load .lk-ledger .cl .lk-fm')].filter((b) => b.getClientRects().length);
  const g = window.__velia.played.get?.('glider')?.stats?.();
  return { card: fm.map((b) => `${b.dataset.fm}:${b.textContent}:${b.getAttribute('aria-checked')}`).join(), saved: JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').proMode ?? null,
    boatPro: !!window.__velia.m4.ui.pro, flown: g?.active ? g.mode : null, state: g?.state ?? null };
});
const flying = (page) => page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 45000, polling: 16 });
const menu = (page) => page.evaluate(() => { const m = [...document.querySelectorAll('.lk-timepick[aria-label=Craft]')].find((x) => !x.hidden && x.checkVisibility()); if (!m) return null;
  return { rows: [...m.querySelectorAll('button')].map((b) => b.dataset.id), lit: [...m.querySelectorAll('button.on')].map((b) => b.dataset.id), sep: [...m.querySelectorAll('button.sep')].map((b) => b.dataset.id),
    words: [...m.querySelectorAll('button')].map((b) => b.textContent.trim()), focus: document.activeElement?.closest?.('.lk-timepick') === m ? document.activeElement.dataset.id : null }; });
const said = (page, text) => page.evaluate((t) => [...document.querySelectorAll('body *')].some((n) => n.children.length === 0 && n.textContent.trim() === t && n.checkVisibility()), text);
try {
  {
    const { ctx, page, errors, tap } = await open();
    let s = await state(page);
    check(s.card === 'arcade:Arcade:true,pro:Sim:false' && s.saved === null && !s.boatPro, `the card's flight switch: Arcade | Sim at the courses' head, Arcade lit on a fresh page (${JSON.stringify(s)})`);
    await page.focus('#lk-load .lk-fm[data-fm=arcade]'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
    s = await state(page);
    check(s.card === 'arcade:Arcade:false,pro:Sim:true' && s.saved === true && s.boatPro, `the keys: → picks Sim, saved as proMode, the boat's PRO on with it (${JSON.stringify(s)})`);
    await tap('#lk-load .lk-fm[data-fm=arcade]'); await page.waitForTimeout(300);
    await tap('#lk-load .lk-fm[data-fm=pro]'); await page.waitForTimeout(300);
    check((await state(page)).saved === true, 'a click on Sim: saved');
    await tap('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(1200);
    s = await state(page);
    check(s.flown === 'pro', `Launch flies the real polar (${s.flown})`);
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await page.waitForTimeout(300);
    const m = await menu(page);
    check(m?.rows.join() === 'hang,sailplane,para,arcade,pro,smoke' && m.lit.join() === 'hang,pro' && m.sep.join() === 'arcade,smoke' && m.words.slice(3, 5).join() === 'Arcade,Sim',
      `the craft menu: the crafts, a hairline, Arcade · Sim, a hairline, the wingtip smoke; the hang glider and Sim lit (${JSON.stringify(m)})`);
    await tap('.lk-timepick[aria-label=Craft] button[data-id=arcade]'); await page.waitForTimeout(800);
    s = await state(page);
    check(s.saved === false && !s.boatPro && s.flown === 'pro' && !(await menu(page)), `Arcade picked aloft: saved, the boat's PRO off, the wing flown on in Sim (${JSON.stringify(s)})`);
    check(await said(page, 'Arcade from the next launch or retry.'), 'said on the skipper\'s line: from the next launch or retry');
    await page.evaluate(() => window.__velia.played.get('glider').retry()); await page.waitForTimeout(1200); await flying(page);
    check((await state(page)).flown === 'arcade', 'Try again flies the arcade');
    // the keyboard: Enter on the craft control opens its menu on the lit craft; the arrows walk past the crafts to Sim; Enter picks it
    await page.focus('.lk-view:not(.off) .xt[data-x=craft]'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    const k = await menu(page); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    s = await state(page);
    check(k?.focus === 'pro' && s.saved === true && s.boatPro && s.flown === 'arcade', `the keys reach Sim in the craft menu (${k?.focus}; ${JSON.stringify(s)})`);
    // a reload keeps the pick; the boat's PRO recess flips the same setting and the card's switch follows
    await page.reload({ waitUntil: 'load' }); await home(page);
    await tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
    s = await state(page);
    check(s.card === 'arcade:Arcade:false,pro:Sim:true' && s.saved === true && s.boatPro, `after a reload: Sim still lit, the boat's PRO on (${JSON.stringify(s)})`);
    // the card's switch follows on its paint tick (1 s): wait for its Arcade to light, not a fixed time
    await page.evaluate(() => window.__velia.m4.ui.services.get('dock').run('pro'));
    const lit = await page.waitForFunction(() => document.querySelector('#lk-load .lk-fm[data-fm=arcade]')?.getAttribute('aria-checked') === 'true', null, { timeout: 5000 })
      .then(() => true, () => false);   // a miss is the check's to report
    s = await state(page);
    check(lit && s.saved === false && !s.boatPro && s.card === 'arcade:Arcade:true,pro:Sim:false', `the boat's PRO off: saved, Arcade lit on the card within 5 s (${lit}; ${JSON.stringify(s)})`);
    await tap('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(800);
    check((await state(page)).flown === 'arcade', 'the next Launch flies the arcade');
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors, tap } = await open(true);
    await tap('#lk-load .lk-fm[data-fm=pro]'); await page.waitForTimeout(300);
    let s = await state(page);
    check(s.saved === true && s.boatPro && s.card === 'arcade:Arcade:false,pro:Sim:true', `iPad: a tap on Sim saves it (${JSON.stringify(s)})`);
    const h = await page.evaluate(() => Math.round(document.querySelector('#lk-load .lk-fm[data-fm=pro]').getBoundingClientRect().height));
    check(h >= 44, `iPad: Sim as tall as a finger's target (${h} px)`);
    await tap('#lk-load .lk-links .lk-go'); await flying(page); await page.waitForTimeout(1200);
    check((await state(page)).flown === 'pro', 'iPad: Launch flies the real polar');
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await page.waitForTimeout(300);
    await tap('.lk-timepick[aria-label=Craft] button[data-id=arcade]'); await page.waitForTimeout(500);
    s = await state(page);
    check(s.saved === false && s.flown === 'pro', `iPad: a tap on the menu's Arcade saves it, flown from the next launch (${JSON.stringify(s)})`);
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderFlightPick: ${fails} failed` : 'gliderFlightPick: all passed');
process.exit(fails ? 1 : 0);
