// The repo's own files, for the tests that scan the source tree (import guards, lints, reference checks).
// In a git checkout: `git ls-files` (tracked plus untracked files that are not ignored), so a git worktree or clone nested
// inside (.worktrees/, .claude/worktrees/, any folder with its own .git) and ignored folders (node_modules, dist) never
// count as our source. Outside a checkout (a source tarball): a walk that skips the same folders.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// folders a walk never enters, by name at any depth, and by path from the root
const SKIP_NAMES = new Set(['node_modules', '.git', '.worktrees']);
const SKIP_PATHS = new Set(['.claude/worktrees']);

const cache = new Map();

// root's git listing (repo-relative, '/'-separated), or null when root is not the top of its own checkout
function gitList(root) {
  let top;
  try { top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
  if (realpathSync(top) !== realpathSync(root)) return null;   // root sits inside some other checkout: that listing is not ours
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  // a nested checkout that is not ignored is listed as one 'dir/' entry (or file by file when its .git is broken); a tracked
  // file deleted on disk is listed but absent
  const nested = nestedCheck(root);
  return out.split('\0').filter((p) => p && !p.endsWith('/') && !nested(p) && existsSync(join(root, p)));
}

// (rel) => true when a folder between root and rel holds a .git entry (a worktree or clone inside the repo)
function nestedCheck(root) {
  const memo = new Map();
  const inNested = (dir) => {
    if (!dir) return false;
    if (!memo.has(dir)) memo.set(dir, existsSync(join(root, dir, '.git')) || inNested(dir.slice(0, Math.max(0, dir.lastIndexOf('/')))));
    return memo.get(dir);
  };
  return (rel) => inNested(rel.slice(0, Math.max(0, rel.lastIndexOf('/'))));
}

// the walk for a tree with no git: skips node_modules, .git, .worktrees, .claude/worktrees and any nested checkout
function walkList(root) {
  const out = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      const isDir = e.isDirectory() || (e.isSymbolicLink() && statSync(join(root, p), { throwIfNoEntry: false })?.isDirectory());
      if (!isDir) { out.push(p); continue; }
      if (SKIP_NAMES.has(e.name) || SKIP_PATHS.has(p) || existsSync(join(root, p, '.git'))) continue;
      walk(p);
    }
  };
  walk('');
  return out;
}

export function listAll(root = ROOT) {
  if (!cache.has(root)) cache.set(root, (gitList(root) ?? walkList(root)).sort());
  return cache.get(root);
}

// The files under each of dirs (relative to root or absolute; '.' is the whole repo), as absolute paths, sorted.
// skip: folder names left out at any depth below a dir (e.g. 'tests', 'golden'). match: a RegExp or a test on the path.
export function repoFiles(dirs = ['.'], { root = ROOT, skip = [], match } = {}) {
  const all = listAll(root), skipSet = new Set(skip), seen = new Set(), out = [];
  const keep = typeof match === 'function' ? match : match ? (p) => match.test(p) : () => true;
  for (const d of [].concat(dirs)) {
    const base = (isAbsolute(d) ? relative(root, d) : d).split(sep).join('/').replace(/^\.(\/|$)/, '').replace(/\/+$/, '');
    const prefix = base ? `${base}/` : '';
    for (const rel of all) {
      if (prefix && !rel.startsWith(prefix)) continue;
      const below = rel.slice(prefix.length).split('/');
      if (below.slice(0, -1).some((s) => skipSet.has(s))) continue;
      const abs = join(root, rel);
      if (!seen.has(abs) && keep(abs)) { seen.add(abs); out.push(abs); }
    }
  }
  return out.sort();
}
