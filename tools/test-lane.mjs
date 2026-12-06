// A fast test lane (npm run test:v2, npm test) with each test's wall time recorded and linted.
// Runs node --test on the globs with the spec reporter as before, writes every top-level test's time to
// renders/test-durations-<lane>.jsonl, prints the slowest five and checks each against LIMIT_S: the fast lanes run on every merge,
// so a long sweep or a long sim belongs in the slow lane (npm run test:v2:slow, v2/tests/slow/*.slow.mjs; npm run test:slow,
// tests/slow/*.slow.mjs) with a small sample of it left here.
// A wall time is not behaviour (a loaded or sleeping Mac stretches it), so an over-limit test fails the lane only when strict
// (LAKESHORE_STRICT=1 or LAKESHORE_DURATION_STRICT=1, a quiet, awake machine; tools/gate.sh sets it when the load is low);
// otherwise it prints an OVER line. A run the Mac slept through (kern.waketime after the start) is never gated.
//   node tools/test-lane.mjs <lane> <glob...>
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// the slowest fast test (regatta-r4's pack by skill) takes 6 s alone and 11 s inside the full parallel v2 run at load 5;
// LAKESHORE_LANE_LIMIT_S overrides it (tools/gate.sh: 30 s, as the other lanes run beside it)
const LIMIT_S = +(process.env.LAKESHORE_LANE_LIMIT_S || 15);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [lane, ...globs] = process.argv.slice(2);
if (!lane || !globs.length) { console.error('usage: node tools/test-lane.mjs <lane> <glob...>'); process.exit(2); }
const STRICT = process.env.LAKESHORE_STRICT === '1' || process.env.LAKESHORE_DURATION_STRICT === '1';
const out = resolve(ROOT, 'renders', `test-durations-${lane}.jsonl`);
mkdirSync(dirname(out), { recursive: true });
if (existsSync(out)) rmSync(out);

// the last wake from sleep (macOS), in s since the epoch; null elsewhere
const wakeAt = () => { try { const m = /sec = (\d+)/.exec(execFileSync('sysctl', ['-n', 'kern.waketime'], { encoding: 'utf8' })); return m ? +m[1] : null; } catch { return null; } };
const t0 = Date.now() / 1000;
const args = ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout',
  `--test-reporter=${resolve(ROOT, 'tools/lib/duration-reporter.mjs')}`, `--test-reporter-destination=${out}`, ...globs];
const code = await new Promise((ok) => spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit' }).on('exit', (c, s) => ok(c ?? (s ? 1 : 0))));
const woke = wakeAt(), slept = woke != null && woke > t0;

const rows = existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
rows.sort((a, b) => b.ms - a.ms);
const s = (r) => `${(r.ms / 1000).toFixed(1)} s  ${r.file ?? '?'}: ${r.name.length > 90 ? r.name.slice(0, 89) + '…' : r.name}`;
console.log(`\n${lane}: slowest five of ${rows.length} tests (all in ${out.slice(ROOT.length + 1)}):`);
for (const r of rows.slice(0, 5)) console.log(`  ${s(r)}`);
const over = rows.filter((r) => r.ms > LIMIT_S * 1000);
let fail = false;
if (over.length) {
  const gated = STRICT && !slept;
  const why = gated ? '' : slept ? ' (not gated: the Mac slept during the run)' : ' (not gated: LAKESHORE_STRICT=1 on a quiet machine gates it)';
  console.log(`${lane}: ${over.length} test(s) over the fast lane's ${LIMIT_S} s limit${why}:`);
  for (const r of over) console.log(`  OVER ${s(r)}`);
  console.log(`  move the long sweep to the slow lane (v2/tests/slow/*.slow.mjs, npm run test:v2:slow; tests/slow/, npm run test:slow) and keep a small sample of it here`);
  fail = gated;
}
process.exit(code || (fail ? 1 : 0));
