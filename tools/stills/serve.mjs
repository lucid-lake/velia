// stills: v2's Vite on a given port with a dep cache inside this worktree (never the shared node_modules/.vite)
//   node tools/stills/serve.mjs [port=5620]
import { createServer } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const port = +(process.argv[2] ?? 5620);
const s = await createServer({ configFile: resolve(ROOT, 'v2/vite.config.js'), cacheDir: resolve(ROOT, '.stills-tmp/vite'), clearScreen: false,
  // the stills' 8K Milky Way (tools/stills/mw8k.mjs; untracked, dev only, read under ?mwmap=8k)
  plugins: [{ name: 'stills-mw8k', configureServer(sv) { sv.middlewares.use('/data/sky/milkyway-8k.png', (req, res, next) => { const f = resolve(ROOT, 'data/sky/milkyway-8k.png'); if (!existsSync(f)) return next(); res.setHeader('Content-Type', 'image/png'); res.end(readFileSync(f)); }); } }], logLevel: 'warn', server: { host: '127.0.0.1', port, strictPort: true, hmr: false } });
await s.listen(); console.log('stills vite on', port);
