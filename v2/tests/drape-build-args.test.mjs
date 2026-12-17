// The drape build's folders (tools/ground/build_drape.py): a whole run empties each tier's folder under --out, so an empty, missing or
// mistyped --out is refused before any work (an empty one was the current folder: its t0 … t4 deleted), and --work is required.
// Runs the repo's Python venv (.venv/bin/python, docs: tools/ground); skipped where there is none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const venv = (() => { for (let d = ROOT; d !== dirname(d); d = dirname(d)) { const p = join(d, '.venv/bin/python'); if (existsSync(p)) return p; } return null; })();
const SCRIPT = join(ROOT, 'tools/ground/build_drape.py');

test('the drape build refuses an empty, missing or stray --out and a missing --work, and deletes nothing', { skip: !venv && 'no .venv/bin/python' }, (t) => {
  mkdirSync(join(ROOT, 'renders'), { recursive: true });
  const dir = mkdtempSync(join(ROOT, 'renders', 'drape-args-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 't0'));
  const run = (...args) => spawnSync(venv, ['-I', SCRIPT, '--raw', dir, ...args], { cwd: dir, encoding: 'utf8' });
  for (const args of [['--work', join(dir, 'w'), '--out', ''], ['--work', join(dir, 'w')], ['--work', join(dir, 'w'), '--out', dir], ['--out', join(dir, 'photo/air')]]) {
    const r = run(...args);
    assert.equal(r.status, 2, `${args.join(' ')}: refused (${r.stderr.trim().split('\n').at(-1)})`);
    assert.ok(existsSync(join(dir, 't0')), `${args.join(' ')}: the folder's t0 kept`);
  }
});
