#!/usr/bin/env node
// The air pack's size in a build (v2/living/airPack.js AIR_PACK, tools/lib/airPack.mjs): the files a first glider pick fetches, their
// bytes raw and brotli, against the target (12 MB) and the ceiling (25 MB). Exit 1 over the ceiling (tools/gate.sh runs it after the build).
//   node tools/air-pack.mjs [--dist dist-v2] [--json]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { ROOT } from './lib/serve.mjs';
import { airPackFiles, airPackCheck } from './lib/airPack.mjs';
import { AIR_PACK } from '../v2/living/airPack.js';

const args = process.argv.slice(2), at = args.indexOf('--dist');
const dist = resolve(ROOT, at >= 0 ? args[at + 1] : 'dist-v2'), A = resolve(dist, 'assets');
if (!existsSync(resolve(dist, 'index.html'))) { console.error(`air-pack: no build in ${dist} (npm run build:v2 first)`); process.exit(2); }
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const entries = [...html.matchAll(/<script[^>]+type="module"[^>]+src="\/assets\/([^"]+\.js)"/g)].map((m) => m[1]);
const code = new Map(readdirSync(A).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(resolve(A, f), 'utf8')]));
const files = airPackFiles({ code, entries, mark: 'glider-solid' });   // the wing's pipeline: only the glider's chunk names it
const raw = (f) => Buffer.byteLength(code.get(f)), br = (f) => brotliCompressSync(Buffer.from(code.get(f)), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const r = airPackCheck({ files, bytes: raw, ceiling: AIR_PACK.ceilingBytes, target: AIR_PACK.targetBytes });
const brotli = files.reduce((s, f) => s + br(f), 0);
if (args.includes('--json')) console.log(JSON.stringify({ files, raw: r.bytes, brotli, ok: r.ok }, null, 2));
else console.log(`${r.line}; ${(brotli / 1e6).toFixed(2)} MB brotli (${files.join(', ')})`);
process.exit(r.ok ? 0 : 1);
