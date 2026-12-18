import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPlate, PLATE } from '../render/cockpit/plate.js';

test('the heading tape reads clockwise and shares both endpoints across the atlas seams', () => {
  const labels = [], ticks = [];
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, scale: noop, beginPath: noop, roundRect: noop,
    moveTo: noop, lineTo: noop, fill: noop, clearRect: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    fillRect: (x, y, w) => { if (w === 2) ticks.push([x + 1, y]); },
    fillText: (text, x, y) => labels.push([text, x, y]),
  };
  drawPlate({ width: 384, getContext: () => ctx });
  assert.equal(labels.shift()[0], PLATE.name);
  assert.equal(ticks.length, 74);
  for (let degree = 0; degree <= 360; degree += 45) {
    const label = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'][degree / 45];
    // At south the end of row one and start of row two must match.
    for (const row of degree === 180 ? [0, 1] : [Number(degree > 180)]) {
      const x = 32 + 320 * (degree / 180 - row), y = 192 + 96 * row;
      assert.deepEqual(labels.shift(), [label, x, y + 9]);
      assert.ok(ticks.some(([tx, ty]) => tx === x && ty === y - 23));
    }
  }
});
