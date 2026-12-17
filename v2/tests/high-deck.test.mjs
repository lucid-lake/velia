// The evening's high deck (sim/clouds.js HIGH_DECK; render/cloud-read.js highDeck): when it stands, its noise tile and the tile's
// place in the key's extra layer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, HIGH_DECK, highDeckShare, highDeckTile, highDeckLevel, tileHalf, halfBits, fillParams, PARAM_FLOATS, DEFAULT_COVER, CLEAR_COVER } from '../sim/clouds.js';
import { SUN } from '../render/sky.js';
import { analyticSun } from '../../src/sim/timeOfDay.js';

const el = (h) => Math.asin(analyticSun(h).y) * 180 / Math.PI;

test('it stands through the sunset and the afterglow on a Fair sky; never by day, by night, on a Clear sky or in a storm', () => {
  for (const h of [9, 13, 15, 18.25, 18.75, 19]) assert.equal(highDeckShare(el(h), DEFAULT_COVER), 0, `${h} h: the day's sky`);
  for (const h of [20, 20.25, 20.5, 20.75, 20.9]) assert.equal(highDeckShare(el(h), DEFAULT_COVER), 1, `${h} h: whole`);
  for (const h of [21.6, 23, 2]) assert.equal(highDeckShare(el(h), DEFAULT_COVER), 0, `${h} h: the night's sky is the stars'`);
  assert.equal(highDeckShare(el(20.5), CLEAR_COVER), 0, 'Clear is cloudless');
  assert.equal(highDeckShare(el(20.5), 0), 0);
  assert.equal(highDeckShare(el(20.5), 0.3), 1, 'the film\'s deck (0.3)');
  assert.equal(highDeckShare(el(20.5), DEFAULT_COVER, true), 0, 'a storm keeps its own sky');
  let prev = highDeckShare(13, DEFAULT_COVER);
  for (let e = 13; e >= -10; e -= 0.25) { const v = highDeckShare(e, DEFAULT_COVER); assert.ok(Math.abs(v - prev) < 0.16, `no step at ${e}°`); prev = v; }
});

test('the params carry it (CL.f.w), 0 with the deck off', () => {
  const p = fillParams(new Float32Array(PARAM_FLOATS), { high: 0.75 });
  assert.equal(p[23], 0.75);
  assert.equal(fillParams(new Float32Array(PARAM_FLOATS), { high: 0.75, on: 0 })[23], 0);
  assert.equal(fillParams(new Float32Array(PARAM_FLOATS), {})[23], 0);
  assert.equal(HIGH_DECK.lakeKm, SUN.lakeAltKm, 'the shells stand over the sky model\'s lake');
});

test('the tile: four fields over the whole range, seeded, tileable, soft', () => {
  const S = KEY.phone[1] >> 1, a = highDeckTile(S, 1), b = highDeckTile(S, 1), c = highDeckTile(S, 2);   // the smallest tile the key holds
  assert.deepEqual(a, b, 'the same seed, the same tile');
  let differs = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - c[i]) > 0.05) differs++;
  assert.ok(differs > a.length / 3, 'another seed, another sky');
  for (let ch = 0; ch < 4; ch++) {
    let lo = 1, hi = 0, step = 0, wrapStep = 0, mean = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = a[(y * S + x) * 4 + ch], r = a[(y * S + (x + 1) % S) * 4 + ch], d = a[(((y + 1) % S) * S + x) * 4 + ch];
      lo = Math.min(lo, v); hi = Math.max(hi, v); mean += v / (S * S);
      const s = Math.max(Math.abs(v - r), Math.abs(v - d));
      if (x === S - 1 || y === S - 1) wrapStep = Math.max(wrapStep, s); else step = Math.max(step, s);
    }
    assert.equal(lo, 0); assert.equal(hi, 1);
    assert.ok(mean > 0.35 && mean < 0.65, `field ${ch}: a mean near the middle (${mean.toFixed(2)})`);
    assert.ok(step < 0.15, `field ${ch}: soft (the largest step between texels ${step.toFixed(3)})`);
    assert.ok(wrapStep <= step * 1.2, `field ${ch}: no seam where it wraps (${wrapStep.toFixed(3)} against ${step.toFixed(3)} inside)`);
  }
  let same = 0; for (let i = 0; i < S * S; i++) if (Math.abs(a[i * 4] - a[i * 4 + 1]) < 0.02) same++;
  assert.ok(same < S * S / 4, 'the fields are not one another');
});

test('half floats and the key\'s layer: the tile repeated across and down, each level the mean of the one above', () => {
  const back = (h) => { const e = (h >> 10) & 31, m = h & 1023; return e === 0 ? 0 : (1 + m / 1024) * 2 ** (e - 15); };
  for (const v of [0, 1 / 255, 0.1, 0.25, 0.5, 0.7071, 1]) assert.ok(Math.abs(back(halfBits(v)) - v) < 1e-3 * Math.max(v, 0.01), `${v} → ${back(halfBits(v))}`);
  const S = 4, tile = Float32Array.from({ length: S * S * 4 }, (_, i) => ((i * 7) % 13) / 13);
  const W = 16, H = 8, lvl = highDeckLevel(tile, S, W, H);
  assert.equal(lvl.length, W * H * 4);
  for (const [x, y] of [[0, 0], [5, 2], [15, 7], [9, 6]]) for (let c = 0; c < 4; c++) assert.equal(lvl[(y * W + x) * 4 + c], halfBits(tile[((y % S) * S + (x % S)) * 4 + c]), `texel ${x}, ${y}`);
  const half = tileHalf(tile, S);
  assert.equal(half.length, 2 * 2 * 4);
  assert.ok(Math.abs(half[0] - (tile[0] + tile[4] + tile[16] + tile[20]) / 4) < 1e-6);
  let m0 = 0, m1 = 0; for (let i = 0; i < tile.length; i += 4) m0 += tile[i] / (S * S); for (let i = 0; i < half.length; i += 4) m1 += half[i] / 4;
  assert.ok(Math.abs(m0 - m1) < 1e-6, 'the mean is kept');
});

test('the altocumulus\'s cells (G, B) are Perlin-Worley billows: rounded domes and narrow creases; the field and streaks (R, A) stay soft value noise', () => {
  const S = 128, a = highDeckTile(S, 1);
  // a billow's creases curve harder than its domes: the 99th percentile of the Laplacian over the 1st's magnitude (value noise ≈ 1)
  const bend = (ch) => {
    const g = (i, j) => a[((((j % S) + S) % S) * S + ((i % S) + S) % S) * 4 + ch], lap = [];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) lap.push(g(x + 1, y) + g(x - 1, y) + g(x, y + 1) + g(x, y - 1) - 4 * g(x, y));
    lap.sort((p, q) => p - q);
    return lap[Math.floor(lap.length * 0.99)] / -lap[Math.floor(lap.length * 0.01)];
  };
  for (const ch of [1, 2]) assert.ok(bend(ch) > 1.15, `field ${ch}: billows (${bend(ch).toFixed(2)})`);
  for (const ch of [0, 3]) assert.ok(Math.abs(bend(ch) - 1) < 0.08, `field ${ch}: value noise (${bend(ch).toFixed(2)})`);
});
