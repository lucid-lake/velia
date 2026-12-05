// A size ratchet for the biggest files: each file's line count, its bytes (main.js and liveChart.js) and its
// count of lines over 300 characters may stay level or shrink, never grow past the ceiling below. New code goes
// into a new module instead. Every file in v2/ui/chart also holds a 160-character line limit: a new file has
// none over it, an old file's count (LONG_CHART below) may only fall. Do not fold code onto long lines to pass.
// When a file shrinks (a slice moves out, a long line is split), lower its ceiling here to the new value
// in the same commit: run this test, read the "now" numbers from its log lines, and copy them in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LONG = 300;
const CHART_LIMIT = 160;
const CEILING = {
  'main.js': { lines: 2239, long: 70, bytes: 267989 },
  'living/tessiePlayer.js': { lines: 1461, long: 24 },
  'ui/chart/liveChart.js': { lines: 1324, long: 8, bytes: 113728 },
  'render/boat.js': { lines: 1418, long: 21 },
};

// Lines over CHART_LIMIT in each v2/ui/chart file that had some on the day the limit began. Lower a count when
// you split a line; a file missing here must have none.
const LONG_CHART = {
  'chartActions.js': 4,
  'chartBurst.js': 1,
  'chartCss.js': 8,
  'chartFact.js': 3,
  'chartLenses.js': 1,
  'chartModel.js': 44,
  'edge.js': 1,
  'edgePan.js': 4,
  'farLoad.js': 2,
  'ground.js': 13,
  'groundData.js': 1,
  'groundPix.js': 2,
  'harbourGlyph.js': 1,
  'layerIcons.js': 8,
  'liveChart.js': 138,
  'mapBoat.js': 7,
  'mapScreen.js': 19,
  'mapUx.js': 28,
  'nameLeader.js': 2,
  'nameRoom.js': 10,
  'nameSprite.js': 6,
  'panelCss.js': 6,
  'panelPlan.js': 58,
  'panelPlates.js': 9,
  'pistes.js': 6,
  'pistesData.js': 1,
  'rivers.js': 1,
  'routeLabels.js': 8,
  'routeMap.js': 18,
  'sailGlyph.js': 2,
  'sailor.js': 22,
  'sailorCodec.js': 2,
  'sailorData.js': 1,
  'sailorGlyphs.js': 9,
  'sailorLayer.js': 11,
  'services.js': 18,
  'sheetData.js': 5,
  'startPin.js': 6,
  'tessieGlyph.js': 3,
  'titleBlock.js': 1,
  'windStreaks.js': 15,
};

// Counts as `wc -l` does (newline characters) and lines longer than LONG characters.
export function measure(text) {
  const rows = text.split('\n');
  return { lines: rows.length - 1, long: rows.filter((r) => r.length > LONG).length, bytes: Buffer.byteLength(text) };
}

export function overLimit(text, limit) {
  return text.split('\n').filter((r) => r.length > limit).length;
}

for (const [rel, cap] of Object.entries(CEILING)) {
  test(`v2/${rel} stays at or under ${cap.lines} lines${cap.bytes ? `, ${cap.bytes} bytes` : ''} and ${cap.long} lines over ${LONG} characters`, () => {
    const now = measure(readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8'));
    console.log(`size-ratchet v2/${rel}: now ${now.lines} lines, ${now.bytes} bytes, ${now.long} long; ceiling ${cap.lines}, ${cap.bytes ?? '-'}, ${cap.long}`);
    if (cap.bytes) assert.ok(now.bytes <= cap.bytes, `v2/${rel} grew to ${now.bytes} bytes (ceiling ${cap.bytes}): move a concern out`);
    assert.ok(now.lines <= cap.lines, `v2/${rel} grew to ${now.lines} lines (ceiling ${cap.lines}): move the new code into a module`);
    assert.ok(now.long <= cap.long, `v2/${rel} has ${now.long} lines over ${LONG} characters (ceiling ${cap.long}): split the long line`);
  });
}

const chartDir = new URL('../ui/chart/', import.meta.url);
for (const name of readdirSync(chartDir).filter((n) => n.endsWith('.js'))) {
  const cap = LONG_CHART[name] ?? 0;
  test(`v2/ui/chart/${name} has at most ${cap} lines over ${CHART_LIMIT} characters`, () => {
    const now = overLimit(readFileSync(new URL(name, chartDir), 'utf8'), CHART_LIMIT);
    assert.ok(now <= cap, `v2/ui/chart/${name} has ${now} lines over ${CHART_LIMIT} characters (limit ${cap}): split the line`);
  });
}

test('every LONG_CHART row names a file that still has lines over the limit', () => {
  for (const [name, cap] of Object.entries(LONG_CHART)) {
    const now = overLimit(readFileSync(new URL(name, chartDir), 'utf8'), CHART_LIMIT);
    assert.ok(now >= cap, `v2/ui/chart/${name} is down to ${now} lines over ${CHART_LIMIT} (table ${cap}): lower the row, drop it at 0`);
  }
});

test('measure counts lines like wc -l and long lines over the limit', () => {
  assert.deepEqual(measure('a\nb\n'), { lines: 2, long: 0, bytes: 4 });
  assert.deepEqual(measure(`${'x'.repeat(LONG)}\n${'y'.repeat(LONG + 1)}\n`), { lines: 2, long: 1, bytes: 2 * LONG + 3 });
  assert.equal(overLimit(`${'x'.repeat(161)}\n${'y'.repeat(160)}\n`, 160), 1);
});
