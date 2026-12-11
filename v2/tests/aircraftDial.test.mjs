// The flight dial's readings (v2/ui/aircraftDial.js): airspeed on the scale in the unit, the arcs from the craft's row, the climb on the
// variometer (amber in lift), the height above the lake and over the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT, DIAL, SPEED_UNITS, airReading, aircraftSvg } from '../ui/aircraftDial.js';
import { POLARS, steadyGlide, RHO0 } from '../sim/glider/polars.js';

const H = AIRCRAFT.hang, KN = SPEED_UNITS.kn.ms;

test('the hang glider\'s row: the stall at CL max, the normal range up to the polar\'s fast glide, Vne the wing\'s; in that order', () => {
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
