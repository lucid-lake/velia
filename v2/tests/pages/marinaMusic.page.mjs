// The music from the marina (fix/marina-music; v2/engine/audioDoor.js, v2/engine/audio.js tryStart, src/audioFormat.js sourceFor):
//   saved Off Fannette, Lakeside Marina's pin, Start here   the page reloads onto South Lake's level and enters Sail in the slip
//                                                                by itself; with no key, click or tap on the new page the music starts
//                                                                (Chrome carries the activation across the page's own reload: the new
//                                                                document reads hasBeenActive before anything else runs), and it keeps
//                                                                playing through the pilot's whole way out: the context running, a
//                                                                song on, its element playing and sounding in every sample
//   a first visit with the marina picked (?birth=harbour: a     the music from that one press, and playing through the way out
//   fresh profile starts Off Fannette), Sail and Set sail
// Run by `npm run test:pages:v2 -- marinaMusic` (LAKESHORE_BASE set), or node v2/tests/pages/marinaMusic.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { pickMode } from './pick.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// headless Chrome's own autoplay rule: a context runs only after a gesture in the document (or one carried across its own reload)
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const DESK = { viewport: { width: 1280, height: 720 } };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SAVED = (birth) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, birthplace: birth })); } catch { /* blocked */ } };
// the music's ear, before the page runs: each media element source gets an analyser; 4 samples a second of the page context's state,
// the song's element and its level. hasBeenActive is read here first, before any test call can lend the page an activation
function EAR() {
  const M = window.__mm = { active0: navigator.userActivation?.hasBeenActive ?? null, ctxs: [], els: [], samples: [] };
  const AC = window.AudioContext;
  window.AudioContext = class extends AC { constructor(...a) { super(...a); M.ctxs.push(this); } };
  const mes = AC.prototype.createMediaElementSource;
  AC.prototype.createMediaElementSource = function (el) { const n = mes.call(this, el); const an = new AnalyserNode(this, { fftSize: 2048 }); n.connect(an); M.els.push({ el, an }); return n; };
  const buf = new Float32Array(2048);
  setInterval(() => {
    const V = window.__velia, m = V?.music?.stats?.();
    if (!m) return;
    let lvl = 0, playing = false;
    for (const { el, an } of M.els) { if (el.paused || !el.currentSrc || el.currentSrc.startsWith('data:')) continue; playing = true; an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; lvl = Math.max(lvl, Math.sqrt(s / buf.length)); }
    M.samples.push({ t: performance.now() / 1000, state: m.state, song: m.song?.title ?? null, playing, lvl, pilot: V.sailOut?.()?.state ?? null });
  }, 250);
}
const near = (s, x, z, m) => Math.hypot(s.x - x, s.z - z) < m;
const HARBOUR = [12897.15, -552.81];
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }).then(() => true, () => false);

// the samples from the music's start to the pilot's 'done': every one running, a song on, its element playing and sounding (a 1 s
// window's level: a quiet bar in a piece is not silence)
async function judge(page, what) {
  await page.waitForTimeout(1000);   // the ear's samples past the pilot's 'done'
  const S = await page.evaluate(() => window.__mm.samples);
  const i0 = S.findIndex((s) => s.song && s.playing && s.lvl > 0), iDone = S.findIndex((s, i) => i > i0 && s.pilot === 'done');
  const run = i0 >= 0 ? S.slice(i0, iDone > 0 ? iDone : S.length) : [];
  const gaps = [];
  for (let i = 0; i + 4 <= run.length; i += 4) { const w = run.slice(i, i + 4); if (!w.every((s) => s.state === 'running' && s.song && s.playing) || Math.max(...w.map((s) => s.lvl)) < 1e-4) gaps.push(+(w[0].t - run[0].t).toFixed(1)); }
  const secs = run.length ? run[run.length - 1].t - run[0].t : 0;
  check(i0 >= 0 && iDone > i0 && secs > 15, `${what}: the music plays from the start of the way out to the open water (${secs.toFixed(0)} s, ${run.length} samples, the pilot ${iDone > 0 ? 'done' : 'not done'})`);
  check(gaps.length === 0, `${what}: never stops on the way out (${gaps.length} silent or held seconds${gaps.length ? `, at ${gaps.slice(0, 6).join(', ')} s` : ''}; songs ${[...new Set(run.map((s) => s.song))].join(' | ')})`);
}

try {
  {
    // the reload: the card's pin on another detail level and Start here (a real click on the first page), then nothing more
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(PERSON); await page.addInitScript(SAVED, 'fannette'); await page.addInitScript(EAR);
    await page.goto(`${BASE}/?seed=1&attract=0&tessie=0&speed=4&sailout=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.birthplaces && window.__velia.m4?.ui?.services?.get?.('liveChart') && document.getElementById('lk-load').dataset.build !== 'wait', null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(1200);
    const t0 = await page.evaluate(() => performance.timeOrigin);
    const at = await page.evaluate(() => { const r = window.__velia.birthplaces.list().find((q) => q.id === 'harbour'); return window.__velia.m4.ui.services.get('liveChart').toClient(r.x, r.z); });
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(1500);
    await page.click('.lk-livechart .lkc-card .go');
    check(await until(page, (t0) => performance.timeOrigin !== t0, t0, 60000), 'reload: Start here reloads onto the marina');
    await page.waitForFunction(() => window.__veliaLoading?.state === 'gone' && window.__velia?.ready && window.__velia.sailOut, null, { timeout: 240000, polling: 250 });
    const s = await page.evaluate(() => { const v = window.__velia, b = v.boat.state; return { key: v.terrainLevel.key, x: b.x, z: b.z, berthed: !!v.sea?.berthed, active0: window.__mm.active0 }; });
    check(s.key === 'south-lake' && near(s, ...HARBOUR, 40), `reload: sailing from the slip, no press on the new page (${s.key}, berthed ${s.berthed})`);
    check(s.active0 === true, `reload: the browser carried the click across its own reload (hasBeenActive ${s.active0} at the new page's start)`);
    check(await until(page, () => window.__mm.samples.some((q) => q.song && q.playing && q.lvl > 0), null, 30000), 'reload: the music starts with no key, click or tap on the new page');
    check(await until(page, () => window.__velia.sailOut()?.state === 'done', null, 240000), 'reload: the pilot takes her out to open water');
    await judge(page, 'reload');
    check(errors.length === 0, `reload: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  {
    // a first visit with the marina picked (?birth=harbour; a fresh profile's default is Off Fannette, under way, with no pilot): one
    // press of Sail and Set sail on the card; the music through the way out
    const ctx = await browser.newContext(DESK), page = await ctx.newPage();
    await page.addInitScript(PERSON); await page.addInitScript(EAR);
    await page.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, profile: 'new', hints: true, introShown: false, goalDone: false, proOffered: true, cruiseOffered: false })); localStorage.setItem('lakeshore.calm.v1', '{"told":true}'); sessionStorage.setItem('seeded', '1'); } } catch { /* blocked */ } });
    await page.goto(`${BASE}/?mode=sail&hour=13&seed=1&attract=0&arrival=0&tessie=0&speed=4&birth=harbour`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.front && window.__velia.sailOut, null, { timeout: 240000, polling: 200 });
    await page.waitForTimeout(1500);
    const f = await page.evaluate(() => {
      const v = window.__velia, b = v.boat.state;
      return { key: v.terrainLevel.key, x: b.x, z: b.z, berthed: !!v.sea?.berthed, pilot: v.sailOut()?.state ?? null };
    });
    check(f.key === 'south-lake' && near(f, ...HARBOUR, 40) && f.berthed && f.pilot === 'armed',
      `first visit: tied up in the marina's slip, the pilot armed (${f.key}, berthed ${f.berthed}, the pilot ${f.pilot})`);
    await pickMode(page, 'sail');
    check(await until(page, () => window.__mm.samples.some((q) => q.song && q.playing && q.lvl > 0), null, 30000), 'first visit: the music starts from the one press');
    check(await until(page, () => window.__velia.sailOut()?.state === 'done', null, 240000), 'first visit: the pilot takes her out to open water');
    await judge(page, 'first visit');
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
