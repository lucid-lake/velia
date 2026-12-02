import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siteFails } from '../tools/build/site-checks.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const make = (files) => {
  const d = mkdtempSync(join(process.cwd(), 'node_modules', '.sitechk-'));
  for (const [n, c] of Object.entries(files)) writeFileSync(join(d, n), c);
  return d;
};

test('the build fails without a top-level 404.html', () => {
  const d = make({ '_headers': read('public/_headers') });
  try { assert.ok(siteFails(d).some((f) => f.includes('404.html'))); } finally { rmSync(d, { recursive: true }); }
});
test('the shipped 404.html and _headers pass', () => {
  const d = make({ '_headers': read('public/_headers'), '404.html': read('public/404.html') });
  try { assert.deepEqual(siteFails(d), []); } finally { rmSync(d, { recursive: true }); }
});
test('_headers must give the 404 page no-store', () => {
  const d = make({ '_headers': '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n', '404.html': read('public/404.html') });
  try { assert.ok(siteFails(d).some((f) => f.includes('no-store'))); } finally { rmSync(d, { recursive: true }); }
});
test('the 404 page has a way home and no stale words', () => {
  const h = read('public/404.html');
  assert.match(h, /href="\/"/);
  assert.doesNotMatch(h, /owner|lakeshore|notes\/|research\//i);
});
