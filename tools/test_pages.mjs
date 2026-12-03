// The visual suite: browser page checks (WebGPU captures, a real Chrome), kept out of the fast `node --test tests/`.
//   npm run test:pages                       # every tests/pages/*.page.mjs, non-strict
//   npm run test:pages -- --strict           # performance budgets fail too (run on a quiet GPU)
//   npm run test:pages -- clouds sails       # only the files whose name contains one of these words
//   node tools/test_pages.mjs --serve        # just start the private server and print its URL (Ctrl-C stops it)
//   npm run test:pages -- --rerun-failed     # re-run each failed file once, alone: FAIL (failed twice), FLAKY (passed on the re-run,
//                                            #   appended to renders/flaky.log, does not fail the run) or pass
//   node tools/test_pages.mjs --help         # print this usage
//   npm run test:pages:v2                    # --app v2: the Velia v2 page (v2/vite.config.js, root v2/), v2/tests/pages/*.page.mjs,
//                                            #   its own fresh cache per run; the files get LAKESHORE_APP=v2 (hook window.__velia)
// It starts its own Vite on a free port with its own fresh cache per run (renders/.vite-pages-run-<pid>/, never the shared node_modules/.vite),
// runs each page file with LAKESHORE_BASE=<that server> and generous timeouts, and stops the server, pass or fail.
// Never touches the shared dev server on :5173. Logs the machine load (os.loadavg) at the start and for each file run.
import { spawn } from 'node:child_process';
import { createServer as netServer } from 'node:net';
import { readdirSync, readFileSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const STRICT = argv.includes('--strict');
const SERVE = argv.includes('--serve');
const RERUN = argv.includes('--rerun-failed');
if (argv.includes('--help') || argv.includes('-h')) {
  const head = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  console.log(head.slice(0, head.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const load = () => loadavg().map((x) => x.toFixed(1)).join(' ');
const appAt = argv.indexOf('--app'), V2 = appAt >= 0 && argv[appAt + 1] === 'v2', APP = V2 ? 'v2' : 'v1';
const words = argv.filter((a, i) => !a.startsWith('--') && !(appAt >= 0 && i === appAt + 1));
const FILE_TIMEOUT_MS = 30 * 60 * 1000;   // a loaded GPU can take minutes per capture set

const freePort = () => new Promise((ok, no) => {
  const s = netServer();
  s.once('error', no);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

const { createServer } = await import('vite');
const port = process.env.LAKESHORE_PORT ? Number(process.env.LAKESHORE_PORT) : await freePort();   // LAKESHORE_PORT: a fixed port (a helper's own range)
const CACHE = resolve(ROOT, 'renders', `${V2 ? '.vite-pages-v2' : '.vite-pages'}-run-${process.pid}`);
rmSync(CACHE, { recursive: true, force: true });
const server = await createServer({
  root: V2 ? resolve(ROOT, 'v2') : ROOT,
  configFile: resolve(ROOT, V2 ? 'v2/vite.config.js' : 'vite.config.js'),
  cacheDir: CACHE,   // git-ignored, fresh per run: a cache kept across a code change can leave a page waiting for a dep reload (hmr off)
  clearScreen: false,
  logLevel: 'error',   // the pages' forwarded console warnings (three's deprecations) drown the checks
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
});
await server.listen();
const BASE = `http://127.0.0.1:${port}`;
let stopping = false;
const stop = async () => { if (stopping) return; stopping = true; await server.close(); rmSync(CACHE, { recursive: true, force: true }); };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await stop(); process.exit(130); });
console.log(`test:pages${V2 ? ' (v2)' : ''}: private Vite at ${BASE} (fresh cache ${CACHE.slice(ROOT.length + 1)})${STRICT ? ', strict' : ''}${RERUN ? ', rerun-failed' : ''}; load ${load()}`);

if (SERVE) { console.log('serving; Ctrl-C stops it'); await new Promise(() => {}); }

const dir = resolve(ROOT, V2 ? 'v2/tests/pages' : 'tests/pages');
const files = readdirSync(dir).filter((f) => f.endsWith('.page.mjs')).filter((f) => !words.length || words.some((w) => f.includes(w))).sort();
const results = [];
const runFile = (f) => new Promise((ok) => {
  // each file is a plain script (exit 1 on any FAIL) or a node:test file; both run as `node <file>`
  const child = spawn(process.execPath, [resolve(dir, f)], {
    cwd: ROOT, stdio: 'inherit',
    env: { ...process.env, LAKESHORE_BASE: BASE, LAKESHORE_STRICT: STRICT ? '1' : '', LAKESHORE_APP: APP },
  });
  const timer = setTimeout(() => { console.log(`FAIL  ${f}: no exit after ${FILE_TIMEOUT_MS / 60000} min, stopped`); child.kill('SIGTERM'); }, FILE_TIMEOUT_MS);
  child.on('exit', (c, s) => { clearTimeout(timer); ok(c ?? (s ? 1 : 0)); });
});
try {
  // Warm the dep optimiser once, so the first capture does not hit a re-optimise reload.
  await fetch(`${BASE}/`).catch(() => {});
  for (const f of files) {
    const t0 = Date.now(), l0 = load();
    const code = await runFile(f);
    results.push({ f, code, status: code ? 'FAIL' : 'pass', s: (Date.now() - t0) / 1000, load: l0 });
  }
  // --rerun-failed: each failed file once more, alone, after the rest; a pass on the re-run makes it FLAKY
  for (const r of RERUN ? results.filter((x) => x.code) : []) {
    const t0 = Date.now(), l0 = load();
    console.log(`test:pages: re-running ${r.f} (load ${l0})`);
    const code = await runFile(r.f);
    Object.assign(r, { rerun: { code, s: (Date.now() - t0) / 1000, load: l0 } });
    if (!code) r.status = 'FLAKY';
  }
} finally {
  await stop();
}
const flaky = results.filter((r) => r.status === 'FLAKY');
if (flaky.length) {
  mkdirSync(resolve(ROOT, 'renders'), { recursive: true });
  const when = new Date().toISOString();
  appendFileSync(resolve(ROOT, 'renders', 'flaky.log'), flaky.map((r) =>
    `${when} ${APP} ${r.f} failed (load ${r.load}) then passed on the re-run (load ${r.rerun.load})\n`).join(''));
}
console.log(`\ntest:pages${V2 ? ' (v2)' : ''} summary (load now ${load()})`);
for (const r of results) {
  console.log(`  ${r.status.padEnd(5)}  ${r.f}  ${r.s.toFixed(0)} s, load ${r.load}${r.rerun ? `; re-run ${r.rerun.code ? 'FAIL' : 'pass'} ${r.rerun.s.toFixed(0)} s, load ${r.rerun.load}` : ''}`);
}
const failed = results.filter((r) => r.status === 'FAIL').length;
if (flaky.length) console.log(`${flaky.length} page file(s) FLAKY (failed, then passed alone; logged to renders/flaky.log)`);
console.log(failed ? `${failed} of ${results.length} page files failed` : `all ${results.length} page files pass${flaky.length ? ` (${flaky.length} FLAKY)` : ''}${STRICT ? ' (strict)' : ' (budgets reported, not gated; --strict gates them)'}`);
process.exit(failed ? 1 : 0);
