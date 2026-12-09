// v2/index.html's first-paint shell is written by tools/loading_shell.py (from src/ui/loading-shell.html): the generator is the
// source of truth, so a hand edit to the page that the tool does not make comes back on the next rebuild. This fails when the
// page and the tool disagree (the v1 lane checks the same for index.html and demos/loading.html: tests/loading.test.mjs).
// Run: npm run test:v2
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('v2/index.html is what tools/loading_shell.py writes (no hand edits the tool would undo)', () => {
  let out = '';
  try { out = execFileSync('python3', ['-I', 'tools/loading_shell.py', '--check'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { assert.fail(`the loading shell is stale (${String(e.stderr || e.message).trim()}): run python3 -I tools/loading_shell.py and keep the change in the tool`); }
  assert.match(out, /loading shell current/);
});

test('v2 carries no "Best on a desktop browser" note or its rules (the iPad is the game; a phone has its own line)', () => {
  const page = readFileSync(resolve(ROOT, 'v2/index.html'), 'utf8');
  assert.doesNotMatch(page, /lk-best|lk-why|Best on a desktop browser/);
});
