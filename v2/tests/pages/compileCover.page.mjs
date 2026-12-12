// The load's measured quirks on the real v2 page (engine/loadQuirks.js; src/core/features.js compileCover and sceneMsaa):
//   held-compiler (?profile=quirks:held-compiler, as the frames set it on Safari with a cold shader cache): the home card waits for
//     every group of the build order and the glider's (its chunk started by the cover, however the quirk was set), and its shader
//     count reads the same groups: never N/N while one of them is still to build; the card's bar weighs the shaders as the wait
//   msaa-per-sample (?profile=quirks:msaa-per-sample, as the probe sets it on Safari): one sample count at every level, L0 at 1x, a
//     live level step switches nothing and builds no second set
// Run by `npm run test:pages:v2`, or node v2/tests/pages/compileCover.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };

const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  // held-compiler: the card's wait and its count, sampled every frame until the first view opens
  {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
    await p.addInitScript(() => {
      window.__cover = [];
      const tick = () => {
        const V = window.__velia, fv = V?.firstView;
        if (fv?.started) {
          const it = fv.items().find((x) => x.name === 'pipelines') ?? null, g = V._stats().pipelines.groups;
          window.__cover.push({ open: fv.open, it, waiting: Object.keys(g).filter((k) => k !== 'core' && !g[k].ready), glider: !!g.glider });
          if (fv.open) return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await p.goto(`${BASE}/?hour=13&seed=1&profile=quirks:held-compiler`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__velia?.firstView?.open, null, { timeout: 240000 });
    const r = await p.evaluate(() => { const g = window.__velia._stats().pipelines.groups; return { s: window.__cover, fv: window.__velia.firstView.state(), groups: g, total: Object.values(g).reduce((a, x) => a + x.n, 0), cover: document.documentElement.dataset.fCompileCover }; });
    const counted = r.s.filter((x) => !x.open && x.it);
    const lied = counted.filter((x) => x.it.done >= x.it.total && x.waiting.length);
    const last = counted.at(-1)?.it;
    check(r.cover === 'card', `the cover is the card's (data-f-compile-cover ${r.cover})`);
    check(r.fv.why === 'ready' && r.groups.glider?.ready === true && Object.entries(r.groups).every(([, x]) => x.ready), `the card opened on ready with every group built, the glider's too (${r.fv.why}, ${r.fv.ms} ms; waiting ${JSON.stringify(Object.keys(r.groups).filter((k) => !r.groups[k].ready))})`);
    check(counted.length > 0 && lied.length === 0, `the shader count never reads done while a group is still building (${counted.length} frames counted, ${lied.length} at N/N early${lied[0] ? `: ${lied[0].it.done}/${lied[0].it.total} waiting ${lied[0].waiting.join(' ')}` : ''})`);
    check(!!last && last.total === r.total, `the count's whole is every pipeline the wait builds: ${last?.done}/${last?.total} against ${r.total} declared`);
    check(errors.length === 0, `no page error (${errors.join('; ')})`);
    await p.close();
  }

  // msaa-per-sample: every level at 1x, no second set, no switch
  {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(`${BASE}/?hour=13&seed=1&diag=1&quality=0&profile=quirks:msaa-per-sample`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
    await p.waitForTimeout(2000);
    const a = await p.evaluate(() => ({ st: window.__velia.stats(), q: window.__velia.quality.state }));
    check(a.q.level === 0 && a.st.msaa === 1 && a.q.msaa.one === true && JSON.stringify(a.q.msaa.counts) === '[1]', `L0 draws at 1x, one count declared (level L${a.q.level}, MSAA ${a.st.msaa}, counts ${JSON.stringify(a.q.msaa.counts)}, one ${a.q.msaa.one})`);
    for (const k of [2, 0]) {
      await p.evaluate((k) => window.__velia.quality.set(k), k);
      await p.waitForTimeout(1200);
      const r = await p.evaluate(() => ({ st: window.__velia.stats(), q: window.__velia.quality.state }));
      check(r.q.level === k && r.st.msaa === 1 && r.q.msaa.want === 1 && r.q.msaa.switches.length === 0 && Object.keys(r.q.msaa.background).length === 0 && r.st.errors.length === 0,
        `L${k}: still 1x (want ${r.q.msaa.want}), no switch, no background set (${JSON.stringify(r.q.msaa.background)}), no error`);
    }
    await p.close();
  }
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
