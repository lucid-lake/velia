#!/usr/bin/env node
// Build the gliders' Blender models: the spec (tools/gliders/sailplane_spec.mjs) written to a temporary folder, then headless Blender
// runs tools/gliders/build_sailplane.py on it and writes v2/assets/gliders/sailplane.glb and sailplane-cockpit.glb.
//   node tools/gliders/build.mjs [--check] [--tmp <dir>]
//     --check  builds twice into the temporary folder and compares the bytes with each other and with the checked-in models (exit 1 if
//              any differ: the build is reproducible and the models are its output)
//   BLENDER (env): the Blender binary (default: the macOS app's)
import { writeFileSync, readFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { sailplaneSpec } from './sailplane_spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), check = args.includes('--check'), at = args.indexOf('--tmp');
const TMP = resolve(at >= 0 ? args[at + 1] : resolve(ROOT, 'renders/gliders-build'));
const BLENDER = process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';
const OUT = resolve(ROOT, 'v2/assets/gliders'), NAMES = ['sailplane.glb', 'sailplane-cockpit.glb'];
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);

function build(dir) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const spec = resolve(dir, 'sailplane-spec.json');
  writeFileSync(spec, JSON.stringify(sailplaneSpec()));
  execFileSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', resolve(ROOT, 'tools/gliders/build_sailplane.py'), '--', spec, ...NAMES.map((n) => resolve(dir, n))],
    { stdio: ['ignore', 'ignore', 'inherit'] });
  return NAMES.map((n) => resolve(dir, n));
}

if (check) {
  const a = build(resolve(TMP, 'a')), b = build(resolve(TMP, 'b'));
  let ok = true;
  NAMES.forEach((n, i) => {
    const sa = sha(a[i]), sb = sha(b[i]), sc = sha(resolve(OUT, n));
    const same = sa === sb && sa === sc; ok &&= same;
    console.log(`${same ? 'same' : 'DIFFERS'}  ${n}: build 1 ${sa}, build 2 ${sb}, checked in ${sc} (${readFileSync(a[i]).length} bytes)`);
  });
  process.exit(ok ? 0 : 1);
}
mkdirSync(OUT, { recursive: true });
build(TMP).forEach((f, i) => { copyFileSync(f, resolve(OUT, NAMES[i])); console.log(`wrote v2/assets/gliders/${NAMES[i]} (${readFileSync(f).length} bytes, ${sha(f)})`); });
