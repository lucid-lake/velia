// The snapshot gate's texts (tests/helpers/sim-snapshots.mjs): records each mode × seed's snapshot texts into
// tests/fixtures/sim-snapshots.json `text`, so a machine with other Math bits can compare the numbers within NEAR_REL
// (tests/helpers/math-bits.mjs) where the recording Mac compares the bytes. A text is written only when its sha-256 and
// length are the fixture's pinned ones: the texts are the recorded bytes, never a new baseline. One mode per process
// (Sail runs on the small test lake, Cruise and Regatta on the real one).
//   node tools/sim-snapshots.mjs --texts sail|cruise|regatta
import { readFileSync, writeFileSync } from 'node:fs';

const mode = process.argv[process.argv.indexOf('--texts') + 1];
if (!process.argv.includes('--texts') || !['sail', 'cruise', 'regatta'].includes(mode)) {
  console.error('usage: node tools/sim-snapshots.mjs --texts sail|cruise|regatta'); process.exit(2);
}
const helper = { sail: 'sim-sail', cruise: 'sim-cruise', regatta: 'sim-regatta' }[mode];
const cap = mode[0].toUpperCase() + mode.slice(1);
const mod = await import(new URL(`../tests/helpers/${helper}.mjs`, import.meta.url));
const { recordRun, snapshotTexts, digest, FIXTURE_URL } = await import(new URL('../tests/helpers/sim-snapshots.mjs', import.meta.url));
const fx = JSON.parse(readFileSync(FIXTURE_URL, 'utf8'));
let bad = 0, n = 0;
for (const seed of Object.keys(fx.snapshots[mode])) {
  const texts = snapshotTexts(mode, recordRun(mode, +seed, mod[`run${cap}`]), mod[`replay${cap}`]);
  for (const [k, text] of Object.entries(texts)) {
    const want = fx.snapshots[mode][seed][k], got = digest(text);
    if (!want || got.sha256 !== want.sha256 || got.bytes !== want.bytes) {
      console.error(`${mode}/${seed}/${k}: not the pinned bytes`); bad++; continue;
    }
    fx.text[`${mode}/${seed}/${k}`] = text; n++;
  }
}
if (bad) { console.error(`${bad} texts differ from the pins: nothing written (run on a machine with the recording Math bits)`); process.exit(1); }
fx.text = Object.fromEntries(Object.entries(fx.text).sort(([a], [b]) => a.localeCompare(b)));
fx._ = 'The Simulation\'s snapshot texts (encodeState) over the voyage seeds: sha-256 + bytes, and the texts themselves '
  + '(tools/sim-snapshots.mjs --texts); tests/sim-snapshots.test.mjs.';
writeFileSync(FIXTURE_URL, JSON.stringify(fx, null, 1) + '\n');
console.log(`${mode}: ${n} texts written, each the pinned bytes`);
