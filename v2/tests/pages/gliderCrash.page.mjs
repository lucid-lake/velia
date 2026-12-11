// The glider's crash on the real page (live, not a capture), at Zephyr Cove:
//   crowns     the forest's trees read back for the crowns a wing meets; at a tall tree's stem the surface is its drawn top (within 3 m)
//   the pines  a low pass at W full into a stand: the crash, the wind cut, the replay from a tripod clear of the surface and beside the
//              line (not high over it), the word across the screen on one line (the longest word too, at 1280 and 390 px wide); the open
//              keys panel steps aside from the contact until the card goes; a key skips the replay; the card: the word, one line, one
//              tip, Try again (focused), Launch, Menu, the keys panel still aside (the card stands where it hangs), back once aloft
//   R          aloft within 0.6 s, back on the line, the hands live; Space on the card's Try again and the pad's A do the same
//   Reduce Motion  no replay: a plain cut to the still tripod with the word, then the card
// Run by `npm run test:pages:v2 -- gliderCrash` (LAKESHORE_BASE set), or node v2/tests/pages/gliderCrash.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const SEEN = () => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true })); sessionStorage.setItem('seeded', '1'); } } catch {} };
const PAD = () => {
  const pad = { axes: [0, 0, 0, 0], down: new Set() };
  window.__pad = pad;
  navigator.getGamepads = () => [{ id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [...pad.axes],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.down.has(i), value: pad.down.has(i) ? 1 : 0 })) }];
};
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const G = (page) => page.evaluate(() => window.__velia.played.get('glider').stats());
async function open({ reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log(`pageerror ${e}`); });
  await page.addInitScript(PERSON); await page.addInitScript(SEEN); await page.addInitScript(PAD);
  await page.goto(`${BASE}/?${Q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.click('#lk-load .lk-ledger [data-vb=glider]'); await page.waitForTimeout(400);
  await page.click('#lk-load .lk-links .lk-go');
  await page.waitForFunction(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return g?.state === 'aloft' && g.trees > 0; }, null, { timeout: 60000 });
  await page.locator('canvas').first().click({ position: { x: 640, y: 360 } }).catch(() => {});
  return { ctx, page, errors };
}
// a pass at W full from 160 m out into a stand whose crowns stand 22 m or more, 5 m under their top: → the place
const intoPines = (page) => page.evaluate(() => {
  const G = window.__velia.played.get('glider'), h = (x, z) => window.__velia.terrain.field.height(x, z), s = (x, z) => G.surface(x, z), c0 = G.stats().craft;
  const clear = (x, z, dx, dz, len, y) => { for (let d = 0; d < len; d += 5) if (s(x + dx * d, z + dz * d) > y - 4) return false; return true; };
  for (let r = 150; r < 3000; r += 60) for (let a = 0; a < 6.28; a += 0.15) {
    const x = c0.x + r * Math.cos(a), z = c0.z + r * Math.sin(a), top = s(x, z), g = h(x, z);
    if (g < 5 || top - g < 22) continue;
    for (let b = 0; b < 6.28; b += 0.4) { const dx = Math.cos(b), dz = Math.sin(b), y = top - 5; if (!clear(x - dx * 160, z - dz * 160, dx, dz, 140, y)) continue;
      const p = { x: x - dx * 160, y: y + 1, z: z - dz * 160, heading: Math.atan2(dx, -dz) };
      G.place(p); G.hold(['KeyW']); return p; }
  }
  return null;
});
const crashed = (page) => page.waitForFunction(() => window.__velia.played.get('glider').stats().state === 'crash', null, { timeout: 30000, polling: 16 });
const cardOn = (page, ms = 20000) => page.waitForFunction(() => document.getElementById('lk-end')?.dataset.on != null, null, { timeout: ms, polling: 16 }).then(() => true, () => false);
const aloftIn = async (page, press) => { const t0 = Date.now(); await press(); await page.waitForFunction(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { timeout: 3000, polling: 16 }).catch(() => {}); return Date.now() - t0; };

try {
  {
    const { ctx, page, errors } = await open();
    // the crowns: the forest's own records, a tall tree's drawn top at its stem
    const crowns = await page.evaluate(async () => {
      const G = window.__velia.played.get('glider'), c0 = G.stats().craft, r = await window.__velia.forest.readTrees(), f = new Float32Array(r.buffer), out = [];
      for (let q = 0; q < r.length / 4 && out.length < 60; q++) {
        const bits = r[4 * q + 3], h = (bits & 1023) / 10, layer = (bits >>> 18) & 15;
        if (!((bits >>> 23) & 1) || (bits >>> 22) & 1 || layer === 5 || h < 14 || Math.hypot(f[4 * q] - c0.x, f[4 * q + 1] - c0.z) > 2500) continue;
        out.push(G.surface(f[4 * q], f[4 * q + 1]) - (f[4 * q + 2] + h - (0.25 + 0.015 * h)));
      }
      return { n: G.stats().trees, d: out };
    });
    const within = crowns.d.filter((d) => d >= -0.05 && d <= 3).length;
    check(crowns.n > 10000 && crowns.d.length >= 30 && within / crowns.d.length >= 0.8, `the crowns from the forest's ${crowns.n} records: ${within} of ${crowns.d.length} tall stems within 3 m of their drawn top`);
    // into the pines, the keys panel open (it stays as the player left it)
    if (!(await page.evaluate(() => !!document.getElementById('lk-help')?.checkVisibility()))) await page.keyboard.press('h');
    check(await page.evaluate(() => !!document.getElementById('lk-help')?.checkVisibility()), 'the keys panel open before the crash');
    const p = await intoPines(page);
    check(!!p, `a stand found (${JSON.stringify(p)})`);
    await crashed(page);
    let s = await G(page);
    check(s.end.cause === 'trees' && s.end.kind === 'trees' && s.sound.cut === 1 && s.crash.word === 'In the pines', `in the pines: the crash, the wind cut (${JSON.stringify({ cause: s.end.cause, cut: s.sound.cut, word: s.crash.word })})`);
    const aside = await page.waitForFunction(() => !document.getElementById('lk-help')?.checkVisibility(), null, { timeout: 300, polling: 16 }).then(() => true, () => false);
    check(aside, 'the keys panel steps aside at the contact');
    await page.waitForFunction(() => window.__velia.played.get('glider').stats().crash.phase === 'replay', null, { timeout: 3000, polling: 16 });
    await page.waitForTimeout(1500);
    const rep = await page.evaluate(() => {
      const G = window.__velia.played.get('glider'), st = G.stats(), c = st.crash, w = document.querySelector('#lk-crashword span');
      return { c, gap: c.tripod[1] - G.surface(c.tripod[0], c.tripod[2]), over: c.tripod[1] - st.end.at.y, word: w?.textContent, on: document.getElementById('lk-crashword')?.dataset.on != null,
        oneLine: w.getBoundingClientRect().height < 1.3 * parseFloat(getComputedStyle(w).fontSize), help: !!document.getElementById('lk-help')?.checkVisibility() }; });
    check(rep.c.phase === 'replay' && rep.gap >= 1 && rep.on && rep.word === 'In the pines' && rep.oneLine,
      `the replay from a tripod ${rep.gap.toFixed(1)} m over the surface, the word across it on one line (${rep.word})`);
    check(rep.over <= 42, `the tripod beside the line, ${rep.over.toFixed(1)} m over the contact (not behind and high)`);
    check(!rep.help, 'the keys panel still aside in the replay');
    // the longest word on one line, inside the screen, at 1280 and at 390 px wide
    for (const w of [1280, 390]) {
      await page.setViewportSize({ width: w, height: w === 390 ? 844 : 720 });
      const long = await page.evaluate(async () => {
        const { createCrashWord } = await import('/ui/crashWord.js'), word = createCrashWord({ doc: document });
        word.show('Sink behind the ridge'); await new Promise((r) => setTimeout(r, 100));
        const sp = word.el.firstChild, r = sp.getBoundingClientRect(), f = parseFloat(getComputedStyle(sp).fontSize); word.el.remove();
        return { h: r.height, f, l: r.left, r: r.right, vw: innerWidth };
      });
      check(long.h < 1.3 * long.f && long.l >= 15 && long.r <= long.vw - 15, `${w} px: "Sink behind the ridge" on one line at ${long.f.toFixed(0)} px (${long.l.toFixed(0)}–${long.r.toFixed(0)} of ${long.vw})`);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    const t0 = Date.now();
    await page.keyboard.press('x');
    check(await cardOn(page, 4000) && Date.now() - t0 < 2500, `a key skips the replay: the card in ${Date.now() - t0} ms`);
    await page.waitForTimeout(800);
    const card = await page.evaluate(() => ({ t: document.querySelector('#lk-end h2').textContent, ln: document.querySelector('#lk-end .ln').textContent, tp: document.querySelector('#lk-end .tp').textContent,
      b: [...document.querySelectorAll('#lk-end .bt button')].map((b) => b.textContent), focus: document.activeElement?.textContent, word: document.getElementById('lk-crashword')?.dataset.on != null }));
    check(card.t === 'In the pines' && /^You clipped the crowns at \d+ km\/h\.$/.test(card.ln) && /15 m over the crowns/.test(card.tp) && card.b.join() === 'Try again,Launch,Menu' && card.focus === 'Try again' && !card.word,
      `the card: ${JSON.stringify(card)}`);
    check(await page.evaluate(() => !document.getElementById('lk-help')?.checkVisibility()), 'the keys panel still aside with the card');
    // R: aloft within 0.6 s, back on the line, the hands live
    const ms = await aloftIn(page, () => page.keyboard.press('r'));
    s = await G(page);
    check(ms <= 600 && s.state === 'aloft' && Math.hypot(s.craft.x - p.x, s.craft.z - p.z) < 60 && s.crash.phase === 'off' && s.sound.cut === 0, `R: aloft in ${ms} ms, ${Math.hypot(s.craft.x - p.x, s.craft.z - p.z).toFixed(1)} m from the line's start`);
    await page.evaluate(() => window.__velia.played.get('glider').hold(['KeyD']));
    await page.waitForTimeout(800);
    s = await G(page);
    check(s.craft.bank > 3, `the hands live at once (bank ${s.craft.bank}°)`);
    check(await page.evaluate(() => !!document.getElementById('lk-help')?.checkVisibility()), 'the keys panel back once aloft');
    // Space on the focused Try again, then the pad's A
    await page.evaluate(() => window.__velia.played.get('glider').hold(['KeyW']));
    await crashed(page);
    // the card up and its Try again focused (a crash over 80 km/h into the trees cuts to it at contact; a slower one skips its replay)
    const up = () => document.getElementById('lk-end')?.dataset.on != null;
    await page.waitForFunction(() => window.__velia.played.get('glider').stats().crash.phase === 'replay'
      || document.getElementById('lk-end')?.dataset.on != null, null, { timeout: 3000, polling: 16 });
    if (!(await page.evaluate(up))) await page.keyboard.press('x');
    const again = () => document.activeElement?.matches?.('#lk-end .again');
    const focused = await cardOn(page, 4000) && await page.waitForFunction(again, null, { timeout: 2000, polling: 16 }).then(() => true, () => false);
    check(focused, 'the card up, its Try again focused');
    const ms2 = await aloftIn(page, () => page.keyboard.press('Space'));
    const after = await page.evaluate(() => { const s = window.__velia.played.get('glider').stats(); return { state: s.state, phase: s.crash.phase, card: document.getElementById('lk-end')?.dataset.on != null }; });
    check(ms2 <= 800 && after.state === 'aloft', `Space on Try again: aloft in ${ms2} ms (${JSON.stringify(after)})`);
    await page.evaluate(() => window.__velia.played.get('glider').hold(['KeyW']));
    await crashed(page);
    await page.waitForTimeout(700);
    const ms3 = await aloftIn(page, async () => { await page.evaluate(() => window.__pad.down.add(0)); await page.waitForTimeout(80); await page.evaluate(() => window.__pad.down.delete(0)); });
    check(ms3 <= 800 && (await G(page)).state === 'aloft', `the pad's A: aloft in ${ms3} ms`);
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ reduced: true });
    const p = await intoPines(page);
    await crashed(page);
    const phases = new Set();
    for (let i = 0; i < 30; i++) { phases.add((await G(page)).crash.phase); await page.waitForTimeout(100); }
    const word = await page.evaluate(() => document.querySelector('#lk-crashword span')?.textContent);
    check(!!p && phases.has('still') && !phases.has('replay') && word === 'In the pines', `Reduce Motion: no replay, the still tripod with the word (${[...phases].join(', ')})`);
    check(await cardOn(page, 4000), 'then the card');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
process.exit(fails ? 1 : 0);
