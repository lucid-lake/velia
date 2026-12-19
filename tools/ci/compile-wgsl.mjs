// CI's shader check: every WGSL pipeline v2 declares, compiled by a real WebGPU implementation (Chromium's Tint and Dawn).
// The unit suites' fake device accepts any shader text, so a bad identifier or a bind-group mismatch would pass them; here
// each page boots with ?compileOnly=1&headless=1 (v2/engine/flags.js: every group built at load, then main.js stops before
// the first frame) and the check fails on a pipeline that does not build, a late build or a page error before the build.
// The lint (v2/engine/wgsl-lint.js: the constructs Safari rejects) is reported, and gates with --lint. Tint does not
// reproduce Safari-only rejections.
//   node tools/ci/compile-wgsl.mjs                 a private Vite (v2/vite.config.js) on the first free port of 6210-6219
//   node tools/ci/compile-wgsl.mjs --dist          the built dist-v2/ (npm run build:v2 or build:site first), via vite preview
//   --swiftshader   the SwiftShader adapter (CPU; the default on Linux, where a CI runner has no GPU); --gpu forces the GPU
//   --base <url>    a server already running; --only <name> one page of PAGES; --lint the lint's hits fail the run
// The browser: $COMPILE_WGSL_CHROME, else Google Chrome on a Mac, else Playwright's Chromium (npx playwright-core install chromium).
// Exit 0 all pass; 1 a pipeline or page failure (or a lint hit with --lint); 2 no WebGPU adapter in this browser (the runner's environment, not the code).
import { chromium } from 'playwright-core';
import { createServer as netServer } from 'node:net';
import { existsSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintModules } from '../../v2/engine/wgsl-lint.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const val = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const SWIFT = argv.includes('--swiftshader') || (process.platform === 'linux' && !argv.includes('--gpu'));
const LINT_GATES = argv.includes('--lint');   // the lint's hits fail the run (reported only by default: main still has hits)
const TIMEOUT_MS =Number(process.env.COMPILE_WGSL_TIMEOUT_MS ?? 900000);   // SwiftShader compiles on the CPU: minutes per page

// the boots that declare different pipelines: the start count (MSAA 4) and MSAA 1 (the scene's per-count set), a storm (its
// rain, lightning and storm tonemap)
const PAGES = [
  ['capture, MSAA 4', '?hour=13&seed=1'],
  ['capture, MSAA 1', '?hour=13&seed=1&msaa=1'],
  ['capture, storm', '?hour=16&seed=1&weather=storm&stormt=150'],
].filter(([n]) => !val('--only') || n === val('--only'));

if (!PAGES.length) throw new Error('No shader checks selected. Check --only against the available page names.');

const free = (port) => new Promise((ok) => { const s = netServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });
async function pickPort() { for (let p = 6210; p <= 6219; p++) if (await free(p)) return p; throw new Error('no free port in 6210-6219'); }

let server = null, cache = null, BASE = val('--base');
if (!BASE) {
  const port = await pickPort();
  const vite = await import('vite');
  const configFile = resolve(ROOT, 'v2/vite.config.js');
  if (argv.includes('--dist')) {
    if (!existsSync(resolve(ROOT, 'dist-v2/index.html'))) { console.error('compile-wgsl: no dist-v2/index.html (npm run build:v2)'); process.exit(1); }
    server = await vite.preview({ root: resolve(ROOT, 'v2'), configFile, logLevel: 'error', preview: { host: '127.0.0.1', port, strictPort: true } });
  } else {
    cache = resolve(ROOT, 'renders', `.vite-compile-wgsl-${process.pid}`);   // git-ignored, fresh per run
    server = await vite.createServer({ root: resolve(ROOT, 'v2'), configFile, cacheDir: cache, clearScreen: false, logLevel: 'error',
      server: { host: '127.0.0.1', port, strictPort: true, hmr: false } });
    await server.listen();
  }
  BASE = `http://127.0.0.1:${port}`;
}
const stopServer = async () => { try { await (server?.httpServer ? server.close() : server?.close?.()); } catch { /* already closed */ } if (cache) rmSync(cache, { recursive: true, force: true }); };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await stopServer(); process.exit(130); });

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const exe = process.env.COMPILE_WGSL_CHROME ?? (process.platform === 'darwin' && existsSync(MAC_CHROME) ? MAC_CHROME : null);
// SwiftShader: Dawn's Vulkan backend on the SwiftShader ICD that ships with Chrome (no GPU needed)
const args = ['--enable-unsafe-webgpu', '--no-first-run', ...(SWIFT ? ['--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--disable-vulkan-surface'] : [])];
console.log(`compile-wgsl: ${BASE}, ${exe ? exe.split('/').pop() : "Playwright's Chromium"}, ${SWIFT ? 'SwiftShader' : 'the GPU adapter'}`);

let fails = 0, code = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : { channel: 'chromium' }), headless: true, args });
try {
  const probe = await browser.newPage();
  await probe.route(`${BASE}/__webgpu-probe`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>probe</title>' }));
  await probe.goto(`${BASE}/__webgpu-probe`);   // an empty page on the server's origin (a secure context), so the app never runs
  const adapter = await probe.evaluate(async () => {
    const a = await navigator.gpu?.requestAdapter?.().catch(() => null);
    if (!a) return null;
    const i = a.info ?? {};
    return [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' / ') || 'unnamed';
  });
  await probe.close();
  if (!adapter) { console.error('compile-wgsl: this browser has no WebGPU adapter (flags: ' + args.join(' ') + ')'); code = 2; }
  else {
    console.log(`compile-wgsl: adapter ${adapter}`);
    const seen = new Map();   // module text → label (one lint per distinct text)
    for (const [name, q] of PAGES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e?.message ?? e)));
      const t0 = Date.now();
      await page.goto(`${BASE}/${q}&compileOnly=1&headless=1`, { waitUntil: 'load' });
      // done: the compile result, or the failed card (a boot that threw before or during the build)
      await page.waitForFunction(() => window.__velia?.compile || (document.getElementById('nogpu') && !document.getElementById('nogpu').hidden), null, { timeout: TIMEOUT_MS, polling: 500 })
        .catch((e) => pageErrors.push(`no result in ${TIMEOUT_MS} ms: ${e.message.split('\n')[0]}`));
      const r = await page.evaluate(() => ({ c: window.__velia?.compile ?? null, mods: window.__velia?.wgsl?.() ?? [], errors: window.__velia?.errors?.slice() ?? [],
        card: document.getElementById('nogpu')?.hidden === false ? document.querySelector('#nogpu [data-why]')?.textContent ?? 'the failed card' : null }));
      const s = ((Date.now() - t0) / 1000).toFixed(1);
      for (const m of r.mods) if (!seen.has(m.code)) seen.set(m.code, m.label);
      if (r.c) {
        const complete = r.c.ok && r.c.built > 20 && r.c.built === r.c.declared && !pageErrors.length;
        check(complete, `${name}: ${r.c.built} pipelines built of ${r.c.declared} declared, late ${r.c.late}, ${r.mods.length} modules (${s} s)`);
        const f = r.c.failure, info = f?.info ? '\n' + String(f.info).split('\n').map((l) => '      ' + l).join('\n') : '';
        if (f) console.log(`      pipeline "${f.name}": ${f.message}${info}`);
      } else check(false, `${name}: the page never reached the build (${s} s)${r.card ? `: ${r.card}` : ''}`);
      for (const e of [...pageErrors, ...(r.c ? [] : r.errors)].slice(0, 12)) console.log(`      ${String(e).split('\n').slice(0, 6).join('\n      ')}`);
      await page.close();
    }
    const hits = lintModules([...seen].map(([text, label]) => ({ label, code: text })));
    for (const h of hits) console.log(`  ${h.rule} (${h.kind})  ${h.label}:${h.line}  ${h.detail}\n      ${h.text}`);
    const lintLine = `the WGSL lint: ${hits.length} hits over ${seen.size} distinct modules`;
    if (LINT_GATES) check(hits.length === 0, lintLine);
    else console.log(`${hits.length ? 'WARN' : 'PASS'}  ${lintLine} (reported; --lint gates it)`);
    code = fails ? 1 : 0;
  }
} finally {
  await browser.close();
  await stopServer();
}
console.log(code === 2 ? '\nno WebGPU adapter' : fails ? `\n${fails} failed` : '\nall passed');
process.exit(code);
