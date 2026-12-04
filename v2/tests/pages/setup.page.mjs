// Setup on the real v2 page and the music (#7): one page with no tabs and only what a player must choose, quality (Auto,
// High, Battery), larger text and, on a desktop where Tessie is playable, her invert up/down (v2/ui/setup.js SETUP_ROWS). Each kept row
// is pressed and the system it names read back; no other row, no tab strip; the code's own rules read back (crew trim on from the start,
// shallow water on, steady hands on, hints on, a stored old "off" reads on). The page fits with no scroll at 1280 x 720, 844 x 390 and
// 390 x 844, and Tessie's row never shows on a phone.
// Setup over the live lake (feature setupScene): on a desktop no chart behind Setup (it fades out and stops, no blur, the lake drawn),
// the boat turned into view beside the card (ui/setupView.js); Keys brings the chart back, Setup takes it away again, and the card's
// close leaves no trace. A phone keeps its full-screen card (no scene attribute).
// The music: ENTER (the gesture into Sail) starts the page's sound and cues a piece of the hour's bed (?musicpick=time, 20:30: the golden
// hour), streamed through a media element (nothing decoded); the bar's Conditions sheet holds Next song, pause, the volume and the mute (saved).
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/setup.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const WELCOMED = () => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); } catch {} };   // the beds' entry piece comes with ?musicpick=time (Shuffle: shuffle.page.mjs)

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(PERSON); await page.addInitScript(WELCOMED);
  await page.goto(`${BASE}/?mode=sail&hour=20.5&seed=1&attract=0&arrival=0&musicpick=time`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.m4.front, null, { timeout: 240000 });
  const pre = await page.evaluate(() => ({ music: window.__velia.music.stats(), active: navigator.userActivation?.hasBeenActive ?? null }));
  // the context may already run where the page has the browser's activation (engine/audio.js tryStart; this harness's calls lend the
  // page one, as a reload carries it in Chrome): still no cue and nothing loaded before the entry
  check((!pre.music.started || pre.active === true) && pre.music.cues.length === 0 && pre.music.loads.streamed === 0, `before the gesture: no cue, nothing loaded, no context without the activation (${JSON.stringify({ s: pre.music.started, active: pre.active, c: pre.music.cues.length })})`);
  const res0 = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\/audio\/music\//.test(r.name)).length);
  check(res0 === 0, 'no music file fetched before the first gesture');

  // ENTER: the gesture that enters Sail; the golden hour's piece starts, streamed
  await pickMode(page, 'sail');
  await page.waitForFunction(() => window.__velia.music.stats().song, null, { timeout: 30000 }).catch(() => {});
  const m1 = await page.evaluate(() => window.__velia.music.stats());
  check(m1.started && m1.state === 'running', `the page's sound runs after ENTER (${m1.state})`);
  check(m1.cues[0]?.bed === 'golden' && /golden_hour|dusk_water_a|first_light_b/.test(m1.cues[0]?.piece ?? ''), `the entry piece is the golden hour's (${JSON.stringify(m1.cues[0])})`);
  check(m1.loads.streamed === 1 && m1.loads.decoded === 0 && m1.streaming, `streamed through a media element, nothing decoded (${JSON.stringify(m1.loads)})`);
  check(m1.song?.title === 'Golden hour on the lake' || m1.song?.title === 'Dusk over the water' || m1.song?.title === 'Lake at first light', `the bar's title: ${m1.song?.title}`);
  const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
  console.log(`INFO  JS heap after the piece starts: ${heap ? (heap / 1048576).toFixed(1) : '?'} MB`);

  // the music lives in the bar's Conditions sheet (its Sound row: Next song, pause, volume); next plays another piece; M mutes
  await page.mouse.move(600, 400); await page.mouse.move(620, 410); await page.waitForTimeout(200);
  await page.click('.lk-view:not(.off) .xt[data-x=cond]');
  const menu = await page.evaluate(() => { const p = document.querySelector('.lk-cond:not([hidden])'); return p ? { next: !!p.querySelector('.nx'), pp: !!p.querySelector('.pp'), vol: !!p.querySelector('input[type=range]') } : null; });
  check(menu?.next && menu.pp && menu.vol, `the Conditions sheet's Sound row has Next song, pause and the volume (${JSON.stringify(menu)})`);
  await page.click('.lk-cond:not([hidden]) .nx'); await page.waitForTimeout(800);
  const m2 = await page.evaluate(() => window.__velia.music.stats());
  check(m2.cues.length === 2 && m2.cues[1].piece !== m2.cues[0].piece, `Next song: a different piece now (${m2.cues.map((c) => c.piece).join(' → ')})`);
  await page.click('.lk-cond:not([hidden]) .pp'); await page.waitForTimeout(100);
  check(await page.evaluate(() => window.__velia.music.stats().held), 'pause holds the music');
  // the sheet's sound switch (M went): off, then on
  check(await page.evaluate(() => !!document.querySelector('.lk-cond:not([hidden]) .mt')), 'the Conditions sheet has a sound on/off switch');
  await page.click('.lk-cond:not([hidden]) .mt');
  check(await page.waitForFunction(() => window.__velia.music.stats().muted === true, null, { timeout: 5000, polling: 20 }).then(() => true, () => false), 'the sound switch mutes');
  await page.click('.lk-cond:not([hidden]) .mt');
  check(await page.waitForFunction(() => window.__velia.music.stats().muted === false, null, { timeout: 5000, polling: 20 }).then(() => true, () => false), 'and unmutes');
  // #54: a press outside closes the picker (Escape never did: it opened the in-play card, which takes every key, so M was
  // swallowed whenever the card was still up; under load it often was). Then M, waiting for each state rather than 80 ms
  await page.click('.lk-cond:not([hidden]) .pp'); await page.mouse.click(160, 420);   // a press on the world, left of the sheet (it hangs under the pill, mid-screen at 1280 × 720)
  const clear = await page.waitForFunction(() => !document.querySelector('.lk-cond:not([hidden])') && window.__veliaLoading.state === 'gone', null, { timeout: 5000 }).then(() => true, () => false);
  const mutedIs = (want) => page.waitForFunction((w) => window.__velia.music.stats().muted === w, want, { timeout: 5000, polling: 20 }).then(() => true, () => false);
  await page.keyboard.press('KeyM'); await page.waitForTimeout(400);
  check(await page.evaluate(() => window.__velia.music.stats().muted === false), 'M is no key any more: the sound stays on');
  check(clear, `the picker closed and no card (${clear})`);

  // Setup: open it from the Menu card's Setup row (Setup left the bar, owner 2026-11-15), each tab
  // #54: a card still closing (data-off, 480 ms: navOn's close below, or a stray Escape) read as open, so the bar's button
  // was skipped and the tab click hit a fading card. Wait out a closing card, open Setup, wait until its page shows settled
  const openSetup = async () => {
    await page.waitForFunction(() => !document.getElementById('lk-load').hasAttribute('data-off'), null, { timeout: 5000 }).catch(() => {});
    if (await page.evaluate(() => window.__veliaLoading.state !== 'menu')) { await page.mouse.move(600, 400); await page.mouse.move(620, 410); await page.click('.lk-view:not(.off) .mn'); await page.waitForTimeout(300); }
    await page.click('#lk-load .lk-link[data-go=settings]');
    const shown = () => page.waitForFunction(() => { const r = document.getElementById('lk-load'); return r.hasAttribute('data-on') && !r.hasAttribute('data-off') && !!r.querySelector('.pg[data-page=settings]:not([hidden])'); }, null, { timeout: 5000 }).then(() => true, () => false);
    check(await shown(), 'Setup opens from the Menu card on a settled card');
  };
  await openSetup();
  // the scene behind Setup: the chart gone and stopped, the lake drawn, her hull right of the card
  const behind = () => page.evaluate(() => {
    const html = document.documentElement, host = document.querySelector('#lk-load .lk-livechart'), cs = host ? getComputedStyle(host) : null;
    const card = document.querySelector('#lk-load .lk-card').getBoundingClientRect(), q = window.__velia.hullNdc?.([0, 0.5, 0]);
    return { scene: html.hasAttribute('data-setup-scene'), chart: cs ? (cs.visibility === 'hidden' || cs.display === 'none' ? 'off' : `on ${cs.opacity}`) : 'none',
      paused: html.hasAttribute('data-lake-paused'), boatX: q ? Math.round((q[0] + 1) / 2 * innerWidth) : null, cardRight: Math.round(card.right) };
  });
  const beside = (b) => b.boatX != null && b.boatX > b.cardRight + 40 && b.boatX < 1280;
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-setup-scene'), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1800);   // the chart's 0.35 s fade, the camera's turn eased in
  { const b = await behind(); check(b.scene && b.chart === 'off' && !b.paused, `Setup over the live lake: no chart behind it, the lake drawn (${JSON.stringify(b)})`);
    check(beside(b), `her hull sits beside the card, not under it (hull x ${b.boatX} px, card right ${b.cardRight} px)`); }
  { const t0 = await page.evaluate(() => window.__velia.clock.t); await page.waitForTimeout(1000); const t1 = await page.evaluate(() => window.__velia.clock.t);
    check(t1 > t0, `the game runs on behind Setup, as under the menu (clock +${(t1 - t0).toFixed(2)} s in 1 s)`); }
  const v = (fn) => page.evaluate(fn);
  const press = async (sel) => { await page.click(`#lk-load .pg[data-page=settings] ${sel}`); await page.waitForTimeout(120); };
  const row = async (sel, fn, what) => { await press(sel); check(await v(fn), what); };
  const rowsOf = () => v(() => [...document.querySelectorAll('#lk-load .pg[data-page=settings] .set')].map((r) => r.dataset.set));

  // one page, no tabs, only the rows a player must choose
  check(await v(() => !document.querySelector('#lk-load .pg[data-page=settings] [role=tablist], #lk-load .pg[data-page=settings] .tab')), 'no tab strip on Setup');
  { const rows = await rowsOf(); check(rows.join(',') === 'quality,text,tessie', `Setup holds text, quality and, for Tessie, her row (${rows.join(',')})`); }
  { const gone = await v(() => ['crewTrim', 'shoalAssist', 'assists', 'profile', 'words', 'keyHints', 'tips', 'sound', 'skipperVoice', 'display', 'hud', 'lang', 'gennaker', 'wake', 'boatCam', 'perfHud', 'raceLevel', 'musicPick', 'wind', 'weather', 'sailing', 'autoReef', 'edgeInstruments']
      .filter((k) => document.querySelector(`#lk-load .pg[data-page=settings] .set[data-set="${k}"]`)).concat(document.querySelector('#lk-load .pg[data-page=settings] [data-act=welcome-again], #lk-load .pg[data-page=settings] [data-sh], #lk-load .pg[data-page=settings] [data-net], #lk-load .pg[data-page=settings] [data-gk]') ? ['buttons'] : []));
    check(gone.length === 0, `every other row is the code's rule: none left on the page (left: ${gone.join(', ') || 'none'})`); }
  check(await v(() => [...document.querySelectorAll('#lk-load .pg[data-page=settings] .qc')].map((b) => b.textContent.trim()).join('|').replace(/\s+/g, ' ') === 'Auto|High|Battery' || document.querySelectorAll('#lk-load .pg[data-page=settings] .qc').length === 3), 'quality keeps its three cards: Auto, High, Battery');
  { const ts = await v(() => ({ row: [...document.querySelectorAll('#lk-load [data-set=tessie] [data-ts]')].map((b) => b.textContent), key: document.querySelector('#lk-load [data-set=tessie] .k')?.textContent }));
    check(ts.key === 'tessie' && ts.row.join('|') === 'invert up/down', `a "tessie" row with one switch, invert up/down (${JSON.stringify(ts)})`); }
  await row('[data-ts=invert]', () => JSON.parse(localStorage.getItem('lakeshore.v2.tessie') ?? '{}').invert === true, 'tessie invert up/down on: stored');
  await row('[data-ts=invert]', () => JSON.parse(localStorage.getItem('lakeshore.v2.tessie') ?? '{}').invert === false, 'tessie invert up/down off');

  // the code's own rules, read back from the page
  check(await v(() => window.__velia.boat.sim.assists.crewTrim === true && window.__velia.boat.sim.owned.main === false), 'crew trims from the start: the crew has the sheet');
  check(await v(() => window.__velia.m4.ui.grounding.on === true), 'shallow water on');
  check(await v(() => window.__velia.boat.sim.assists.pilot === true), 'steady hands on: let go, she holds her heading');
  check(await v(() => window.__velia.m4.ui.hint.el.style.display !== 'none' && window.__velia.m4.ui.words.mode === 'both' && window.__velia.m4.ui.voice.enabled === true), 'hints, words and the skipper\'s voice on');
  check(await v(() => window.__velia.m4.ui.calm.mode === 'calm'), 'HUD on auto: Calm in Sail');

  await row('[data-t="largeText"]', () => document.documentElement.dataset.lkText === 'large', 'larger text on');
  await row('[data-t="largeText"]', () => document.documentElement.dataset.lkText !== 'large', 'larger text off');
  await row('[data-r="quality:high"]', () => window.__velia.quality.state.level === 0 && window.__velia.quality.state.hold === 0, 'quality High: L0 held');
  await row('[data-r="quality:low"]', () => window.__velia.quality.state.level === 2 && window.__velia.quality.state.hold === 2, 'quality Battery: L2 held');
  check(/Now: Light\b/.test(await v(() => document.querySelector('#lk-load [data-qnow]').textContent)), 'the "Now:" line names the level in plain words');
  await row('[data-r="quality:auto"]', () => window.__velia.quality.state.hold === null, 'quality Auto: the ladder again');

  // the page fits with no scroll, here and on a sideways and an upright phone (setup.js SETUP_FIT_CSS)
  const over = (pg) => pg.evaluate(() => { const b = document.querySelector('#lk-load .pg.on .pg-b') ?? document.querySelector('#lk-load .pg.on'); return b ? b.scrollHeight - b.clientHeight : -1; });
  { const o = await over(page); check(o >= 0 && o <= 1, `1280 x 720: Setup does not scroll (${o})`); }
  { const b = await behind(); check(b.scene && b.chart === 'off' && !b.paused, `the live lake behind Setup (${JSON.stringify(b)})`); }
  await page.click('#lk-load .hn[data-nav=keys]'); await page.waitForTimeout(600);
  { const b = await behind(); check(!b.scene && b.chart.startsWith('on'), `Keys: the chart is back behind the card (${JSON.stringify(b)})`); }
  await page.click('#lk-load .hn[data-nav=settings]'); await page.waitForTimeout(600);
  { const b = await behind(); check(b.scene && b.chart === 'off', `Setup again: the chart goes again (${JSON.stringify(b)})`); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(250); await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__veliaLoading.state === 'gone', null, { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(() => !document.documentElement.hasAttribute('data-setup-scene') && !document.documentElement.hasAttribute('data-lake-paused')), 'the card closed: no Setup scene, no paused lake');
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  {
    const ph = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errs = []; ph.on('pageerror', (e) => errs.push(String(e)));
    await ph.addInitScript(PERSON); await ph.addInitScript(WELCOMED);
    await ph.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0`, { waitUntil: 'load' });
    await ph.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await ph.evaluate(() => document.querySelector('#lk-load .lk-link[data-go=settings]').click()); await ph.waitForTimeout(400);
    check(await ph.evaluate(() => document.documentElement.dataset.fSetupScene !== 'on' || document.documentElement.dataset.mapCard !== 'box') && await ph.evaluate(() => document.documentElement.dataset.mapCard !== 'box' || !document.documentElement.hasAttribute('data-setup-scene')),
      `844 x 390: a phone's card keeps its full screen (no Setup scene with the phone card; ${await ph.evaluate(() => `${document.documentElement.dataset.fSetupScene}/${document.documentElement.dataset.mapCard}`)})`);
    { const o = await over(ph); check(o >= 0 && o <= 1, `844 x 390: Setup does not scroll (${o})`); }
    check(await ph.evaluate(() => !document.querySelector('#lk-load .pg[data-page=settings] [role=tablist]') && !document.querySelector('#lk-load [data-set=tessie]') && !!document.querySelector('#lk-load [data-set=quality]') && !!document.querySelector('#lk-load [data-set=text]')), '844 x 390: no tabs, no Tessie row (not playable on a phone), quality and text there');
    check(errs.length === 0, `no page errors at 844 x 390 (${errs.slice(0, 3).join(' | ')})`);
    await ph.close();
  }
  {
    const up = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await up.addInitScript(PERSON); await up.addInitScript(WELCOMED);
    await up.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0`, { waitUntil: 'load' });
    await up.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front, null, { timeout: 240000 });
    await up.evaluate(() => document.querySelector('#lk-load .lk-link[data-go=settings]').click()); await up.waitForTimeout(600);
    { const o = await over(up); check(o >= 0 && o <= 1, `390 x 844: Setup does not scroll (${o})`); }
    check(await up.evaluate(() => !document.querySelector('#lk-load [data-set=tessie]') && !!document.querySelector('#lk-load [data-set=quality]')), '390 x 844: quality and text, no Tessie row');
    await up.close();
  }
  {
    // a stored old "off" for every retired row, and v1's balanced quality: v2 reads its own rules
    const old = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await old.addInitScript(PERSON);
    await old.addInitScript(() => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, crewTrim: false, shoalAssist: false, music: false, effects: false, hints: false, skipperVoice: false, tips: false, quality: 'balanced', sound: false })); } catch {} });
    await old.goto(`${BASE}/?mode=sail&hour=15&seed=1&attract=0`, { waitUntil: 'load' });
    await old.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui && window.__velia.music, null, { timeout: 240000 });
    const r = await old.evaluate(() => ({ crew: window.__velia.boat.sim.assists.crewTrim, shoal: window.__velia.m4.ui.grounding.on, hints: window.__velia.m4.ui.hint.el.style.display !== 'none', voice: window.__velia.m4.ui.voice.enabled,
      buses: window.__velia.music.stats().buses, muted: window.__velia.music.stats().muted, qAuto: document.querySelector('#lk-load [data-r="quality:auto"]')?.getAttribute('aria-checked') }));
    check(r.crew === true && r.shoal === true && r.hints && r.voice && r.buses.music === true && r.buses.effects === true, `old stored "off" rows read on (${JSON.stringify(r)})`);
    check(r.muted === true, 'a stored mute (Conditions\' switch) is kept: the page starts muted');
    check(r.qAuto === 'true', 'a v1 "balanced" quality lights the Auto card on v2');
    await old.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
