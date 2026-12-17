// The gust field (v2/sim/glider/gustField.js, after FableFlight's src/gust.rs and its tests): the intensity asked for, the von
// Kármán correlation over the length scale, incompressible and continuous air, a scale change that never jumps, the chord's Sears
// taper and the vertical cut on the small and the large eddies, the drawn rows' layout and unit RMS, the short cosine, the drift and
// a reset to the seed's first state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGustField, fcos } from '../sim/glider/gustField.js';
import { VIS_WAVES, VIS_ROWS, PER } from '../sim/gustRows.js';

const o = {};
const rmsOf = (f, n = 2000, y = 50) => { let h = 0, w = 0; for (let i = 0; i < n; i++) { f.at(i * 37 * 0.6, y, i * 37 * 0.8, o); h += 0.5 * (o.x * o.x + o.z * o.z); w += o.y * o.y; } return { h: Math.sqrt(h / n), w: Math.sqrt(w / n) }; };

test('the gusts have the intensity asked for (many seeds)', () => {
  let h = 0, w = 0, n = 0;
  for (let s = 0; s < 24; s++) {
    const f = createGustField(s); f.set(2, 400, 1, 100);
    for (let i = 0; i < 800; i++) { f.at(s * 1e5 + i * 37 * 0.6, 0, i * 37 * 0.8, o); h += 0.5 * (o.x * o.x + o.z * o.z); w += o.y * o.y; n++; }
  }
  const sh = Math.sqrt(h / n), sw = Math.sqrt(w / n);
  assert.ok(Math.abs(sh - 2) < 0.2 && Math.abs(sw - 1) < 0.1, `σh ${sh.toFixed(3)} (2), σw ${sw.toFixed(3)} (1)`);
});

test('the gusts are correlated over the length scale: about 0.5 at 0.8 L, small by 4 L', () => {
  const len = 300, corr = (lag) => {
    let c = 0, v = 0;
    for (let s = 0; s < 24; s++) {
      const f = createGustField(100 + s); f.set(1, len, 1, len);
      for (let i = 0; i < 300; i++) { const x = s * 2e5 + i * 97; f.at(x, 0, 0, o); const a = o.x; f.at(x + lag, 0, 0, o); c += a * o.x; v += a * a; }
    }
    return c / v;
  };
  const r0 = corr(10), r1 = corr(0.8 * len), r4 = corr(4 * len);
  assert.ok(r0 > 0.9 && r1 > 0.3 && r1 < 0.7 && Math.abs(r4) < 0.2, `10 m ${r0.toFixed(2)}, 0.8 L ${r1.toFixed(2)}, 4 L ${r4.toFixed(2)}`);
});

test('the air is incompressible and continuous; a new scale never jumps the gust', () => {
  const f = createGustField(3); f.set(3, 200, 3, 200);
  const h = 0.01, g = (x, y, z) => f.at(x, y, z, {});
  for (let i = 0; i < 40; i++) {
    const x = i * 311, y = 300 + i * 7, z = i * 53;
    const div = (g(x + h, y, z).x - g(x - h, y, z).x + g(x, y + h, z).y - g(x, y - h, z).y + g(x, y, z + h).z - g(x, y, z - h).z) / (2 * h);
    assert.ok(Math.abs(div) < 1e-3, `divergence ${div}`);
    const a = g(x, y, z), b = g(x + 0.05, y, z);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.2);
  }
  const p = [1234, 567, 89], a = g(...p);
  f.set(3, 201, 3, 201);
  const b = g(...p);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.02, 'a 1 m change of scale');
});

test('a chord tapers the small eddies (Sears); the vertical cut tapers the large ones; neither moves a wave', () => {
  const small = (c) => { const f = createGustField(5); f.set(1, 6, 1, 6, c); return rmsOf(f).w; };
  assert.ok(small(1.35) < 0.8 * small(0), `small eddies under a 1.35 m chord: ${small(1.35).toFixed(3)} vs ${small(0).toFixed(3)}`);
  const big = (cut) => { const f = createGustField(5); f.set(1, 600, 1, 600, 0, cut); return rmsOf(f); };
  assert.ok(big(150).w < 0.5 * big(Infinity).w, `the vertical gusts of a 600 m scale over a 150 m cut: ${big(150).w.toFixed(3)} vs ${big(Infinity).w.toFixed(3)}`);
  assert.ok(Math.abs(big(150).h - big(Infinity).h) < 1e-9, 'the horizontal gusts untouched');
  assert.equal(createGustField(1).calm(), true);
});

test('the field drifts with the air and turns over; reset() is the seed\'s first state', () => {
  const f = createGustField(7); f.set(1, 200, 1, 100);
  const a = f.at(500, 80, 300, {});
  f.advance(10, 6, -2, 0);
  assert.deepEqual(f.at(560, 80, 280, {}), a, 'frozen in the air: where that air has gone, the same gust');
  assert.notDeepEqual(f.at(500, 80, 300, {}), a);
  f.advance(10, 0, 0, 1);
  const turned = f.at(560, 80, 280, {});
  assert.ok(Math.hypot(turned.x - a.x, turned.y - a.y, turned.z - a.z) > 0.05, 'the eddies turn over in still air');
  f.reset();
  assert.deepEqual(f.at(500, 80, 300, {}), a);
});

test('the drawn rows: VIS_ROWS rows, the waves then their weights in shell pairs, a unit RMS sum; the short cosine within 2e-9', () => {
  const f = createGustField(21); f.set(2, 150, 1, 150);
  const rows = new Float32Array(4 * VIS_ROWS);
  f.visible(4000, 80, -2000, 0, 0, 0.6, -0.8, 150, rows, 0);
  let v = 0;
  for (let j = 0; j < VIS_WAVES; j++) {
    const w = rows[4 * (VIS_WAVES + 2 * Math.floor(j / PER) + Math.floor((j % PER) / 4)) + ((j % PER) % 4)];
    assert.ok(rows[4 * j + 3] >= 0 && rows[4 * j + 3] < 2 * Math.PI + 1e-6, 'a phase in [0, 2π)');
    v += 0.5 * w * w;
  }
  assert.ok(Math.abs(v - 1) < 1e-4, `the weights' variance ${v}`);
  let worst = 0;
  for (let i = 0; i < 200000; i++) { const x = ((i * 7919) % 200000 - 100000) * [1e-4, 1e-2, 1, 10][i % 4]; worst = Math.max(worst, Math.abs(fcos(x) - Math.cos(x))); }
  assert.ok(worst < 2e-9, `fcos ${worst}`);
});
