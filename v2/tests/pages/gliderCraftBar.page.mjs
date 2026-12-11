// The top bar's craft button while you fly (v2/ui/topBar.js craft, v2/living/gliderPlayer.js switchCraft), on the real page:
//   desktop   flying the hang glider: the button in the Cruise toggle's place (after the activity button, before the camera ▾), the
//             hang glider's word, Cruise's size and type; the camera ▾ wears the camera icon, not the craft's mark; a press flies the
//             paraglider from the same place (saved as the card's pick, the button repainted), the next the sailplane (at its tow release
//             at least; from its seat the pilot's own head not drawn, from the chase drawn), the next the hang glider again; back on the
//             boat the button goes and Cruise returns
//   iPad      a tap on it flies the next craft; the button as tall as the bar's other buttons
// Run by `npm run test:pages:v2 -- gliderCraftBar` (LAKESHORE_BASE set), or node v2/tests/pages/gliderCraftBar.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function fly(ipad = false) {
  const ctx = await browser.newContext({ viewport: ipad ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(ipad ? { isMobile: true, hasTouch: true, userAgent: IPAD } : {}) });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  const tap = (sel) => (ipad ? page.tap(sel) : page.click(sel));
  await tap('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
  await tap('#lk-load .lk-links .lk-go'); await flying(page, 'hang'); await page.waitForTimeout(1500);
  return { ctx, page, errors, tap };
}
const flying = (page, craft) => page.waitForFunction((c) => { const g = window.__velia.played.get?.('glider')?.stats?.(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft' && g.craftId === c; }, craft, { timeout: 45000, polling: 16 });
// the bar on screen: its visible buttons in order, the craft button's word and look, the activity button's look, the camera ▾'s first icon
const bar = (page) => page.evaluate(() => {
  const v = [...document.querySelectorAll('.lk-view')].find((x) => !x.classList.contains('off') && x.checkVisibility());
  const vis = (n) => n && n.getClientRects().length && n.checkVisibility();
  const look = (n) => { if (!vis(n)) return null; const c = getComputedStyle(n), b = n.getBoundingClientRect(); return { h: Math.round(b.height), font: `${c.fontSize}|${c.fontWeight}|${c.fontFamily}`, color: c.color, bg: c.backgroundColor }; };
  const craft = v.querySelector('.xt[data-x=craft]');
  // the camera ▾'s one icon on screen, and its paths the camera's (the top bar's CAM: the body and the lens)
  const camShown = (w) => { const s = [...(w.querySelector('.xt[data-x=views]')?.querySelectorAll('svg') ?? [])].filter((x) => x.checkVisibility());
    return s.length === 1 && s[0].innerHTML === '<path d="M3.5 8.5h3l1.6-2.3h7.8l1.6 2.3h3v10h-17z"></path><circle cx="12" cy="13.3" r="3.4"></circle>'; };
  return { order: [...v.querySelectorAll('.lay.full > button, .lay.full > .pill')].filter(vis).map((n) => n.dataset.x ?? (n.classList.contains('mn') ? 'menu' : '?')),
    word: vis(craft) ? craft.querySelector('.w').textContent : null, to: craft?.dataset.to ?? null, craft: look(craft), act: look(v.querySelector('.xt[data-x=act]')),
    camIcon: camShown(v), cruise: !!vis(v.querySelector('.xt[data-x=mode]')) };
});
const G = (page) => page.evaluate(() => { const s = window.__velia.played.get('glider').stats(); return { id: s.craftId, ...s.craft, saved: JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').glider ?? null }; });
try {
  {
    const { ctx, page, errors, tap } = await fly();
    let b = await bar(page);
    check(b.order.join() === 'menu,fullscreen,photo,act,craft,views,cond', `the craft button in Cruise's place (${b.order.join()})`);
    check(b.word === 'Hang glider' && b.to === 'para' && !b.cruise, `it names the hang glider and flies the paraglider next, no Cruise (${JSON.stringify({ word: b.word, to: b.to, cruise: b.cruise })})`);
    check(b.craft && b.act && b.craft.h === b.act.h && b.craft.font === b.act.font && b.craft.color === b.act.color, `the bar's own size and type (${JSON.stringify(b.craft)} vs ${JSON.stringify(b.act)})`);
    check(b.camIcon, 'the camera ▾ wears the camera icon, not the craft\'s mark');
    const before = await G(page);
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await flying(page, 'para'); await page.waitForTimeout(700);
    const para = await G(page); b = await bar(page);
    check(Math.hypot(para.x - before.x, para.z - before.z) < 40 && Math.abs(para.y - before.y) < 25, `the paraglider from the same place (${JSON.stringify(before)} → ${JSON.stringify(para)})`);
    check(para.saved === 'para' && b.word === 'Paraglider' && b.to === 'sailplane', `saved as the pick, the button repainted (${para.saved}, ${b.word} → ${b.to})`);
    check(b.camIcon, 'the camera ▾ still the camera after the switch');
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await flying(page, 'sailplane'); await page.waitForTimeout(700);
    const sail = await G(page);
    check(sail.y >= 699 && Math.hypot(sail.x - para.x, sail.z - para.z) < 60, `the sailplane over the same place, at its tow release at least (${JSON.stringify(sail)})`);
    // from the sailplane's seat the pilot's own head is not drawn; from the chase it is
    const head = async (v) => { await page.evaluate((x) => window.__velia.played.get('glider').setView(x), v); await page.waitForTimeout(1500);
      return page.evaluate(() => { const p = window.__velia.stats().glider?.render?.pilot; return { drawn: !!p?.drawn, eyeInHead: !!p?.eyeInHead }; }); };
    const eyeHead = await head('eye'), chaseHead = await head('chase');
    check(eyeHead.drawn && eyeHead.eyeInHead && chaseHead.drawn && !chaseHead.eyeInHead, `the pilot's view: the figure drawn without its head; the chase: with it (${JSON.stringify({ eyeHead, chaseHead })})`);
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await flying(page, 'hang'); await page.waitForTimeout(500);
    check((await bar(page)).word === 'Hang glider', 'round to the hang glider');
    await page.keyboard.press('t'); await page.waitForFunction(() => window.__velia.played.as === 'boat', null, { timeout: 20000 }); await page.waitForTimeout(800);
    b = await bar(page);
    check(b.word === null && b.cruise && b.order.join() === 'menu,fullscreen,photo,act,mode,views,cond', `back on the boat: no craft button, Cruise again (${b.order.join()})`);
    check(errors.length === 0, `desktop: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors, tap } = await fly(true);
    const b = await bar(page);
    check(b.word === 'Hang glider' && b.craft?.h === b.act?.h, `iPad: the button as tall as the bar's others (${b.craft?.h} vs ${b.act?.h} px)`);
    await tap('.lk-view:not(.off) .xt[data-x=craft]'); await flying(page, 'para'); await page.waitForTimeout(500);
    check((await bar(page)).word === 'Paraglider', 'iPad: a tap flies the paraglider');
    check(errors.length === 0, `iPad: no page errors (${errors[0] ?? 'none'})`);
    await ctx.close();
  }
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderCraftBar: ${fails} failed` : 'gliderCraftBar: all passed');
process.exit(fails ? 1 : 0);
