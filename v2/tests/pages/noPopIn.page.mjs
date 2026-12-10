// No pop-in after the loading card lifts (engine/firstView.js): the card waits until everything the first view draws is drawn, so a
// player who sails the moment the card goes live sees a whole scene, never the boat and the land first and the marina's buildings,
// its docks and the crew a second or more later. On the real v2 page, a returning player whose saved start is the birthplace,
// with Sail pressed the moment the card is live (the far pick's reload does the same press by itself):
//   desktop, Lakeside Marina and Off Fannette; a phone, Lakeside Marina:
//     - the gate opened on its own (every loader in), not at the ceiling, and the card went live after it
//     - at the lift: the marina's detailed level drawn, the buildings and the landmarks in, the crew and the helmsman aboard
//       (a desktop), her models and the whole grids in
//     - for 6 s after the lift no render pipeline draws for the first time, but the ones that start with play (the cockpit's
//       instruments, the engine's exhaust, a paddle's splash, a bird's catch, the cabin seen through the hatch) and no load's
//       pipeline (the towns, the buildings, the marina, the landmarks, the forest, the craft) draws a third more than it did.
//       The paddle-wheeler's step to a nearer level as she closes (render/paddleWheeler.js: the level for her distance, every level
//       in her one vertex set from her first draw) is a view, not a load: it is named, not failed, but it must cross-fade (both
//       levels drawn while a screen door hands the pixels over: the level she leaves still drawn in the step's frame), never cut;
//       her draw growing with no change of level still fails; every frame that gives her a level must draw her (Off Fannette:
//       she is in her draw distance there)
//   a phone fetches none of the crew's code (it draws no crew)
// At the marina's slip the first view is the marina's fly-over (v2/ui/marinaIntro.js): the camera comes down and swings onto the shore
// in the first 9 s, so the shore's houses enter the frame then (a view, not a load: the towns and buildings are in at the lift, checked
// above). The 6 s watch starts when that move ends; the pipelines that first draw during the move are named, not failed.
// Run by `npm run test:pages:v2 -- noPopIn`, or node v2/tests/pages/noPopIn.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const EXTRA = argv.includes('--q') ? `&${argv[argv.indexOf('--q') + 1]}` : '';
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SAVED = (birth) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, birthplace: birth })); } catch {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const DESK = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA };
const WATCH_MS = 6000;
// pipelines that start drawing because play started, not because a load landed
const PLAY = [/^boat-instrument/, /^exhaust$/, /^kayak-splash$/, /^birds-/, /^boat-glb-(cabin|portal)$/, /^craft-spray$/, /^spray/, /^bubble/, /^wake/];
// pipelines a load fills: a jump in what they draw after the lift is a pop-in too
const LOADS = [/^towns/, /^buildings/, /^harbour/, /^landmarks/, /^forest-draw/, /^craft-solid$/, /^paddle-solid$/, /^anchor-gear$/, /^boat-glb$/];

// the draw recorder: per frame, what each pipeline drew (vertices × instances; an indirect draw counts 1), the first frame each drew,
// and the card's lift (the shell leaves: the scene in view); presses Sail the moment the card is live
function RECORD() {
  const R = (window.__np = { first: {}, max: {}, grow: [], steps: [], banded: 0, unseen: [], lift: null, live: null, frames: 0, atLift: null, still: null });
  let level = null;   // the paddle-wheeler's level in the frame before
  const t = () => performance.now();
  const P = GPURenderPassEncoder.prototype;
  const sp = P.setPipeline; P.setPipeline = function (p) { this.__pl = p?.label ?? '?'; return sp.call(this, p); };
  let cur = new Map();
  const add = (k, n) => cur.set(k, (cur.get(k) ?? 0) + n);
  const d = P.draw; P.draw = function (v, i = 1) { if (v > 0 && i > 0) add(this.__pl, v * i); return d.apply(this, arguments); };
  const di = P.drawIndexed; P.drawIndexed = function (v, i = 1) { if (v > 0 && i > 0) add(this.__pl, v * i); return di.apply(this, arguments); };
  const dr = P.drawIndirect; P.drawIndirect = function () { add(this.__pl, 1); return dr.apply(this, arguments); };
  const dri = P.drawIndexedIndirect; P.drawIndexedIndirect = function () { add(this.__pl, 1); return dri.apply(this, arguments); };
  const frame = () => {
    const now = t();
    if (cur.size) {
      R.frames++;
      const pw = window.__velia?.paddle?.stats?.().render ?? null, stepped = pw?.lod != null && level != null && pw.lod !== level, was = level;
      if (pw?.lod != null) level = pw.lod;
      if (stepped && R.still != null && now > R.still) R.steps.push([now - R.still, pw.lod, pw.distM, was, pw.from === was]);
      // a frame that gave her a level must have drawn her (a shader that does not compile leaves her group unbuilt: no draw)
      if (pw?.lod != null && R.still != null && now > R.still) { R.banded++; if (!(cur.get('paddle-solid') > 0) && R.unseen.length < 4) R.unseen.push([Math.round(now - R.still), pw.lod, pw.distM]); }
      for (const [k, n] of cur) {
        if (R.first[k] == null) R.first[k] = now;
        if (R.still != null && now > R.still && n > (R.max[k] ?? 0) * 1.3 && n - (R.max[k] ?? 0) > 600) {
          if (!(k === 'paddle-solid' && stepped)) R.grow.push([now - R.still, k, R.max[k] ?? 0, n]);
        }
        if (R.still == null || n > (R.max[k] ?? 0)) R.max[k] = Math.max(R.max[k] ?? 0, n);
      }
      cur = new Map();
    }
    const st = document.getElementById('lk-load')?.dataset.state;
    if (R.live == null && st === 'home' && !document.documentElement.dataset.lkHold) R.live = now;
    if (R.live != null && !R.pressed && window.__velia?.m4?.front?.home?.enter) { R.pressed = now; window.__velia.m4.front.home.enter('sail'); }
    if (R.lift == null && (st === 'out' || st === 'gone')) {
      R.lift = now;
      const s = window.__velia?.stats?.();
      R.atLift = s && { harbour: { level: s.harbour?.level ?? null, near: !!s.harbour?.near, ready: !!s.harbour?.ready }, buildings: s.buildings ? !!s.buildings.ready : null,
        landmarks: !!s.landmarks?.ready, crew: s.crew?.figures ?? null, stream: s.stream?.doneMs != null, firstView: s.firstView };
    }
    if (R.lift != null && R.still == null) { const ip = window.__velia?.intro?.state?.phase; if (ip !== 'move') { R.still = now; R.moved = ip === 'done' && ['time', 'input'].includes(window.__velia.intro.state.endedBy); } }   // the camera at rest: the lift, or the end of the marina's overview move
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });

async function run(name, ctxOpts, birth, { crew, marina, paddle = false }) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const crewReqs = []; page.on('request', (r) => { if (/\/living\/crew\.js|\/crew-[\w-]+\.js$/.test(new URL(r.url()).pathname)) crewReqs.push(r.url()); });
  await page.addInitScript(PERSON); await page.addInitScript(SAVED, birth); await page.addInitScript(RECORD);
  await page.goto(`${BASE}/?hour=13&seed=1&attract=0&music=0${EXTRA}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__np?.still != null, null, { timeout: 240000, polling: 100 });
  await page.waitForTimeout(WATCH_MS);
  const R = await page.evaluate(() => window.__np);
  const fv = R.atLift?.firstView;
  check(fv?.open && fv.why === 'ready', `${name}: the first view's gate opened with every loader in (${fv?.why}, ${fv?.ms} ms after the first frame${fv?.late?.length ? `; late ${fv.late}` : ''})`);
  check(R.live != null && R.lift >= R.live, `${name}: the card went live, then Sail lifted it (${Math.round(R.live)} → ${Math.round(R.lift)} ms)`);
  const a = R.atLift ?? {};
  if (marina) check(a.harbour?.ready && a.harbour.level === marina, `${name}: the marina's ${marina} level drawn at the lift (${JSON.stringify(a.harbour)})`);
  check(a.buildings !== false && a.landmarks && a.stream, `${name}: the buildings, the landmarks, her models and the whole grids in at the lift (${JSON.stringify({ b: a.buildings, l: a.landmarks, s: a.stream })})`);
  if (crew) check(a.crew > 0, `${name}: the crew and the helmsman aboard at the lift (${a.crew} figures)`);
  else check(crewReqs.length === 0, `${name}: no crew code fetched (it draws no crew; ${crewReqs.length})`);
  const inView = Object.entries(R.first).filter(([k, at]) => at > R.lift && at <= R.still && !PLAY.some((re) => re.test(k))).map(([k, at]) => `${k} +${Math.round(at - R.lift)} ms`);
  if (R.moved) console.log(`      ${name}: the overview's move ended ${Math.round(R.still - R.lift)} ms after the lift; drawn first as the view came onto it: ${inView.join(', ') || 'none'}`);
  const late = Object.entries(R.first).filter(([k, at]) => at > R.still && at - R.still <= WATCH_MS && !PLAY.some((re) => re.test(k))).map(([k, at]) => `${k} +${Math.round(at - R.still)} ms`);
  check(late.length === 0, `${name}: nothing new drawn in the ${WATCH_MS / 1000} s after the ${R.moved ? 'overview\'s move' : 'lift'} (${late.join(', ') || 'none'})`);
  const steps = R.steps.filter(([ms]) => ms <= WATCH_MS);
  for (const [ms, lod, d, was, faded] of steps) console.log(`      ${name}: the paddle-wheeler stepped from her ${was} to her ${lod} level at ${d} m, +${Math.round(ms)} ms (a view, not a load; ${faded ? 'cross-faded' : 'cut'})`);
  if (paddle) check(R.banded > 0, `${name}: the paddle-wheeler is in her draw distance after the ${R.moved ? 'overview\'s move' : 'lift'} (${R.banded} frames)`);
  check(R.unseen.length === 0, `${name}: every frame that gives the paddle-wheeler a level draws her (${R.banded} frames; not drawn: ${R.unseen.map(([ms, l, d]) => `+${ms} ms ${l} ${d} m`).join(', ') || 'none'})`);
  const cuts = steps.filter((s) => !s[4]);
  check(cuts.length === 0, `${name}: every step of the paddle-wheeler's level cross-fades (${steps.length} step(s), ${cuts.length} cut)`);
  const grew = R.grow.filter(([ms, k]) => ms <= WATCH_MS && LOADS.some((re) => re.test(k))).map(([ms, k, m, n]) => `${k} ${m}→${n} +${Math.round(ms)} ms`);
  check(grew.length === 0, `${name}: no load's pipeline draws a third more after the ${R.moved ? 'overview\'s move' : 'lift'} (${[...new Set(grew)].slice(0, 6).join(', ') || 'none'})`);
  check(errors.length === 0, `${name}: no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

try {
  await run('desktop, Lakeside Marina', DESK, 'harbour', { crew: true, marina: 'full' });
  await run('desktop, Off Fannette', DESK, 'fannette', { crew: true, marina: null, paddle: true });
  await run('phone, Lakeside Marina', PHONE, 'harbour', { crew: false, marina: 'lite' });
} finally {
  await browser.close();
}
console.log(fails ? `${fails} check(s) failed` : 'all checks pass');
process.exit(fails ? 1 : 0);
