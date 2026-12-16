#!/usr/bin/env node
// Build the gliders' Blender models: each spec (tools/gliders/sailplane_spec.mjs, free_spec.mjs, kit_spec.mjs) written to a temporary
// folder, then headless Blender runs its script on it (build_sailplane.py: v2/assets/gliders/sailplane.glb and sailplane-cockpit.glb;
// build_free.py: hang.glb and para.glb; build_kit.py: the pilots' flying kit, which kit_spec.mjs packs into pilot-kit.bin; build_launch.py:
// launch.glb, the hill launch's props from launch_spec.mjs).
//   node tools/gliders/build.mjs [--check] [--tmp <dir>]
//     --tmp    the temporary folder (default renders/gliders-build): it is emptied, so it must be a folder inside a renders/ folder
//              (an empty or other path is refused: an empty one would be the current folder)
//     --check  builds twice into the temporary folder and compares the bytes with each other and with the checked-in models (exit 1 if
//              any differ: the build is reproducible and the models are its output)
//   BLENDER (env): the Blender binary (default: the macOS app's)
import { writeFileSync, readFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { sailplaneSpec } from './sailplane_spec.mjs';
import { hangSpec, paraSpec } from './free_spec.mjs';
import { kitSpec, packKit } from './kit_spec.mjs';
import { launchSpec } from './launch_spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BLENDER = process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';
const OUT = resolve(ROOT, 'v2/assets/gliders');
// each run: its spec, its script, the script's leading arguments, the models it writes (pack: Blender writes JSON that this packs)
const RUNS = [
  { spec: sailplaneSpec, script: 'build_sailplane.py', args: [], out: ['sailplane.glb', 'sailplane-cockpit.glb'] },
  { spec: hangSpec, script: 'build_free.py', args: ['hang'], out: ['hang.glb'] },
  { spec: paraSpec, script: 'build_free.py', args: ['para'], out: ['para.glb'] },
  { spec: kitSpec, script: 'build_kit.py', args: [], out: ['pilot-kit.bin'], pack: packKit },
  { spec: launchSpec, script: 'build_launch.py', args: [], out: ['launch.glb'] },
];
const NAMES = RUNS.flatMap((r) => r.out);
// the temporary folder, refused unless it is a folder inside a renders/ folder (it is removed and made again on each build)
export function tmpDir(arg) {
  if (typeof arg !== 'string' || !arg.trim()) throw new Error('--tmp: give a folder inside a renders/ folder');
  const d = resolve(arg), parts = d.split(sep), r = parts.lastIndexOf('renders');
  if (r < 0 || r >= parts.length - 1) throw new Error(`--tmp ${arg}: not a folder inside a renders/ folder`);
  return d;
}
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);

async function build(dir) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  for (const r of RUNS) {
    const spec = resolve(dir, `${r.out[0]}.json`), outs = r.out.map((n) => resolve(dir, r.pack ? `${n}.shells.json` : n));
    writeFileSync(spec, JSON.stringify(await r.spec()));
    execFileSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', resolve(ROOT, 'tools/gliders', r.script), '--', ...r.args, spec, ...outs],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    if (r.pack) writeFileSync(resolve(dir, r.out[0]), await r.pack(JSON.parse(readFileSync(outs[0], 'utf8'))));
  }
  return NAMES.map((n) => resolve(dir, n));
}

async function main(args) {
  const check = args.includes('--check'), at = args.indexOf('--tmp');
  const TMP = tmpDir(at >= 0 ? args[at + 1] : resolve(ROOT, 'renders/gliders-build'));
  if (check) {
    const a = await build(resolve(TMP, 'a')), b = await build(resolve(TMP, 'b'));
    let ok = true;
    NAMES.forEach((n, i) => {
      const sa = sha(a[i]), sb = sha(b[i]), sc = sha(resolve(OUT, n));
      const same = sa === sb && sa === sc; ok &&= same;
      console.log(`${same ? 'same' : 'DIFFERS'}  ${n}: build 1 ${sa}, build 2 ${sb}, checked in ${sc} (${readFileSync(a[i]).length} bytes)`);
    });
    process.exit(ok ? 0 : 1);
  }
  mkdirSync(OUT, { recursive: true });
  (await build(TMP)).forEach((f, i) => { copyFileSync(f, resolve(OUT, NAMES[i])); console.log(`wrote v2/assets/gliders/${NAMES[i]} (${readFileSync(f).length} bytes, ${sha(f)})`); });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv.slice(2));
