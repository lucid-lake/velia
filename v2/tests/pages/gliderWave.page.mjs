// The wave day on the real page (live, not a capture): the conditions plate's Weather offers Wave beside Clear, Fair and Storm (its
// engraved lenticulars, every name inside its place); picked, the sky goes to Clear's and the one wind's flow aloft turns west-south-
// west; the sailplane's tow releases at 1,200 m, over the ridge tops; in a band of the wave east of Emerald Bay the air rises and the
// dial's climb reads it, its height tape reaching to 4 km; Fair again and the wave eases out of the air.
// Run by `npm run test:pages:v2 -- gliderWave` (LAKESHORE_BASE set), or node v2/tests/pages/gliderWave.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'sailplane' })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=13&mute=1&stage=off&cinema=0&birth=fannette';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const frames = (page, n) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); }, n);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(300);
  await page.click('#lk-load .lk-ledger [data-lr=cond]'); await page.waitForTimeout(400);
  const wx = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('#lk-load .lk-cond [data-pc^="weather:"]')];
    const inside = cells.every((b) => { const n = b.querySelector('.nm'), r = document.createRange(); r.selectNodeContents(n); const t = r.getBoundingClientRect(), o = b.getBoundingClientRect(); return t.left >= o.left - 0.5 && t.right <= o.right + 0.5; });
    return { names: cells.map((b) => b.querySelector('.nm').textContent), inside, icon: !!cells.find((b) => b.dataset.pc === 'weather:wave')?.querySelector('svg path'), tops: new Set(cells.map((b) => Math.round(b.getBoundingClientRect().top))).size };
  });
  check(wx.names.join() === 'Clear,Fair,Storm,Wave' && wx.inside && wx.icon && wx.tops === 1, `the plate's Weather: Clear, Fair, Storm, Wave on one row, each name inside its place (${JSON.stringify(wx)})`);
  await page.click('#lk-load .lk-cond [data-pc="weather:wave"]'); await page.waitForTimeout(400);
  const picked = await page.evaluate(() => ({ now: window.__velia.weatherMenu.current(), lit: document.querySelector('#lk-load .lk-cond [data-pc="weather:wave"]').getAttribute('aria-checked') }));
  check(picked.now === 'wave' && picked.lit === 'true', `Wave picked and lit (${JSON.stringify(picked)})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); if (g?.state === 'stand') window.__velia.played.get('glider').runNow(); return window.__velia.played.as === 'glider' && g?.active && g.state === 'aloft'; }, null, { timeout: 60000, polling: 16 });
  // the wave eases into the air over 20 s of the scene clock
  await page.waitForFunction(() => window.__velia.weatherWind.wave >= 1, null, { timeout: 60000, polling: 100 });
  const s = await page.evaluate(() => { const V = window.__velia, g = V.stats().glider; return { craft: g.craftId, y: g.launch?.at?.y, ridge: g.launch?.ridge, aloft: { ...V.weatherWind.aloft }, cover: V.weatherMenu.current() }; });
  check(s.craft === 'sailplane' && (s.y === 1200 || s.ridge), `the sailplane's tow releases at 1,200 m, into the wave (${JSON.stringify(s)})`);
  check(Math.abs(s.aloft.fromDeg - 250) < 0.5 && Math.abs(s.aloft.speedMs - 16) < 0.1, `the flow aloft from 250 deg at 16 m/s (${JSON.stringify(s.aloft)})`);
  // in a band east of Emerald Bay (sim/glider/wave.js on the real terrain): 1,500 m over the lake, into the wind, crabbing along it
  await page.evaluate(() => window.__velia.played.get('glider').place({ x: 1600, y: 1500, z: -500, heading: 300 * Math.PI / 180 }));
  await frames(page, 360);
  const up = await page.evaluate(() => { const g = window.__velia.played.get('glider').stats(); return { wave: g.air.terms.wave, wv: g.air.wave, climb: g.craft.climb, fig: document.querySelector('#lk-fly .fd-air .cv')?.textContent ?? document.querySelector('#lk-fly')?.textContent ?? '' }; });
  check(up.wave > 1 && up.climb > 0.5 && up.wv?.weight === 1, `in the band the wave lifts her (${JSON.stringify(up)})`);
  const tape = await page.evaluate(() => { const d = document.querySelector('#lk-fly .tn')?.getAttribute('d') ?? ''; return +(/^M([\d.]+)/.exec(d)?.[1] ?? NaN); });
  check(tape > 46 && tape < 86, `the height tape reaches past the thermals' 1,100 m on a wave day (the mark at ${tape})`);
  await page.evaluate(() => window.__velia.weatherMenu.pick('fair'));
  await page.waitForFunction(() => window.__velia.weatherWind.wave === 0, null, { timeout: 60000, polling: 100 });
  await frames(page, 10);
  const off = await page.evaluate(() => { const g = window.__velia.played.get('glider').stats(); return { wave: g.air.terms.wave, wv: g.air.wave }; });
  check(off.wave === 0 && off.wv === null, `Fair again: the wave eases out of the air (${JSON.stringify(off)})`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  await ctx.close();
} catch (e) { console.log(`FAIL  ${e?.stack ?? e}`); fails++; }
await browser.close();
console.log(fails ? `gliderWave: ${fails} failed` : 'gliderWave: all passed');
process.exit(fails ? 1 : 0);
