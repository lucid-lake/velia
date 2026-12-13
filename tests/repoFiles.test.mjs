// The source-tree listing the scanning tests share (tests/helpers/repoFiles.mjs): the repo's own files, never a git worktree
// or clone nested inside it, never an ignored folder; the same answer from git and from the walk used outside a checkout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { repoFiles, ROOT } from './helpers/repoFiles.mjs';

const put = (root, rel, text = '') => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'ignore' });
const rel = (root, files) => files.map((p) => relative(root, p).split('\\').join('/'));

// a repo with tracked, untracked and ignored files, two nested checkouts (one real, one with a broken .git file) and a
// worktree folder; the source files of each name the same import, as a stray copy of the game would
function fixture() {
  const root = realpathSync(mkdtempSync(join(ROOT, 'node_modules', '.repofiles-')));
  git(root, 'init', '-q');
  put(root, '.gitignore', 'dist/\nnode_modules/\n.worktrees/\n');
  put(root, 'src/a.js', 'tracked'); put(root, 'src/deep/b.mjs', 'tracked');
  put(root, 'src/new.js', 'untracked, not ignored');
  put(root, 'dist/a.js', 'ignored build'); put(root, 'node_modules/x/index.js', 'ignored');
  put(root, '.worktrees/w/src/a.js', 'a worktree'); put(root, '.worktrees/w/.git', 'gitdir: /elsewhere');
  put(root, 'nested/real/src/a.js', 'a clone'); git(join(root, 'nested/real'), 'init', '-q');
  put(root, 'nested/broken/src/a.js', 'a worktree whose gitdir is gone'); put(root, 'nested/broken/.git', 'gitdir: /gone');
  put(root, '.claude/worktrees/c/src/a.js', 'a helper worktree'); put(root, '.claude/worktrees/c/.git', 'gitdir: /elsewhere');
  put(root, '.claude/notes.js', 'not a checkout');
  git(root, 'add', '.gitignore', 'src/a.js', 'src/deep/b.mjs');
  return root;
}
const OURS = ['.claude/notes.js', '.gitignore', 'src/a.js', 'src/deep/b.mjs', 'src/new.js'];

test('in a checkout: tracked and untracked files, no nested checkout, no ignored folder', (t) => {
  const root = fixture(); t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(rel(root, repoFiles(['.'], { root })), OURS);
  assert.deepEqual(rel(root, repoFiles(['src'], { root, skip: ['deep'], match: /\.js$/ })), ['src/a.js', 'src/new.js']);
  assert.deepEqual(rel(root, repoFiles([join(root, 'src/deep')], { root })), ['src/deep/b.mjs'], 'an absolute folder');
});

test('outside a checkout the walk gives the same files, and skips node_modules and dist only by their names', (t) => {
  const root = fixture(); t.after(() => rmSync(root, { recursive: true, force: true }));
  rmSync(join(root, '.git'), { recursive: true });
  assert.deepEqual(rel(root, repoFiles(['.'], { root, skip: ['dist'] })), OURS);
});

test('this repo: its own source is listed and the guard folders are not', () => {
  const files = rel(ROOT, repoFiles(['.']));
  for (const f of ['src/metrics.js', 'v2/main.js', 'tests/helpers/repoFiles.mjs']) assert.ok(files.includes(f), f);
  assert.deepEqual(files.filter((f) => /(^|\/)(node_modules|\.worktrees|\.git)\/|^\.claude\/worktrees\//.test(f)), []);
});
