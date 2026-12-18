// The flight dial's readings (v2/ui/aircraftDial.js): airspeed on the scale in the unit, the arcs from the craft's row, the climb on the
// variometer (amber in lift), the height above the lake and over the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIAL, SPEED_UNITS, craftRow, airReading, aircraftSvg } from '../ui/aircraftDial.js';
import { POLARS, steadyGlide, speedsOf, RHO0 } from '../sim/glider/polars.js';
import { MARKS } from '../ui/activityMarks.js';

const H = craftRow('hang', speedsOf(POLARS.hang)), KN = SPEED_UNITS.kn.ms;

test('the hang glider\'s row: the face from AIRCRAFT, the speeds from its polar (the stall at CL max, the fast glide, Vne); in order', () => {
  assert.equal(H.mark, 'glider'); assert.equal(H.scale.kn.max, 60);
  const trim = steadyGlide(POLARS.hang, POLARS.hang.clTrim, RHO0).speedMs;
  assert.ok(H.stallMs > 8.5 && H.stallMs < 10, `stall ${H.stallMs} m/s (about 33 km/h)`);
  assert.ok(H.stallMs < trim && trim < H.smoothMs && H.smoothMs < H.vneMs, `${H.stallMs} < trim ${trim.toFixed(2)} < ${H.smoothMs} < ${H.vneMs}`);
  assert.equal(H.vneMs, POLARS.hang.vneMs);
});

test('airspeed: the number in the unit, the needle on the scale (0 at the lower left, the scale\'s top at the lower right)', () => {
  const r = airReading(H, { iasMs: 20 * KN }, 'kn');
  assert.equal(r.speed, 20); assert.equal(r.unit, 'KNOTS');
  assert.equal(r.angle, +(DIAL.a0 + DIAL.sweep * 20 / H.scale.kn.max).toFixed(1));
  assert.equal(airReading(H, { iasMs: 0 }).angle, DIAL.a0);
  assert.equal(airReading(H, { iasMs: 99 }).angle, DIAL.a0 + DIAL.sweep, 'pinned at the stop past the scale');
  const k = airReading(H, { iasMs: 10 }, 'kmh');
  assert.equal(k.speed, 36); assert.equal(k.unit, 'KM/H'); assert.equal(k.angle, +(DIAL.a0 + DIAL.sweep * 36 / H.scale.kmh.max).toFixed(1));
});

test('the band the needle is in: slow just above the stall, normal, caution past the smooth-air top, over past Vne', () => {
  assert.equal(airReading(H, { iasMs: H.stallMs * 1.02 }).band, 'slow');
  assert.equal(airReading(H, { iasMs: H.stallMs * 1.2 }).band, 'normal');
  assert.equal(airReading(H, { iasMs: (H.smoothMs + H.vneMs) / 2 }).band, 'caution');
  assert.equal(airReading(H, { iasMs: H.vneMs + 1 }).band, 'over');
  assert.equal(airReading(H, { iasMs: 0 }).band, 'normal', 'standing on the ground is not the stall');
});

test('climb: the variometer\'s angle (±5 m/s at its ends), signed figures, lift (amber) from +0.2 m/s', () => {
  const up = airReading(H, { climbMs: 1.26 }), down = airReading(H, { climbMs: -2.5 }), calm = airReading(H, { climbMs: 0.04 });
  assert.equal(up.climbText, '+1.3'); assert.equal(up.lift, true); assert.equal(up.varioAngle, +(DIAL.vario.half * 1.26 / 5).toFixed(1));
  assert.equal(down.climbText, '−2.5'); assert.equal(down.lift, false); assert.equal(down.varioAngle, -DIAL.vario.half / 2);
  assert.equal(calm.climbText, '0.0'); assert.equal(calm.lift, false);
  assert.equal(airReading(H, { climbMs: 9 }).varioAngle, DIAL.vario.half, 'pinned at the top of the arc');
});

test('height: above the lake, and over the ground under the craft (none given: no ground row)', () => {
  const r = airReading(H, { heightM: 592.4, groundM: 76.2 });
  assert.equal(r.height, 592); assert.equal(r.agl, 516);
  assert.equal(airReading(H, { heightM: 300, groundM: 0 }).agl, 300, 'over the water: the same height');
  assert.equal(airReading(H, { heightM: 300 }).agl, null);
  assert.equal(airReading(H, { heightM: -2 }).height, 0);
});

test('the face: the arcs from the row (normal solid, caution dashed, the Vne line), a number each major tick, the unit\'s word', () => {
  const svg = aircraftSvg(H, 'kn');
  for (const c of ['ab ok', 'ab cau', 'ab slow', 'vne', 'vk', 'vb', 'nd', 'win']) assert.ok(svg.includes(`class="${c}"`), c);
  const nums = [...svg.matchAll(/class="sl"[^>]*>(\d+)</g)].map((m) => +m[1]);
  assert.deepEqual(nums, [0, 10, 20, 30, 40, 50, 60]);
  assert.ok(svg.includes('KNOTS'));
  assert.deepEqual([...aircraftSvg(H, 'kmh').matchAll(/class="sl"[^>]*>(\d+)</g)].map((m) => +m[1]), [0, 20, 40, 60, 80, 100]);
});

test('the climb figures sit where the speed needle never passes in the air: from half the stall to past Vne, tip and tail clear of them', () => {
  const svg = aircraftSvg(H, 'kn'), y = +svg.match(/class="vr" x="66" y="([\d.]+)"/)[1], tail = +svg.match(/class="nt" d="M64\.6 66L65\.3 ([\d.]+)H/)[1] - 66;
  const box = { x0: 66 - 21.2, x1: 66 + 21.2, y0: y - 9.2, y1: y };   // "+3.6 m/s" at 12.5 px: 42.3 wide in Chrome, its figures 9 tall
  const hits = (a, r0, r1) => { for (let r = r0; r <= r1; r += 0.25) { const x = 66 + Math.sin(a) * r, yy = 66 - Math.cos(a) * r; if (x > box.x0 && x < box.x1 && yy > box.y0 && yy < box.y1) return true; } return false; };
  for (let v = H.stallMs / 2; v <= H.vneMs * 1.15; v += 0.25) {
    const a = airReading(H, { iasMs: v }, 'kn').angle * Math.PI / 180;
    assert.ok(!hits(a, 4.4, DIAL.needleR) && !hits(a + Math.PI, 4.4, tail), `the needle at ${(v / KN).toFixed(1)} kn crosses the climb figures`);
  }
});

test('the paraglider\'s row: 0–50 kn (0–100 km/h, its spiral on the face), its canopy mark, normal to trim, caution on the bar, Vne at the bar\'s end, a 2 km map', () => {
  const P = craftRow('para', speedsOf(POLARS.para)), trim = steadyGlide(POLARS.para, POLARS.para.clTrim, RHO0).speedMs;
  assert.equal(P.mark, 'paraglider'); assert.ok(MARKS.paraglider, 'its mark is drawn'); assert.equal(P.scale.kn.max, 50); assert.equal(P.scale.kmh.max, 100); assert.equal(P.mapM, 2000);
  assert.equal(airReading(P, { iasMs: trim * 0.97 }).band, 'normal', 'hands up: normal');
  assert.equal(airReading(P, { iasMs: (trim + P.vneMs) / 2 }).band, 'caution', 'on the bar: caution');
  assert.equal(airReading(P, { iasMs: P.vneMs + 0.5 }).band, 'over');
  assert.ok(airReading(P, { iasMs: P.vneMs }).angle < DIAL.a0 + DIAL.sweep, 'the bar\'s end on the face');
});
