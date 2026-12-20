// The loading page's still, on the real first paint (tools/loading_shell.py V2_STILL_JS), with the page's modules held back so the
// shell stays as the head script left it: which still a load shows and the caption printed with it.
//   a session's first load      a random still of the device's set, the session key set, the still's own caption (not the lake's)
//   a plain reload (F5)         the saved birthplace's signature (Off Fannette when none is saved), the caption with it
//   ?birth= (a far-start reload with site data blocked) / velia.pickOnLoad   that start's signature, with or without the session key
//   site data blocked           a plain load is always a first one; a load carrying ?birth= shows the signature
//   a phone                     only the phone's stills (the glass boat, Emerald Bay): Emerald Bay at Off Fannette, the glass boat at The narrows
//   ?still= and a test browser  ?still=<id> wins; a test browser keeps the glass boat unless ?still=pick
//   a back/forward restore from the cache runs no head script: the still stays
// Run by `npm run test:pages:v2 -- stillsPick`, or node v2/tests/pages/stillsPick.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const ROWS = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/waters/tahoe-emerald.json'), 'utf8')).stillRows.filter((r) => r.load !== false);   // the loading turn's rows (load: false is a Photobook print only)
const ALL = ROWS.map((r) => r.id), PHONE = ROWS.filter((r) => r.phone).map((r) => r.id);
const SHOT = process.env.STILLS_SHOT_DIR ?? null;   // evidence: the first paint of a reload into Off Fannette
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const BLOCK = () => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('blocked', 'SecurityError'); }, configurable: true }); };
const SAVED = (birthplace) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, birthplace })); } catch { /* blocked */ } };
const CARRY = (v) => { try { sessionStorage.setItem('velia.pickOnLoad', JSON.stringify(v)); } catch { /* blocked */ } };   // init scripts take one serialisable argument, no closures

// the page's own modules never load: the first paint stays as the head script left it
async function open(ctx, qs = '', init = []) {
  const page = await ctx.newPage();
  await page.route(/\.m?js(\?|$)/, (r) => r.abort());
  for (const [f, a] of init) await page.addInitScript(f, a);
  await page.goto(`${BASE}/${qs}`, { waitUntil: 'domcontentloaded' });
  return page;
}
const paint = (page) => page.evaluate(() => {
  const H = document.documentElement.dataset, l = document.querySelector('.lk-plabel'), img = document.querySelector('.lk-still');
  let key = null; try { key = sessionStorage.getItem('velia.stillsSession.v1'); } catch { /* blocked */ }
  return { still: H.still, why: H.stillWhy, key, name: l?.querySelector('b')?.textContent, coords: l?.querySelector('span')?.textContent, places: JSON.parse(l?.dataset.places ?? '{}'), src: img?.getAttribute('src') ?? '',
    preload: document.querySelector('link[rel=preload][as=image]')?.href ?? '' };
});
const captioned = (p, what) => check(!!p.places[p.still] && p.name === p.places[p.still][0] && p.coords === p.places[p.still][1], `${what}: the caption is the still's own (${p.name} | ${p.coords})`);

try {
  { // the person's browser: a session's first load, a plain reload, a start carried
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const a = await paint(await open(ctx, '?seed=1', [[PERSON]]));
    check(a.why === 'first' && ALL.includes(a.still) && a.key === '1', `first load: a random still of the set, the key set (${a.still}, ${a.why}, key ${a.key})`);
    captioned(a, 'first load');
    check(a.src.includes(`load-${a.still}-1920.webp`) && a.preload.includes(`load-${a.still}-1920.webp`), `first load: the image and the one preload are that still (${a.src})`);
    const b = await open(ctx, '?seed=1', [[PERSON]]);   // the same tab's session cannot be shared across pages: reload this page
    await b.reload({ waitUntil: 'domcontentloaded' });
    const bb = await paint(b);
    check(bb.why === 'later' && bb.still === 'emerald', `a plain reload with no saved start: Off Fannette's signature (${bb.still}, ${bb.why})`);
    captioned(bb, 'reload');
    await ctx.close();
  }
  { // a reload into Off Fannette, a reload into The narrows (saved start), each with its caption
    for (const [start, id, name] of [['fannette', 'emerald', 'Emerald Bay'], ['narrows', 'fireworks', 'The narrows'], ['ski-run', 'skirun', 'Off Ski Run'], ['sand-harbor', 'sandharbor', 'Sand Harbor']]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await open(ctx, '?seed=1', [[PERSON], [SAVED, start]]);
      await page.reload({ waitUntil: 'domcontentloaded' });   // the first load set the key; this is the plain reload
      const p = await paint(page);
      check(p.still === id && p.why === 'later', `a reload into ${start}: ${id} (${p.still}, ${p.why})`);
      check(p.name === `${name} · Lake Tahoe` && /^\d+°\d\d′ N \d+°\d\d′ W$/.test(p.coords), `a reload into ${start}: its own caption (${p.name} | ${p.coords})`);
      if (start === 'sand-harbor') {   // its sailboat sits low right: a wide crop keeps the frame's foot, the boat clear above the caption
        const pos = await page.evaluate(() => getComputedStyle(document.querySelector('.lk-still')).objectPosition);
        check(/ 100%$/.test(pos), `a reload into sand-harbor: the still's crop keeps its foot (${pos})`);
      }
      if (start === 'fannette' && SHOT) {
        await page.evaluate(() => { const r = document.getElementById('lk-load'); r.dataset.state = 'company'; });   // the loading page's company state shows the still and its caption
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOT}/off-fannette-reload.png` });
      }
      await ctx.close();
    }
  }
  { // a far-start reload: velia.pickOnLoad carried in sessionStorage (storage open), ?birth= (site data blocked)
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const a = await paint(await open(ctx, '?seed=1', [[PERSON], [CARRY, { pick: 'narrows', go: 'narrows' }]]));
    check(a.still === 'fireworks' && a.why === 'start', `pickOnLoad with no session key: The narrows' signature, not random (${a.still}, ${a.why})`);
    captioned(a, 'pickOnLoad');
    const t = await paint(await open(ctx, '?seed=1', [[PERSON], [CARRY, { pick: 'ski-run', go: 'sail', as: 'tessie' }]]));
    check(t.still === 'tessie' && t.why === 'start', `Dive in on a far pin: the Tessie still (${t.still})`);
    check(t.name === 'Off Baldwin Beach · Lake Tahoe', `the Tessie still is named for where it was shot (${t.name})`);
    await ctx.close();
    const bctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const b = await paint(await open(bctx, '?seed=1&birth=narrows', [[PERSON], [BLOCK]]));
    check(b.still === 'fireworks' && b.why === 'start', `site data blocked, ?birth=narrows: the signature (${b.still}, ${b.why})`);
    captioned(b, 'blocked ?birth=');
    const seen = new Set();
    for (let i = 0; i < 6; i++) { const q = await paint(await open(bctx, '?seed=1', [[PERSON], [BLOCK]])); check(q.why === 'first', `site data blocked, plain load ${i + 1}: always a first load (${q.still})`); seen.add(q.still); }
    check(seen.size > 1, `site data blocked: the plain loads are random (${[...seen].join(', ')})`);
    await bctx.close();
  }
  { // a phone
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: PHONE_UA });
    const seen = new Set();
    for (let i = 0; i < 8; i++) { const p = await paint(await open(ctx, '?seed=1', [[PERSON]])); seen.add(p.still); }
    check([...seen].every((s) => PHONE.includes(s)), `a phone's first loads show only its stills (${[...seen].join(', ')})`);
    const f = await paint(await open(ctx, '?seed=1&birth=fannette', [[PERSON]]));
    check(f.still === 'emerald' && f.why === 'start', `a phone reloading into Off Fannette gets Emerald Bay (${f.still})`);
    check(f.preload.includes('load-emerald-'), `a phone preloads that one still (${f.preload})`);
    const n = await paint(await open(ctx, '?seed=1&birth=narrows', [[PERSON]]));
    check(n.still === 'glassboat', `a phone at The narrows: the glass boat, no fireworks (${n.still})`);
    const d = await paint(await open(ctx, '?seed=1&birth=ski-run', [[PERSON], [CARRY, { pick: 'ski-run', as: 'tessie' }]]));
    check(d.still === 'glassboat', `a phone diving in on a far pin: the glass boat (${d.still})`);
    await ctx.close();
  }
  { // ?still= and the test browser
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const a = await paint(await open(ctx, '?seed=1&birth=narrows&still=rainbow', [[PERSON]]));
    check(a.still === 'rainbow' && a.why === 'override' && a.key == null, `?still=rainbow wins over a carried start, and sets no session key (${a.still}, ${a.why})`);
    captioned(a, '?still=rainbow'); check(a.name === 'Off Rubicon Point · Lake Tahoe', 'the first still carries its own caption, not the lake\'s (the first-still bug)');
    const storm = await paint(await open(ctx, '?still=lightning'));
    captioned(storm, 'lightning');
    check(storm.still === 'lightning' && storm.src.endsWith('load-lightning-1920.webp'), 'the cockpit storm has its own loading picture');
    const u = await paint(await open(ctx, '?seed=1&still=nope&birth=narrows', [[PERSON]]));
    check(u.still === 'fireworks', `an unknown ?still= is ignored (${u.still})`);
    const w = await paint(await open(ctx, '?seed=1&birth=narrows'));   // a test browser: webdriver is true
    check(w.still === 'glassboat' && w.why === 'auto' && w.key == null, `a test browser keeps the glass boat (${w.still}, ${w.why})`);
    const p = await paint(await open(ctx, '?seed=1&birth=narrows&still=pick'));
    check(p.still === 'fireworks' && p.why === 'start', `?still=pick runs the real rule in a test browser (${p.still})`);
    await ctx.close();
  }
  { // a back/forward restore
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await open(ctx, '?seed=1', [[PERSON]]);
    const a = await paint(page);
    let persisted = false;
    await page.evaluate(() => addEventListener('pageshow', (e) => { window.__persisted = e.persisted; }));
    await page.goto('about:blank'); await page.goBack({ waitUntil: 'domcontentloaded' });
    persisted = await page.evaluate(() => window.__persisted === true).catch(() => false);
    const b = await paint(page);
    if (persisted) check(b.still === a.still && b.why === a.why, `a cache restore keeps the still it had (${a.still} → ${b.still})`);
    else console.log(`SKIP  a cache restore: this browser did not restore from the back/forward cache (${a.still} → ${b.still}, ${b.why}); the head script has no pageshow hook (v2/tests/load-stills.test.mjs)`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
