#!/usr/bin/env node
// The air budget harness: the air scenes (v2/living/airScene.js AIR_SCENES, ?airscene=; all nine by default) flown on their scripted paths in a real browser on
// the production build, each frame's interval recorded, reported as the median, the 95th percentile and the counts over 33 ms and
// 100 ms. The air layers' frame contract (each from-above layer measured alone, A against B on the same path) reads it.
//   node tools/air-budget.mjs [--browser chrome|safari] [--scenes forest,lake,emerald,town] [--seconds 30] [--off forest]
//                             [--dist dist-v2] [--headless] [--quality <level>] [--smoke] [--gpu] [--passes cloud-key,water] [--query clouds=0] [--out renders/air-budget/<name>.json]
//   --off <layer,...>   measurement only: the same path flown twice in the same page, all layers, then those scene draws dropped
//                       (__velia.setLayers, main.js ?layers=), so a layer's cost is the difference; never a player's setting
//                       (the forest's air parts apart: canopymap, the map's rebuilds and the terrain's read of it; airfloor, the
//                       floor's terms; airdensity, the fill and the footprint's thinning; airwater, the lake from above's lanes,
//                       depth and long wakes)
//   --query <a=b&c=d>   measurement only: rows added to every scene's URL (an A/B of a page flag, ?clouds=0: the clouds' cost)
//   --quality <level>   the ladder pinned at a level (?quality=; 2 is a tablet's Battery, the iPad tier)
//   --smoke             the glider's wingtip smoke on (the player's G choice saved), so --off smoke measures its draw
//   --gpu               the GPU timer on (?gputime=1): each run also reports the GPU's work a frame, sampled every 50 ms (median, p25,
//                       mean); with --off, a last run flips the layers every 400 ms and books the work to each side (the A/B
//                       under the same GPU clocks: the timer's frames swing by milliseconds with the clock, a layer's cost does not)
//   --passes <name,...> with --gpu: each named pass's GPU time (its timestamps' bracket, engine/frame.js), sampled with the
//                       work and reported as its median per run (the cloud key's march: cloud-key)
//   --browser safari    real Safari through safaridriver (`safaridriver --enable` once); one session at a time, on a quiet machine
// The recorder (the frame recorder of the Safari profile, trimmed): rAF intervals and a 20 ms heartbeat (a late beat: the main
// thread was held), injected as the page's first script by the harness's own static server (no Vite: the build, as players get it).
// The page is a returning player's (?attract=0, no welcome), as a person (navigator.webdriver hidden). Ports: LAKESHORE_PORT (the
// server), LAKESHORE_DRIVER_PORT (safaridriver; it is started and stopped here).
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname, sep, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { loadavg } from 'node:os';
import { ROOT, needChrome, portOf } from './lib/serve.mjs';
import { AIR_SCENES, airQuery } from '../v2/living/airScene.js';
import { frameReport, LAYERS } from './lib/airBudget.mjs';

const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1]; };
const BROWSER = opt('browser', 'chrome'), SECONDS = +opt('seconds', 30), DIST = resolve(ROOT, opt('dist', 'dist-v2'));
const SCENES = (opt('scenes') ?? Object.keys(AIR_SCENES).join(',')).split(',').filter((s) => AIR_SCENES[s]);
const OFF = (opt('off') ?? '').split(',').filter(Boolean), QUALITY = opt('quality'), SMOKE = argv.includes('--smoke'), GPU = argv.includes('--gpu'), QUERY = opt('query');
const PASSES = (opt('passes') ?? '').split(',').filter(Boolean);
for (const l of OFF) if (!LAYERS.includes(l)) { console.error(`air-budget: no layer ${l} (${LAYERS.join(', ')})`); process.exit(2); }
if (!existsSync(resolve(DIST, 'index.html'))) { console.error(`air-budget: no build in ${DIST} (npm run build:v2 first)`); process.exit(2); }
if (BROWSER === 'chrome') needChrome('air-budget');

// the recorder, as the page's first script
function recorder(o) {
  try { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true }); } catch { /* kept */ }
  // the settings under both spellings of their key (the build stores them under its public one)
  const seen = JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, ...(o.smoke ? { gliderSmoke: true } : {}) });
  try { for (const k of ['lakeshore.settings.v1', 'velia.settings.v1']) localStorage.setItem(k, seen); } catch { /* blocked */ }
  const N = 1 << 17, T = new Float64Array(N); let n = 0;
  const R = window.__rec = { marks: {}, beats: [], errors: [] };
  addEventListener('error', (e) => R.errors.push(String(e.message).slice(0, 200)));
  const tick = (ts) => { if (n < N) T[n++] = ts; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  { let last = performance.now(); setInterval(() => { const t = performance.now(); if (t - last > 60) R.beats.push([t, t - last]); last = t; }, 20); }
  R.mark = (name) => { R.marks[name] = n; };
  // the frame intervals between two marks (ms)
  R.between = (a, b) => { const out = []; for (let i = Math.max(1, R.marks[a]); i < (R.marks[b] ?? n); i++) out.push(+(T[i] - T[i - 1]).toFixed(2)); return out; };
  R.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  R.waitFor = async (fn, ms) => { const t = performance.now(); while (performance.now() - t < ms) { try { if (fn()) return true; } catch { /* not yet */ } await R.sleep(100); } return false; };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/__rec.js') { res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' }); res.end(`(${recorder})(${JSON.stringify({ smoke: SMOKE })});`); return; }
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(DIST, '.' + path);
  if (!(file.startsWith(DIST + sep)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
  if (extname(file) === '.html') { res.end(readFileSync(file, 'utf8').replace(/<head>/i, '<head><script src="/__rec.js"></script>')); return; }
  createReadStream(file).pipe(res);
});
const port = await portOf();
await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
const BASE = `http://127.0.0.1:${server.address().port}`;

// one browser session: open(url), run(fn, arg) → its value (fn is async, runs in the page), close()
async function chromeSession() {
  const { chromium } = await import('playwright-core');
  const b = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: argv.includes('--headless'),
    args: ['--enable-unsafe-webgpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=1440,1000', '--window-position=0,0'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), p = await ctx.newPage();
  return { open: (u) => p.goto(u, { waitUntil: 'load', timeout: 300000 }), run: (fn, arg) => p.evaluate(`(${fn})(${JSON.stringify(arg ?? null)})`), close: () => b.close() };
}
async function safariSession() {
  const dport = +(process.env.LAKESHORE_DRIVER_PORT ?? 5962), D = `http://127.0.0.1:${dport}`;
  const drv = spawn('safaridriver', ['-p', String(dport)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  const call = async (method, path, body) => {
    const r = await fetch(D + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json();
    if (j.value?.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`);
    return j.value;
  };
  let sid = null;
  const close = async () => { try { if (sid) await call('DELETE', `/session/${sid}`); } catch { /* gone */ } drv.kill('SIGTERM'); };
  try {
    sid = (await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } })).sessionId;
    await call('POST', `/session/${sid}/timeouts`, { script: 900000, pageLoad: 300000 });
    await call('POST', `/session/${sid}/window/rect`, { x: 0, y: 0, width: 1440, height: 980 });
  } catch (e) { await close(); throw e; }
  return {
    open: (u) => call('POST', `/session/${sid}/url`, { url: u }),
    run: async (fn, arg) => {
      const script = `const done = arguments[arguments.length - 1]; (${fn})(${JSON.stringify(arg ?? null)})`
        + '.then((v) => done(JSON.stringify(v ?? null)), (e) => done(JSON.stringify({ __err: String(e && e.stack || e) })));';
      const o = JSON.parse(await call('POST', `/session/${sid}/execute/async`, { script, args: [] })); if (o?.__err) throw new Error(o.__err); return o;
    },
    close,
  };
}

// in the page: the scene flying (the card closed), settled, then `seconds` of its path recorded with the layers kept (null: all)
async function fly({ seconds, keep, alt, tag, passes }) {
  const R = window.__rec, V = () => window.__velia;
  if (!await R.waitFor(() => V()?.ready, 240000)) throw new Error('no first frame');
  // the first card's go as it comes up (a player's click); the scene then enters the glider itself
  const go = () => { const L = document.getElementById('lk-load'); if (L?.dataset.state === 'home') L.querySelector('.lk-links .lk-go')?.click(); };
  if (!await R.waitFor(() => { go(); return V().air?.()?.flying; }, 180000)) throw new Error('the scene never flew');
  V().setLayers(keep);
  await R.sleep(4000);   // the veil up, the streams near the path in
  const air = V().air(); air.t = 0;   // the path from its start
  R.mark(`${tag}:s`);
  // the GPU's work a frame, sampled every 50 ms through the run (the timer's frames; none without it); alt: the layers kept flip
  // between keep and alt every 400 ms, each sample booked to its side from 100 ms after a flip, so both sides meet the same clocks
  const work = [], other = [], per = passes.map(() => []), t0 = performance.now(), until = t0 + seconds * 1000;
  let side = 0;
  while (performance.now() < until) {
    const now = performance.now(), want = alt != null ? Math.floor((now - t0) / 400) % 2 : 0;
    if (want !== side) { side = want; V().setLayers(side ? alt : keep); }
    const w = V().stats?.().gpuWorkMs;
    if (Number.isFinite(w) && (alt == null || (now - t0) % 400 >= 100)) (side ? other : work).push(w);
    if (passes.length && !side) {
      const s = V()._stats();
      passes.forEach((n, k) => { const i = s.gpuPassNames.indexOf(n), ms = s.gpuPassMs?.[i]; if (i >= 0 && Number.isFinite(ms)) per[k].push(ms); });
    }
    await R.sleep(50);
  }
  V().setLayers(keep);
  R.mark(`${tag}:e`);
  const q = V().quality?.state;
  const held = R.beats.filter(([t]) => t > performance.now() - seconds * 1000).length;
  const st = V().stats?.() ?? {}, at = (a, p) => { const w = a.slice().sort((x, y) => x - y); return w.length ? +w[Math.floor(p * (w.length - 1))].toFixed(3) : null; };
  const mean = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : null);
  return { frames: R.between(`${tag}:s`, `${tag}:e`), held, level: q?.level ?? null, scale: st.scale ?? null, gpuWork: at(work, 0.5), gpuWorkP25: at(work, 0.25), gpuMean: mean(work),
    passMs: Object.fromEntries(passes.map((n, k) => [n, at(per[k], 0.5)])),
    gpuAltMean: alt != null ? mean(other) : null, gpuAltP25: alt != null ? at(other, 0.25) : null, samples: [work.length, other.length],
    smoke: V().played?.get?.('glider')?.stats?.().smoke?.points ?? null, errors: R.errors.slice(0, 5) };
}

const load = () => loadavg()[0];
if (BROWSER === 'safari' && load() > 4) console.log(`air-budget: load ${load().toFixed(1)}: Safari's numbers want a quiet machine (they are kept, marked)`);
const results = [];
const S = BROWSER === 'safari' ? await safariSession() : await chromeSession();
try {
  for (const id of SCENES) {
    await S.open(`${BASE}/?${airQuery(id)}&attract=0${QUALITY != null ? `&quality=${QUALITY}` : ''}${GPU ? '&gputime=1' : ''}${QUERY ? `&${QUERY}` : ''}`);
    const without = LAYERS.filter((l) => !OFF.includes(l)).join(',');
    const runs = [['all', null], ...(OFF.length ? [[`-${OFF.join('-')}`, without], ['all again', null]] : []), ...(OFF.length && GPU ? [['all|-off', null, without]] : [])];
    for (const [layers, keep, alt] of runs) {
      const l0 = load(), r = await S.run(fly, { seconds: SECONDS, keep, alt: alt ?? null, tag: `${id}-${results.length}`, passes: GPU ? PASSES : [] })
        .catch((e) => ({ frames: [], failed: String(e?.message ?? e).split('\n')[0] }));
      if (r.failed) { results.push({ scene: id, browser: BROWSER, layers, failed: r.failed }); console.log(`${id.padEnd(8)} ${BROWSER.padEnd(7)} ${layers.padEnd(12)} FAILED: ${r.failed}`); break; }
      const row = { scene: id, browser: BROWSER, layers, load: +l0.toFixed(1), level: r.level, scale: r.scale, held: r.held,
        gpuWork: r.gpuWork, gpuWorkP25: r.gpuWorkP25, gpuMean: r.gpuMean, passMs: r.passMs, gpuAltMean: r.gpuAltMean, gpuAltP25: r.gpuAltP25, samples: r.samples, smoke: r.smoke,
        ...frameReport(r.frames), errors: r.errors };
      results.push(row);
      console.log(`${id.padEnd(8)} ${BROWSER.padEnd(7)} ${layers.padEnd(12)} ${row.n} frames, median ${row.median} ms, p95 ${row.p95} ms, `
        + `over 33 ms ${row.over33}, over 100 ms ${row.over100}, max ${row.max} ms, GPU work ${row.gpuWork ?? '-'} ms (p25 ${row.gpuWorkP25 ?? '-'}, mean ${row.gpuMean ?? '-'})`
        + (row.gpuAltMean != null ? `; interleaved without: mean ${row.gpuAltMean} ms, p25 ${row.gpuAltP25}, so the layers off save `
          + `${(row.gpuMean - row.gpuAltMean).toFixed(3)} ms (mean), ${(row.gpuWorkP25 - row.gpuAltP25).toFixed(3)} ms (p25)` : '')
        + Object.entries(row.passMs ?? {}).map(([n, ms]) => `, ${n} ${ms ?? '-'} ms`).join('')
        + `${row.smoke != null ? `, smoke ${row.smoke} points` : ''} (L${row.level}, load ${row.load})`);
    }
  }
} finally { await S.close(); server.close(); }
const out = resolve(ROOT, opt('out', `renders/air-budget/${BROWSER}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), browser: BROWSER, seconds: SECONDS, off: OFF, query: QUERY, results }, null, 2));
console.log(`air-budget: ${out}`);
