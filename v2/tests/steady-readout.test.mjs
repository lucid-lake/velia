// The Coach's SPEED and WIND read like a boat's display (src/ui/steadyReadout.js): the raw speed over the ground surges with each
// wave and each gust, and read raw each frame its tenths flipped several times a second. Damped (a critically damped low-pass),
// looked at twice a second and held against flicker, the digit moves rarely and still follows a real change within about 2 s.
// Behaviour only: the readout on synthetic inputs, then on v2's boat sim over a scripted 60 s sail, then in the Coach's DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadout, READOUT, splitTenths } from '../../src/ui/steadyReadout.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

const HZ = 60, DEG = Math.PI / 180, G = 9.81, KN = 1.943844;
const changes = (a) => { let n = 0; for (let i = 1; i < a.length; i++) if (a[i] !== a[i - 1]) n++; return n; };

test('the readout: a step shows half in under 2 s and nine tenths in under 3 s; at most 2 changes a second; no flicker on a boundary', () => {
  const R = createReadout(READOUT.speed);
  let t50 = null, t90 = null;
  const out = [];
  for (let i = 0; i < 12 * HZ; i++) {
    const t = i / HZ, y = R.step(t < 5 ? 4 : 5, 1 / HZ); out.push(y);
    if (t >= 5 && t50 == null && y >= 4.5 - 1e-9) t50 = t - 5;
    if (t >= 5 && t90 == null && y >= 4.9 - 1e-9) t90 = t - 5;
  }
  assert.ok(t50 != null && t50 <= 2, `half of a 1 kn step shows in ${t50} s`);
  assert.ok(t90 != null && t90 <= 3, `nine tenths in ${t90} s`);
  assert.equal(R.text, '5.0');
  for (let k = 0; k < 12; k++) assert.ok(changes(out.slice(k * HZ, (k + 1) * HZ + 1)) <= READOUT.speed.hz, `second ${k}: no more than ${READOUT.speed.hz} changes`);
  // a speed sitting on a boundary (4.95 ± 0.04 at 3 Hz): it settles on one tenth and stays
  const B = createReadout(READOUT.speed), seen = [];
  for (let i = 0; i < 20 * HZ; i++) seen.push(B.step(4.95 + 0.04 * Math.sin(2 * Math.PI * 3 * i / HZ), 1 / HZ));
  assert.ok(changes(seen) <= 1, `on a boundary: ${changes(seen)} changes in 20 s`);
});

test('the readout\'s text: tenths under 10 kn, whole knots from 10; the wind in whole knots; the tenths split for a smaller digit', () => {
  const R = createReadout(READOUT.speed); R.step(9.43, 0); assert.equal(R.text, '9.4');
  const F = createReadout(READOUT.speed); F.step(12.3, 0); assert.equal(F.text, '12');
  const W = createReadout(READOUT.wind); W.step(11.6, 0); assert.equal(W.text, '12');
  assert.deepEqual(splitTenths('5.3'), ['5', '.3']); assert.deepEqual(splitTenths('12'), ['12', '']);
  assert.equal(createReadout(READOUT.speed).step(NaN, 1 / 60), 0, 'no reading yet: 0, never NaN');
});

// a long-crested swell (amplitude A m, period T s, deep water) with its orbital current: the hull's speed over the ground surges
function swell(A, T, dirDeg, now) {
  const w = 2 * Math.PI / T, k = w * w / G, dx = Math.sin(dirDeg * DEG), dz = -Math.cos(dirDeg * DEG);
  const ph = (x, z) => k * (x * dx + z * dz) - w * now();
  return waterFor((x, z) => A * Math.cos(ph(x, z)), { now, velocityAt: (x, z, o, out) => { const u = A * w * Math.cos(ph(x, z)); out[0] = u * dx; out[1] = u * dz; return out; } });
}
// 60 s close-hauled on starboard in a southerly that breathes (±10 % over 9 s, ±5 % over 3.7 s) and steps from 4 to 7 m/s at 30 s
function sail() {
  let B = null, tt = 0;
  const water = swell(0.05, 2.2, 70, () => (B ? B.t : 0));
  const wind = { sample: () => { const sp = (tt < 30 ? 4 : 7) * (1 + 0.1 * Math.sin(2 * Math.PI * tt / 9) + 0.05 * Math.sin(2 * Math.PI * tt / 3.7 + 1)); return { vx: 0, vz: -sp }; } };
  B = createBoatSim({ water, heightAt: () => -40, wind, start: { x: 0, z: 0, headingDeg: 250, speed: 2 } });
  B.settle(20);
  const rows = [];
  for (let i = 0; i < 60 * HZ; i++) { tt = i / HZ; B.step(1 / HZ, { steer: 0, pull: 0 }); rows.push({ t: tt, kn: B.state.sog * KN, tws: B.state.trueWind.speed * KN }); }
  return rows;
}

test('a scripted 60 s sail: the shown speed changes at most 25 times (raw: hundreds) and follows the gust\'s real speed-up within 2 s; WIND at most 20', () => {
  const rows = sail(), kn = rows.map((r) => r.kn);
  const S = createReadout(READOUT.speed), W = createReadout(READOUT.wind);
  const shown = rows.map((r) => S.step(r.kn, 1 / HZ)), wind = rows.map((r) => W.step(r.tws, 1 / HZ));
  const raw = changes(kn.map((v) => v.toFixed(1)));
  assert.ok(raw > 300, `the sea surges the raw speed (${raw} tenth changes a minute at 60 Hz), or the test proves nothing`);
  // N = 25: the gusts move her real speed (its 3 s mean) up and down by about 0.3 kn every 9 s and step it 1.1 kn at 30 s; a display
  // at 0.1 kn that keeps up with that needs about 20 changes a minute. 25 is under one every 2.4 s; the 2 Hz cap alone allows 120.
  assert.ok(changes(shown) <= 25, `the shown speed changes ${changes(shown)} times in 60 s (raw ${raw})`);
  // the real speed-up: her speed's centred 3 s mean (the surge taken out) crosses half way from before the step to after; the
  // display must cross the same level within 2 s
  const mean = (a, b) => { const x = kn.slice(a * HZ, b * HZ); return x.reduce((p, q) => p + q) / x.length; };
  const lo = mean(20, 30), hi = mean(42, 58), mid = (lo + hi) / 2;
  assert.ok(hi - lo > 0.6, `the gust speeds her up (${lo.toFixed(2)} → ${hi.toFixed(2)} kn)`);
  const cm = kn.map((v, i) => { const a = kn.slice(Math.max(0, i - 90), i + 91); return a.reduce((p, q) => p + q) / a.length; });
  const tReal = rows.findIndex((r, i) => r.t >= 30 && cm[i] >= mid) / HZ, tShown = rows.findIndex((r, i) => r.t >= 30 && shown[i] >= mid) / HZ;
  assert.ok(tShown - tReal <= 2.05, `the display follows within ${(tShown - tReal).toFixed(2)} s (real ${tReal.toFixed(2)} s, shown ${tShown.toFixed(2)} s)`);
  const rawW = changes(rows.map((r) => Math.round(r.tws)));
  assert.ok(changes(wind) <= 20 && changes(wind) < rawW, `WIND changes ${changes(wind)} times (raw ${rawW})`);
  const tW = rows.findIndex((r, i) => r.t >= 30 && wind[i] >= 5.5 * KN) / HZ;
  assert.ok(tW - 30 <= 2.5, `WIND shows half the wind's step in ${(tW - 30).toFixed(2)} s`);
});

test('the Coach: SPEED reads the steady value with its tenths a size down, and holds still on a surging speed', async () => {
  const dom = installDom();
  try {
    const { createCaptainView } = await import('../../src/ui/captainView.js');
    const S = { x: 0, z: 0, heading: 0, sog: 3 / KN, trueWind: { speed: 6, angle: 1 }, apparentWind: { speed: 7, angle: 0.8 }, mainFill: 1, jibFill: 1, boomAngle: 0.4, jibAngle: 0.3 };
    const coach = { pro: () => false, race: () => false, cues: () => ({}) };
    const cv = createCaptainView({ storage: null, always: true, wedge: 'apparent', luffDeg: () => 25, coach, state: () => S });
    const row = () => cv.el.querySelector('.rw.c2');
    const seen = [];
    for (let i = 0; i < 10 * HZ; i++) { S.sog = (5 + 0.25 * Math.sin(2 * Math.PI * i / (2.4 * HZ))) / KN; cv.update(1 / HZ); seen.push(row().textContent); }
    assert.match(row().textContent, /^SPEED\d\.\dkn$/);
    assert.ok(row().querySelector('b .dp')?.textContent.startsWith('.'), 'the tenths in their own smaller span');
    assert.ok(changes(seen.slice(3 * HZ)) <= 4, `a ±0.25 kn surge every 2.4 s: ${changes(seen.slice(3 * HZ))} changes in the last 7 s`);
  } finally { dom.restore?.(); }
});
