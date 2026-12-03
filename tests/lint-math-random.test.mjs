// One determinism lint (refactor round 3 D2; was five greps in air, boatAudio, sfx, birds, race-rules): the URL contract says
// no Math.random in the scene. Code only (line and block comments stripped); a bare reference (a default parameter) counts too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['src/sim/air.js', 'src/boatAudio.js', 'src/sfx.js', 'src/audio.js', 'src/sim/race/rules.js',
  ...readdirSync(join(ROOT, 'src/birds')).filter((f) => f.endsWith('.js')).map((f) => `src/birds/${f}`)];
// v2's scene folders, every .js and .mjs file in them (sub-folders too)
const V2_DIRS = ['sim', 'living', 'stage', 'regatta', 'cruise', 'render', 'audio'];
const walk = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(`${d}/${e.name}`) : /\.m?js$/.test(e.name) ? [`${d}/${e.name}`] : []);
const V2_FILES = V2_DIRS.flatMap((d) => walk(`v2/${d}`));
// files allowed to call Math.random, each with its reason: only randomness that never reaches the scene, the sim or a test's
// result (a draw the URL's seed must repeat never belongs here; pass a seeded stream instead). Empty: every file above is seeded.
const ALLOW = new Map([]);

const code = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('no Math.random() in the air, the boat and sfx audio, the birds or the race rules', () => {
  for (const f of FILES) assert.ok(!/\bMath\.random\b/.test(code(f)), `${f}: Math.random`);
});

test('no Math.random in v2\'s sim, living, stage, regatta, cruise, render and audio folders (outside the allow-list)', () => {
  assert.ok(V2_FILES.length > 100, `${V2_FILES.length} files walked`);
  for (const f of ALLOW.keys()) assert.ok(V2_FILES.includes(f), `${f}: an allow-list row for a file that is gone`);
  for (const f of V2_FILES) if (!ALLOW.has(f)) assert.ok(!/\bMath\.random\b/.test(code(f)), `${f}: Math.random (pass a seeded stream)`);
});
