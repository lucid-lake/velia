import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimClock } from '../engine/clock.js';
import { createDayClock } from '../ui/dayClock.js';
import { bindTimeArc, minuteAt } from '../ui/timeScrub.js';
import { SKY, arcPoint } from '../ui/chart/condChart.js';

test('every five-minute stop maps back to its position, with safe ends', () => {
  for (const width of [180, 288, 324]) {
    for (let m = 0; m < 1440; m += 5) assert.equal(minuteAt(arcPoint(m / 60, width).x, width), m);
    assert.equal(minuteAt(-30, width), 0);
    assert.equal(minuteAt(width + 30, width), 1435);
  }
});

test('time scrubbing keeps the day forward, coalesces taps and respects reduced motion', () => {
  const clock = createSimClock({ hour0: 23.75 });
  const dc = createDayClock({ clock, veil() {} });
  for (const m of [null, NaN, -1, 1440, 1.5, 1425]) assert.equal(dc.menu.pickMinute(m), null);
  assert.equal(dc.switching, false);
  const cuts = clock.cuts;
  for (const m of [1430, 1435, 0, 5]) {
    assert.equal(dc.menu.pickMinute(m), 'time');
    assert.equal(dc.menu.pendingMinute(), m);
    assert.equal(clock.cuts, cuts);
  }
  dc.step(0.5);
  assert.equal(clock.cuts, cuts + 1);
  assert.equal(dc.menu.pendingMinute(), null);
  assert.ok(Math.abs(clock.hourUnwrapped - (24 + 5 / 60)) < 1e-6);
  const instant = createDayClock({ clock, reduced: () => true, veil() { assert.fail(); } });
  instant.menu.pickMinute(0);
  assert.equal(clock.hourUnwrapped, 48);
});

test('only a tap on the burst starts the show. A drag across it selects time and cancellation never cuts', () => {
  const svg = new EventTarget(), width = 300, fireworks = { hour: 21 + 44 / 60 };
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width });
  svg.setPointerCapture = () => {};
  const calls = [], previews = [];
  const arc = bindTimeArc(svg, { fireworks, show: () => calls.push('show'), preview: m => previews.push(m), commit: m => calls.push(m) });
  const send = (name, hour, id = 1) => svg.dispatchEvent(Object.assign(new Event(name), {
    pointerId: id, clientX: arcPoint(hour, width).x, clientY: SKY.hz - 10, button: 0,
  }));
  send('pointerdown', fireworks.hour); send('pointerup', fireworks.hour);
  send('pointerdown', 19); send('pointermove', fireworks.hour); send('pointerup', fireworks.hour);
  send('pointerdown', 18); send('pointerup', 8, 2); send('pointercancel', 18); send('pointerup', 18);
  assert.equal(previews.at(-1), null);
  send('pointerdown', 19); arc.cancel(); send('pointerup', 19);
  arc.dispose();
  send('pointerdown', 10); send('pointerup', 10);
  assert.deepEqual(calls, ['show', 1305]);
});

test('undoing an adjustment before the fade ends does not skip a day', () => {
  const clock = createSimClock({ hour0: 18.75 });
  const dc = createDayClock({ clock, veil() {} });
  const cuts = clock.cuts;
  dc.menu.pickMinute(1130);
  dc.menu.pickMinute(1125);
  dc.step(1);
  assert.equal(dc.switching, false);
  assert.equal(clock.cuts, cuts);
  assert.equal(clock.hourUnwrapped, 18.75);
});
