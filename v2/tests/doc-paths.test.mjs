// The docs name files that exist. Every repo path a tracked .md file names (a backticked token with a file extension or a
// trailing slash, or a relative Markdown link) must resolve: next to the .md file, from the repo root, or from v2/. Build
// output and local caches (git-ignored) never fail, nor do the paths in EXAMPLES. The history notes and the licence
// record name files that moved or never left the dev machine; STALE caps their misses per file, so the count can only
// fall (lower a cap when you fix one). A second check fails on the two marks a past text scrub left in sentences,
// ";:" and ",'s ", in tracked .md, .js and .mjs files; BROKEN caps the files that still carry one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// git-ignored output and caches: a doc may name them before they exist
const GENERATED = /^(dist|dist-v2|dist-classic|dist-site|renders|\.cache|node_modules|\.vite|\.vite-v2|\.venv)\//;
// paths a doc names on purpose though they are not in the repo, each with its reason
const EXAMPLES = new Map([
  ['v2/school/plan.js', 'the worked example of adding a new mode (v2/README.md)'],
  ['v2/school/index.js', 'the worked example of adding a new mode (v2/README.md)'],
]);
// files whose misses are history (moved v1 files, dev tools that are not in this repo, upstream projects' paths); caps only fall
const STALE = {
  'ATTRIBUTION.md': 73,
  'src/modes/README.md': 32,
  'v2/notes/audio.md': 3,
  'v2/notes/boat.md': 30,
  'v2/notes/cruise.md': 2,
  'v2/notes/engine.md': 15,
  'v2/notes/living.md': 6,
  'v2/notes/perf.md': 9,
  'v2/notes/phone.md': 9,
  'v2/notes/regatta.md': 9,
  'v2/notes/run-and-tools.md': 27,
  'v2/notes/sky.md': 22,
  'v2/notes/terrain.md': 13,
  'v2/notes/ui.md': 28,
  'v2/notes/water.md': 19,
};
// code files that still carry a scrub mark; fix the comment when you touch the line, then drop the row
const BROKEN = {
  'classic/src/shell.js': 1,
  'v2/main.js': 2,
  'v2/render/tessie.js': 1,
};

const EXT = /\.(m?js|ts|md|json|py|sh|html|css|wgsl|ya?ml|txt|toml|png|webp|jpg|svg|glb|bin|gz|opus|m4a)$/;

function tracked(globs) {
  try { return execFileSync('git', ['ls-files', '-z', ...globs], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean); }
  catch { return null; }   // not a git checkout (a source tarball): nothing to list
}

// the repo paths one .md line names
export function pathsIn(line) {
  const out = [];
  for (const m of line.matchAll(/`([^`\n]+)`/g)) {
    for (let tok of m[1].split(/[\s,;()]+/)) {
      tok = tok.replace(/[.:]+$/, '').replace(/^\.\//, '');
      if (!tok || /[<>*…{}$|?=@\\'"]|https?:|^[-~/]/.test(tok)) continue;   // a pattern, a placeholder, a flag, a URL or an absolute path
      if (!tok.includes('/') || !/^[\w.\-/]+$/.test(tok)) continue;            // a bare name is prose, not a path
      if (!EXT.test(tok) && !tok.endsWith('/')) continue;                        // an import specifier or a fraction
      out.push(tok);
    }
  }
  for (const m of line.matchAll(/\]\(([^)\s#]+)(#[^)]*)?\)/g)) {
    if (!/^(https?:|mailto:|#)/.test(m[1])) out.push(m[1].replace(/^\.\//, ''));
  }
  return out;
}

function resolves(md, p) {
  if (GENERATED.test(p) || EXAMPLES.has(p)) return true;
  return [join(dirname(md), p), p, join('v2', p)].some((c) => existsSync(join(ROOT, normalize(c))));
}

export function missingPaths(md) {
  const misses = [];
  readFileSync(join(ROOT, md), 'utf8').split('\n').forEach((line, i) => {
    for (const p of pathsIn(line)) if (!resolves(md, p)) misses.push(`${md}:${i + 1}: ${p}`);
  });
  return misses;
}

test('the token rule: paths with an extension or a trailing slash, not prose, flags or placeholders', () => {
  assert.deepEqual(pathsIn('Run `node tools/gate.sh --name <n>` then read `v2/notes/` and `plan.js`.'), ['tools/gate.sh', 'v2/notes/']);
  assert.deepEqual(pathsIn('a fraction `1/60`, a specifier `three/webgpu`, a glob `v2/**/*.js`, a link [x](LICENSE) and [y](https://a.b/c)'), ['LICENSE']);
  assert.equal(resolves('README.md', 'renders/captures/v2/'), true, 'build output and caches never fail');
  assert.equal(resolves('v2/notes/ui.md', 'engine/modes.js'), true, 'a v2-relative path resolves');
  assert.equal(resolves('README.md', 'tools/no-such-tool.mjs'), false);
});

test('every path a tracked .md file names exists (STALE files: no more misses than their cap)', (t) => {
  const mds = tracked(['*.md']);
  if (!mds) { t.skip('not a git checkout'); return; }
  const over = [];
  for (const md of mds) {
    const misses = missingPaths(md);
    const cap = STALE[md] ?? 0;
    if (misses.length > cap) over.push(`${md}: ${misses.length} missing paths (cap ${cap})\n  ${misses.join('\n  ')}`);
  }
  assert.deepEqual(over, [], 'fix the path, or name the file it became');
  for (const md of Object.keys(STALE)) assert.ok(mds.includes(md), `${md} is in STALE but not tracked: drop its row`);
});

test('no scrub marks (";:" or ",\'s ") in tracked .md, .js and .mjs files', (t) => {
  const files = tracked(['*.md', '*.js', '*.mjs']);
  if (!files) { t.skip('not a git checkout'); return; }
  const MARK = /;:|,'s /g;
  const over = [];
  for (const f of files) {
    if (f === 'v2/tests/doc-paths.test.mjs') continue;   // this file names the marks
    const hits = readFileSync(join(ROOT, f), 'utf8').split('\n').flatMap((l, i) => (l.match(MARK) || []).map(() => `${f}:${i + 1}`));
    if (hits.length > (BROKEN[f] ?? 0)) over.push(`${hits.join(', ')} (cap ${BROKEN[f] ?? 0})`);
  }
  assert.deepEqual(over, [], 'a sentence lost words: rewrite it so it reads whole');
});
