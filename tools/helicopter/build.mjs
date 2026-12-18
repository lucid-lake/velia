#!/usr/bin/env node
// Build the sightseeing helicopter's Blender model: its spec (tools/helicopter/r44_spec.mjs) written to a temporary folder, then
// headless Blender runs tools/helicopter/build.py on it → v2/assets/helicopter/r44.glb.
//   node tools/helicopter/build.mjs [--check] [--tmp <dir>]
//     --tmp    the temporary folder (default renders/helicopter-build): emptied, so it must be a folder inside a renders/ folder
//     --check  builds twice and compares the bytes with each other and with the checked-in model (exit 1 if any differ)
//   BLENDER (env): the Blender binary (default: the macOS app's)
import { writeFileSync, readFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { r44Spec } from './r44_spec.mjs';
import { tmpDir } from '../gliders/build.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BLENDER = process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';
const OUT = resolve(ROOT, 'v2/assets/helicopter/r44.glb');
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);

function build(dir) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const spec = resolve(dir, 'r44.json'), out = resolve(dir, 'r44.glb');
  writeFileSync(spec, JSON.stringify(r44Spec()));
  execFileSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', resolve(ROOT, 'tools/helicopter/build.py'), '--', spec, out], { stdio: ['ignore', 'ignore', 'inherit'] });
  return out;
}

const args = process.argv.slice(2), at = args.indexOf('--tmp');
const TMP = tmpDir(at >= 0 ? args[at + 1] : resolve(ROOT, 'renders/helicopter-build'));
if (args.includes('--check')) {
  const a = build(resolve(TMP, 'a')), b = build(resolve(TMP, 'b'));
  const sa = sha(a), sb = sha(b), sc = sha(OUT), same = sa === sb && sa === sc;
  console.log(`${same ? 'same' : 'DIFFERS'}  r44.glb: build 1 ${sa}, build 2 ${sb}, checked in ${sc} (${readFileSync(a).length} bytes)`);
  process.exit(same ? 0 : 1);
}
mkdirSync(dirname(OUT), { recursive: true });
const f = build(TMP); copyFileSync(f, OUT);
console.log(`wrote v2/assets/helicopter/r44.glb (${readFileSync(f).length} bytes, ${sha(f)})`);
