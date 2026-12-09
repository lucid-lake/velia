// The system stats (v2/ui/perfHud.js), the rows the keys panel's stats button opens (v2/ui/keyHelp.js): the meter's FPS and worst
// frame, the rows and their amber cue, the hysteresis, the update rate, nothing at all while closed, and the per-frame cost. The live
// page: v2/tests/pages/perfHud.page.mjs; the button and the one-panel rule: v2/tests/keyHelp.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { budget } from '../../tests/helpers/budget.mjs';
import { PERF_LEVELS, PERF_ROWS, MARK, createFrameMeter, perfLines, perfLevels, createLevelHold, createPipeWatch, adapterName, createPerfHud } from '../ui/perfHud.js';
import { POLICIES } from '../../src/core/features.js';
import { V2_ROWS } from '../engine/flags.js';

// a tiny DOM: what the panel and the row touch
function el(tag) {
  const cls = new Set();
  const e = { tagName: tag, children: [], dataset: {}, attrs: {}, listeners: {}, _text: '', style: {},
    get textContent() { return this._text; }, set textContent(v) { this._text = String(v); this.writes = (this.writes ?? 0) + 1; if (v === '') this.children.length = 0; },
    set className(v) { cls.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) cls.add(c); }, get className() { return [...cls].join(' '); },
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { const v = on ?? !cls.has(c); if (v) cls.add(c); else cls.delete(c); return v; } },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    append(...c) { this.children.push(...c); }, appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    insertBefore(c) { this.children.push(c); return c; }, remove() { this.removed = true; },
    addEventListener(k, f) { this.listeners[k] = f; }, removeEventListener(k) { delete this.listeners[k]; },
    querySelector() { return null; } };
  return e;
}
const fakeDoc = () => { const head = el('head'), body = el('body'); return { head, body, getElementById: () => null, createElement: el }; };

test('the meter: FPS over about the last second, the mean interval, the worst frame of the last 5 s', () => {
  const M = createFrameMeter();
  let t = 0;
  for (let i = 0; i < 300; i++) { t += 1000 / 60; M.feed(t, 1000 / 60); }   // 5 s at 60 fps
  let r = M.read(t);
  assert.ok(Math.abs(r.fps - 60) < 0.5, `60 fps (${r.fps})`); assert.ok(Math.abs(r.ms - 16.67) < 0.1);
  t += 80; M.feed(t, 80);   // one hitch
  for (let i = 0; i < 120; i++) { t += 1000 / 60; M.feed(t, 1000 / 60); }
  r = M.read(t); assert.equal(Math.round(r.worst), 80, 'the hitch is the worst frame');
  for (let i = 0; i < 360; i++) { t += 1000 / 60; M.feed(t, 1000 / 60); }   // 6 s later
  r = M.read(t); assert.ok(r.worst < 17, `5 s on, the hitch is gone (${r.worst})`);
  for (let i = 0; i < 120; i++) { t += 40; M.feed(t, 40); }   // 25 fps
  r = M.read(t); assert.ok(Math.abs(r.fps - 25) < 0.5, `25 fps (${r.fps})`);
  M.feed(t + 9000, 9000); assert.ok(M.read(t + 9000).worst < 50, 'a hidden tab\'s gap is not a frame');
});

test('the rows: short ones, cream at today\'s normal; a ▲ before an amber or coral value; GPU time only where the device has the timer', () => {
  const n = { fps: 59.6, ms: 16.8, worst: 24.12, level: 0, scale: 1, draws: 238, tris: 1.8e6, pipes: 233, mb: 718.4, adapter: 'Apple metal-3', gpuMs: null };
  const L = perfLines(n);
  assert.deepEqual(L.map((l) => l[0]), ['FPS', 'Frame', 'Worst', 'Level', 'Draws', 'Triangles', 'Memory', 'Device']);
  assert.deepEqual(L.map((l) => l[1]), ['60', '16.8 ms', '24.1 ms', 'L0 · 1.00×', '238', '1.8M', '718 MB', 'Apple metal-3']);
  assert.deepEqual(L.map((l) => l[2]), [0, 0, 0, 0, 0, 0, 0, 0], 'today\'s typical numbers read all cream');
  const A = perfLines({ ...n, fps: 42 });
  assert.equal(A[0][2], 1); assert.equal(A[0][1], `${MARK}42`, 'the ▲ marks it (colour-blind safe)'); assert.equal(A[1][1], `${MARK}16.8 ms`, 'the frame time follows the FPS');
  assert.ok(A.slice(2).every((l) => !l[1].startsWith(MARK)), 'only the rows that warn');
  const D = perfLines({ ...n, gpuMs: 2.56 });
  assert.deepEqual(D[3], ['GPU time', '2.6 ms', 0], 'after Worst'); assert.equal(D.length, 9);
  assert.ok(D.length <= 9 && PERF_ROWS.length === 9, 'nine rows at most: the keys panel\'s height');
  assert.equal(perfLines(n, [2, 0, 0, 0, 0, 0, 0, 0, 0])[0][2], 2, 'the shown levels (after the hold) win over the raw ones');
});

test('the colour table: cream, amber, coral per threshold', () => {
  const base = { fps: 60, worst: 20, level: 0, scale: 1, draws: 240, tris: 1.5e6, mb: 720, pinned: false, pipeLate: false, gpuMs: null };
  const lv = (o) => perfLevels({ ...base, ...o });
  const at = Object.fromEntries(PERF_ROWS.map(([id], i) => [id, i]));
  // FPS: >= 50 cream, 30-50 amber, < 30 coral; no data yet: cream; the frame time takes its colour
  assert.equal(lv({ fps: 50 })[at.fps], 0); assert.equal(lv({ fps: 49.9 })[at.fps], 1); assert.equal(lv({ fps: 30 })[at.fps], 1); assert.equal(lv({ fps: 29.9 })[at.fps], 2); assert.equal(lv({ fps: 0 })[at.fps], 0);
  assert.equal(lv({ fps: 29.9 })[at.frame], 2);
  // the worst frame: <= 50 cream, 50-100 amber, > 100 coral
  assert.equal(lv({ worst: 50 })[at.worst], 0); assert.equal(lv({ worst: 50.1 })[at.worst], 1); assert.equal(lv({ worst: 100 })[at.worst], 1); assert.equal(lv({ worst: 100.1 })[at.worst], 2);
  // quality: L0 at 1.0 cream; the governor's lower level or scale amber; L3 or scale < 0.7 coral; a level the player holds is not the governor's
  const q = (o) => lv(o)[at.quality];
  assert.equal(q({}), 0); assert.equal(q({ scale: 0.92 }), 1); assert.equal(q({ level: 1 }), 1); assert.equal(q({ level: 1, pinned: true }), 0);
  assert.equal(q({ level: 3, pinned: true }), 2); assert.equal(q({ scale: 0.69 }), 2); assert.equal(q({ level: 2, scale: 0.7 }), 1);
  // draws (a late pipeline too), triangles
  assert.equal(lv({ draws: 400 })[at.draws], 0); assert.equal(lv({ draws: 401 })[at.draws], 1); assert.equal(lv({ draws: 701 })[at.draws], 2);
  assert.equal(lv({ pipeLate: true })[at.draws], 1); assert.equal(lv({ pipeLate: true, draws: 800 })[at.draws], 2);
  assert.equal(lv({ tris: 6.1e6 })[at.tris], 1); assert.equal(lv({ tris: 10.1e6 })[at.tris], 2);
  // GPU memory: > 1.5 GB amber, > 2.5 GB coral
  assert.equal(lv({ mb: 1536 })[at.memory], 0); assert.equal(lv({ mb: 1600 })[at.memory], 1); assert.equal(lv({ mb: 2600 })[at.memory], 2);
  // GPU time: > 16.7 amber, > 33 coral; cream without the timer
  assert.equal(lv({}).length, 9); assert.equal(lv({})[at.gpu], 0); assert.equal(lv({ gpuMs: 16 })[at.gpu], 0); assert.equal(lv({ gpuMs: 17 })[at.gpu], 1); assert.equal(lv({ gpuMs: 34 })[at.gpu], 2);
  assert.equal(PERF_LEVELS.fps.amber, 50); assert.equal(PERF_LEVELS.mb.coral, 2560);
});

test('the hysteresis: a colour changes only after its new level held 1 s; a value flickering at a threshold keeps its colour', () => {
  const H = createLevelHold(1, 1000);
  assert.equal(H.step(0, [0])[0], 0);
  // flicker across a threshold every 300 ms for 5 s: stays cream
  for (let t = 300, k = 1; t <= 5000; t += 300, k ^= 1) assert.equal(H.step(t, [k])[0], 0, `t ${t}`);
  // held amber: amber after 1 s, not before
  assert.equal(H.step(6000, [1])[0], 0); assert.equal(H.step(6900, [1])[0], 0); assert.equal(H.step(7000, [1])[0], 1);
  // amber to coral: the same hold
  assert.equal(H.step(7300, [2])[0], 1); assert.equal(H.step(8300, [2])[0], 2);
  // back to cream after a held second
  assert.equal(H.step(8600, [0])[0], 2); assert.equal(H.step(9600, [0])[0], 0);
});

test('a pipeline built after the load settles: amber for 5 s; the load\'s own builds never warn', () => {
  const W = createPipeWatch({ settleMs: 10000, warnMs: 5000 });
  let t = 0;
  for (const n of [87, 122, 158, 233]) { assert.equal(W.feed(t, n), false, `loading ${n}`); t += 2000; }
  for (; t < 20000; t += 500) assert.equal(W.feed(t, 233), false);
  assert.equal(W.settled, true);
  assert.equal(W.feed(t, 234), true, 'a new one in play'); assert.equal(W.feed(t + 4900, 234), true); assert.equal(W.feed(t + 5100, 234), false, 'gone after 5 s');
});

test('the adapter, short: the description, else vendor and architecture', () => {
  assert.equal(adapterName({ vendor: 'apple', architecture: 'metal-3', description: '' }), 'Apple metal-3');
  assert.equal(adapterName({ vendor: 'nvidia', architecture: 'ampere', description: 'NVIDIA GeForce RTX 3080 Ti Laptop GPU (0x2420)' }), 'NVIDIA GeForce RTX 30…');
  assert.equal(adapterName({}), 'GPU name hidden');
});

test('no flag and no policy of its own: the stats button is where the keys panel is (src/core/features.js keyHelp)', () => {
  assert.ok(!('perfHud' in POLICIES), 'no perfHud row'); assert.ok(!V2_ROWS.some((r) => r.name === 'perfhud'), 'no ?perfhud');
});

const reader = () => { let reads = 0; return { get reads() { return reads; }, read: () => { reads++; return { level: 0, scale: 1, draws: 250, tris: 1.1e6, pipes: 103, mb: 718, adapter: 'Apple metal-3', gpuMs: null }; } }; };

test('the rows: shown while open, the text at 3 Hz, never every frame; closed: nothing runs at all (no meter, no read, no paint)', () => {
  const R = reader(), H = createPerfHud({ doc: fakeDoc(), read: R.read });
  assert.equal(H.el.tagName, 'div'); assert.equal(H.rows.tagName, 'dl'); assert.equal(H.el.children.length, 1, 'no quality given: the rows alone'); assert.equal(H.shown, false, 'starts closed');
  let t = 0;
  for (let i = 0; i < 300; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  assert.deepEqual([H.state.ticks, H.state.paints, R.reads], [0, 0, 0], 'closed: zero cost');
  H.show(true);
  for (let i = 0; i < 600; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }   // 10 s at 60 fps
  let s = H.state;
  assert.equal(s.shown, true); assert.equal(s.ticks, 600, 'the open frames only');
  assert.ok(s.paints >= 29 && s.paints <= 31, `about 3 paints a second (${s.paints} in 10 s)`);
  assert.equal(R.reads, s.paints, 'the numbers are read only for a paint');
  assert.equal(s.lines[0][1], '60'); assert.equal(s.lines[1][1], '16.7 ms');
  assert.equal(H.rows.children.length, 16, 'eight rows (no GPU timer here): a label and a value each');
  H.show(false); const p0 = s.paints, r0 = R.reads;
  for (let i = 0; i < 300; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  s = H.state;
  assert.deepEqual([s.shown, s.ticks, s.paints, R.reads], [false, 600, p0, r0], 'closed again: the sampling stops');
  H.show(true); t += 1000 / 60; H.tick(t, 1000 / 60);
  assert.equal(H.state.paints, p0 + 1, 'painted at once when it opens again');
  // the same text is not written twice (a DOM write only on a change)
  const fpsCell = H.rows.children[1].children[0], w0 = fpsCell.writes;
  for (let i = 0; i < 120; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  assert.equal(fpsCell.writes, w0, 'a steady 60 fps writes nothing new');
});

test('GPU time: a ninth row where the device has the timer', () => {
  let g = null;
  const H = createPerfHud({ doc: fakeDoc(), read: () => ({ level: 0, scale: 1, draws: 1, tris: 1, pipes: 1, mb: 1, adapter: 'x', gpuMs: g }) });
  H.show(true); let t = 0;
  for (let i = 0; i < 30; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  assert.equal(H.rows.children.length, 16);
  g = 3.21; for (let i = 0; i < 30; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  assert.equal(H.rows.children.length, 18); assert.deepEqual(H.state.lines[3].slice(0, 2), ['GPU time', '3.2 ms']);
});

test('the cost: the open frame\'s part (the meter) stays far under 0.05 ms', () => {
  const H = createPerfHud({ doc: fakeDoc(), read: () => ({ level: 1, scale: 0.85, draws: 300, tris: 4e6, pipes: 90, mb: 400, adapter: 'Apple metal-3', gpuMs: null }) });
  H.show(true);
  let t = 0;
  for (let i = 0; i < 3000; i++) { t += 1000 / 60; H.tick(t, 1000 / 60); }
  const s = H.state;
  budget(s.msPerTick, 0.05, 'the stats a frame'); budget(s.msPerPaint, 0.5, 'the stats a paint');
});

// the quality strip: Setup's choices on the same saved setting, both ways, kept across a reload; a radiogroup the keys move
test('the quality buttons: Setup\'s Auto · High · Battery on the one saved setting; a pick here pins live and repaints Setup, a pick in Setup shows here; kept across a reload; arrows move it', async () => {
  const { createSettings } = await import('../../src/ui/settings.js');
  const { v2Settings } = await import('../ui/retiredSettings.js');
  const { applySetup, statsQuality } = await import('../ui/setup.js');
  const { QUALITY_CARDS } = await import('../../src/ui/qualityCards.js');
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const settings = v2Settings(createSettings({ storage }));
  settings.set('quality', 'auto');
  const pins = []; let setupPaints = 0;
  applySetup({ settings, quality: { pin: (k) => pins.push(k) }, changed: () => setupPaints++ });
  const doc = fakeDoc();
  const H = createPerfHud({ doc, read: reader().read, quality: statsQuality(settings, () => ({ id: 0, pending: [] })) });   // the page's own adapter (main.js), the ladder at L0
  const grp = H.el.children[0].children[1], btns = grp.children;
  assert.deepEqual(btns.map((b) => b.dataset.q), QUALITY_CARDS.map(([k]) => k), 'Setup\'s three choices, in its order');
  assert.equal(grp.attrs.role, 'radiogroup'); assert.equal(grp.attrs['aria-label'], 'Quality'); assert.match(grp.attrs['data-own-keys'], /arrows/);
  assert.ok(btns.every((b) => b.attrs.role === 'radio'), 'each a radio');
  const checked = () => btns.filter((b) => b.attrs['aria-checked'] === 'true').map((b) => b.dataset.q);
  // closed: nothing painted, nothing listening
  settings.set('quality', 'high'); settings.set('quality', 'auto'); pins.length = 0;
  assert.deepEqual(checked(), [], 'closed: no paint');
  H.show(true);
  assert.deepEqual(checked(), ['auto'], 'open: the saved choice at once');
  assert.equal(btns[0].tabIndex, 0); assert.equal(btns[1].tabIndex, -1, 'Tab reaches the chosen one only');
  let t = 0; H.tick(t += 16, 16);
  assert.equal(H.state.quality.now, 'Now: High', 'the tier in force, in Setup\'s words');
  // a pick here: the saved setting, pinned live (Setup's own listener), Setup repainted
  const p0 = setupPaints; let stopped = false;
  btns[1].listeners.click({ stopPropagation: () => { stopped = true; }, detail: 1 });
  assert.equal(settings.get('quality'), 'high'); assert.deepEqual(pins, [0], 'High holds L0 at once'); assert.ok(setupPaints > p0, 'Setup repaints');
  assert.deepEqual(checked(), ['high']); assert.ok(stopped, 'the press closes no card');
  // a pick in Setup: shown here at the next paint
  settings.set('quality', 'low');
  for (let i = 0; i < 30; i++) H.tick(t += 16, 16);
  assert.deepEqual(checked(), ['low'], 'Setup\'s Battery shows here'); assert.equal(pins.at(-1), 2, 'Battery holds L2');
  // a reload: the same store reads the pick
  assert.equal(v2Settings(createSettings({ storage })).get('quality'), 'low', 'kept across a reload');
  // the keys: an arrow moves and picks (wrapping), Space picks the focused one; the game never sees them
  let prevented = 0; const key = (code) => grp.listeners.keydown({ code, preventDefault: () => prevented++, stopPropagation() {} });
  doc.activeElement = btns[2]; key('ArrowRight');
  assert.equal(settings.get('quality'), 'auto', 'ArrowRight from Battery wraps to Auto');
  doc.activeElement = btns[0]; key('ArrowLeft'); assert.equal(settings.get('quality'), 'low', 'ArrowLeft wraps back');
  doc.activeElement = btns[1]; key('Space'); assert.equal(settings.get('quality'), 'high', 'Space picks the focused one');
  assert.equal(prevented, 3);
  key('KeyW'); assert.equal(prevented, 3, 'other keys pass on');
  // closed again: a change in Setup writes nothing until it opens
  H.show(false); const w = btns[2].attrs['aria-checked'];
  settings.set('quality', 'low'); for (let i = 0; i < 30; i++) H.tick(t += 16, 16);
  assert.equal(btns[2].attrs['aria-checked'], w, 'closed: untouched');
  H.show(true); assert.deepEqual(checked(), ['low'], 'and right the moment it opens');
});
