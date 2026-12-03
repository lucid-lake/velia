// The chart's far ground past the lake's portrait extent (the wide map, phases 1-2; v2/ui/chart/ground.js WIDE, FAR, bakeFar, muteFar, shrink;
// chartModel.js pastExtent; tools/v2-chart-bake.mjs; sheetData.js WIDE_BAKE, FAR_BAKE).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { WIDE, FAR, EXTENT, GROUND_PALETTES, PALETTE, wideMute, muteFar, shrink, bakeFar } from '../ui/chart/ground.js';
import { pastExtent } from '../ui/chart/chartModel.js';
import { WIDE_BAKE, FAR_BAKE } from '../ui/chart/sheetData.js';

const E = EXTENT.box, SAND = GROUND_PALETTES[PALETTE].sand;

test('the far ground covers the extent and reaches past it on the west and east', () => {
  const B = WIDE.box;
  assert.ok(B.x0 <= E.x0 - 6000 && B.x1 >= E.x1 + 10000, 'wider than the extent on both sides');
  assert.ok(B.z0 <= E.z0 && B.z1 >= E.z1, 'as tall as the extent at least');
});

test('the mute: 0 at the extent, 36 % by 7 km, toward 52 % far out; never past it', () => {
  assert.equal(wideMute(0), 0);
  assert.equal(wideMute(-500), 0);
  assert.ok(Math.abs(wideMute(7000) - 0.36) < 1e-9);
  assert.ok(Math.abs(wideMute(60000) - 0.52) < 1e-9 && wideMute(200000) <= 0.52 + 1e-9);
  for (let d = 0; d < 60000; d += 500) assert.ok(wideMute(d + 500) >= wideMute(d), `rises at ${d} m`);
});

test('muteFar: untouched inside the extent, mixed toward the paper past it, the paper itself at the sheet\'s west and east edges', () => {
  const mpp = 400, box = WIDE.box, w = Math.round((box.x1 - box.x0) / mpp), h = Math.round((box.z1 - box.z0) / mpp);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([40, 90, 160, 255], i * 4);
  muteFar(data, w, h, { box, mpp });
  const at = (x, z) => { const i = (Math.floor((z - box.z0) / mpp) * w + Math.floor((x - box.x0) / mpp)) * 4; return [...data.slice(i, i + 3)]; };
  assert.deepEqual(at(4000, -14000), [40, 90, 160], 'inside the extent');
  const near = at(E.x1 + 3000, -14000), far = at(E.x1 + 9000, -14000);
  assert.ok(near[0] > 40 && far[0] > near[0] && far[0] < SAND[0], 'muted more with distance, not yet the paper');
  const paper = (c) => c.every((v, k) => Math.abs(v - SAND[k]) <= 2);
  assert.ok(paper(at(box.x0 + 100, -14000)), 'the west edge is the paper');
  assert.ok(paper(at(box.x1 - 100, -14000)), 'the east edge is the paper');
});

test('shrink: a box filter, n× down', () => {
  const d = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) d.set([i < 8 ? 0 : 200, 100, 50, 255], i * 4);
  const s = shrink(d, 4, 4, 2);
  assert.equal(s.w, 2); assert.equal(s.h, 2);
  assert.deepEqual([...s.data.slice(0, 4)], [0, 100, 50, 255]);
  assert.deepEqual([...s.data.slice(8, 12)], [200, 100, 50, 255]);
});

test('pastExtent: the first view inside the extent does not fetch; a zoom-out past it does', () => {
  assert.equal(pastExtent({ cx: 4000, cz: -14000, mpp: 5 }, 1280, 720), false, 'a close view');
  assert.equal(pastExtent({ cx: 4600, cz: -14050, mpp: 58.75 }, 1280, 720), true, 'the whole lake at 1280 x 720');
  assert.equal(pastExtent(null, 1280, 720), false);
  // the ground under the panel does not count: a view whose free part (past a 300 px panel) lies inside the extent
  const v = { cx: 3855, cz: -2425, mpp: 18 };
  assert.equal(pastExtent(v, 1280, 720), true, 'the whole window reaches past the west edge');
  assert.equal(pastExtent(v, 1280, 720, { left: 300, right: 0, top: 0, bottom: 0 }), false, 'its free part does not');
});

test('the bake: the far ground at 48 m (a desktop) and 96 m (a tablet), about 130 and 42 kB; the phone\'s lake-grid copy a few kB; files on disk', () => {
  const { full, mid } = FAR_BAKE, { phone } = WIDE_BAKE;
  assert.equal(full.mpp, 48); assert.equal(mid.mpp, 96); assert.equal(phone.mpp, 128);
  assert.ok(full.box.x0 <= -75000 && full.box.x1 >= 75000, 'wide enough for a 32:9 window (150 km at the widest zoom)');
  assert.ok(full.bytes < 150000, `far ${full.bytes} B`);
  assert.ok(mid.bytes < 60000, `far tablet ${mid.bytes} B`);
  assert.ok(phone.bytes < 16000, `phone ${phone.bytes} B`);
  for (const [B, f] of [[full, 'far-sunlit.webp'], [mid, 'far-tablet-sunlit.webp'], [phone, 'wide-phone-sunlit.webp']]) {
    const p = new URL(`../assets/chart/${f}`, import.meta.url);
    assert.ok(existsSync(p) && statSync(p).size === B.bytes, `${f} matches its bake`);
  }
});

// the far painter: NLCD's water is water whatever its height; land under the lake's surface stays land (Carson Valley)
test('bakeFar: the water mask, not the height, decides water; land far under the lake is land', () => {
  const w = 40, h = 10, hgt = new Float32Array(w * h).fill(-450), cls = new Uint8Array(w * h).fill(6);
  for (let y = 0; y < h; y++) for (let x = 0; x < 8; x++) cls[y * w + x] = 1;
  const box = { x0: 30000, z0: -10000, x1: 30000 + w * 48, z1: -10000 + h * 48 };
  const out = bakeFar({ hgt, cls, w, h, mpp: 48, box });
  const px = (x, y) => [...out.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
  assert.deepEqual(px(3, 5), [...FAR.still], 'the masked water: one pale blue');
  const land = px(30, 5);
  assert.ok(land[2] < land[0] - 20, `the shrub valley 450 m under the lake is a dry buff, not water (${land})`);
});

// phase 3: the far ground's names lie on it, outside the lake's sheet, inside the whole-lake view's height; the state line crosses it
test('the far names: on the far ground past the extent, within the overview\'s height; quiet and last in the layout', async () => {
  const { FAR_NAMES, STATE_LINE, FAR_NAME_MPP } = await import('../ui/chart/chartModel.js');
  assert.ok(FAR_NAMES.length >= 10 && FAR_NAMES.length <= 14, `${FAR_NAMES.length} names`);
  for (const n of FAR_NAMES) {
    assert.ok(n.x >= FAR.box.x0 + FAR.fadeM && n.x <= FAR.box.x1 - FAR.fadeM, `${n.text} on the far ground, clear of its fade`);
    assert.ok(n.z >= E.z0 && n.z <= E.z1, `${n.text} inside the whole-lake view's height`);
    assert.ok(n.x < E.x0 || n.x > E.x1, `${n.text} past the lake's sheet`);
    assert.equal(n.cls, 'A'); assert.ok(n.pri > 0 && n.far);
  }
  assert.ok(FAR_NAME_MPP > 7.3, 'only at the whole-lake zooms');
  assert.ok(STATE_LINE[0][1] < FAR.box.z0 && STATE_LINE.at(-1)[1] > FAR.box.z1, 'the line runs past both edges');
});
