#!/usr/bin/env node
// The built page's chunk graph (dist-v2 by default): the first paint's static closure (the entry script in index.html and every chunk
// it imports statically), its bytes raw and brotli, and which chunks a marker string lives in, and whether each is in that closure.
//   node tools/chunk_report.mjs [--dist dist-v2] [--mark lk-tplay] [--mark ...] [--boot-mark tessie.glb] [--json]
// A marker names code that must stay out of the first paint (Tessie's player: 'lk-tplay', its own DOM id). --boot-mark names a chunk
// the page imports at boot after the first paint (the desktop's creature chunk: the one naming her model file): the boot set is the
// first paint plus those chunks' static closures. Exit 1 when a marker is found in the first paint's or the boot set's closure.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const marks = args.flatMap((a, i) => (a === '--mark' ? [args[i + 1]] : []));
const dist = resolve(opt('--dist', 'dist-v2')), A = resolve(dist, 'assets');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const entries = [...html.matchAll(/<script[^>]+type="module"[^>]+src="\/assets\/([^"]+\.js)"/g)].map((m) => m[1]);
const files = readdirSync(A).filter((f) => f.endsWith('.js'));
const code = new Map(files.map((f) => [f, readFileSync(resolve(A, f), 'utf8')]));
// static imports: `import … from "./x.js"`, `import "./x.js"`, `export … from "./x.js"`; dynamic: `import("./x.js")`
const statics = (src) => [...src.matchAll(/(?:\bimport|\bexport)\s*(?:[\w*{}\s,$]+?\s*from\s*)?["'`]\.\/([\w.-]+\.js)["'`]/g)].map((m) => m[1]);
const dynamics = (src) => [...src.matchAll(/import\(\s*["'`]\.\/([\w.-]+\.js)["'`]\s*\)/g)].map((m) => m[1]);
const closeOver = (starts) => { const set = new Set(); const walk = (f) => { if (set.has(f) || !code.has(f)) return; set.add(f); for (const g of statics(code.get(f))) walk(g); }; for (const e of starts) walk(e); return set; };
const closure = closeOver(entries);
const bootMarks = args.flatMap((a, i) => (a === '--boot-mark' ? [args[i + 1]] : []));
const bootStarts = files.filter((f) => bootMarks.some((m) => code.get(f).includes(m)));
const boot = closeOver([...entries, ...bootStarts]);
const br = (s) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const bytes = (set) => { let raw = 0, brotli = 0; for (const f of set) { const s = code.get(f); raw += Buffer.byteLength(s); brotli += br(s); } return { chunks: set.size, raw, brotli }; };
const fp = bytes(closure), bt = bytes(boot);
const found = marks.map((m) => ({ mark: m, chunks: files.filter((f) => code.get(f).includes(m)).map((f) => ({ file: f, raw: Buffer.byteLength(code.get(f)), brotli: br(code.get(f)), firstPaint: closure.has(f), boot: boot.has(f), dynamicFrom: files.filter((g) => dynamics(code.get(g)).includes(f)) })) }));
const out = { dist: basename(dist), entries, firstPaint: fp, boot: bootStarts.length ? { starts: bootStarts, ...bt } : null, chunks: files.length, marks: found };
if (args.includes('--json')) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`first paint: ${fp.chunks} chunks, ${fp.raw} B raw, ${fp.brotli} B brotli (entry ${entries.join(', ')}); ${files.length} chunks in all`);
  if (out.boot) console.log(`boot set (first paint + ${bootStarts.join(', ')}): ${bt.chunks} chunks, ${bt.raw} B raw, ${bt.brotli} B brotli`);
  for (const m of found) for (const c of m.chunks) console.log(`  '${m.mark}': ${c.file} ${c.raw} B raw, ${c.brotli} B brotli, ${c.firstPaint ? 'IN THE FIRST PAINT' : c.boot ? 'IN THE BOOT SET' : 'lazy'}${c.dynamicFrom.length ? `, imported by ${c.dynamicFrom.join(', ')}` : ''}`);
}
process.exit(found.some((m) => m.chunks.some((c) => c.firstPaint || c.boot)) ? 1 : 0);
