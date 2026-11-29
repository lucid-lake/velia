// The twilight sky (v2/sim/twilight.js, the JS twin of render/sky.js twilightSky) and the Milky Way's own fade
// (v2/sim/night.js bandFade) on the map's day (2026-07-04 at Tahoe): the colour bounds of the nautical twilight's sky and the
// band's timing round the fireworks (21:44).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TWILIGHT_SKY, twilightSky, twilightShare, fillLevel, warmHalfDeg } from '../sim/twilight.js';
import { NIGHT, nightLevels, bandFade, BAND_FADE, nightFade } from '../sim/night.js';
import { analyticSun } from '../../src/sim/timeOfDay.js';
import { createMoon } from '../sim/moon.js';
import { SHOW_START_HOUR } from '../../src/fireworks/show.js';

const DEG = Math.PI / 180;
const elevAt = (hour) => Math.asin(analyticSun(hour).y) / DEG;
// a sun at elevation e (deg) due west-north-west (az 308, the map's 21:15), and a view at height h (deg) and azimuth az
const sunDir = (e, az = 308) => [Math.cos(e * DEG) * Math.sin(az * DEG), Math.sin(e * DEG), -Math.cos(e * DEG) * Math.cos(az * DEG)];
const view = (h, az) => sunDir(h, az);
// the LUT's colour along the western horizon past the sun's −6° (deep red, the stripe the fix is for), HDR
const RED = [1.2e-3, 0.3e-3, 0.08e-3];
const sat = (c) => 1 - Math.min(...c) / Math.max(...c);   // the linear colour's saturation (HSV)
const out = (e, h, az, c = RED) => twilightSky(view(h, az), sunDir(e), c, NIGHT.airglow);

test('the map\'s day: the clock hours behind the bounds (21:15 is the sun −8°, 21:44 the show and the end of the nautical twilight)', () => {
  assert.ok(Math.abs(elevAt(21.25) + 8.1) < 0.3, `21:15: ${elevAt(21.25)}`);
  assert.ok(Math.abs(elevAt(SHOW_START_HOUR) + 12.4) < 0.3, `21:44: ${elevAt(SHOW_START_HOUR)}`);
});

test('the day, the golden hour and the sunset keep the LUT\'s colour exactly; the recolour is about half by the civil twilight\'s middle', () => {
  for (const e of [60, 10, 3, 0.5]) for (const [h, az] of [[1, 308], [30, 200], [80, 128]]) {
    assert.deepEqual(out(e, h, az), RED, `sun ${e}°, view ${h}°/${az}°`);
  }
  assert.equal(twilightShare(0.5), 0); assert.equal(fillLevel(-2), 0);
  assert.ok(twilightShare(-3) > 0.35 && twilightShare(-3) < 0.65, `half way at −3°: ${twilightShare(-3)}`);
  assert.equal(twilightShare(-6), TWILIGHT_SKY.recolour);
});

test('21:15 (the sun −8°): toward the sun the horizon is a softer orange, not the LUT\'s red', () => {
  const e = elevAt(21.25), c = out(e, 1, 308);
  assert.ok(sat(c) < 0.85 && sat(c) < sat(RED) - 0.05, `the horizon's saturation ${sat(c).toFixed(2)} (the LUT's ${sat(RED).toFixed(2)})`);
  assert.ok(c[0] > c[1] && c[1] > c[2], `warm: ${c.map((x) => x.toExponential(2))}`);
  const go = c[1] / c[0];
  assert.ok(go > 0.35 && go < 0.75, `orange, not red: g/r ${go.toFixed(2)}`);
});

test('21:15: the warm light is an arch toward the sun\'s bearing only; the rest of the horizon and the sky over it are blue', () => {
  const e = elevAt(21.25);
  for (const off of [90, 135, 180]) {
    const c = out(e, 1, 308 + off);
    assert.ok(c[2] > c[0], `${off}° off the sun's bearing the horizon is blue: ${c.map((x) => x.toExponential(2))}`);
  }
  // the warm sector's half width (where the horizon stops being warm) is between 30° and 75°, and narrows as the sun sinks
  const width = (el) => { for (let off = 0; off <= 180; off += 1) { const c = out(el, 1, 308 + off); if (c[2] >= c[0]) return off; } return 180; };
  const w8 = width(e), w12 = width(-12);
  assert.ok(w8 >= 30 && w8 <= 75, `the warm sector at 21:15 reaches ${w8}° off the sun's bearing`);
  assert.ok(w12 < w8, `narrower at −12° (${w12}°) than at −8° (${w8}°)`);
  assert.ok(warmHalfDeg(-12) < warmHalfDeg(-6));
  // 20° up toward the sun and at the zenith: blue
  for (const h of [20, 89]) { const c = out(e, h, 308); assert.ok(c[2] > c[0] && c[2] > c[1], `${h}° up: ${c.map((x) => x.toExponential(2))}`); }
});

test('the missing second-order light: a fill in from −3°, halving every 2° or so, gone by −18°; brighter toward the sun than in the Earth\'s shadow', () => {
  let prev = Infinity;
  for (let e = -7; e >= -20; e -= 0.25) { const f = fillLevel(e); assert.ok(f <= prev + 1e-12, `never brighter as the sun sinks (${e}°)`); prev = f; }
  assert.ok(fillLevel(-9) / fillLevel(-7) > 0.35 && fillLevel(-9) / fillLevel(-7) < 0.7, 'about half every 2°');
  assert.equal(fillLevel(-18), 0); assert.equal(fillLevel(-25), 0);
  const black = [0, 0, 0], e = -9;
  const toward = twilightSky(view(5, 308), sunDir(e), black, NIGHT.airglow), away = twilightSky(view(5, 128), sunDir(e), black, NIGHT.airglow);
  const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(Y(toward) > 1.5 * Y(away), 'the Earth\'s shadow side is darker');
  assert.ok(Y(twilightSky(view(89, 0), sunDir(-7), black, NIGHT.airglow)) < NIGHT.airglow * TWILIGHT_SKY.fill, 'the fill stays under its stated peak at the zenith');
});

test('the Milky Way: none before the end of the nautical twilight (−12°), whole by −15°; the stars keep v1\'s fade', () => {
  assert.equal(bandFade(BAND_FADE.fromDeg), 0); assert.equal(bandFade(-11.9), 0); assert.equal(bandFade(BAND_FADE.toDeg), 1); assert.equal(bandFade(-20), 1);
  let prev = 0;
  for (let e = -11; e >= -16; e -= 0.1) { const b = bandFade(e); assert.ok(b >= prev - 1e-12, `monotone at ${e}°`); assert.ok(b - prev < 0.06, `no step at ${e}°`); prev = b; }
  // on the map's day: nothing at 21:30, coming in through the show, whole by 22:05 (the captured show ends at 22:04)
  assert.equal(nightLevels({ sunElevDeg: elevAt(21.5) }).band, 0);
  assert.ok(nightLevels({ sunElevDeg: elevAt(21 + 55 / 60) }).band > 0.5, '21:55: more than half');
  assert.ok(nightLevels({ sunElevDeg: elevAt(22 + 5 / 60) }).band > 0.99, '22:05: whole');
  for (const e of [-9, -13, -16, -20]) assert.equal(nightLevels({ sunElevDeg: e }).stars, nightFade(e), `the stars at ${e}°`);
  assert.equal(bandFade(NaN), 0);
});

test('the moon on the show\'s night: under the horizon from the sunset to about 23:25, so it never washes the band out during the show', () => {
  const m = createMoon();
  for (let h = 20.5; h <= 23.2; h += 1 / 12) {
    const mo = m.moonAt(h);
    assert.ok(mo.altDeg < 0, `${h.toFixed(2)} h: the moon at ${mo.altDeg.toFixed(1)}°`);
    assert.ok(Math.abs(nightLevels({ sunElevDeg: elevAt(h), moonAltDeg: mo.altDeg, moonLit: mo.lit }).band - bandFade(elevAt(h))) < 1e-3, `no moon dimming at ${h.toFixed(2)} h`);
  }
  const rise = m.moonAt(23.6);
  assert.ok(rise.altDeg > 0 && rise.lit > 0.7, `it rises waning gibbous by 23:36 (${rise.altDeg.toFixed(1)}°, lit ${rise.lit.toFixed(2)})`);
});
