// The chart's extent (v2/ui/chart/ground.js EXTENT: the whole lake, its shore towns, Heavenly and the airport), the clamp that holds the
// free view inside it, and the keys that move the map (v2/ui/chart/edgePan.js createKeyPan, keyPanHandlers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTENT, SHEETS, PAPER } from '../ui/chart/ground.js';
import { clampView, zoomRange, chartView, panBy, SHORE } from '../ui/chart/chartModel.js';
import { EDGE, createKeyPan, keyPanHandlers } from '../ui/chart/edgePan.js';
import { birthplaceRows } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

test('the extent: the whole lake round its shore towns, Heavenly and the airport; the paper holds it and every sheet', () => {
  const B = EXTENT.box, inBox = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  assert.deepEqual({ ...B }, { x0: -6800, z0: -35200, x1: 16000, z1: 7100 });
  assert.ok(B.x0 >= PAPER.x0 && B.x1 <= PAPER.x1 && B.z0 >= PAPER.z0 && B.z1 <= PAPER.z1, 'inside the paper');
  for (const S of Object.values(SHEETS)) assert.ok(S.box.x0 >= PAPER.x0 && S.box.x1 <= PAPER.x1 && S.box.z0 >= PAPER.z0 && S.box.z1 <= PAPER.z1, `${S.id} on the paper`);
  const inside = { 'Eagle Falls': [-960, 250], 'Rubicon Point': [250, -4880], 'Camp Richardson': [5300, 1900], 'Ski Run': [12211, 520], 'Stateline': [13300, 600],
    'Heavenly, Monument Peak': [15800, 2100], 'Lake Tahoe Airport': [9104, 6663], 'Tahoe City': [-3676, -23852], 'Homewood': [-5151, -14527],
    'Kings Beach': [6343, -31514], 'Incline Village': [13420, -32855], 'Diamond Peak': [15232, -33302], 'Sand Harbor': [14812, -27196] };
  for (const [n, [x, z]] of Object.entries(inside)) assert.ok(inBox(x, z), `${n} inside`);
  const outside = { 'the forest far west of the bay': [-9000, 0], 'the mountains far south': [6000, 9000], 'Mount Rose': [15729, -43295] };
  for (const [n, [x, z]] of Object.entries(outside)) assert.ok(!inBox(x, z), `${n} outside`);
  for (const b of birthplaceRows(CURRENT_WATERS)) assert.ok(inBox(b.x, b.z), `${b.id} inside`);
});

test('the clamp: at every zoom the free view\'s centre reaches every shore and goes no further; a view is never moved to the middle on its own', () => {
  const B = EXTENT.box, w = 1280, h = 720, insets = { left: 300 };
  const r = zoomRange(w, h, 'menu', B, insets);
  assert.ok(Math.abs(r.max - Math.max((B.x1 - B.x0) / (w - 300), (B.z1 - B.z0) / h)) < 1e-9, 'the widest zoom shows the whole box in the free part');
  const mid = (v, mpp) => v.cx + (((insets.left) / 2) * mpp);   // the free part's centre, world x
  for (const mpp of [1.4, 6, 20, 40, r.max]) {
    const at = (cx, cz, dx = 0, dy = 0) => clampView(panBy({ cx, cz, mpp }, dx, dy), { w, h, size: 'menu', insets });
    const east = at(6000, -2000, -1e6, 0), west = at(6000, -2000, 1e6, 0), north = at(6000, -2000, 0, 1e6), south = at(6000, -2000, 0, -1e6);
    assert.ok(mid(east, mpp) >= SHORE.x1 - 1e-6, `${mpp.toFixed(1)} m/px: the east shore reaches the middle`);
    assert.ok(mid(west, mpp) <= SHORE.x0 + 1e-6, `${mpp.toFixed(1)} m/px: the west shore reaches the middle`);
    assert.ok(north.cz <= SHORE.z0 + 1e-6, `${mpp.toFixed(1)} m/px: the north shore reaches the middle`);
    assert.ok(south.cz >= SHORE.z1 - 1e-6, `${mpp.toFixed(1)} m/px: the south shore reaches the middle`);
    assert.ok(mid(east, mpp) <= B.x1 + 1e-6 && mid(west, mpp) >= B.x0 - 1e-6 && north.cz >= B.z0 - 1e-6 && south.cz <= B.z1 + 1e-6, `${mpp.toFixed(1)} m/px: never past the extent`);
    // a view that is where the player put it stays there, wider or narrower than the lake
    const p = at(2500, -9000);
    assert.ok(Math.abs(p.cx - 2500) < 1e-6 && Math.abs(p.cz + 9000) < 1e-6, `${mpp.toFixed(1)} m/px: not pulled to the middle`);
  }
});

test('the clamp: a first view (hold) stays inside the extent, centred when it is the wider; the play chart holds too', () => {
  const B = EXTENT.box, w = 1280, h = 720, insets = { left: 300 };
  const r = zoomRange(w, h, 'menu', B, insets);
  for (const [dx, dy] of [[1e6, 0], [-1e6, 0], [0, 1e6], [0, -1e6]]) for (const mpp of [1.4, 6, r.max]) {
    const v = clampView(panBy({ cx: 6000, cz: -2000, mpp }, dx, dy), { w, h, size: 'menu', insets, hold: true }), cv = chartView({ ...v, w, h });
    const [lx, tz] = cv.toWorld(300, 0), [rx, bz] = cv.toWorld(w, h), fitsX = rx - lx >= B.x1 - B.x0, fitsZ = bz - tz >= B.z1 - B.z0;
    assert.ok(fitsX ? Math.abs((lx + rx) / 2 - (B.x0 + B.x1) / 2) < 1e-6 : lx >= B.x0 - 1e-6 && rx <= B.x1 + 1e-6, `hold ${dx},${dy} at ${mpp.toFixed(1)} m/px: x`);
    assert.ok(fitsZ ? Math.abs((tz + bz) / 2 - (B.z0 + B.z1) / 2) < 1e-6 : tz >= B.z0 - 1e-6 && bz <= B.z1 + 1e-6, `hold ${dx},${dy} at ${mpp.toFixed(1)} m/px: z`);
  }
});

test('the keys at a wide zoom: holding D for 0.5 s moves the centre east, where the view is wider than the lake (the 1280 window at 24 m/px) and at the widest zoom', () => {
  const w = 1280, h = 720, insets = { left: 300 }, r = zoomRange(w, h, 'menu', EXTENT.box, insets);
  for (const mpp of [24, 12, r.max]) {
    let v = clampView({ cx: 3000, cz: -9000, mpp }, { w, h, size: 'menu', insets });
    const k = createKeyPan(); k.down('KeyD');
    const x0 = v.cx;
    for (let i = 0; i < 31; i++) { const s = k.step(0.016); v = clampView(panBy(v, -s.vx * 0.016, -s.vy * 0.016), { w, h, size: 'menu', insets }); }
    assert.ok(v.cx > x0 + 100, `${mpp.toFixed(1)} m/px: D moved the centre east (${(v.cx - x0).toFixed(0)} m)`);
  }
});

test('the keys: a held key pans continuously with the edge\'s ramp, two keys a diagonal, the release stops it', () => {
  const k = createKeyPan();
  assert.equal(k.step(0.016).dir, null, 'no key: still');
  assert.ok(k.down('KeyD'));
  const v0 = k.step(0.016);
  assert.equal(v0.dir, 'e'); assert.ok(v0.vx > 0 && v0.vx < EDGE.maxPxS * 0.4, 'starts near the floor');
  let v = v0; for (let i = 0; i < 30; i++) v = k.step(0.016);
  assert.ok(Math.abs(v.vx - EDGE.maxPxS) < 1e-6, 'full speed after the ramp, every frame while held');
  k.down('ArrowUp'); v = k.step(0.016);
  assert.equal(v.dir, 'ne'); assert.ok(Math.abs(Math.hypot(v.vx, v.vy) - EDGE.maxPxS) < 1e-6 && v.vy < 0, 'a diagonal, same speed');
  k.up('KeyD'); k.up('ArrowUp');
  assert.equal(k.step(0.016).dir, null, 'released: it stops');
  k.down('KeyA'); k.down('KeyD'); assert.equal(k.step(0.016).dir, null, 'opposite keys cancel');
  k.clear(); assert.deepEqual(k.held, []);
  assert.equal(k.down('KeyQ'), false, 'not a pan key');
  k.down('KeyS'); assert.equal(k.step(0.016, { on: false }).dir, null, 'off (the map closed): still');
});

test('the keys: while the map is open the boat hears no steer or sheet key; closed, it hears them all; a release always passes', () => {
  const win = new EventTarget(), pan = createKeyPan(), boatKeys = new Set();
  let open = true;
  const h = keyPanHandlers(pan, () => open);
  win.addEventListener('keydown', h.down, true); win.addEventListener('keyup', h.up, true);
  win.addEventListener('keydown', (e) => boatKeys.add(e.code));    // the helm's own listener (v2/main.js keys), later on the window
  win.addEventListener('keyup', (e) => boatKeys.delete(e.code));
  const key = (type, code, o = {}) => { const e = new Event(type, { cancelable: true }); const { target = null, ...rest } = o; Object.assign(e, { code, ctrlKey: false, metaKey: false, altKey: false, ...rest }); if (target) Object.defineProperty(e, 'target', { value: target }); win.dispatchEvent(e); return e; };
  for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) assert.ok(key('keydown', c).defaultPrevented, `${c} taken by the map`);
  assert.equal(boatKeys.size, 0, 'no steer input while the map is open');
  for (const c of ['KeyW', 'KeyA', 'KeyS', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) key('keyup', c);
  assert.equal(pan.step(0.016).dir, 'e', 'the map moves while D is held');
  key('keydown', 'KeyN'); assert.ok(boatKeys.has('KeyN'), 'another key passes');
  key('keydown', 'KeyA', { ctrlKey: true }); assert.ok(boatKeys.has('KeyA'), 'a chord passes'); boatKeys.clear();
  key('keydown', 'KeyW', { target: { tagName: 'INPUT' } }); assert.ok(boatKeys.has('KeyW'), 'typing in a field passes'); boatKeys.clear();
  key('keydown', 'Escape'); assert.equal(pan.step(0.016).dir, null, 'Esc stops the pan');
  open = false;
  key('keydown', 'KeyA'); assert.ok(boatKeys.has('KeyA'), 'closed: the helm has its keys again');
  key('keyup', 'KeyA'); assert.ok(!boatKeys.has('KeyA'), 'the release reaches the helm');
});

test('the keys: wants() claims a pan key while the map is on (for the menu\'s key stop), a release only of a held key', () => {
  const pan = createKeyPan(); let open = true;
  const h = keyPanHandlers(pan, () => open);
  const ev = (type, code, o = {}) => ({ type, code, ctrlKey: false, metaKey: false, altKey: false, target: null, ...o });
  assert.ok(h.wants(ev('keydown', 'KeyD')) && h.wants(ev('keydown', 'ArrowLeft')));
  assert.ok(!h.wants(ev('keydown', 'KeyN')) && !h.wants(ev('keydown', 'KeyD', { ctrlKey: true })) && !h.wants(ev('keydown', 'KeyD', { target: { tagName: 'INPUT' } })));
  assert.ok(!h.wants(ev('keyup', 'KeyD')), 'a release of a key not held is not ours');
  h.down(ev('keydown', 'KeyD', { preventDefault() {}, stopImmediatePropagation() {} }));
  assert.ok(h.wants(ev('keyup', 'KeyD')), 'the release of a held key is ours');
  open = false; assert.ok(!h.wants(ev('keydown', 'KeyW')), 'the map off (the cockpit dial): the helm\'s');
});
