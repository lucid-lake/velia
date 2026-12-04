// The chart's title block (v2/ui/chart/titleBlock.js): depth unit and datum bottom-left, the data credit bottom-right; each keeps its room from the names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titleBlock, TITLE } from '../ui/chart/titleBlock.js';

test('the datum line and the credit stand in the free map\'s lower corners, clear of the panel, and keep a box', () => {
  const t = titleBlock({ left: 300, right: 0, top: 0, bottom: 0 }, 1280, 720);
  assert.match(TITLE.datum, /metres/); assert.match(TITLE.datum, /Not for navigation/); assert.match(TITLE.credit, /OpenStreetMap contributors/);
  assert.ok(t.datum.x >= 300 && t.datum.align === 'left' && t.credit.align === 'right' && t.credit.x < 1280);
  assert.equal(t.boxes.length, 2);
  for (const b of t.boxes) assert.ok(b[0] >= 300 && b[2] <= 1284 && b[3] <= 724 && b[1] > 650, JSON.stringify(b));
  assert.ok(t.boxes[0][2] < t.boxes[1][0], 'the two lines do not meet');
});
