// The west crest's shadow at sunset and the alpenglow (sim/crestShade.js): the table against the terrain's own heights, the line's
// climb up the east shore through the sunset, and nothing by day or at dawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREST, crestAxes, crestLit, ALPENGLOW, alpenglowShare, lowSunLand } from '../sim/crestShade.js';
import { heightAt } from '../../src/sim/terrain.js';
import { analyticSun } from '../../src/sim/timeOfDay.js';

const DEG = Math.PI / 180;
const sunDir = (azDeg, elevDeg) => [Math.sin(azDeg * DEG) * Math.cos(elevDeg * DEG), Math.sin(elevDeg * DEG), -Math.cos(azDeg * DEG) * Math.cos(elevDeg * DEG)];
const sunAt = (h) => { const s = analyticSun(h); return [s.x, s.y, s.z]; };
// the terrain's own answer: is p in the shade of any ground more than 5 km toward the sun (the far crest, not its own slope)?
function shadedByTerrain(p, s) {
  const sl = Math.hypot(s[0], s[2]), tanE = s[1] / sl;
  for (let d = 5000; d <= 45000; d += 150) {
    const h = heightAt(p[0] + s[0] / sl * d, p[2] + s[2] / sl * d);
    if (h - d * d / (2 * CREST.earthM) > p[1] + d * tanE) return true;
  }
  return false;
}
// the east shore: points 0 to 1,100 m over the lake on its slopes (x east, z south: the island is the origin)
const EAST = [[19500, -6000], [20500, -9000], [21000, -13000], [20500, -18000], [19000, -23000]];

test('the map\'s day sets the sun on the table\'s bearing', () => {
  for (const h of [20, 20.25, 20.48]) { const s = sunAt(h), az = (Math.atan2(s[0], -s[2]) / DEG + 360) % 360; assert.ok(Math.abs(az - CREST.azDeg) < 4, `${h} h: azimuth ${az.toFixed(1)}°`); }
});

test('the table never shades a point the terrain leaves in the sun, and finds most of the crest\'s shade', () => {
  let shaded = 0, agreed = 0, missed = 0, n = 0;
  for (const elev of [1.2, 0.6, 0.2, -0.3]) for (const az of [296, 299, 301]) for (const [x, z] of EAST) for (let y = 50; y <= 1100; y += 150) {
    const s = sunDir(az, elev), lit = crestLit([x, y, z], s), truth = shadedByTerrain([x, y, z], s);
    n++;
    if (lit < 0.05) { shaded++; if (truth) agreed++; }
    if (truth && lit > 0.95) missed++;
  }
  assert.ok(shaded > n * 0.15, `the crest's shadow reaches the east shore (${shaded} of ${n} samples)`);
  assert.ok(agreed >= shaded * 0.97, `where the table says shade, the terrain agrees (${agreed} of ${shaded})`);
  assert.ok(missed < n * 0.12, `and it misses little of the terrain's own (${missed} of ${n})`);
});

test('the line climbs the east shore through the sunset: the foot first, the peaks last', () => {
  const line = (h) => { const s = sunAt(h); let y = 0; while (y < 2500 && crestLit([20500, y, -9000], s) < 0.5) y += 10; return y; };
  const at = [20, 20.2, 20.33, 20.42, 20.5].map(line);
  assert.equal(at[0], 0, `20:00: the whole shore is in the sun (${at})`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1], `it only climbs (${at})`);
  assert.ok(at[2] > 0 && at[2] < 300, `20:20: at the shore's foot (${at[2]} m over the lake)`);
  assert.ok(at[3] > 450 && at[3] < 900, `20:25: half way up the slopes (${at[3]} m)`);
  assert.ok(at[4] > 1000, `20:30: only the highest peaks are left (${at[4]} m)`);
  const s = sunAt(20.42);
  assert.ok(crestLit([20500, at[3] + 400, -9000], s) > 0.95 && crestLit([20500, at[3] - 300, -9000], s) < 0.2, 'lit above it, shaded under it');
  const w = at[3]; let lo = w, hi = w; while (crestLit([20500, lo, -9000], s) > 0.1 && lo > 0) lo -= 5; while (crestLit([20500, hi, -9000], s) < 0.9) hi += 5;
  assert.ok(hi - lo > 60 && hi - lo < 500, `a soft edge, the sun's disc wide (${hi - lo} m)`);
});

test('none by day, at dawn or west of the crest', () => {
  for (const h of [6.2, 7, 9, 13, 17, 18.75, 19.4]) for (const [x, z] of EAST) assert.equal(crestLit([x, 100, z], sunAt(h)), 1, `${h} h`);
  assert.equal(crestLit([20500, 100, -9000], sunDir(CREST.azDeg + 180, 1)), 1, 'a low sun in the east is not the table\'s');
  assert.equal(crestLit([20500, 100, -9000], sunDir(CREST.azDeg, 9.5)), 1, 'over 9°: the day\'s ground');
  const { sun } = crestAxes();
  assert.equal(crestLit([sun[0] * 40000, 50, sun[1] * 40000], sunDir(CREST.azDeg, 0.5)), 1, 'sunward of the crest: nothing shades it');
});

test('the alpenglow: the land\'s last sun softened and lifted, the day\'s untouched', () => {
  for (const e of [5, 9.5, 12, 40, 73]) { assert.equal(alpenglowShare(e), 0); assert.deepEqual(lowSunLand([0.9, 0.5, 0.2], e), [0.9, 0.5, 0.2], `${e}°`); }
  assert.equal(alpenglowShare(1.6), 1);
  const red = [0.30, 0.08, 0.01], out = lowSunLand(red, 1.6), Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(Math.abs(Y(out) / Y(red) - ALPENGLOW.gain) < 1e-6, 'brighter by the gain');
  const last = lowSunLand(red, -0.5);
  assert.ok(Math.abs(Y(last) / Y(red) - ALPENGLOW.last) < 1e-6 && Y(lowSunLand(red, 0.5)) > Y(out), 'and more as the sun meets the horizon: the peaks\' last light');
  assert.ok(out[1] / out[0] > red[1] / red[0] * 1.3 && out[0] > out[1] && out[1] > out[2], `a pink orange, not the bare red (${out.map((x) => x.toFixed(2))})`);
  let prev = alpenglowShare(8); for (let e = 8; e >= -2; e -= 0.25) { const v = alpenglowShare(e); assert.ok(v >= prev && v - prev < 0.2, `eases in (${e}°)`); prev = v; }
});
