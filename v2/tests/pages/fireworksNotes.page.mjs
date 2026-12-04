// The July 4th shows on the chart (v2/ui/chart/chartLenses.js showNotes, liveChart.js drawBurst) on the real v2 page, 1280 x 720:
//   places    one note per show (the mouth's, South Lake's, Tahoe City's, Incline's) in Sail's lens, each with its real start time in the words
//   zoom in   near Tahoe City (3 m a pixel) its words are drawn: "Fireworks · 4 Jul, 21:30", clear of every other drawn name and every point
//   zoom out  the whole lake: the starbursts stay (the notes are listed, the words come in with the room)
//   off       ?fireworks=0: no show, no notes
// Run by `npm run test:pages:v2 -- fireworksNotes` (LAKESHORE_BASE set), or node v2/tests/pages/fireworksNotes.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, goalDone2: true, mapHintSeen: true };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function open(query) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, SEEN);
  await page.goto(`${BASE}/?${query}&seed=1&attract=0&music=0&fwsound=0&once=0&kayaks=0&chartground=webp`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__veliaLoading?.state === 'home' && window.__velia?.m4?.ui?.services?.get('liveChart')?.shown, null, { timeout: 240000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}
const st = (page) => page.evaluate(() => window.__velia.m4.ui.services.get('liveChart').state);
const look = async (page, center, mpp) => { await page.evaluate(([c, m]) => window.__velia.m4.ui.services.get('liveChart').setView({ center: c, mpp: m, animate: false }), [center, mpp]); await page.waitForTimeout(1600); return st(page); };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const box = (l) => { const al = l.align ?? 'center'; const x0 = al === 'left' ? l.x : al === 'right' ? l.x - l.w : l.x - l.w / 2; return [x0, l.y - l.h / 2, x0 + l.w, l.y + l.h / 2]; };

{
  const { page, errors } = await open('mode=sail&hour=21.7&fireworks=1');
  let s = await st(page);
  check(s.lens === 'boat', `lens: Sail's (${s.lens})`);
  const fw = s.notes.filter((n) => /^fw-/.test(n.id));
  check(fw.length === 4, `places: four shows on the chart (${fw.map((n) => n.id).join(', ')})`);
  const words = Object.fromEntries(fw.map((n) => [n.id, n.text]));
  check(words['fw-tahoe-city'] === 'Fireworks · 4 Jul, 21:30' && words['fw-south'] === 'Fireworks · 4 Jul, 21:45' && words['fw-incline'] === 'Fireworks · 4 Jul, 21:30', `places: real start times (${JSON.stringify(words)})`);
  s = await look(page, { x: -3296, z: -23319 }, 3);
  const n = s.notes.find((q) => q.id === 'fw-tahoe-city'), lab = s.labels.find((l) => l.id === 'n-fw-tahoe-city');
  check(n?.shown && n.text === 'Fireworks · 4 Jul, 21:30', `zoom in: Tahoe City's note is drawn (${JSON.stringify(n)})`);
  if (lab) {
    const nb = box(lab), others = s.labels.filter((l) => l.shown && l.id !== lab.id && l.w), clash = others.filter((l) => hit(nb, box(l))).map((l) => l.id);
    check(clash.length === 0, `zoom in: clear of every other drawn name (${clash.join(', ') || 'none'})`);
    const pts = s.pois.filter((p) => hit(nb, [p.px - 9, p.py - 9, p.px + 9, p.py + 9])).map((p) => p.id);
    check(pts.length === 0, `zoom in: clear of every point (${pts.join(', ') || 'none'})`);
    check(!(s.card), 'zoom in: no card, a note is not a point');
  }
  s = await look(page, { x: 4000, z: -14000 }, 60);
  const far = s.notes.filter((q) => /^fw-/.test(q.id));
  check(far.length === 4 && far.every((q) => !q.shown), `zoom out: the whole lake keeps the four starbursts, no words (${far.map((q) => q.shown).join(',')})`);
  check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  await page.close();
}
{
  const { page } = await open('mode=sail&hour=21.7&fireworks=0');
  const s = await st(page);
  check(s.notes.filter((n) => /^fw-/.test(n.id)).length === 0, 'off: ?fireworks=0 has no fireworks notes');
  await page.close();
}
await browser.close();
if (fails) { console.error(`${fails} failed`); process.exit(1); }
console.log('all passed');
