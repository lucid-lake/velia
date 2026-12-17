// The page tests' shared harness: one Chrome, a booted page per case on the test clock (?testclock=1, v2/engine/frameDriver.js),
// bounded named waits, and checks that report. Sim time moves only when the test says so, so a loaded machine makes a run
// slower in wall time but never changes what a check sees.
//   import { harness } from './lib/harness.mjs';
//   const h = await harness();                                   // Chrome launched; LAKESHORE_BASE or --base names the server
//   const t = await h.boot({ viewport: [1280, 720], query: 'mode=sail&hour=13&seed=1', ready: () => window.__velia.m4?.ui });
//   await t.sailFor(2.5);                                        // 2.5 s of test time: 75 frames of 1/30 s, each one settled
//   await t.until(() => window.__velia.sea.state.mode === 'anchor', null, { what: 'the anchor down', within: 20 });
//   const n = await t.eval(() => window.__velia.boat.state.mainSheet, null, 'the main sheet');
//   h.check(n < 0.5, 'the main is in');  h.budget(ms, 1.5, 'the chart draw');  await t.close();  h.done();
// Waits and evaluates:
//   t.eval(fn, arg, what, { ms })   page.evaluate with a step budget (a hung page fails that step by name, never the whole run);
//                                   t.page.evaluate has the same budget, named by the function's first characters, and every
//                                   other Playwright wait on t.page (click, waitForFunction) times out at STEP_MS
//   t.wait(ms)                      ms of test time (t.sailFor(ms / 1000)): the frames a fixed wall wait used to hope for
//   t.pause(ms)                     ms of test time and at least ms of wall time: for what runs on the wall clock (CSS, timers,
//                                   the pointer) beside what runs on the test frames (the sim, the chart's loop: frameDriver side)
//   t.until(pred, arg, { what, within, timeout, step, alsoWall })
//                                   polls pred in the page; between polls it sails `step` s (0.1 by default) of test time
//                                   (alsoWall: each step also waits its own wall time, as pause() does: music, CSS, timers).
//                                   pred's value comes back through page.evaluate: a function, a DOM node or a service object
//                                   reads as undefined (falsy), so end a predicate on a boolean (!!x), never on the object itself.
//                                   within: the test-time budget (s; a sim-paced wait), timeout: the wall budget (ms; loads,
//                                   module imports, the GPU). Throws "until <what>: ..." with the last snapshot of the page.
//   t.sailFor(s)                    __velia.advance(s): s seconds of test time (wall budget: STEP_MS + SAIL_MS_PER_S per test
//                                   second: a frame rate down to 3 fps on a loaded machine)
//   t.reload()                      reloads the page and boots it to the same ready
//   t.booted(what, ready, arg)      after the page reloaded itself: the test clock back, the first frame, then ready
//   h.maybe(promise, what)          for an optional step: resolves its value, or logs a WARN with the elapsed time and resolves null
// Frame times: t.frameStats() reads the hook's cpu p50/p95 as tagged values; only h.budget() and h.ceiling() take them (a
// comparison or arithmetic on one throws). budget(v, limit, what): a wall-clock time is reported, not gated, unless the suite
// runs --strict (LAKESHORE_STRICT=1). ceiling(v, limit, what): a coarse bound that gates always, set many times over the
// budget so a loaded machine still meets it (it catches a draw gone wrong, not a slow Mac); gate the real cost on work counts.
// The page's crash and close fail the step in flight at once.
import { launchChrome } from '../../../../tools/lib/serve.mjs';

const STRICT = process.env.LAKESHORE_STRICT === '1';
const STEP_MS = 60_000;                                     // the default wall budget of one evaluate or wait
const SAIL_MS_PER_S = 10_000;                              // the wall budget of one second of test time (30 frames)
const BOOT_MS = 300_000;                                    // a cold page on a loaded GPU: shaders, terrain, models
// a returning player: the first-visit lines seen, and a free flight the glider's last pick (a first visit's is The Narrows' ring run:
// the pages that check it start with no settings)
export const SEEN = { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' };

// a frame time: readable as text, refused as a number (only budget() unwraps it)
const FRAME_MS = Symbol('frame ms');
export function frameMs(v) {
  return { [FRAME_MS]: v, toString: () => (v == null ? 'n/a' : `${v.toFixed(3)} ms`), valueOf() { throw new Error('a frame time is a budget, not a check: pass it to budget()'); } };
}

const snap = (v) => { try { return JSON.stringify(v)?.slice(0, 400); } catch { return String(v).slice(0, 400); } };
const withBudget = (p, ms, what, abort) => new Promise((ok, no) => {
  const timer = setTimeout(() => no(new Error(`${what}: no answer in ${(ms / 1000).toFixed(0)} s`)), ms);
  const off = abort((e) => { clearTimeout(timer); no(new Error(`${what}: ${e}`)); });
  p.then((v) => { clearTimeout(timer); off(); ok(v); }, (e) => { clearTimeout(timer); off(); no(e); });
});

// the polling core, on any `evaluate(fn, arg)` and `sail(s)` (the self-test drives it with fakes, the page with the real page)
export async function pollUntil({ evaluate, sail, pred, arg, what, within = Infinity, timeout = STEP_MS, step = 0.1, now = () => Date.now() }) {
  if (!what) throw new Error('until needs { what }: the step\'s name');
  const t0 = now();
  let sailed = 0, last;
  for (;;) {
    last = await evaluate(pred, arg);
    if (last) return last;
    const wall = now() - t0;
    if (sailed >= within || wall >= timeout) {
      const why = sailed >= within ? `not within ${within} s of test time` : `not within ${(timeout / 1000).toFixed(0)} s of wall time`;
      throw new Error(`until ${what}: ${why} (sailed ${sailed.toFixed(2)} s, ${(wall / 1000).toFixed(1)} s wall; last ${snap(last)})`);
    }
    if (sail) { await sail(step); sailed += step; } else await new Promise((r) => setTimeout(r, 50));
  }
}

export async function harness({ base = null, args = process.argv.slice(2) } = {}) {
  const BASE = base ?? (args.includes('--base') ? args[args.indexOf('--base') + 1] : process.env.LAKESHORE_BASE);
  if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
  const browser = await launchChrome(['--mute-audio']);
  let fails = 0, passes = 0;
  const t0 = Date.now();
  const h = {
    BASE, browser,
    check(ok, what) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (ok) passes++; else fails++; return !!ok; },
    budget(value, limit, what) {
      const v = value && typeof value === 'object' && FRAME_MS in value ? value[FRAME_MS] : value;
      if (v == null) { console.log(`time: ${what}: n/a (budget ${limit} ms)`); return true; }
      const msg = `${what}: ${v.toFixed(3)} ms (budget ${limit} ms)`;
      if (STRICT) return h.check(v < limit, msg);
      console.log(`${v < limit ? 'time' : 'over budget, not gated (--strict on a quiet machine)'}: ${msg}`);
      return true;
    },
    ceiling(value, limit, what) {
      const v = value && typeof value === 'object' && FRAME_MS in value ? value[FRAME_MS] : value;
      return h.check(v != null && v < limit, `${what}: ${v == null ? 'n/a' : v.toFixed(3)} ms (coarse ceiling ${limit} ms)`);
    },
    async maybe(p, what) {
      const s = Date.now();
      try { return await p; } catch (e) { console.log(`WARN  ${what}: ${String(e?.message ?? e).split('\n')[0]} (after ${((Date.now() - s) / 1000).toFixed(1)} s)`); return null; }
    },
    // a page on the test clock, booted to `ready` (a page predicate; the hook's ready and __velia.advance first)
    async boot({ viewport = [1280, 720], query = '', ready = null, readyArg = null, settings = SEEN, person = false, context = {}, init = [], cdp = null, warm = 0.5 } = {}) {
      const ctx = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, ...context });
      const page = await ctx.newPage();
      const session = cdp ? await ctx.newCDPSession(page) : null;
      if (session) await cdp(session);
      const errors = [], aborts = new Set();
      page.on('pageerror', (e) => errors.push(String(e)));
      const lost = (why) => () => { for (const a of aborts) a(why); };
      page.on('crash', lost('the page crashed')); page.on('close', lost('the page closed'));
      const abort = (fn) => { aborts.add(fn); return () => aborts.delete(fn); };
      page.setDefaultTimeout(STEP_MS);
      const evaluate = page.evaluate.bind(page);
      page.evaluate = (fn, arg) => withBudget(evaluate(fn, arg), STEP_MS, `evaluate ${String(fn).replace(/\s+/g, ' ').slice(0, 60)}`, abort);
      if (person) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
      if (settings) await page.addInitScript((s) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(s)); } catch { /* blocked */ } }, settings);
      for (const [fn, a] of init) await page.addInitScript(fn, a);
      const t = {
        page, ctx, cdp: session, errors,
        eval: (fn, arg = null, what = 'evaluate', { ms = STEP_MS } = {}) => withBudget(evaluate(fn, arg), ms, what, abort),
        sailFor: (s) => withBudget(evaluate((x) => window.__velia.advance(x), s), STEP_MS + s * SAIL_MS_PER_S, `sail ${s} s`, abort),
        wait: (ms) => t.sailFor(ms / 1000),
        pause: (ms) => Promise.all([t.sailFor(ms / 1000), new Promise((r) => setTimeout(r, ms))]),
        until: (pred, arg = null, { alsoWall = false, ...o } = {}) => pollUntil({
          evaluate: (f, a) => t.eval(f, a, `until ${o.what}`), sail: (s) => (alsoWall ? t.pause(s * 1000) : t.sailFor(s)), pred, arg, ...o }),
        frameStats: async () => { const s = await t.eval(() => window.__velia.stats(), null, 'frame stats'); return { frames: s.frames, cpuP50: frameMs(s.cpuMs.p50), cpuP95: frameMs(s.cpuMs.p95) }; },
        close: () => ctx.close(),
      };
      // t.booted(what, ready): a loaded page (the first, or one the page reloaded itself: its URL keeps ?testclock=1) to its ready
      t.booted = async (what, rdy = ready, rdyArg = readyArg) => {
        await withBudget(page.waitForFunction(() => typeof window.__velia?.advance === 'function', null, { timeout: BOOT_MS }), BOOT_MS, `${what}: the test clock`, abort);
        await t.until(() => window.__velia.ready === true, null, { what: `${what}: the first frame`, timeout: BOOT_MS, step: 1 / 30 });
        if (rdy) await t.until(rdy, rdyArg, { what: `${what}: ready`, timeout: BOOT_MS, step: 1 / 30 });
        if (warm) await t.sailFor(warm);
      };
      t.reload = async () => { await withBudget(page.reload({ waitUntil: 'load', timeout: BOOT_MS }), BOOT_MS, 'reload: load', abort); await t.booted('reload'); };
      const sep = query ? '&' : '';
      await withBudget(page.goto(`${BASE}/?${query}${sep}testclock=1`, { waitUntil: 'load', timeout: BOOT_MS }), BOOT_MS, 'boot: load', abort);
      await t.booted('boot');
      return t;
    },
    async done() {
      await browser.close().catch(() => {});
      console.log(`\n${fails ? `${fails} failed` : 'all passed'} (${passes} passed, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      process.exit(fails ? 1 : 0);
    },
    get fails() { return fails; },
  };
  return h;
}
