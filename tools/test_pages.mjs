// The visual suite: browser page checks (WebGPU captures, a real Chrome), kept out of the fast `node --test tests/`.
//   npm run test:pages                       # every tests/pages/*.page.mjs, non-strict
//   npm run test:pages -- --strict           # performance budgets fail too (run on a quiet GPU)
//   npm run test:pages -- clouds sails       # only the files whose name contains one of these words
//   node tools/test_pages.mjs --serve        # just start the private server and print its URL (Ctrl-C stops it)
//   npm run test:pages -- --rerun-failed     # re-run each failed file once, alone: FAIL (failed twice), FLAKY (passed on the re-run,
//                                            #   appended to renders/flaky.log, does not fail the run) or pass
//   npm run test:pages:v2 -- --jobs=2       # two workers (v2 default). Strict and retries use one.
//   npm run test:pages:v2 -- --shard=1/4    # one of four disjoint subsets. --list prints the selection without Chrome.
//   node tools/test_pages.mjs --help         # print this usage
//   npm run test:pages:v2                    # --app v2: the Velia v2 page (v2/vite.config.js, root v2/), v2/tests/pages/*.page.mjs,
//                                            #   its own fresh cache per run; the files get LAKESHORE_APP=v2 (hook window.__velia)
// It starts its own Vite on a free port with its own fresh cache per run (renders/.vite-pages-run-<pid>/, never the shared node_modules/.vite),
// runs each page file with LAKESHORE_BASE=<that server> and generous timeouts, and stops the server, pass or fail.
// Never touches the shared dev server on :5173. Logs the machine load (os.loadavg) at the start and for each file run.
import { pageHistory } from './lib/pageHistory.mjs';
import { pagePlan, runQueue } from './lib/pageQueue.mjs';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, startVite, onSignals } from './lib/serve.mjs';

const argv = process.argv.slice(2);
const STRICT = argv.includes('--strict') || process.env.LAKESHORE_STRICT === '1';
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
const FILE_TIMEOUT_MS = +(process.env.LAKESHORE_PAGE_FILE_S || 30 * 60) * 1000;   // a loaded GPU can take minutes per capture set; LAKESHORE_PAGE_FILE_S sets it (tools/gate.sh)

const dir = resolve(ROOT, V2 ? 'v2/tests/pages' : 'tests/pages');
const selected = readdirSync(dir).filter(f => f.endsWith('.page.mjs') && (!words.length || words.some(w => f.includes(w))));
const defaultJobs = process.env.LAKESHORE_PAGE_JOBS ?? (V2 ? '2' : '1');
const { files, jobs } = pagePlan(selected, argv, STRICT, defaultJobs);
for (const word of words) {
  if (!selected.some(f => f.includes(word))) throw Error('no page matches ' + word);
}
if (argv.includes('--list')) { console.log(files.join('\n')); process.exit(0); }

const vite = await startVite({ v2: V2, tag: 'pages' });   // LAKESHORE_PORT: a fixed port (a helper's own range)
const BASE = vite.base, stop = vite.stop;
const active = new Set();
onSignals(async () => {
  for (const child of active) child.kill('SIGTERM');
  await stop();
});
console.log(`test:pages${V2 ? ' (v2)' : ''}: private Vite at ${BASE} (fresh cache ${vite.cache.slice(ROOT.length + 1)})${STRICT ? ', strict' : ''}${RERUN ? ', rerun-failed' : ''}; load ${load()}`);

if (SERVE) { console.log('serving; Ctrl-C stops it'); await new Promise(() => {}); }

const started = Date.now();
let results;
const runFile = (f) => new Promise((ok) => {
  // each file is a plain script (exit 1 on any FAIL) or a node:test file; both run as `node <file>`
  const child = spawn(process.execPath, [resolve(dir, f)], {
    cwd: ROOT, stdio: jobs === 1 ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, LAKESHORE_BASE: BASE, LAKESHORE_STRICT: STRICT ? '1' : '', LAKESHORE_APP: APP },
  });
  active.add(child);
  // Stream diagnostics immediately. One slow or noisy file must not
  // retain a whole browser log in memory or obscure a sibling's failure.
  if (jobs > 1) {
    for (const input of [child.stdout, child.stderr]) {
      createInterface({ input, crlfDelay: Infinity }).on('line', line => console.log(`[${f}] ${line}`));
    }
  }
  let failed = false;
  child.once('error', err => { failed = true; console.error(f, err.message); });
  const timer = setTimeout(() => {
    failed = true;
    console.log(`FAIL  ${f}: no exit after ${FILE_TIMEOUT_MS / 1000} s, stopped`);
    child.kill('SIGTERM');
  }, FILE_TIMEOUT_MS);
  child.once('close', code => {
    active.delete(child);
    clearTimeout(timer);
    ok(failed || code !== 0 ? 1 : 0);
  });
});
try {
  let done = 0;
  const times = V2 && jobs > 1 ? await pageHistory(resolve(ROOT, 'renders')) : undefined;
  results = await runQueue(files, jobs, async (f) => {
    const t0 = Date.now(), l0 = load();
    console.log(`pages: starting ${f}`);
    const code = await runFile(f);
    const status = code ? 'FAIL' : 'pass', s = (Date.now() - t0) / 1000;
    console.log(`pages: ${++done}/${files.length} ${status} ${f} ${s.toFixed(1)}s (elapsed ${Math.round((Date.now() - started) / 1000)}s)`);
    return { f, code, status, s, load: l0 };
  }, times);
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
console.log(`\ntest:pages${V2 ? ' (v2)' : ''} summary (${files.length} files in ${Math.round((Date.now() - started) / 1000)} s, ${jobs} workers, load now ${load()})`);
for (const r of results) {
  console.log(`  ${r.status.padEnd(5)}  ${r.f}  ${r.s.toFixed(0)} s, load ${r.load}${r.rerun ? `; re-run ${r.rerun.code ? 'FAIL' : 'pass'} ${r.rerun.s.toFixed(0)} s, load ${r.rerun.load}` : ''}`);
}
const failed = results.filter((r) => r.status === 'FAIL').length;
if (flaky.length) console.log(`${flaky.length} page file(s) FLAKY (failed, then passed alone; logged to renders/flaky.log)`);
console.log(failed ? `${failed} of ${results.length} page files failed` : `all ${results.length} page files pass${flaky.length ? ` (${flaky.length} FLAKY)` : ''}${STRICT ? ' (strict)' : ' (budgets reported, not gated; --strict gates them)'}`);
process.exit(failed ? 1 : 0);
