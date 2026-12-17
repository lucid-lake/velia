// The low sun's sky (render/sky.js DUSK): on only with the sun low (the golden hour and the dusk), the day and the night untouched;
// toward the sun a warm band and an aureole, overhead a clear blue, away from it the Belt of Venus over the earth's shadow. The
// colours are checked on the map's day (4 July) through duskSky, the shader's twin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUSK, duskShare, duskSky, SKY_DRAW_WGSL, SKY_READ } from '../render/sky.js';
import { wgslStruct } from '../engine/uniforms.js';
import { FULLSCREEN } from '../render/shaders.js';
import { analyticSun } from '../../src/sim/timeOfDay.js';
import { exposureFactor } from '../sim/exposure.js';

const DEG = Math.PI / 180;
const sunAt = (h) => { const s = analyticSun(h); return [s.x, s.y, s.z]; };
const elev = (s) => Math.asin(s[1]) / DEG, azOf = (s) => Math.atan2(s[0], -s[2]);
// a view az degrees off the sun's bearing, up degrees over the horizon
const view = (sun, off, up) => { const a = azOf(sun) + off * DEG, c = Math.cos(up * DEG); return [Math.sin(a) * c, Math.sin(up * DEG), -Math.cos(a) * c]; };
const hsv = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn || 1e-9;
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: (mx - mn) / mx, v: mx }; };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// the model's low sky as the LUT leaves it: a pale steel blue, three times the zenith's level at the horizon; the air's transmittance
// along a sun 1.6 deg up and along the horizon (red far over green over blue)
const SKY = (up) => [0.62, 0.68, 0.80].map((x) => x * (0.5 + 1.2 * Math.exp(-Math.sin(up * DEG) / 0.12)));
const T_LOW = [0.42, 0.17, 0.03], T_HORIZON = [0.28, 0.08, 0.01];
const at = (h, off, up, T = T_LOW) => { const s = sunAt(h); return duskSky(view(s, off, up), s, SKY(up), T, exposureFactor(6, elev(s))); };

test('the share: whole from just under the sunset to 6°, none by day or by night', () => {
  for (const e of [90, 45, 20, 12.5]) assert.equal(duskShare(e), 0, `day ${e}°`);
  for (const e of [-6.5, -10, -30]) assert.equal(duskShare(e), 0, `night ${e}°`);
  for (const e of [-1.5, 0, 2, 6]) assert.equal(duskShare(e), 1, `low sun ${e}°`);
  assert.ok(duskShare(9) > 0 && duskShare(9) < 1, 'the golden hour eases in');
  assert.ok(duskShare(-4) > 0 && duskShare(-4) < 1, 'the blue hour eases out');
});

test('the afternoon, the noon and the night are the sky as it was', () => {
  for (const h of [13, 15, 18.25, 18.75, 21.6, 23]) {
    const s = sunAt(h), c = SKY(5);
    assert.deepEqual(duskSky(view(s, 20, 5), s, c, T_LOW, 1), c, `${h} h`);
  }
});

test('20:15 on 4 July: an orange horizon toward the sun, peach over it, a clear blue overhead', () => {
  assert.ok(Math.abs(elev(sunAt(20.25)) - 1.6) < 0.1, 'the sun 1.6° up');
  const hz = hsv(at(20.25, 25, 0.5)), over = hsv(at(20.25, 25, 8)), top = at(20.25, 25, 50), was = hsv(SKY(0.5));
  assert.ok(hz.h > 15 && hz.h < 38, `the horizon 25° off the sun is orange (hue ${hz.h.toFixed(0)}°)`);
  assert.ok(hz.s > 0.6, `and saturated (${hz.s.toFixed(2)}; the bare sky there ${was.s.toFixed(2)}, hue ${was.h.toFixed(0)}°)`);
  assert.ok(over.h > 10 && over.h < 55 && over.s < hz.s && over.s > 0.15, `8° up it pales toward peach, still warm (hue ${over.h.toFixed(0)}°, s ${over.s.toFixed(2)})`);
  const t = hsv(top); assert.ok(t.h > 205 && t.h < 235 && t.s > hsv(SKY(50)).s + 0.25, `50° up a clear blue (hue ${t.h.toFixed(0)}°, s ${t.s.toFixed(2)})`);
  assert.ok(Math.abs(lum(top) / lum(SKY(50)) - 1) < 0.2, 'near the sky\'s own level: its colour, not its light');
});

test('the band is rolled off on screen: a brighter low sky is drawn deeper, never paler', () => {
  const s = sunAt(20.25), d = view(s, 25, 0.5), c = SKY(0.5), bright = c.map((x) => x * 4);
  const a = duskSky(d, s, c, T_LOW, 1), b = duskSky(d, s, bright, T_LOW, 1);
  assert.ok(lum(b) > lum(a) && lum(b) < lum(a) * 3, `4 × the sky, under 3 × the band (${(lum(b) / lum(a)).toFixed(2)})`);
  assert.ok(hsv(b).s > 0.6, 'still orange');
});

test('the aureole: brightest at the sun, in the colour of its own light, gone a quarter of the sky away', () => {
  const s = sunAt(20.25), k = (off, up) => lum(duskSky(view(s, off, up), s, SKY(up), T_LOW, 0.74)) / lum(duskSky(view(s, off, up), s, SKY(up), T_LOW, 0.74, { ...DUSK, aureole: 0, halo: 0, glow: 0 }));
  assert.ok(k(1, elev(s)) > 2.5, `round the sun (× ${k(1, elev(s)).toFixed(2)})`);
  assert.ok(k(1, elev(s)) > k(10, elev(s)) && k(10, elev(s)) > k(40, 20), 'falling away from it');
  assert.ok(k(90, 30) < 1.02, 'none at 90°');
  const near = hsv(duskSky(view(s, 3, 3), s, SKY(3), T_HORIZON, 0.74)), gold = hsv(duskSky(view(s, 3, 3), s, SKY(3), [0.8, 0.62, 0.4], 0.74));
  assert.ok(near.h < gold.h, 'redder as the sun\'s light reddens');
});

test('away from the sun: no warm band; at the sunset the Belt of Venus, and after it the earth\'s shadow under the belt', () => {
  const golden = hsv(at(20, 180, 3));
  assert.ok(golden.h > 200 && golden.h < 240, `20:00, opposite the sun: the sky's own blue (hue ${golden.h.toFixed(0)}°)`);
  const belt = at(20.75, 180, 7, T_HORIZON), b = hsv(belt);
  assert.ok(belt[0] > belt[2] && belt[2] > belt[1], `20:45, 7° up opposite the sun: pink (red over blue over green: ${belt.map((x) => x.toFixed(2))})`);
  assert.ok(b.h > 300 || b.h < 10, `hue ${b.h.toFixed(0)}°`);
  const sh = at(20.75, 180, 0.8, T_HORIZON), base = SKY(0.8);
  assert.ok(sh[2] > sh[0] && sh[2] > sh[1], 'under it, at the horizon: the shadow\'s blue');
  assert.ok(lum(sh) < lum(base) * 0.85, 'darker than the sky there');
  const edge = (h) => { const s = sunAt(h); let up = 0.1; while (up < 20 && lum(duskSky(view(s, 180, up), s, [1, 1, 1], T_HORIZON, 1)) < 0.93) up += 0.1; return up; };
  assert.ok(edge(20.75) > edge(20.55) + 1, `the shadow's edge climbs as the sun sinks (${edge(20.55).toFixed(1)}° → ${edge(20.75).toFixed(1)}°)`);
  const side = hsv(at(20.75, 90, 7, T_HORIZON)); assert.ok(side.s < b.s || !(side.h > 300 || side.h < 10), 'the belt is opposite the sun, not round the whole horizon');
});

test('the sky draw lays it on after the polariser; the shared sky read carries it for the water', () => {
  const draw = SKY_DRAW_WGSL(wgslStruct(), FULLSCREEN);
  assert.ok(draw.indexOf('duskGlow(d, c)') > draw.indexOf('c = polarSky(c);'));
  assert.match(SKY_READ, /fn duskGlow\(d: vec3f, c: vec3f\) -> vec3f/);
  assert.match(SKY_READ, /if \(w <= 0\.0\) \{ return c; \}/);
});

test('the arc of a July sunset: gold, then orange, then an ember line at the horizon; rose into violet over the band once the sun is down', () => {
  const band = (h) => hsv(at(h, 25, 0.5, h > 20.48 ? T_HORIZON : T_LOW));
  const gold = band(20), orange = band(20.33), ember = band(20.75);
  assert.ok(gold.h > orange.h + 4 && orange.h > ember.h + 2, `the horizon's hue falls from gold to ember (${gold.h.toFixed(0)}° → ${orange.h.toFixed(0)}° → ${ember.h.toFixed(0)}°)`);
  assert.ok(gold.h < 50 && ember.h > 8, 'gold, never yellow-green; ember, never crimson');
  const noRose = { ...DUSK, roseK: 0 }, s = sunAt(20.6), e = exposureFactor(6, elev(s));
  const over = (up, D) => duskSky(view(s, 10, up), s, SKY(up), T_HORIZON, e, D);
  const rose = over(14, DUSK), plain = over(14, noRose), vio = over(26, DUSK);
  assert.ok(rose[0] / rose[1] > plain[0] / plain[1] * 1.15, `20:36, 14° up over the sun: rose (red over green ${(rose[0] / rose[1]).toFixed(2)}, without it ${(plain[0] / plain[1]).toFixed(2)})`);
  assert.ok(rose[0] > rose[2] && vio[2] > vio[0], `rose low (${rose.map((x) => x.toFixed(2))}), violet higher (${vio.map((x) => x.toFixed(2))})`);
  assert.ok(lum(rose) > lum(plain), 'the purple light is a glow: brighter than the sky without it');
  const back = duskSky(view(s, 180, 14), s, SKY(14), T_HORIZON, e), backPlain = duskSky(view(s, 180, 14), s, SKY(14), T_HORIZON, e, noRose);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(back[k] - backPlain[k]) < 1e-9, 'toward the sun only: none opposite it');
  for (const h of [19.5, 20]) { const s2 = sunAt(h), a = duskSky(view(s2, 10, 14), s2, SKY(14), T_LOW, 1), b = duskSky(view(s2, 10, 14), s2, SKY(14), T_LOW, 1, noRose); assert.ok(Math.abs(a[0] - b[0]) < 1e-9, `no rose with the sun well up (${h} h)`); }
  const s3 = sunAt(21.1); assert.deepEqual(duskSky(view(s3, 10, 14), s3, [1, 1, 1], T_HORIZON, 1), [1, 1, 1], 'gone with the dusk (21:06)');
  // a view a rounding error past the bearing opposite the sun: the lobe's base is never negative
  const opp = duskSky([-s[0] * 1.0000001, 0.05, -s[2] * 1.0000001], s, [1, 1, 1], T_HORIZON, 1);
  assert.ok(opp.every(Number.isFinite), 'finite opposite the sun');
});
