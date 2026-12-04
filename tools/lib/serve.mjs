// The browser tools' shared setup: the repo root, the Chrome they drive, a free port and a private Vite with a fresh cache.
// tools/test_pages.mjs, tools/goldens.mjs and tools/dist-smoke.mjs start their servers and browsers here; the page tests'
// harness (v2/tests/pages/lib/harness.mjs) launches the same Chrome with the same switches.
//   const vite = await startVite({ v2: true, tag: 'pages' });   // { base, cache, stop() }: never the shared node_modules/.vite
//   const browser = await launchChrome();                          // headless, WebGPU on; LAKESHORE_CHROME names another Chrome
//   onSignals(stop)                                                // Ctrl-C and SIGTERM stop the server first, then exit 130
// LAKESHORE_PORT fixes the port (a helper's own range); otherwise a free one.
import { createServer as netServer } from 'node:net';
import { existsSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const CHROME_ARGS = Object.freeze(['--enable-unsafe-webgpu', '--no-first-run']);

const freePort = () => new Promise((ok, no) => {
  const s = netServer();
  s.once('error', no);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});
export const portOf = async () => (process.env.LAKESHORE_PORT ? Number(process.env.LAKESHORE_PORT) : freePort());

// exit 2 with the reason when the Chrome is missing (each tool's own message prefix)
export function needChrome(tag) {
  if (!existsSync(CHROME)) { console.error(`${tag}: Chrome not found at ${CHROME}; set LAKESHORE_CHROME`); process.exit(2); }
}

export async function launchChrome(extra = []) {
  const { chromium } = await import('playwright-core');
  return chromium.launch({ executablePath: CHROME, headless: true, args: [...CHROME_ARGS, ...extra] });
}

// a private Vite on its own fresh cache (renders/.vite-<tag>-run-<pid>, removed by stop()): a cache kept across a code
// change left a page waiting for a dep reload that never comes (hmr is off). The v2 page's root and config with v2: true.
export async function startVite({ v2 = false, tag }) {
  const { createServer } = await import('vite');
  const port = await portOf();
  const cache = resolve(ROOT, 'renders', `.vite-${tag}${v2 ? '-v2' : ''}-run-${process.pid}`);
  rmSync(cache, { recursive: true, force: true });
  const server = await createServer({
    root: v2 ? resolve(ROOT, 'v2') : ROOT,
    configFile: resolve(ROOT, v2 ? 'v2/vite.config.js' : 'vite.config.js'),
    cacheDir: cache, clearScreen: false,
    logLevel: 'error',   // the pages' forwarded console warnings drown the checks
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
  });
  await server.listen();
  const base = `http://127.0.0.1:${port}`;
  await fetch(`${base}/`).catch(() => null);   // warm the dep optimiser: the first page then never meets a re-optimise reload
  let stopped = false;
  return { base, cache, async stop() { if (stopped) return; stopped = true; try { await server.close(); } finally { rmSync(cache, { recursive: true, force: true }); } } };
}

export function onSignals(stop) {
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { try { await stop(); } finally { process.exit(130); } });
}
