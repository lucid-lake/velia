// The short arrival (v2/ui/arrival.js): a wider start eased into the Boat view within 3 s; any input ends it at once; Reduce Motion
// and a disabled page skip it; once a page load, the first Sail or Cruise only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARRIVAL, arrivalK, arrivalPose, createArrival } from '../ui/arrival.js';

const fakeWin = () => { const L = {}; return { L, addEventListener: (k, f, o) => { (L[k] ??= []).push(f); o?.signal?.addEventListener?.('abort', () => { L[k] = L[k].filter((g) => g !== f); }); }, fire: (k) => { for (const f of L[k] ?? []) f(); } }; };
const view = () => ({ pos: [0, 2.7, 10], target: [0, 1.5, -6], fov: 40 });
const C = [0, 1.5, 0];

test('the ease: 1 at the start, 0 by 3 s, smooth and monotone; the start a little further back and higher, the aim and lens kept', () => {
  assert.ok(ARRIVAL.durS >= 2 && ARRIVAL.durS <= 3);
  assert.equal(arrivalK(0), 1); assert.equal(arrivalK(ARRIVAL.durS), 0); assert.equal(arrivalK(3), 0);
  let last = 1; for (let t = 0; t <= ARRIVAL.durS; t += 0.05) { const k = arrivalK(t); assert.ok(k <= last + 1e-12); last = k; }
  assert.ok(1 - arrivalK(0.05) < 0.001, 'no jump at the start (an ease in)');
  const c = view(), p = arrivalPose(c, C, 1);
  assert.ok(p.pos[2] > c.pos[2] + 3 && p.pos[1] > c.pos[1] + 1.5 && p.pos[1] < c.pos[1] + 4, JSON.stringify(p.pos));
  assert.deepEqual(p.target, c.target); assert.equal(p.fov, c.fov);
  assert.deepEqual(c.pos, [0, 2.7, 10], 'the view\'s own pose untouched');
  assert.equal(arrivalPose(c, C, 0), c);
});

test('it plays once, on the first Sail or Cruise, and ends at the Boat view within 3 s', () => {
  const win = fakeWin(), a = createArrival({ enabled: true, win });
  assert.equal(a.start('sail'), true); assert.equal(a.playing, true);
  const c0 = a.camera(view(), C); assert.ok(c0.pos[2] > 13);
  let t = 0; while (a.playing && t < 5) { a.step(1 / 60); t += 1 / 60; }
  assert.ok(!a.playing && t <= 3, `ended at ${t.toFixed(2)} s`);
  assert.equal(a.state.endedBy, 'time');
  assert.deepEqual(a.camera(view(), C), view(), 'the Boat view itself after it');
  assert.equal(a.start('sail'), false, 'once a page load');
  assert.equal((win.L.keydown ?? []).length, 0, 'its listeners gone');
  const r = createArrival({ enabled: true, win: fakeWin() });
  assert.equal(r.start('regatta'), false); assert.equal(r.start('sail'), false, 'a first Regatta spends it');
  const cr = createArrival({ enabled: true, win: fakeWin() }); assert.equal(cr.start('cruise'), true, 'Cruise too');
});

test('any key, click, touch or wheel ends it at once: the next pose is the Boat view, no ease out', () => {
  for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel']) {
    const win = fakeWin(), a = createArrival({ enabled: true, win });
    a.start('sail'); a.step(0.4);
    assert.ok(a.camera(view(), C).pos[2] > 12);
    win.fire(ev);
    assert.equal(a.playing, false, ev); assert.equal(a.state.endedBy, 'input');
    assert.deepEqual(a.camera(view(), C), view(), `${ev}: snapped`);
  }
});

test('Reduce Motion skips it; a disabled page (a capture, ?headless=1, ?arrival=0) never plays it', () => {
  const a = createArrival({ enabled: true, reduced: () => true, win: fakeWin() });
  assert.equal(a.start('sail'), false); assert.equal(a.playing, false); assert.equal(a.state.endedBy, 'reduced');
  const off = createArrival({ enabled: false, win: fakeWin() });
  assert.equal(off.start('sail'), false); assert.equal(off.enabled, false); assert.deepEqual(off.camera(view(), C), view());
});
