// The air pack on the real page (living/airPack.js, ui/airLoading.js, living/plugins/glider.js): the glider's code loads on its first
// pick, behind the loading screen in the veil, and air mode left gives its GPU memory back.
//   desktop, Off Fannette, the first card: no file of the pack (gliderPlay.js's import graph less the boot's, read from the source) is
//            fetched before the pick; Glider and Launch with the line dropping once (the chunk's first request fails) and the next
//            held 1.5 s: the loading screen shows the voyage line and its caption and lists the courses with their medals (a gold
//            set on The Narrows), the caption says it tries again, the bar moves on
//            between two looks 0.4 s apart, the glider is ready (its import tried again): standing on the hill's ramp (the hang glider's
//            launch, sim/hillLaunch.js) or flying, the screen is gone once the veil is up
//   then T back to the boat: the wing's GPU buffers are given back (none labelled glider live) and the page's live GPU bytes are
//            within 10 MB of the boat's before the pick (createBuffer, createTexture and destroy counted from the page's first script),
//            less the towns' mask; air mode left drops the land-use map (render/towns.js dropLand): the base mask streams back, is
//            bound, and the joined buffer goes a second later, so one mask buffer is live again within a few seconds
//   the air drape (render/ground.js loadDrape): bound in flight; back on the boat its records off and its array freed
//   node tools/dist-smoke.mjs dist-v2 --air runs the timing section against hashed assets with production cache headers.
//   a 50 Mbit/s line (20 ms latency, no cache): the first pick to the glider ready under a lifted veil within AIR_PACK.firstS
//            (a budget: strict only), then the air drape whole on the same line (its time logged); a reload (the browser's cache) and a
//            pick again within AIR_PACK.cachedS (a budget)
// Run by `npm run test:pages:v2 -- airPack` (LAKESHORE_BASE set), or node v2/tests/pages/airPack.page.mjs --base http://127.0.0.1:<port>
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness, SEEN } from './lib/harness.mjs';
import { AIR_STILLS } from '../../ui/airLoading.js';
import { AIR_PACK } from '../../living/airPack.js';
import { DRAPE, drapeGpuBytes } from '../../terrain/photo.js';

const h = await harness();
const { check } = h;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), V2 = resolve(ROOT, 'v2');
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const MB = 1e6;

// a module's imports (relative paths: static, and with dyn its dynamic ones too), resolved to absolute files
const IMPORT = /^\s*(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]|\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/gm;
const importsOf = (file, dyn) => [...readFileSync(file, 'utf8').matchAll(IMPORT)]
  .filter((m) => dyn || !m[3]).map((m) => resolve(dirname(file), m[1] ?? m[2] ?? m[3])).filter((f) => existsSync(f) && /\.(m?js|json)$/.test(f));
const closure = (starts, { dyn = false, stop = null } = {}) => {
  const set = new Set();
  const walk = (f) => { if (set.has(f) || f === stop) return; set.add(f); if (/\.m?js$/.test(f)) for (const g of importsOf(f, dyn)) walk(g); };
  for (const s of starts) walk(s);
  return set;
};
// the pack: what only the glider's chunk brings (its static graph less everything the page reaches without it, lazy chunks too)
const CHUNK = resolve(V2, 'living/gliderPlay.js');
const rest = closure([resolve(V2, 'start.js'), resolve(V2, 'ui/loading.js')], { dyn: true, stop: CHUNK });
const PACK = [...closure([CHUNK])].filter((f) => !rest.has(f));
// a request's file on the private Vite (root v2/; files outside it as /@fs/<absolute path>)
const fileOf = (url) => { const p = decodeURIComponent(new URL(url).pathname); return p.startsWith('/@fs/') ? p.slice(4) : resolve(V2, `.${p}`); };
const inPack = (urls) => { const P = new Set(PACK); return [...new Set(urls.map(fileOf))].filter((f) => P.has(f)); };

// the page's live GPU bytes, from its first script: every buffer and texture made, less those destroyed; by label prefix too
const GPU_BYTES = () => {
  const live = new Map(), D = globalThis.GPUDevice?.prototype, B = globalThis.GPUBuffer?.prototype, T = globalThis.GPUTexture?.prototype;
  if (!D) return;
  const texBytes = (d) => {
    const s = d.size, w = s.width ?? s[0], hh = s.height ?? s[1] ?? 1, l = s.depthOrArrayLayers ?? s[2] ?? 1;
    return w * hh * l * 4 * (d.sampleCount ?? 1) * (d.mipLevelCount > 1 ? 1.34 : 1);
  };
  const wrap = (name, bytes) => { const f = D[name]; D[name] = function (d) { const o = f.call(this, d); live.set(o, [d.label ?? '', bytes(d)]); return o; }; };
  wrap('createBuffer', (d) => d.size); wrap('createTexture', texBytes);
  for (const P of [B, T]) { const f = P.destroy; P.destroy = function () { live.delete(this); return f.call(this); }; }
  window.__gpuCount = (label) => { let n = 0; for (const [l] of live.values()) if (l === label) n++; return n; };
  window.__gpuBytes = (prefix = '') => { let n = 0; for (const [label, b] of live.values()) if (label.startsWith(prefix)) n += b; return n; };
};
const veilUp = () => { const v = document.querySelector('body > div[data-veil="page"]'); return !v || +getComputedStyle(v).opacity < 0.05; };
// ready: the pack loaded and the craft live, on the ramp (a hill launch) or flying (any other start)
const ready = () => { const V = window.__velia; return V.played.as === 'glider' && ['stand', 'aloft'].includes(V.played.get('glider')?.stats?.().state); };
// the first pick stands on a hill launch's ramp until the run: start it, as a held W does (gliderHands does the same)
const flying = () => {
  const V = window.__velia, g = V.played.as === 'glider' ? V.played.get('glider') : null, st = g?.stats?.().state;
  if (st === 'stand') g.runNow();
  return st === 'aloft';
};
const bootDesk = (extra = {}) => h.boot({ viewport: [1280, 720], query: Q, person: true, init: [[GPU_BYTES]], ...extra,
  ready: () => document.getElementById('lk-load')?.dataset.state === 'home' && !!document.querySelector('#lk-load .lk-ledger [data-vb=glider]') });
// the first card's Glider, then Launch
const pickOnCard = async (t) => { await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.page.click('#lk-load .lk-links .lk-go'); };

try {
  const has = (end) => PACK.some((f) => f.endsWith(end));
  check(PACK.length > 20 && has('living/gliderPlayer.js') && has('render/glider.js'), `the pack in source: ${PACK.length} files, the player and the wing among them`);
  const built = process.argv.includes('--built');
  if (!built) {
    const fetched = [];
    const t = await bootDesk({ settings: { ...SEEN, glider: 'hang', gliderBests: { 'narrows:hang': 72.1 } } });   // a gold won on The Narrows
    t.page.on('request', (r) => fetched.push(r.url()));
    const early = inPack(await t.eval(() => performance.getEntriesByType('resource').map((e) => e.name), null, 'the boot\'s requests'));
    check(early.length === 0, `no file of the pack fetched before the first pick (${early.slice(0, 3).join(', ') || 'none'})`);
    // the gliderPlay chunk: its first request fails (the line dropped), the next is held 1.5 s
    let tries = 0;
    await t.page.route(/gliderPlay[^/]*\.js/, async (r) => { tries++; if (tries === 1) return r.abort('internetdisconnected'); await new Promise((ok) => setTimeout(ok, 1500)); return r.continue(); });
    await t.eval(() => window.__velia.advance(1 / 30), null, 'a frame');
    const sail0 = await t.eval(() => window.__gpuBytes() - window.__gpuBytes('towns-mask'), null, 'the boat\'s GPU bytes');
    await pickOnCard(t);
    // the picture from the veil's first frame: the craft's print (its inlined copy at once), never a bare navy screen
    await t.until(() => !!window.__velia.airLoading()?.still, null, { what: 'the still up', within: 0.5, step: 1 / 60, alsoWall: true });
    const pic0 = await t.eval(() => new Promise((ok) => requestAnimationFrame(() => {
      const el = document.querySelector('body > div[data-veil="page"] .lk-air'), p = el?.querySelector('.lk-air-pic');
      ok({ L: window.__velia.airLoading(), op: el ? +getComputedStyle(el).opacity : 0, bg: p ? getComputedStyle(p).backgroundImage.slice(0, 30) : '', place: el?.querySelector('.lk-air-place b')?.textContent ?? '' });
    })), null, 'the screen at the pick');
    const hangPrint = AIR_STILLS.some((a) => a.craft === 'hang' && a.id === pic0.L?.still);
    check(hangPrint && ['inline', 'full'].includes(pic0.L?.pic) && pic0.op === 1 && /data:image\/webp/.test(pic0.bg) && pic0.place.length > 0,
      `the glider's still on the veil within 0.5 s of the pick, its inlined copy painted (${JSON.stringify(pic0)})`);
    // During the retry the veil still animates but no lake frame or sailing step is needed.
    const loading = await t.eval(async () => {
      const v = window.__velia;
      const snapshot = () => [v.frames, v.boat.state.x, v.boat.state.z, v.clock.t];
      const before = snapshot();
      await v.advance(0.2);
      return { before, after: snapshot(), covered: v.activities.covering };
    }, null, 'a held launch');
    check(loading.covered && loading.before.every((v, i) => v === loading.after[i]),
      `no hidden sailing or rendering during the air download (${JSON.stringify(loading)})`);
    const seen = { shown: false, retry: false, line: null, moved: null };
    for (let i = 0; i < 400; i++) {
      await t.pause(50);
      const s = await t.eval(() => {
        const V = window.__velia;
        return { L: V.airLoading(), ready: V.played.as === 'glider' && ['stand', 'aloft'].includes(V.played.get('glider')?.stats?.().state) };
      }, null, `loading ${i}`);
      if (s.L?.pic === 'full') seen.full = true;
      if (s.L?.shown) { seen.shown = true; seen.line ??= s.L.line; seen.courses ??= s.L.courses; if (/Trying again/.test(s.L.line)) seen.retry = true; }
      if (s.L?.shown && seen.moved == null) {
        const at = () => t.eval(() => { const m = getComputedStyle(document.querySelector('.lk-air .lk-sailed')).transform; return m === 'none' ? 0 : +m.slice(7).split(',')[0]; }, null, 'the bar');
        const a = await at(); await new Promise((ok) => setTimeout(ok, 400)); const b = await at();
        seen.moved = [a, b];
      }
      if (s.ready) break;
    }
    const shot = await t.eval(() => {
      const el = document.querySelector('.lk-air');
      return el ? { line: !!el.querySelector('.lk-line .lk-psloop svg'), say: el.querySelector('.lk-air-say')?.textContent ?? '' } : null;
    }, null, 'the screen');
    check(seen.shown && shot?.line, `the loading screen showed the voyage line in the veil (first line "${seen.line}")`);
    check(JSON.stringify(seen.courses) === '[["The Narrows","gold"],["Pine skim",null],["Tea time",null],["Runway 18",null]]', `the screen lists the courses with their medals while it loads: ${JSON.stringify(seen.courses)}`);
    check(seen.full, 'the full still came in over its inlined copy while the pack loaded');
    check(seen.retry && tries >= 2, `the dropped line: the caption said so and the chunk was asked for again (${tries} requests)`);
    check(seen.moved && seen.moved[1] > seen.moved[0], `the bar moved on by itself (${seen.moved?.map((v) => v.toFixed(3)).join(' to ')})`);
    await t.until(ready, null, { what: 'the glider ready', within: 30, timeout: 120000, alsoWall: true });
    await t.until(flying, null, { what: 'the glider flying', within: 30, timeout: 120000, alsoWall: true });
    await t.until(veilUp, null, { what: 'the veil up', within: 5, alsoWall: true });
    await t.pause(500);
    const after = await t.eval(() => window.__velia.airLoading(), null, 'the screen after');
    check(after && !after.shown, `the screen gone with the veil (${JSON.stringify(after)})`);
    const imgs = await t.eval(() => document.querySelectorAll('.lk-air-pic img').length, null, 'the picture after');
    check(after && after.still === null && imgs === 0, `the still dropped with the veil, no image left to draw in flight (${imgs})`);
    check(inPack(fetched).length > 0, `the pick fetched the pack (${inPack(fetched).length} of its ${PACK.length} files)`);
    await t.sailFor(3);
    const air = await t.eval(() => ({ glider: window.__gpuBytes('glider'), all: window.__gpuBytes() - window.__gpuBytes('towns-mask'), drape: window.__gpuBytes('ground-photo-drape'), dstats: window.__velia.ground.stats.drape }), null, 'the GPU bytes in the glider');
    check(air.dstats?.on && air.dstats.tiers === DRAPE.tiers && air.drape > 0 && air.drape <= 1.01 * drapeGpuBytes() + DRAPE.tile ** 2 * 4, `the air drape bound in flight: ${air.dstats?.tiers} tiers, ${air.dstats?.tiles}/${air.dstats?.tilesTotal} tiles so far, ${(air.drape / MB).toFixed(1)} MB on the GPU (its fixed size)`);
    await t.page.keyboard.press('KeyT');
    await t.until(() => window.__velia.played.as === 'boat', null, { what: 'back on the boat', within: 5, alsoWall: true });
    await t.until(veilUp, null, { what: 'the veil up again', within: 5, alsoWall: true });
    await t.sailFor(1);
    await t.until(() => window.__gpuCount('towns-mask') === 1 && window.__gpuBytes('ground-photo-drape') === 0, null, { what: "the land-use map and the air drape dropped, the base mask's one buffer left", within: 10, alsoWall: true });
    const back = await t.eval(() => ({ glider: window.__gpuBytes('glider'), all: window.__gpuBytes() - window.__gpuBytes('towns-mask'), masks: window.__gpuCount('towns-mask'), drape: window.__gpuBytes('ground-photo-drape'), dstats: window.__velia.ground.stats.drape }), null, 'the GPU bytes back on the boat');
    check(back.dstats && !back.dstats.on && back.drape === 0, `the air drape dropped on the boat: its records off, its array freed (${(back.drape / MB).toFixed(1)} MB)`);
    check(air.glider > 0 && back.glider === 0, `the wing's GPU buffers given back: ${(air.glider / MB).toFixed(2)} MB in flight, ${(back.glider / MB).toFixed(2)} MB back on the boat`);
    const mb = (n) => `${(n / MB).toFixed(1)} MB`;
    check(Math.abs(back.all - sail0) <= 10 * MB, `the page's live GPU bytes within 10 MB of the boat's before the pick, less the towns' mask (${mb(sail0)}, ${mb(air.all)} in the glider, ${mb(back.all)} back)`);
    check(back.masks === 1, `one towns' mask buffer live back on the boat, the base mask's (${back.masks})`);
    check(t.errors.length === 0, `no page errors (${t.errors[0] ?? 'none'})`);
    await t.close();
  } else {
    // a 50 Mbit/s line, no cache: the first pick; then a reload with the cache and a pick again
    const line = (s) => s.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: (AIR_PACK.lineMbps * 1e6) / 8, uploadThroughput: 10e6 / 8 });
    const t = await bootDesk({ cdp: async (s) => { await s.send('Network.enable'); } });
    const time = async (what) => {
      await t.page.evaluate(() => { performance.clearResourceTimings(); performance.setResourceTimingBufferSize(2000); });
      const t0 = Date.now();
      await pickOnCard(t);
      await t.until(() => {
        const V = window.__velia, v = document.querySelector('body > div[data-veil="page"]');
        return V.played.as === 'glider' && ['stand', 'aloft'].includes(V.played.get('glider')?.stats?.().state) && (!v || +getComputedStyle(v).opacity < 0.05);
      }, null, { what, within: 60, timeout: 120000, step: 1 / 30, alsoWall: true });
      return Date.now() - t0;
    };
    // This context is fresh. Disabling the cache also prevents the first
    // download from populating it. Verify actual bytes on both launches.
    const transfers = () => t.page.evaluate(() => performance.getEntriesByType('resource')
      .filter(r => /\/assets\/(gliderPlay|sailplane|hang|para|pilot-kit|launch)-.*\.(js|glb|bin)$/.test(r.name))
      .map(r => ({ name: r.name, size: r.transferSize, body: r.encodedBodySize })));
    await line(t.cdp);
    const first = await time('the first pick on a 50 Mbit/s line');
    h.budget(first, AIR_PACK.firstS * 1000, `the air pack's first load on a ${AIR_PACK.lineMbps} Mbit/s line, the pick to the glider ready`);
    // the air drape streams in after the glider is ready (the base ground shows until a tile lands): the windows round the eye whole on the same line
    await t.until(() => window.__velia.ground.stats.drape?.loadMs != null && !window.__velia.ground.queued, null, { what: 'the air drape landed', within: 120, timeout: 180000, step: 1 / 30, alsoWall: true });
    const dl = await t.eval(() => window.__velia.ground.stats.drape, null, 'the drape on the slow line');
    check(dl.tiles === dl.tilesTotal && dl.tiles > 0, `the air drape's windows whole on a ${AIR_PACK.lineMbps} Mbit/s line: ${dl.tiles} tiles, ${(dl.bytes / MB).toFixed(2)} MB in ${(dl.loadMs / 1000).toFixed(1)} s from the entry`);
    const cold = await transfers();
    const expected = ['gliderPlay', 'sailplane', 'hang', 'para', 'pilot-kit', 'launch'];
    check(expected.every(id => cold.some(r => r.name.includes('/assets/' + id + '-'))) && cold.every(r => r.size > 0), 'cold flight downloaded the chunk and models');
    // Only throttle the measured picks. The large lake reload is outside them.
    await t.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await t.reload();
    await line(t.cdp);
    const cached = await time('a pick again from the cache');
    const warm = await transfers();
    const reused = cold.length > 0 && warm.every(w => w.size === 0) && cold.every(c => warm.some(w => c.name === w.name && w.size === 0 && w.body > 0));
    check(reused, `repeat launch served all ${cold.length} flight assets from the browser cache`);
    if (reused) h.budget(cached, AIR_PACK.cachedS * 1000, 'the air pack from the browser\'s cache, the pick to the glider ready');
    check(t.errors.length === 0, `no page errors on the slow line (${t.errors[0] ?? 'none'})`);
    await t.close();
  }
} catch (e) { check(false, `${e?.stack ?? e}`); }
await h.done();
