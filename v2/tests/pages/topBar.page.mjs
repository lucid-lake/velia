// The top bar on a live v2 page (v2/ui/topBar.js): the new bar by default (owner, 2026-11-15):
//   Sail     Menu · Full · Photo │ Sail ▾ │ Just sail ▾ │ Chase ▾ (Chase · Helm · Action, Cruise's drop-down) │ Conditions: no Chart (Menu and Esc open it), no Setup, no Music, no
//            Wind / Weather / clock buttons; Full right after Menu; the sub-mode reads Just sail, its menu Just sail · Cruise (modeSwitch.page.mjs switches); the pill shows the time, the wind and the weather now; each control in the sheet
//            changes the world as the old buttons did (a time cut, the wind's level, the weather, the music's pause and next);
//            Escape closes the sheet; the music's ] key still skips
//   Cruise   Menu · Full · Photo │ Sail ▾ │ Cruise ▾ (its menu, Cruise lit) │ Auto ▾ │ Conditions: no Take the helm, no Locker; the camera menu lists Auto · Cinematic ·
//            Chase · Helm · Action only (no Glasses, no Photo) and picks; C loops the five; Photo (Full's style) takes a clean frame;
//            no VHF switch in the sheet (the radio speaks by itself)
//   phones   upright (390 × 844) and sideways (844 × 390): a phone plays Sail alone, so only Menu, the view and Conditions (no mode
//            button: src/core/features.js 'extraModes'; no Photo: neither the button nor the function, 'photo'); no dev label and no
//            key hints; nothing with words or an icon drawn over or under the bar's box, with a 47 px notch too
//   a tablet's phone-sized frame (?profile=form:tablet at the same sizes) plays every mode: Cruise's bar there is Menu · Photo · the
//            activity · Cruise ▾ · the view · Conditions, its camera menu the five cameras, nothing over or under the bar
//   the sheet (owner 2026-11-15): sky → water → ear in the pill (the time, the weather icon, the wind, the note only
//            while music plays; no caret, aria-expanded kept) and in the sheet (Time · Weather · Wind · Sound); one segmented bar for
//            the hours (Dawn · Midday · Golden · Night) and for the weather; every header shows its value; no mute button; no scroll at
//            1280 × 720, 1280 × 800 and 844 × 390, Sail and Cruise; on a tablet at 844 × 390 and 844 × 340 too, every label whole
//   the ✳    the fireworks' marker on the sun strip: Tab reaches it, its tip says "Jump to the fireworks", Enter or a tap jumps: the
//            clock jumps under a short fade to 10 game s before the show, the sheet closes, no beacon (owner, 2026-11-18); the view, the
//            helm and Cruise's navigator stay as they were; a touch hit area of 44 px or more
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/topBar.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// Photo, in Sail and in Cruise on a desktop: Full's style (the same class, an icon and its word), right after Full; a click and the P key each
// take a clean frame (the UI hidden, a PNG saved)
async function photoChecks(page, name) {
  const ph = await page.evaluate(() => { const v = [...document.querySelectorAll('.lk-view')].find((x) => !x.classList.contains('off') && x.checkVisibility()); const f = v?.querySelector('.xt[data-x=fullscreen]'), p = v?.querySelector('.xt[data-x=photo]'); if (!f || !p) return null;
    const cs = (n) => { const c = getComputedStyle(n); return `${c.height}|${c.fontSize}|${c.fontWeight}|${c.color}|${c.borderRadius}`; };
    return { next: f.nextElementSibling === p, cls: p.className === f.className, icon: !!p.querySelector('svg'), word: p.querySelector('.w')?.textContent.trim(), same: cs(p) === cs(f), fr: f.getBoundingClientRect().right, pl: p.getBoundingClientRect().left }; });
  check(ph?.next && ph.cls && ph.icon && ph.word === 'Photo' && ph.same && ph.pl >= ph.fr - 1, `${name}: Photo right after Full, in Full's style (an icon and its word) (${JSON.stringify(ph)})`);
  for (const how of ['click', 'P']) {
    const arm = () => page.evaluate(() => { const H = document.documentElement; window.__ph = { hid: false, saved: null, a: HTMLAnchorElement.prototype.click };
      window.__ph.mo = new MutationObserver(() => { if (H.classList.contains('lk-photo')) window.__ph.hid = true; }); window.__ph.mo.observe(H, { attributes: true, attributeFilter: ['class'] });
      HTMLAnchorElement.prototype.click = function () { window.__ph.saved = this.download || 'x'; }; });
    await arm();
    if (how === 'click') await page.evaluate(() => [...document.querySelectorAll('.lk-view')].find((x) => !x.classList.contains('off') && x.checkVisibility()).querySelector('.xt[data-x=photo]').click());
    else await page.keyboard.press('KeyP');
    await page.waitForTimeout(1500);
    const shot = await page.evaluate(() => { HTMLAnchorElement.prototype.click = window.__ph.a; window.__ph.mo.disconnect(); return { hid: window.__ph.hid, saved: window.__ph.saved }; });
    check(shot.hid && /\.png$/.test(shot.saved ?? ''), `${name}: ${how === 'P' ? 'the P key' : 'Photo'} takes a clean frame (the UI hidden, a PNG) (${JSON.stringify(shot)})`);
    await page.waitForTimeout(700);
  }
}
async function open(query, mode, { w = 1280, h = 800, phone = false, sat = 0 } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  if (sat) await page.addInitScript((s) => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = `:root{--lk-sat:${s}px!important}`; document.head.appendChild(st); }), sat);   // a notch (env() is 0 headless)
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?mode=${mode}&once=0&seed=1&kayaks=0&attract=0&noload=1&${query}`, { waitUntil: 'load' });
  await page.waitForFunction((m) => window.__velia?.ready && window.__velia.m4?.ui?.viewSwitch && window.__velia.boat?.sim?.t > 1 && (m !== 'cruise' || window.__velia.cruise?.c?.on), mode, { timeout: 240000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}
const wake = async (page) => { await page.mouse.move(600, 400); await page.mouse.move(620, 410); await page.waitForTimeout(300); };
const frames = (page, n = 3) => page.evaluate((k) => new Promise((ok) => { let i = 0; const f = () => (++i >= k ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// the bar on screen: its visible buttons left to right, by data-x (the view pill is 'view', Menu 'menu'), and its words
const bar = (page) => page.evaluate(() => {
  const vis = (n) => !!n && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0;
  const el = [...document.querySelectorAll('.lk-view')].find((v) => !v.classList.contains('off') && vis(v.querySelector('.isl')));
  if (!el) return null;
  const items = [...el.querySelector('.lay.full').children].filter(vis).filter((n) => n.matches('button,.pill,.mus'))
    .map((n) => n.classList.contains('mn') ? 'menu' : n.classList.contains('pill') ? 'view' : n.classList.contains('mus') ? 'sound' : n.classList.contains('clk') ? 'clock' : n.dataset.x);
  return { items, words: [...el.querySelectorAll('.lay.full .w')].filter(vis).map((w) => w.textContent), nb: el.classList.contains('nb'),
    pill: el.querySelector('.xt[data-x=cond]')?.getAttribute('aria-label') ?? null };
});
// what is drawn over or under the bar's box: visible elements with their own words or an icon, outside the bar and its menus (by
// boxes, so a pointer-events:none label counts; the dev label "… A/D helm · W/S sheets" sat under the bar on phones until 2026-11-15)
const overBar = (page) => page.evaluate(() => {
  const vis = (n) => !!n && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0;
  const bar = [...document.querySelectorAll('.lk-view')].find((v) => !v.classList.contains('off') && vis(v.querySelector('.isl')));
  if (!bar) return ['no bar'];
  const r = bar.querySelector('.isl').getBoundingClientRect(), hits = new Set();
  for (const el of document.body.querySelectorAll('*')) {
    if (bar.contains(el) || el.contains(bar) || el.closest('.lk-cond,.lk-timepick,.lk-sndpick,.lk-ntag')) continue;
    const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || (el.tagName === 'svg' && !el.parentElement?.closest('svg'));
    if (!own || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const b = el.getBoundingClientRect();
    if (b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) hits.add(el.id || el.closest('[id]')?.id || el.className?.baseVal || el.className || el.tagName);
  }
  return [...hits];
});
// the pill's parts left to right (sky → water → ear) and the sheet's sections, values and fit
const pillParts = (page) => page.evaluate(() => {
  const p = document.querySelector('.lk-view:not(.off) .xt[data-x=cond]');
  return { parts: [...p.children].filter((n) => n.checkVisibility()).map((n) => n.classList.contains('ct') ? 'time' : n.classList.contains('wx') ? 'weather' : n.classList.contains('w') ? 'wind' : n.classList.contains('ns') ? 'note' : n.tagName.toLowerCase()),
    caret: !!p.querySelector('.cv,.chev,[class*=chev]'), expanded: p.getAttribute('aria-expanded'), text: p.textContent.replace(/\s+/g, ' ').trim() };
});
const sheetRead = (page) => page.evaluate(() => {
  const s = document.querySelector('.lk-cond:not([hidden])'); if (!s) return null;
  const r = s.getBoundingClientRect();
  return { sections: [...s.querySelectorAll('section')].map((x) => x.dataset.s), heads: [...s.querySelectorAll('h3 b')].map((b) => b.textContent.trim()),
    hours: [...s.querySelectorAll('[data-s=time] [aria-label="Time of day"] .mk')].map((b) => b.textContent.trim()), moon: [...s.querySelectorAll('[data-s=time] [aria-label=Moon] button')].map((b) => b.getAttribute('aria-label')), wx: [...s.querySelectorAll('[data-s=weather] .wx')].map((b) => b.textContent.trim()),
    // the chart's look: navy paper, no text cut, no two choices on top of each other, every choice inside the sheet
    bg: getComputedStyle(s).backgroundColor, cut: [...s.querySelectorAll('button, h3 > *, .nm, .rg')].filter((e) => e.checkVisibility() && (() => { const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), b = e.getBoundingClientRect(); return t.width > b.width + 1 || (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1); })()).map((e) => e.textContent.trim()),
    hit: (() => { const bs = [...s.querySelectorAll('.mk, .lv, .wx, .fw, .moon .rb, .snd .rb')].filter((e) => e.checkVisibility()).map((e) => [e.textContent.trim() || e.getAttribute('aria-label'), e.getBoundingClientRect()]), out = [];
      for (let i = 0; i < bs.length; i++) { const a = bs[i][1]; if (a.left < r.left || a.right > r.right || a.bottom > r.bottom) out.push(`${bs[i][0]} outside`);
        for (let j = i + 1; j < bs.length; j++) { const b = bs[j][1]; if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${bs[i][0]}|${bs[j][0]}`); } } return out; })(),
    // every label whole on screen: inside its own strip (the hours' names spread under one horizon) and not under another layer
    // (the help's tabs and plate at the right edge), read at both ends of its middle line
    clip: [...s.querySelectorAll('.mk, .nm, .rg, h3 > *, .fw')].filter((e) => e.checkVisibility()).flatMap((e) => {
      const b = e.getBoundingClientRect(), sec = e.closest('section').getBoundingClientRect(), y = b.top + b.height / 2, name = e.textContent.trim();
      const out = b.left < sec.left - 1 || b.right > sec.right + 1 ? [`${name} past its strip (${Math.round(b.left)}–${Math.round(b.right)} of ${Math.round(sec.left)}–${Math.round(sec.right)})`] : [];
      if ([b.left + 1, b.right - 1].some((x) => { const t = document.elementFromPoint(x, y); return !t || !s.contains(t); })) out.push(`${name} covered`);
      return out; }),
    snd: [...s.querySelectorAll('[data-s=sound] .snd > *')].map((n) => n.classList.contains('mt') ? 'sound' : n.classList.contains('pp') ? 'play' : n.classList.contains('nx') ? 'next' : n.type === 'range' ? 'volume' : n.classList.contains('vhf') ? 'vhf' : n.tagName.toLowerCase()),
    mute: !!s.querySelector('.mu'), fw: s.querySelector('.fw')?.textContent.trim() ?? null, scroll: s.scrollHeight - s.clientHeight, bottom: r.bottom, vh: innerHeight, right: r.right, vw: innerWidth };
});
const click = async (page, sel) => { await wake(page); await page.locator(`.lk-view:not(.off) ${sel}`).filter({ visible: true }).first().click(); await frames(page, 4); };
const sheetClick = async (page, sel) => { await page.locator(`.lk-cond:not([hidden]) ${sel}`).first().click(); await frames(page, 4); };

// Compare actual pointer targets, since the bar's invisible hit extensions don't affect layout boxes.
const weatherHits = (page) => page.evaluate(() => {
  const buttons = document.querySelectorAll('.lk-cond:not([hidden]) button[data-w]');
  return buttons.length > 0 && [...buttons].every((button) => {
    const r = button.getBoundingClientRect();
    return [r.left + 3, r.left + r.width / 2, r.right - 3].every((x) =>
      document.elementFromPoint(x, r.top + r.height / 2)?.closest('button') === button);
  });
});

try {
  // ---------------- Sail, the default bar ----------------
  {
    const { page, errors } = await open('hour=14.3', 'sail');
    await wake(page);
    const b = await bar(page);
    check(b?.nb && JSON.stringify(b.items) === JSON.stringify(['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond']), `Sail: Menu · Full · Photo · the activity (Sail) · Cruise · the camera ▾ · Conditions (${b?.items.join(' · ')})`);
    await photoChecks(page, 'Sail');
    check(!b.items.includes('settings') && !b.items.includes('sound') && !b.items.includes('wind') && !b.items.includes('weather') && !b.items.includes('clock'), 'Sail: no Setup, Music, Wind, Weather or clock button on the bar');
    check(/^Conditions · 14:1\d · \d+ kn [NESW]{1,2} · Clear/.test(b.pill ?? ''), `the pill reads the world now, the page's Clear ("${b.pill}")`);
    {
      const playing = await page.evaluate(() => { const p = window.__velia.music?.player; return !!p && !p.paused && !p.off; });
      const pp = await pillParts(page);
      const want = ['time', 'weather', 'wind', ...(playing ? ['note'] : [])];
      check(JSON.stringify(pp.parts) === JSON.stringify(want) && !pp.caret && pp.expanded === 'false', `the pill: the time, the weather, the wind${playing ? ', the note' : ''}; no caret; aria-expanded false (${pp.parts.join(' · ')}, "${pp.text}")`);
      const m = await page.evaluate(() => { const p = window.__velia.music?.player; if (!p) return false; if (p.off) p.turnOn?.(); if (p.paused) p.toggle?.(); return true; });
      if (m) {
        await frames(page, 6); await page.waitForTimeout(400);
        const on = await pillParts(page);
        await page.evaluate(() => window.__velia.music.player.toggle()); await frames(page, 6); await page.waitForTimeout(400);
        const off = await pillParts(page);
        check(on.parts.at(-1) === 'note' && !off.parts.includes('note'), `the note only while music plays (playing: ${on.parts.join(' · ')}; paused: ${off.parts.join(' · ')})`);
      }
    }
    // the camera drop-down (Cruise's design): the button wears the camera on screen; its menu lists Chase · Helm · Action and picks;
    // C steps the three in turn and the button follows
    const camBtn = () => page.evaluate(() => { const b = [...document.querySelectorAll('.lk-view .xt[data-x=views]')].find((x) => x.checkVisibility()); if (!b) return null;
      return { word: b.querySelector('.w')?.textContent.trim(), icon: !!b.querySelector('.ci svg'), chevron: !!b.querySelector('.cv'), pop: b.getAttribute('aria-haspopup'), view: window.__velia.m4.views?.view ?? null }; });
    const menuRows = () => page.evaluate(() => [...document.querySelectorAll('.lk-timepick')].filter((m) => !m.hidden).flatMap((m) => [...m.querySelectorAll('button')].map((x) => ({ w: x.textContent.trim(), on: x.getAttribute('aria-checked') === 'true' }))));
    const c1 = await camBtn();
    check(c1?.word === 'Chase' && c1.icon && c1.chevron && c1.pop === 'menu' && c1.view === 'follow', `the camera button: Chase on screen, a camera icon and a chevron, a menu under it (${JSON.stringify(c1)})`);
    await click(page, '.xt[data-x=views]');
    const rows = await menuRows();
    const ticks = await page.locator('.lk-timepick:not([hidden]) button').evaluateAll((buttons) =>
      buttons.filter((b) => getComputedStyle(b, '::after').borderBottomStyle === 'solid').map((b) => b.dataset.id));
    check(ticks.join() === 'follow', `the current camera has the only check mark (${ticks})`);
    check(rows.map((r) => r.w).join('|') === 'Chase|Helm|Action' && rows.filter((r) => r.on).map((r) => r.w).join() === 'Chase', `the menu: Chase · Helm · Action, Chase lit (${JSON.stringify(rows)})`);
    await page.locator('.lk-timepick:not([hidden]) button[data-id=action]').click(); await page.waitForTimeout(1500);
    const c2 = await camBtn();
    check(c2?.word === 'Action' && c2.view === 'action' && (await menuRows()).length === 0, `a pick: Action on screen, the menu closed (${JSON.stringify(c2)})`);
    const loop = [];
    for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyC'); await page.waitForTimeout(500); const c = await camBtn(); loop.push(`${c?.word}/${c?.view}`); }
    check(loop.join(' ') === 'Chase/follow Helm/helm Action/action', `C loops the three: ${loop.join(' → ')}`);
    await page.keyboard.press('KeyC'); await page.waitForTimeout(700);
    check(await page.evaluate(() => { const m = [...document.querySelectorAll('.lk-view .xt[data-x=mode]')].find((x) => x.checkVisibility()); const a = [...document.querySelectorAll('.lk-view .xt[data-x=act]')].find((x) => x.checkVisibility()); return !!m && !!a && !m.closest('.cam') && !a.closest('.cam') && m.getAttribute('role') !== 'radio'; }), 'the sub-mode and the activity are buttons outside the camera switch');
    // the sub-mode reads the one on screen, Just sail, as the camera ▾ reads its view; no Chart button (Menu and Esc open the chart)
    check(b.words.includes('Just sail') && !b.words.includes('Chart') && !b.items.includes('chart'), `Sail: the sub-mode reads Just sail, no Chart button (${b.words.join(' · ')})`);
    await click(page, '.xt[data-x=mode]');
    const subRowsS = await menuRows();
    check(subRowsS.map((r) => r.w).join('|') === 'Just sail|Cruise' && subRowsS.filter((r) => r.on).map((r) => r.w).join() === 'Just sail', `Sail: its menu, Just sail · Cruise (no Regatta: it starts from the card), Just sail lit (${JSON.stringify(subRowsS)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check((await menuRows()).length === 0, 'Esc closes it');
    // the sheet: open, each control, close
    await click(page, '.xt[data-x=cond]');
    check(await page.evaluate(() => !!document.querySelector('.lk-cond:not([hidden])') && document.querySelector('.lk-view:not(.off) .xt[data-x=cond]').getAttribute('aria-expanded') === 'true'), 'the pill opens the Conditions sheet');
    {
      const r = await sheetRead(page);
      check(JSON.stringify(r.sections) === JSON.stringify(['time', 'weather', 'wind', 'sound']), `the sheet: Time · Weather · Wind · Sound (${r.sections.join(' · ')})`);
      check(r.hours.join('|') === 'Dawn|Midday|Golden|Night' && r.wx.join('|') === 'Clear|Fair|Storm|Wave' && (!r.moon.length || r.moon.join('|') === "Tonight's moon|Full moon"), `the marks, the moon pair, the symbols: ${r.hours.join(' · ')} | ${r.moon.join(' · ')} | ${r.wx.join(' · ')}`);
      check(r.bg === 'rgb(28, 35, 64)', `the sheet is navy, the top bar's colour (${r.bg})`);
      check(r.heads.length === 4 && r.heads.slice(0, 3).every(Boolean) && /^14:[12]\d$/.test(r.heads[0]) && r.heads[1] === 'Clear' && /kn from/.test(r.heads[2]), `every header shows its value (${r.heads.join(' | ')})`);
      check(JSON.stringify(r.snd) === JSON.stringify(['sound', 'play', 'next', 'volume']) && !r.mute, `the sound row: the sound switch (M went), play, next, the volume; no VHF switch (${r.snd.join(' · ')})`);
      check(r.fw === 'Fireworks 21:44', `the fireworks marker on the strip ("${r.fw}")`);
      const pp = await pillParts(page);
      check(pp.expanded === 'true', 'the open sheet: aria-expanded true');
    }
    const lv0 = await page.evaluate(() => window.__velia.m4.ui.viewSwitch.el && (window.__velia.wind?.level ?? null));
    await sheetClick(page, '[data-l="1"]');
    const lv = await page.evaluate(() => [...document.querySelectorAll('.lk-cond:not([hidden]) [data-l]')].find((x) => x.classList.contains('on'))?.dataset.l);
    check(lv === '1', `Wind: Light sets the level (lit row ${lv}, was ${lv0})`);
    check(await page.evaluate(() => [...document.querySelectorAll('.lk-cond:not([hidden]) [data-w]')].find((x) => x.classList.contains('on'))?.dataset.w) === 'clear', 'Weather: Clear is the lit row at start');
    await page.waitForTimeout(600);   // the round buttons fade their fill over .25 s
    {   // the chosen state is cream with a navy icon on the navy sheet, never amber (the home plate keeps its amber)
      const st = await page.evaluate(() => { const q = (s) => document.querySelector('.lk-cond:not([hidden]) ' + s), c = (e, k) => e && getComputedStyle(e)[k];
        const rb = q('button.rb[role=radio][aria-checked=true]'), mk = q('.mk[aria-checked=true]');
        return { bg: c(rb, 'backgroundColor'), fg: c(rb, 'color'), dot: mk && getComputedStyle(mk, '::before').backgroundColor, cnt: document.querySelectorAll('.lk-cond:not([hidden]) .md.on').length }; });
      check(st.bg === 'rgb(239, 230, 210)' && st.fg === 'rgb(28, 35, 64)', `the sheet's chosen round button is cream with a navy icon (${st.bg} / ${st.fg})`);
      const weather = await page.locator('.lk-cond:not([hidden]) .wx[aria-checked=true] .rb').evaluate((n) => {
        const { backgroundColor, color } = getComputedStyle(n);
        return { backgroundColor, color };
      });
      check(weather.backgroundColor === st.bg && weather.color === st.fg, 'selected weather keeps the same icon contrast as the moon');
      check(!st.dot || st.dot === 'rgb(239, 230, 210)', `the chosen time mark's dot is cream (${st.dot})`);
      check(!/247, 192/.test(JSON.stringify(st)), 'no amber in the in-game sheet\'s chosen state');
    }
    await sheetClick(page, '[data-w="fair"]');
    check(await page.evaluate(() => window.__velia.weatherMenu?.current?.() === 'fair'), 'Weather: Fair sets the sky (weatherMenu.current() = fair)');
    await sheetClick(page, '[data-w="clear"]');
    check(await page.evaluate(() => window.__velia.weatherMenu?.current?.() === 'clear'), 'Weather: Clear sets the sky (weatherMenu.current() = clear)');
    const h0 = await page.evaluate(() => window.__velia.clock.hour);
    await sheetClick(page, '[data-t="night"]');
    const sw = await page.evaluate(() => window.__velia.m4.ui.dayClock.switching);
    await page.waitForFunction(() => !window.__velia.m4.ui.dayClock.switching, null, { timeout: 10000, polling: 'raf' }); await frames(page, 2);   // the pick's short fade (owner, 2026-11-18)
    const h1 = await page.evaluate(() => window.__velia.clock.hour);
    check(sw && h1 >= 22.5 && h1 < 22.7 && h1 !== h0, `Time: Night jumps the clock to 22:30 under a short fade (${h0.toFixed(2)} → ${h1.toFixed(2)}; fading ${sw})`);
    // Scrub off the presets. Only release cuts the clock.
    {
      const g = await page.evaluate(() => { const a = document.querySelector('.lk-cond:not([hidden]) .arc').getBoundingClientRect(); return { l: a.left, t: a.top, w: a.width }; });
      const xAt = (h) => g.l + 6 + (g.w - 12) * h / 24;
      await page.mouse.move(xAt(22.5), g.t + 50); await page.mouse.down(); await page.mouse.move(xAt(17), g.t + 30, { steps: 4 }); await page.mouse.move(xAt(13.6), g.t + 20, { steps: 4 });
      const mid = await page.evaluate(() => document.querySelector('.lk-cond:not([hidden]) .tnow').textContent);
      check(/^13:(30|35|40)$/.test(mid) && await page.evaluate(() => window.__velia.clock.hour > 22),
        `Time: preview ${mid} leaves the running clock alone`);
      await page.mouse.up(); await frames(page, 2);
      await page.waitForFunction(() => !window.__velia.m4.ui.dayClock.switching, null, { timeout: 10000, polling: 'raf' }); await frames(page, 2);
      const h2 = await page.evaluate(() => window.__velia.clock.hour % 24);
      const [hh, mm] = mid.split(':').map(Number);
      check(Math.abs(h2 * 60 - (hh * 60 + mm)) < 2, `Time: release keeps ${mid} instead of snapping to Midday (${h2.toFixed(3)})`);
      const plus = page.locator('.lk-cond:not([hidden]) [data-step="1"]');
      await plus.click();
      await page.waitForFunction(() => !window.__velia.m4.ui.dayClock.switching);
      const h3 = await page.evaluate(() => window.__velia.clock.hour % 24);
      check(Math.abs((h3 - h2) * 60 - 5) < 2, `Time: plus moves five minutes (${h2} → ${h3})`);
    }
    const m0 = await page.evaluate(() => { const p = window.__velia.music?.player; return p ? { paused: !!p.paused, id: p.songId ?? 0 } : null; });
    if (m0) {
      await sheetClick(page, '.pp');
      const m1 = await page.evaluate(() => !!window.__velia.music.player.paused);
      check(m1 !== m0.paused, `Sound: play / pause toggles the music (${m0.paused} → ${m1})`);
      await sheetClick(page, '.pp');
      await sheetClick(page, '.nx'); await page.waitForTimeout(400);
      const id2 = await page.evaluate(() => window.__velia.music.player.songId ?? 0);
      check(id2 !== m0.id, `Sound: next starts the next piece (song ${m0.id} → ${id2})`);
    } else check(true, 'no music on this page: the sound row is idle');
    await page.keyboard.press('Escape'); await frames(page);
    check(await page.evaluate(() => !document.querySelector('.lk-cond:not([hidden])') && !window.__velia.m4.ui.services.get('menu')?.isOpen), 'Escape closes the sheet (not the Menu)');
    // keyboard: the pill takes Enter, the sheet takes focus, arrows move in a group
    await page.focus('.lk-view:not(.off) .xt[data-x=cond]'); await page.keyboard.press('Enter'); await frames(page);
    const f = await page.evaluate(() => ({ open: !!document.querySelector('.lk-cond:not([hidden])'), inSheet: !!document.querySelector('.lk-cond:not([hidden])')?.contains(document.activeElement) }));
    check(f.open && f.inSheet, `keyboard: Enter on the pill opens the sheet with focus inside (${JSON.stringify(f)})`);
    await page.keyboard.press('Escape'); await frames(page);
    // the ✳: Tab reaches it, Enter jumps (a short fade, the clock set straight to the show, the sheet closes; no target, no beacon (owner, 2026-11-18); the view and the helm stay)
    {
      await page.focus('.lk-view:not(.off) .xt[data-x=cond]'); await page.keyboard.press('Enter'); await frames(page);
      let onFw = false;
      for (let i = 0; i < 12 && !onFw; i++) { onFw = await page.evaluate(() => document.activeElement?.classList.contains('fw')); if (!onFw) await page.keyboard.press('Shift+Tab'); }
      const tip = await page.evaluate(() => document.querySelector('.lk-cond .fw')?.dataset.tip);
      check(onFw && tip === 'Jump to the fireworks', `the ✳ takes the keyboard's focus; its tip "${tip}"`);
      const before = await page.evaluate(() => { const V = window.__velia; return { view: V.m4.views?.view ?? null, x: V.boat.state.x, z: V.boat.state.z, cuts: V.clock.cuts, hour: V.clock.hour, eye: [...V.camera.eye] }; });
      await page.keyboard.press('Enter');
      const just = await page.evaluate(() => ({ hour: window.__velia.clock.hour, open: !!document.querySelector('.lk-cond:not([hidden])') }));
      await page.waitForTimeout(1600); await frames(page, 4);
      const after = await page.evaluate(() => { const V = window.__velia, m = V.beacon?.mark?.mark ?? null, s = V.beacon?.state?.() ?? null; return { view: V.m4.views?.view ?? null, x: V.boat.state.x, z: V.boat.state.z, cuts: V.clock.cuts, hour: V.clock.hour, mark: m, kind: s?.kind ?? null, open: !!document.querySelector('.lk-cond:not([hidden])') }; });
      check(!just.open && !after.open, 'the jump closes the sheet');
      check(Math.abs(just.hour - before.hour) < 0.05 && after.cuts === before.cuts + 1 && after.hour > 21.7 && after.hour < 21.8, `the clock jumps under the fade: not at the tap, one cut (${before.hour.toFixed(3)} → ${just.hour.toFixed(3)} at the tap → ${after.hour.toFixed(4)}; cuts ${before.cuts} → ${after.cuts})`);
      check(!after.mark && after.kind == null, `no target, no beacon (owner, 2026-11-18) (${JSON.stringify(after.mark)}, kind ${after.kind})`);
      check(after.view === before.view && Math.hypot(after.x - before.x, after.z - before.z) < 15, `the view and the boat stay (${before.view} → ${after.view}; moved ${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m in 1.6 s)`);
      await page.evaluate(() => window.__velia.beacon?.mark?.clear());
    }
    check(errors.length === 0, `Sail: no page errors (${errors.join(' | ')})`);
    await page.close();
  }
  // ---------------- Cruise, the default bar ----------------
  {
    const { page, errors } = await open('', 'cruise');
    await wake(page);
    const b = await bar(page);
    check(b?.nb && JSON.stringify(b.items) === JSON.stringify(['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond']), `Cruise: Menu · Full · Photo · the activity (Sail) · Cruise (lit) · the view · Conditions (${b?.items.join(' · ')})`);
    await photoChecks(page, 'Cruise');
    check(b.words.filter((w) => w === 'Sail').length === 1 && b.words.includes('Cruise') && !b.words.includes('Chart'), `Cruise: one Sail (the activity), the sub-mode reads Cruise (${b.words.join(' · ')})`);
    await click(page, '.xt[data-x=mode]');
    const subRowsC = await page.evaluate(() => [...document.querySelectorAll('.lk-timepick')].filter((m) => !m.hidden).flatMap((m) => [...m.querySelectorAll('button')].map((x) => ({ w: x.textContent.trim(), on: x.getAttribute('aria-checked') === 'true' }))));
    check(subRowsC.map((r) => r.w).join('|') === 'Just sail|Cruise' && subRowsC.filter((r) => r.on).map((r) => r.w).join() === 'Cruise', `Cruise: its menu, Just sail · Cruise, Cruise lit (${JSON.stringify(subRowsC)})`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check(b.words.includes('Auto') && !b.words.includes('Boat'), `Cruise: the camera button reads Auto at the start (${b.words.join(' · ')})`);
    check(!b.words.includes('Take the helm') && !b.items.includes('take') && !b.items.includes('locker'), `Cruise: no Take the helm, no Locker (${b.words.join(' · ')})`);
    await click(page, '.xt[data-x=views]');
    const rows = await page.evaluate(() => [...document.querySelectorAll('.lk-timepick')].filter((m) => !m.hidden).flatMap((m) => [...m.querySelectorAll('button')].map((x) => ({ w: x.textContent.trim(), on: x.getAttribute('aria-checked') === 'true' }))));
    check(rows.map((r) => r.w).join('|') === 'Auto|Cinematic|Chase|Helm|Action' && rows.filter((r) => r.on).map((r) => r.w).join() === 'Auto', `Cruise: the camera menu: Auto · Cinematic · Chase · Helm · Action, Auto lit; no Glasses, no Photo (${JSON.stringify(rows)})`);
    await page.locator('.lk-timepick:not([hidden]) button[data-id=action]').click(); await page.waitForTimeout(1200);
    const cv = () => page.evaluate(() => { const c = window.__velia.cruise.c.voyage; const b = [...document.querySelectorAll('.lk-view .xt[data-x=views]')].find((x) => x.checkVisibility()); return { cam: c.choice, view: c.rig.view, act: c.acting, word: b?.querySelector('.w')?.textContent.trim() }; });
    const pk = await cv();
    check(pk.cam === 'action' && pk.act && pk.word === 'Action', `Cruise: a pick: Action on screen, the button reads Action (${JSON.stringify(pk)})`);
    const loop = [];
    for (let i = 0; i < 5; i++) { await page.keyboard.press('KeyC'); await page.waitForTimeout(400); const c = await cv(); loop.push(`${c.word}/${c.cam}/${c.view}`); }
    check(loop.join(' ') === 'Auto/auto/astern Cinematic/cinematic/cinematic Chase/chase/astern Helm/helm/helm Action/action/astern', `Cruise: C loops the five: ${loop.join(' → ')}`);
    await page.keyboard.press('KeyC'); await page.waitForTimeout(400);
    check((await cv()).cam === 'auto', 'Cruise: C from Action: Auto again');
    await click(page, '.xt[data-x=cond]');
    const radio = await page.evaluate(() => ({ vhf: !!document.querySelector('.lk-cond:not([hidden]) .vhf'), on: window.__velia.m4.captain?.on ?? null }));
    check(!radio.vhf && radio.on === true, `Cruise: no VHF switch in the sheet, the radio stays on by itself (${JSON.stringify(radio)})`);
    await sheetClick(page, '[data-l="4"]');
    check(await page.evaluate(() => document.querySelector('.lk-cond:not([hidden]) [data-l="4"]')?.classList.contains('on') && window.__velia.cruise.c && true), 'Cruise: Wind Strong sets the level');
    {
      const r = await sheetRead(page);
      check(JSON.stringify(r.snd) === JSON.stringify(['sound', 'play', 'next', 'volume']), `Cruise: the sound row as Sail's, no VHF (${r.snd.join(' · ')})`);
      const before = await page.evaluate(() => { const V = window.__velia; return { dest: V.cruise.c?.voyage?.nav?.dest ?? null, view: V.cruise.c?.voyage?.rig?.view ?? V.m4?.ui?.services?.get?.("cruiseView")?.view?.() ?? null }; });
      await sheetClick(page, '.fw'); await page.waitForTimeout(2200); await frames(page, 4);
      const after = await page.evaluate(() => { const V = window.__velia, s = V.beacon?.state?.() ?? null; return { dest: V.cruise.c?.voyage?.nav?.dest ?? null, view: V.cruise.c?.voyage?.rig?.view ?? V.m4?.ui?.services?.get?.("cruiseView")?.view?.() ?? null, hour: V.clock.hour, mark: V.beacon?.mark?.mark ?? null, kind: s?.kind ?? null, x: s?.x, z: s?.z, open: !!document.querySelector('.lk-cond:not([hidden])') }; });
      check(!after.open && after.hour > 21.7 && after.hour < 21.8, `Cruise: the ✳ jumps to the show and closes the sheet (${after.hour.toFixed(4)})`);
      check(!after.mark && after.kind !== 'sail' && JSON.stringify(after.dest) === JSON.stringify(before.dest) && after.view === before.view, `Cruise: no mark for the show (owner, 2026-11-18), the navigator and the camera stay (kind ${after.kind}, dest ${JSON.stringify(before.dest)} → ${JSON.stringify(after.dest)}, view ${before.view} → ${after.view})`);
      await page.evaluate(() => window.__velia.beacon?.mark?.clear());
    }
    check(errors.length === 0, `Cruise: no page errors (${errors.join(' | ')})`);
    await page.close();
  }
  // ---------------- phones: the fewest controls, nothing over or under the bar; a phone plays Sail alone, so Cruise's bar at these
  // sizes is a tablet's phone-sized frame (a narrow split view) ----------------
  for (const [mode, w, h, sat, tablet] of [['sail', 390, 844, 0], ['cruise', 390, 844, 0, true], ['sail', 844, 390, 0], ['cruise', 844, 390, 0, true], ['sail', 375, 667, 0], ['sail', 390, 844, 47], ['sail', 844, 390, 47]]) {
    const { page, errors } = await open(tablet ? 'profile=form:tablet' : '', mode, { w, h, phone: true, sat });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await page.waitForTimeout(600);
    const b = await bar(page);
    const at = `${tablet ? 'a tablet\'s frame, ' : ''}${mode} ${w}×${h}${sat ? `, a ${sat} px notch` : ''}`;
    const modeBtns = await page.evaluate(() => [...document.querySelectorAll('.lk-view .xt[data-x=mode]')].filter((m) => m.getClientRects().length && m.checkVisibility()).map((m) => m.dataset.mode));
    if (tablet) {
      check(b?.nb && JSON.stringify(b.items) === JSON.stringify(['menu', 'photo', 'act', 'mode', 'views', 'cond']), `${at}: Menu · Photo · the activity · Cruise · the view · Conditions (${b?.items.join(' · ')})`);
      check(modeBtns.length === 1 && modeBtns[0] === 'cruise', `${at}: the sub-mode is on the bar, Cruise on screen (${JSON.stringify(modeBtns)})`);
    } else {
      check(b?.nb && JSON.stringify(b.items) === JSON.stringify(['menu', 'views', 'cond']), `${at}: Menu · the view · Conditions only, no mode button, no Photo (${b?.items.join(' · ')})`);
      check(await page.evaluate(() => !document.querySelector('.xt[data-x=photo]') && !document.getElementById('lk-photo-css')), `${at}: no Photo button in the page at all`);
      await page.keyboard.press('KeyP'); await page.waitForTimeout(700);
      check(await page.evaluate(() => !document.documentElement.classList.contains('lk-photo') && !document.getElementById('lk-photo-css')), `${at}: P does nothing on a phone (no Photo function)`);
      check(modeBtns.length === 0 && await page.evaluate(() => window.__velia.mode.now()) === 'sail', `${at}: no mode button anywhere on a phone, it plays Sail (${modeBtns.length} shown)`);
    }
    const label = await page.evaluate(() => { const l = document.getElementById('label'); return !!l && l.checkVisibility(); });
    const keys = await page.evaluate(() => /\b[AWSD]\/[AWSD]\b|\bW\/S\b|\bA\/D\b/.test(document.body.innerText));
    check(!label && !keys, `${at}: no dev label and no key hints on the screen (label ${label}, keys ${keys})`);
    const over = await overBar(page);
    check(over.length === 0, `${at}: nothing over or under the bar (${over.join(', ')})`);
    if (mode === 'sail' && !sat) {   // the phone: the same camera drop-down on the bar
      await page.locator('.lk-view:not(.off) .xt[data-x=views]').filter({ visible: true }).first().tap(); await page.waitForTimeout(300);
      const rows = await page.evaluate(() => [...document.querySelectorAll('.lk-timepick')].filter((m) => !m.hidden).flatMap((m) => [...m.querySelectorAll('button')].map((x) => x.textContent.trim())));
      check(rows.join('|') === 'Chase|Helm|Action', `${at}: the camera menu lists Chase · Helm · Action (${rows.join(' | ')})`);
      await page.locator('.lk-timepick:not([hidden]) button[data-id=helm]').tap(); await page.waitForTimeout(400);
      check(await page.evaluate(() => window.__velia.m4.views?.view) === 'helm', `${at}: a tap on Helm picks it`);
    }
    if (mode === 'cruise' && !sat) {   // the same five cameras in a phone-sized frame
      await page.locator('.lk-view:not(.off) .xt[data-x=views]').filter({ visible: true }).first().tap(); await page.waitForTimeout(300);
      const rows = await page.evaluate(() => [...document.querySelectorAll('.lk-timepick')].filter((m) => !m.hidden).flatMap((m) => [...m.querySelectorAll('button')].map((x) => x.textContent.trim())));
      check(rows.join('|') === 'Auto|Cinematic|Chase|Helm|Action', `${at}: the camera menu lists the five cameras (${rows.join(' | ')})`);
    }
    check(errors.length === 0, `${at}: no page errors (${errors.join(' | ')})`);
    await page.close();
  }
  // ---------------- the sheet fits with no scroll (desktop 1280 × 720 and 800 in Sail and Cruise, a sideways phone 844 × 390 in Sail:
  // a phone plays no Cruise; a tablet's phone-sized frame, 844 × 390 and 844 × 340, where the sheet has all four strips) ----------------
  for (const [mode, w, h, phone, tablet] of [['sail', 1280, 720, false], ['cruise', 1280, 720, false], ['sail', 1280, 800, false], ['sail', 844, 390, true],
    ['sail', 844, 390, true, true], ['cruise', 844, 390, true, true], ['sail', 844, 340, true, true]]) {
    const { page, errors } = await open(`hour=18.84${tablet ? '&profile=form:tablet' : ''}`, mode, { w, h, phone });
    await page.evaluate(() => { const p = window.__velia.music?.player; if (p?.off) p.turnOn?.(); if (p?.paused) p.toggle?.(); });
    if (phone) await page.locator('.lk-view:not(.off) .xt[data-x=cond]').filter({ visible: true }).first().tap(); else await click(page, '.xt[data-x=cond]');
    await frames(page, 4);
    const r = await sheetRead(page), at = `${tablet ? 'a tablet\'s frame, ' : ''}${mode} ${w}×${h}`;
    check(!!r && r.scroll <= 0 && r.bottom <= r.vh && r.right <= r.vw, `${at}: the sheet fits, no scroll (scroll ${r?.scroll}, bottom ${Math.round(r?.bottom)} of ${r?.vh})`);
    check(!!r && !r.cut.length && !r.hit.length, `${at}: no text cut, no two choices overlap, none outside the sheet (${r?.cut.join(', ')} ${r?.hit.join(', ')})`);
    check(!!r && !r.clip.length, `${at}: every label whole, inside its strip and over every other layer (${r?.clip.join(', ')})`);
    if (tablet) check(r?.sections.join('|') === 'time|weather|wind|sound', `${at}: all four strips (${r?.sections.join(' · ')})`);
    const fwPick = await page.evaluate(() => ({ btn: !!document.querySelector('.lk-cond:not([hidden]) [data-t=fireworks], .lk-cond:not([hidden]) .fw'), text: document.querySelector('.lk-cond:not([hidden])')?.innerText ?? '', hours: [...document.querySelectorAll('.lk-cond:not([hidden]) .mks [data-t]')].map((b) => b.textContent.trim()).join('|') }));
    const onPhone = phone && !tablet;
    check(onPhone ? !fwPick.btn && !/fireworks/i.test(fwPick.text) && fwPick.hours === 'Dawn|Midday|Golden|Night' : fwPick.btn,
      `${at}: ${onPhone ? 'a phone has no Fireworks pick and no ✳ on the Conditions sheet, the four cuts stay' : 'desktop and a tablet keep the ✳ Fireworks pick'} (${fwPick.hours})`);
    const minus = page.locator('.lk-cond:not([hidden]) [data-step="-1"]');
    const target = await minus.boundingBox();
    check(target.width >= 32 && target.height >= 30, `${at}: time adjustment hit area ${target.width} × ${target.height}`);
    if (onPhone) {
      const before = await page.evaluate(() => window.__velia.clock.hour);
      await minus.tap();
      await page.waitForFunction(() => !window.__velia.m4.ui.dayClock.switching);
      const after = await page.evaluate(() => window.__velia.clock.hour);
      check(Math.abs((before - after) * 60 - 5) < 2, `${at}: minus taps back five minutes`);
    }
    if (tablet) check(await weatherHits(page), `${at}: weather targets at centre and edges on touch`);
    if (mode === 'sail' && w === 1280 && h === 720) {
      check(await weatherHits(page), `${at}: weather targets at centre and edges`);
      for (const [width, height] of [[1440, 900], [960, 540]]) {
        await page.setViewportSize({ width, height }); await frames(page, 4);
        check(await weatherHits(page), `${width}×${height}: weather targets at centre and edges`);
      }
      const song = await page.evaluate(() => window.__velia.music?.player?.songId);
      await sheetClick(page, '[data-w="storm"]');
      check(await page.evaluate(() => window.__velia.weatherMenu.current() === 'storm'), '960×540: Storm starts from its centre');
      check(await page.evaluate(() => window.__velia.music?.player?.songId) === song, 'Storm leaves the song alone');
      await sheetClick(page, '[data-w="clear"]');
      check(await page.evaluate(() => window.__velia.weatherMenu.current() === 'clear'), '960×540: Clear restores the sky');
    }
    check(errors.length === 0, `${at}: no page errors (${errors.join(' | ')})`);
    await page.close();
  }
} finally { await browser.close(); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
