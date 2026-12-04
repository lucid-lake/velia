// The chart's extent (v2/ui/chart/ground.js EXTENT: the whole lake, its shore towns, Heavenly and the airport), the clamp that holds the
// free view inside it, and the keys that move the map (v2/ui/chart/edgePan.js createKeyPan, keyPanHandlers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTENT, SHEETS, PAPER, FAR, WIDE } from '../ui/chart/ground.js';
import { FAR_BAKE, WIDE_BAKE } from '../ui/chart/sheetData.js';
import { clampView, coverBox, zoomRange, chartView, panBy } from '../ui/chart/chartModel.js';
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

test('the clamp: at every zoom the free view stays inside the drawn ground (the extent and the far ground past it): no paper at any edge; the widest zoom is the whole lake', () => {
  const B = EXTENT.box;
  for (const [tier, bake, fade] of [['full', FAR_BAKE.full.box, FAR.fadeM], ['phone', WIDE_BAKE.phone.box, WIDE.fadeM]]) {
    const pan = coverBox(bake, fade);
    assert.ok(pan.z0 === B.z0 && pan.z1 === B.z1 && pan.x0 <= B.x0 && pan.x1 >= B.x1, `${tier}: the cover is the extent, widened east and west by the far ground less its fade`);
    for (const [w, h, left] of [[1280, 720, 300], [1920, 1080, 300], [844, 390, 0]]) {
      const insets = { left }, r = zoomRange(w, h, 'menu', B, insets);
      assert.ok(Math.abs(r.max - Math.max((B.x1 - B.x0) / (w - left), (B.z1 - B.z0) / h)) < 1e-9, `${w}x${h}: the widest zoom shows the whole extent in the free part`);
      for (const mpp of [1.4, 6, 20, r.max]) {
        for (const [dx, dy] of [[-1e6, 0], [1e6, 0], [0, 1e6], [0, -1e6], [1e6, 1e6], [-1e6, -1e6]]) {
          const v = clampView(panBy({ cx: 6000, cz: -2000, mpp }, dx, dy), { w, h, size: 'menu', insets, pan }), cv = chartView({ ...v, w, h });
          const [x0, z0] = cv.toWorld(left, 0), [x1, z1] = cv.toWorld(w, h);
          assert.ok(z0 >= B.z0 - 1e-6 && z1 <= B.z1 + 1e-6, `${tier} ${w}x${h} at ${mpp.toFixed(1)} m/px, pan ${dx},${dy}: no band north or south of the drawn ground`);
          assert.ok((x0 >= pan.x0 - 1e-6 && x1 <= pan.x1 + 1e-6) || Math.abs((x0 + x1) / 2 - (B.x0 + B.x1) / 2) < 1e-6, `${tier} ${w}x${h} at ${mpp.toFixed(1)} m/px, pan ${dx},${dy}: inside the drawn ground east and west, or centred on the extent where it is wider`);
        }
        const north = chartView({ ...clampView(panBy({ cx: 6000, cz: -2000, mpp }, 0, 1e6), { w, h, size: 'menu', insets, pan }), w, h });
        if (mpp < r.max - 1e-6 && (B.z1 - B.z0) > h * mpp) assert.ok(Math.abs(north.toWorld(0, 0)[1] - B.z0) < 1e-6, `${w}x${h} at ${mpp.toFixed(1)} m/px: the north pan stops at the drawn edge`);
      }
    }
  }
  // a view inside the drawn ground stays where it was put
  const w = 1280, h = 720, insets = { left: 300 }, p = clampView({ cx: 2500, cz: -9000, mpp: 6 }, { w, h, size: 'menu', insets });
  assert.ok(Math.abs(p.cx - 2500) < 1e-6 && Math.abs(p.cz + 9000) < 1e-6, 'not pulled to the middle');
});

test('the keys at a wide zoom: holding D for 0.5 s moves the centre east at the zooms where the view is narrower than the extent', () => {
  const w = 1280, h = 720, insets = { left: 300 };
  for (const mpp of [12, 6, 1.4]) {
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

test('the widest zoom is the lesser of the whole lake and the zoom at which the drawn ground fills the box: no band on a phone, a desktop unchanged', () => {
  const B = EXTENT.box, fillOf = (w, h, c) => Math.min((c.x1 - c.x0) / w, (c.z1 - c.z0) / h);
  for (const [tier, bake, fade, boxes] of [['phone', WIDE_BAKE.phone.box, WIDE.fadeM, [[611, 228, 0], [844, 390, 0], [667, 375, 0]]], ['full', FAR_BAKE.full.box, FAR.fadeM, [[1280, 720, 300], [1920, 1080, 300]]]]) {
    const cover = coverBox(bake, fade);
    for (const [w, h, left] of boxes) {
      const insets = { left }, size = left ? 'menu' : 'card', free = w - left;
      const bare = zoomRange(w, h, size, B, insets), r = zoomRange(w, h, size, B, insets, cover);
      assert.ok(Math.abs(r.max - Math.min(bare.max, fillOf(free, h, cover))) < 1e-9, `${tier} ${w}x${h}: min(whole-lake fit, coverage fill)`);
      const cv = chartView({ ...clampView({ cx: 6000, cz: -2000, mpp: r.max }, { w, h, size, insets, pan: cover }), w, h });
      const [x0] = cv.toWorld(left, 0), [x1] = cv.toWorld(w, h);
      assert.ok(x0 >= cover.x0 - 1e-6 && x1 <= cover.x1 + 1e-6, `${tier} ${w}x${h}: the widest view lies inside the drawn ground, east and west`);
      if (tier === 'full') assert.equal(r.max, bare.max, `${w}x${h}: desktop and tablet keep the whole-lake fit`);
      else assert.ok(r.max < bare.max, `${w}x${h}: a phone zooms in past the whole lake`);
    }
  }
});

test('the card frame: starts too wide for the drawn ground open at the widest zoom, centred on the chosen start', async () => {
  const { frameBirthplaces } = await import('../ui/chart/chartModel.js');
  const cover = coverBox(WIDE_BAKE.phone.box, WIDE.fadeM), w = 613, h = 230, range = { min: 2.5, max: Math.min(20, zoomRange(w, h, 'card', undefined, {}, cover).max) };
  const list = [{ x: 210, z: 50 }, { x: 800, z: -910 }, { x: 12000, z: -2000 }];   // the third is 12 km off: the frame wants about 27 m/px, a range's widest 20 holds less
  const f = frameBirthplaces(list, { w, h, size: 'card', card: true, near: { x: 210, z: 50 }, range });
  assert.equal(f.mpp, range.max, 'the widest zoom');
  assert.ok(Math.abs(f.center.z - 50) < (h / 2) * f.mpp, 'on the chosen start, as far as the margins allow');
  assert.ok(Math.abs(f.center.x - 210) < (w / 2) * f.mpp, 'and east-west on the chosen start (not the middle of the far one 12 km off)');
  const two = frameBirthplaces(list.slice(0, 2), { w, h, size: 'card', card: true, near: { x: 210, z: 50 }, range });
  assert.ok(two.mpp < range.max, 'two near starts frame closer than the widest');
});
