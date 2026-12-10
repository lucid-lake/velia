// The public-repo scrub (tools/oss/scrub.mjs), run as a child process on small git repos made under node_modules/ (git-ignored,
// skipped by the tree scan). No network. Every fixture value that the scrub blocks is assembled at run time, so this file
// itself passes the scrub.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { userInfo } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRUB = join(ROOT, 'tools/oss/scrub.mjs');
const BASE = mkdtempSync(join(ROOT, 'node_modules', '.oss-scrub-'));
after(() => rmSync(BASE, { recursive: true, force: true }));

// fixture values, assembled so no literal in this file matches a rule
const KEY = 'AKIA' + 'Q7'.repeat(8);                       // AWS access key id shape
const HOME = '/' + 'Users' + '/alice' + '/code/x';          // a home folder
const MAIL = 'bob' + '@' + 'corp.io';                       // a real-looking address
const OK_MAIL = 'pat' + '@' + 'example.com';                // a reserved example domain
const AMOUNT = 'US' + '$' + '120';                          // an amount
const CITE = 'rese' + 'arch/12-plan.md';                    // a private-note path
const SECRET_WORD = 'quillfeather';                         // a made-up local-only name
const CODE_WORD = 'zephyrcode';                             // a made-up internal word
const ZERO = '0'.repeat(40);

// a clean environment: no inherited git state, no user or system git config
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
Object.assign(ENV, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
const GIT_ID = ['-c', 'user.name=Test', '-c', `user.email=${OK_MAIL}`, '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.no-hooks'];

let n = 0;
// a fresh repo with the given files (not committed); `parent` lets a case put a deny file one level above the repo
function repo(files = {}) {
  const parent = join(BASE, `case-${++n}`);
  const dir = join(parent, 'repo');
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  write(dir, files);
  return { dir, parent };
}
function write(dir, files) {
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), text); }
}
function git(dir, ...a) { return execFileSync('git', [...GIT_ID, ...a], { cwd: dir, env: ENV, encoding: 'utf8' }).trim(); }
function commit(dir, files, msg = 'chore: fixture', author) {
  write(dir, files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', msg, ...(author ? ['--author', author] : []));
  return git(dir, 'rev-parse', 'HEAD');
}
// runs the scrub in `dir`; generic rules only unless local is true (then deny files above the repo are read)
function scrub(dir, args, { local = false, input } = {}) {
  const env = { ...ENV };
  if (local) delete env.OSS_SCRUB_NO_LOCAL; else env.OSS_SCRUB_NO_LOCAL = '1';
  const r = spawnSync(process.execPath, [SCRUB, ...args], { cwd: dir, env, encoding: 'utf8', input });
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
}
const blocked = (out, kind) => new RegExp(`^\\s+${kind}\\s`, 'm').test(out);

test('a clean tree passes, allowed addresses included', () => {
  const { dir } = repo({ 'a.md': `Write to contact@lucidlakelabs.com or ${OK_MAIL}.\nsprite@2x.webp\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /scrub \(tree\): clean/);
});

test('secret: a key in a text file blocks and is never printed', () => {
  const { dir } = repo({ 'cfg.txt': `id = ${KEY}\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'secret'), r.out);
  assert.ok(!r.out.includes(KEY), 'the key must not be printed');
});

test('secret: a .env file blocks by its name alone', () => {
  const { dir } = repo({ '.env': 'NOTHING=1\n' });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /secret-bearing file name/);
});

test('local-path: a home folder blocks and the user name is masked', () => {
  const { dir } = repo({ 'a.md': `see ${HOME}\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'local-path'), r.out);
  assert.ok(!r.out.includes('alice'), r.out);
});

test('email: a real-looking address blocks', () => {
  const { dir } = repo({ 'a.md': `mail ${MAIL}\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'email'), r.out);
});

test('money: an amount blocks', () => {
  const { dir } = repo({ 'a.md': `it took ${AMOUNT}\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'money'), r.out);
});

test('citation: a private-note path blocks', () => {
  const { dir } = repo({ 'a.md': `from ${CITE}\n` });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'citation'), r.out);
});

test('internal: a word from a deny file blocks, and an allow rule lets it through', () => {
  const { dir, parent } = repo({ 'a.md': `the ${CODE_WORD} build\n` });
  writeFileSync(join(parent, '.oss-deny-words'), `internal: /${CODE_WORD}/i code name\n`);
  const r = scrub(dir, ['--tree', '.'], { local: true });
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'internal'), r.out);
  write(dir, { '.scrub-allow': `internal\t**\t${CODE_WORD}\t# the fixture's own word\n` });
  const ok = scrub(dir, ['--tree', '.'], { local: true });
  assert.equal(ok.code, 0, ok.out);
});

test('secret: a glob allow rule cannot allow a key; an exact-file rule can', () => {
  const { dir } = repo({ 'keys.txt': `fake ${KEY}\n`, '.scrub-allow': 'secret\t**\tAKIA\t# too broad\nsecret\t*.txt\tAKIA\t# too broad\n' });
  const r = scrub(dir, ['--tree', '.']);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'secret'), r.out);
  write(dir, { '.scrub-allow': 'secret\tkeys.txt\tAKIA\t# a made-up key in one named file\n' });
  const ok = scrub(dir, ['--tree', '.']);
  assert.equal(ok.code, 0, ok.out);
});

test('private-name: a name from a deny file blocks, is never printed and cannot be allowed', () => {
  const name = SECRET_WORD[0].toUpperCase() + SECRET_WORD.slice(1);
  const { dir, parent } = repo({ [`${SECRET_WORD}-log.md`]: `${name} was here\n`, '.scrub-allow': `private-name\t**\t.\t# never works\n` });
  writeFileSync(join(parent, '.oss-deny-words'), `# local-only\n${SECRET_WORD}\n`);
  const json = join(parent, 'hits.json');
  const report = join(parent, 'report.md');
  const r = scrub(dir, ['--tree', '.', '--json', json, '--report', report], { local: true });
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'private-name'), r.out);
  for (const text of [r.out, readFileSync(json, 'utf8'), readFileSync(report, 'utf8')]) assert.ok(!text.toLowerCase().includes(SECRET_WORD), text);
  assert.match(r.out, /<local-only name>/);
});

test('private-name: the login name blocks on a person\'s machine and not with the local lists off (CI)', () => {
  const login = userInfo().username;
  if (!login || login.length < 4) return;   // a login this short is never added
  const { dir } = repo({ 'a.md': `no GPU on the ${login} today\n` });
  const on = scrub(dir, ['--tree', '.'], { local: true });
  assert.equal(on.code, 1, on.out);
  assert.ok(blocked(on.out, 'private-name'), on.out);
  assert.ok(!on.out.includes(`the ${login} today`), 'the name must not be printed');
  const off = scrub(dir, ['--tree', '.']);
  assert.equal(off.code, 0, off.out);
});

test('--commit-msg ignores # lines and scans the rest', () => {
  const { dir } = repo();
  const msg = join(dir, 'MSG');
  writeFileSync(msg, `fix(app): a clean subject\n\n# from ${CITE}, ${MAIL}\n`);
  const ok = scrub(dir, ['--commit-msg', msg]);
  assert.equal(ok.code, 0, ok.out);
  writeFileSync(msg, `fix(app): a subject\n\nfrom ${CITE}\n`);
  const r = scrub(dir, ['--commit-msg', msg]);
  assert.equal(r.code, 1, r.out);
  assert.ok(blocked(r.out, 'citation'), r.out);
});

test('--staged scans added lines with their line numbers, not old or removed ones', () => {
  const { dir } = repo();
  commit(dir, { 'a.md': `one\nmail ${MAIL}\nthree\n` });
  write(dir, { 'a.md': `one\nmail ${MAIL}\nthree\nfour\n` });
  git(dir, 'add', '-A');
  const ok = scrub(dir, ['--staged']);
  assert.equal(ok.code, 0, ok.out);
  write(dir, { 'a.md': `one\nthree\nfour\nid ${KEY}\n` });
  git(dir, 'add', '-A');
  const r = scrub(dir, ['--staged']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /secret\s+a\.md:4\s/);
  assert.ok(!blocked(r.out, 'email'), r.out);
});

test('--staged blocks a staged .env file by name', () => {
  const { dir } = repo({ '.env.local': 'X=1\n' });
  git(dir, 'add', '-f', '-A');
  const r = scrub(dir, ['--staged']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /secret-bearing file name/);
});

test('--pre-push with a zero remote sha scans only the commits no remote has', () => {
  const { dir } = repo();
  const old = commit(dir, { 'a.md': `mail ${MAIL}\n` });
  git(dir, 'update-ref', 'refs/remotes/origin/main', old);   // the remote already has the old commit
  const clean = commit(dir, { 'b.md': 'fine\n' });
  const ok = scrub(dir, ['--pre-push'], { input: `refs/heads/main ${clean} refs/heads/main ${ZERO}\n` });
  assert.equal(ok.code, 0, ok.out);
  const bad = commit(dir, { 'c.md': `from ${CITE}\n` });
  const r = scrub(dir, ['--pre-push'], { input: `refs/heads/main ${bad} refs/heads/main ${ZERO}\n` });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /citation\s+c\.md:1\s/);
  assert.ok(!r.out.includes('a.md') && !blocked(r.out, 'email'), r.out);   // the pushed-before commit is not rescanned
});

test('--pre-push with a remote sha scans that range, the author too; a delete is skipped', () => {
  const { dir } = repo();
  const a = commit(dir, { 'a.md': `mail ${MAIL}\n` });
  const b = commit(dir, { 'b.md': 'fine\n' });
  const ok = scrub(dir, ['--pre-push'], { input: `refs/heads/main ${b} refs/heads/main ${a}\nrefs/heads/old ${ZERO} refs/heads/old ${a}\n` });
  assert.equal(ok.code, 0, ok.out);
  const c = commit(dir, { 'c.md': 'fine too\n' }, 'feat(x): clean', `Someone <${MAIL}>`);
  const r = scrub(dir, ['--pre-push'], { input: `refs/heads/main ${c} refs/heads/main ${b}\n` });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /email\s+\(author /);
});

test('no mode is a usage error', () => {
  const { dir } = repo();
  assert.equal(scrub(dir, []).code, 2);
});
