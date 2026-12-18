import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reserveRun } from '../../tools/lib/gateRun.mjs';
import { pageHistory } from '../../tools/lib/pageHistory.mjs';

function fixture(t) {
  mkdirSync('renders', { recursive: true });
  const dir = mkdtempSync('renders/gate-test-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('an interrupted gate and a fourth digit never cause log reuse', t => {
  const dir = fixture(t);
  assert.equal(reserveRun(dir), join(dir, 'postmerge-001'));
  mkdirSync(join(dir, 'postmerge-999.lanes'));
  const prefix = reserveRun(dir);
  assert.equal(prefix, join(dir, 'postmerge-1000'));
  writeFileSync(prefix + '.log', 'retain');
  assert.equal(reserveRun(dir), join(dir, 'postmerge-1001'));
  assert.equal(readFileSync(prefix + '.log', 'utf8'), 'retain');
});

test('only the latest successful v2 timings influence the page pool', async t => {
  const dir = fixture(t);
  assert.equal((await pageHistory(dir)).size, 0);
  const header = '\ntest:pages (v2) summary (2 files in 21 s, 2 workers, load now 1)\n';
  const row = (name, s) => '  pass   ' + name + '.page.mjs  ' + s + ' s, load 1\n';
  writeFileSync(join(dir, 'postmerge-999.log'), header + row('a', 1) + row('b', 2));
  writeFileSync(join(dir, 'postmerge-1000.log'), 'x'.repeat(80000) + header + row('a', 10) + row('b', 6).replace('pass', 'FAIL'));
  writeFileSync(join(dir, 'postmerge-1001.log'), header.replace(' (v2)', '') + row('a', 77));
  reserveRun(dir);
  assert.deepEqual(await pageHistory(dir), new Map([['a.page.mjs', 10], ['b.page.mjs', 2]]));
});
