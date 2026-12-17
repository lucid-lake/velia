// One flight, many cameras: a shot file's take rendered once from each of its "cameras" (glider.mjs --camera <name>, one after
// the other on one Vite), then the frame-match check: every take's cut log must show the same frames of the same flight (the
// craft in the same place and attitude at every written frame: glider-shot.mjs MATCH), so the clips cut together on any frame.
//   node tools/film/glider-cams.mjs --shot tools/film/glider-shots/<file>.json --out <dir> [--cameras tail,shore] [--base url]
//        [any of glider.mjs's own flags: --probe [s], --frames n, --keep-frames, --no-encode, --stills t,t]
// Without --cameras: every camera of the shot. Exits 1 when a take fails or the flights differ.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, startVite, onSignals } from '../lib/serve.mjs';
import { flightMatch } from './glider-shot.mjs';

const argv = process.argv.slice(2), at = (k) => argv.indexOf(`--${k}`), val = (k) => (at(k) < 0 ? null : argv[at(k) + 1]);
if (!val('shot') || !val('out')) { console.log('node tools/film/glider-cams.mjs --shot <file.json> --out <dir> [--cameras a,b] [--base url] [glider.mjs flags]'); process.exit(2); }
const shot = JSON.parse(readFileSync(resolve(ROOT, val('shot')), 'utf8')), names = val('cameras')?.split(',') ?? Object.keys(shot.cameras ?? {});
if (names.length < 2) { console.error(`glider-cams: ${shot.name} needs two cameras or more to match (${names.join(', ') || 'no "cameras"'})`); process.exit(2); }
const pass = argv.filter((a, i) => !['--cameras', '--base'].includes(a) && !['--cameras', '--base'].includes(argv[i - 1]));

const vite = val('base') ? null : await startVite({ v2: true, tag: 'film' });
if (vite) onSignals(vite.stop);
let code = 0;
try {
  for (const name of names) {
    // awaited, never spawnSync: this process serves the page (its Vite) while the take runs
    const status = await new Promise((done) => spawn(process.execPath, [resolve(ROOT, 'tools/film/glider.mjs'), ...pass, '--camera', name, '--base', val('base') ?? vite.base], { stdio: 'inherit' }).on('error', () => done(null)).on('exit', done));
    if (status !== 0) throw new Error(`the take from "${name}" failed`);
  }
  const m = flightMatch(names.map((n) => JSON.parse(readFileSync(resolve(val('out'), `${shot.name}-${n}.json`), 'utf8'))));
  console.log(`frame match: ${m.why}`);
  if (!m.same) code = 1;
} catch (e) {
  console.error(`glider-cams ${shot.name}: ${e?.message ?? e}`); code = 1;
} finally {
  if (vite) await vite.stop();
}
process.exit(code);
