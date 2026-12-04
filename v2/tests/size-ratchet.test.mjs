// A size ratchet for the biggest files: each file's line count and its count of lines over 300 characters
// may stay level or shrink, never grow past the ceiling below. New code goes into a new module instead.
// When a file shrinks (a slice moves out, a long line is split), lower its ceiling here to the new value
// in the same commit: run this test, read the "now" numbers from its log lines, and copy them in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LONG = 300;
const CEILING = {
  'main.js': { lines: 2290, long: 72 },
  'living/tessiePlayer.js': { lines: 1461, long: 24 },
  'ui/chart/liveChart.js': { lines: 1395, long: 10 },
  'render/boat.js': { lines: 1418, long: 21 },
};

// Counts as `wc -l` does (newline characters) and lines longer than LONG characters.
export function measure(text) {
  const rows = text.split('\n');
  return { lines: rows.length - 1, long: rows.filter((r) => r.length > LONG).length };
}

for (const [rel, cap] of Object.entries(CEILING)) {
  test(`v2/${rel} stays at or under ${cap.lines} lines and ${cap.long} lines over ${LONG} characters`, () => {
    const now = measure(readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8'));
    console.log(`size-ratchet v2/${rel}: now ${now.lines} lines, ${now.long} long; ceiling ${cap.lines}, ${cap.long}`);
    assert.ok(now.lines <= cap.lines, `v2/${rel} grew to ${now.lines} lines (ceiling ${cap.lines}): move the new code into a module`);
    assert.ok(now.long <= cap.long, `v2/${rel} has ${now.long} lines over ${LONG} characters (ceiling ${cap.long}): split the long line`);
  });
}

test('measure counts lines like wc -l and long lines over the limit', () => {
  assert.deepEqual(measure('a\nb\n'), { lines: 2, long: 0 });
  assert.deepEqual(measure(`${'x'.repeat(LONG)}\n${'y'.repeat(LONG + 1)}\n`), { lines: 2, long: 1 });
});
