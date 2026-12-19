// The built bundle's boot smoke test: serves a build folder (default dist-v2) with a small static server on a free port,
// opens it in headless Chrome (WebGPU) at /?headless=1&hour=13, waits for the page hook's ready (the first live frame) and
// fails on any page error, console error, failed request or HTTP status of 400 or more from the same origin, then stops.
// The page tests and goldens run on the Vite dev server; this is the one check that boots the scrubbed, chunked production files.
//   node tools/dist-smoke.mjs [dir]            # dir relative to the repo root or absolute (default dist-v2)
//   --air after the directory also measures cold and cached flight launches.
//   LAKESHORE_CHROME=<path>                     # Chrome to use (default the macOS app); LAKESHORE_PORT=<n>: a fixed port
// The server answers only files under dir: no fallback to index.html, so a missing chunk is a 404, not an HTML page as JS.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { ROOT, needChrome, launchChrome, portOf } from './lib/serve.mjs';

const DIR = resolve(ROOT, process.argv[2] ?? 'dist-v2');
const READY_MS = 180_000;   // a loaded GPU can take minutes for the first frame
if (!existsSync(resolve(DIR, 'index.html'))) { console.error(`dist-smoke: no index.html in ${DIR} (build first)`); process.exit(2); }
needChrome('dist-smoke');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.txt': 'text/plain',
};
const server = createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(DIR, '.' + path);
  if (!(file === DIR || file.startsWith(DIR + sep)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('not found'); return; }
  // Match public/_headers for Vite's content-hashed assets.
  const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store';
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': cache });
  createReadStream(file).pipe(res);
});
const port = await portOf();
await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
const BASE = `http://127.0.0.1:${server.address().port}`;
const URL_ = `${BASE}/?headless=1&hour=13`;

const problems = [];
let browser = null;
const stop = async () => { try { await browser?.close(); } catch {} await new Promise((ok) => server.close(ok)); };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await stop(); process.exit(130); });
const t0 = Date.now();
try {
  browser = await launchChrome();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const own = (u) => u.startsWith(BASE);
  page.on('pageerror', (e) => problems.push(`page error: ${String(e.message ?? e).split('\n')[0]}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text().split('\n')[0]}`); });
  page.on('requestfailed', (r) => { if (own(r.url())) problems.push(`request failed: ${r.url().slice(BASE.length)} (${r.failure()?.errorText ?? '?'})`); });
  page.on('response', (r) => { if (own(r.url()) && r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url().slice(BASE.length)}`); });
  console.log(`dist-smoke: ${DIR.startsWith(ROOT + sep) ? DIR.slice(ROOT.length + 1) : DIR} at ${URL_}`);
  await page.goto(URL_, { waitUntil: 'load', timeout: READY_MS });
  // ready, or stop early on the first problem (a missing chunk never reaches the first frame)
  let ready = false;
  for (const until = Date.now() + READY_MS; !ready && !problems.length && Date.now() < until;) {
    ready = await page.evaluate(() => window.__velia?.ready === true).catch(() => false);
    if (!ready) await page.waitForTimeout(250);
  }
  if (!ready && !problems.length) problems.push(`hook not ready after ${READY_MS / 1000} s`);
  if (!problems.length) await page.waitForTimeout(1000);   // a second of live frames: late chunk loads and frame errors show here
  if (!problems.length && process.argv.includes('--air')) {
    await browser.close();
    browser = null;
    const status = await new Promise((ok, reject) => {
      const child = spawn(process.execPath, ['v2/tests/pages/airPack.page.mjs', '--base', BASE, '--built'], { cwd: ROOT, stdio: 'inherit' });
      child.once('error', reject);
      child.once('exit', ok);
    });
    if (status !== 0) problems.push('flight launch benchmark failed');
  }
} catch (e) {
  problems.push(`run error: ${String(e.message ?? e).split('\n')[0]}`);
} finally {
  await stop();
}
const s = ((Date.now() - t0) / 1000).toFixed(0);
if (problems.length) {
  console.log(`dist-smoke: FAIL (${problems.length} problem(s), ${s} s)`);
  for (const p of [...new Set(problems)].slice(0, 20)) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`dist-smoke: pass (ready, no page error, no failed request; ${s} s)`);
