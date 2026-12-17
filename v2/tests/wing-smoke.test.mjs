// The wingtip smoke (render/wingSmoke.js): the tips of each craft where its drawn wing has them, a point laid each SMOKE.spacingM flown
// through the air (placed and timed between frames, a frame at speed laying several, all in one write), a jump starting a new trail, the
// ring wrapping in two writes, nothing drawn once the last trail has faded; the trail a thin soft line at birth, thickening with age,
// straight from the tip and curling as it ages into fine, dense, jagged crinkles of mixed small sizes (no large meander), a fuzzy edge and a density that breaks up,
// never a band by a chase camera yet faint and visible near the eye, its two threads a span apart, puffing and thinning, and dark grey
// whatever the sun and the haze, a backlit trail at golden hour never orange or bright, the sun's rays never lit over it (the shader's twins); and the glider laying it
// (living/gliderPlayer.js): only when G's choice has it on (off by default, in a course too), from the tips of the drawn pose, drifting with the wind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wingTips, createWingSmoke, SMOKE, smokeWidth, smokePuff, smokeLit, smokeKink, smokeScreen, smokeRag, smokeInk, smokePx, smokeNear, smokeSeen, smokeGrain, smokeFine } from '../render/wingSmoke.js';
import { ATMO, SUN, LAND_LOOK } from '../render/sky.js';
import { SMOKE_WGSL } from '../render/wingSmoke.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { createSunRays } from '../render/sunRays.js';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';
import { HANG } from '../render/gliderMesh.js';
import { WING as SAIL_WING } from '../render/sailplaneMesh.js';

const level = (craft, extra = {}) => ({ craft, x: 100, y: 500, z: -40, heading: 0, pitch: 0, bank: 0, n: 1, swing: { roll: 0, pitch: 0 }, ...extra });
const dist = (t) => Math.hypot(t[0] - t[3], t[1] - t[4], t[2] - t[5]);

test('the tips: each craft\'s two wingtips, mirrored across its keel, turned with its heading and raised and lowered by its bank', () => {
  for (const [craft, span] of [['hang', HANG.spanM], ['sailplane', SAIL_WING.spanM], ['para', null]]) {
    const t = wingTips(level(craft));
    assert.ok(Math.abs((t[0] + t[3]) / 2 - 100) < 1e-6 && Math.abs(t[1] - t[4]) < 1e-6 && Math.abs(t[2] - t[5]) < 1e-6, `${craft}: mirrored (${[...t].map((v) => v.toFixed(2))})`);
    if (span) assert.ok(Math.abs(dist(t) - span) < 0.03 * span, `${craft}: ${dist(t).toFixed(2)} m apart, the span ${span} m`);
    else assert.ok(dist(t) > 6 && dist(t) < 11 && t[1] > 505, `the paraglider's canopy tips: ${dist(t).toFixed(2)} m apart, ${(t[1] - 500).toFixed(1)} m over the pilot`);
    const turned = wingTips(level(craft, { heading: Math.PI / 2 }));
    assert.ok(Math.abs(dist(turned) - dist(t)) < 1e-6 && Math.abs(turned[0] - turned[3]) < 0.1 * dist(t), `${craft}: turned 90°, the span lies along z`);
    const banked = wingTips(level(craft, { bank: 0.4 }));
    assert.ok(Math.abs(banked[1] - banked[4]) > 0.3 * dist(t), `${craft}: banked, one tip well under the other`);
  }
  const swung = wingTips(level('para', { swing: { roll: 0.2, pitch: 0 } })), still = wingTips(level('para'));
  assert.ok(Math.abs(swung[0] - still[0]) > 0.5, 'the paraglider\'s canopy tips swing with it');
});

// the puffs' widest and thinnest along a long trail
function puffRange(k) {
  const r = { w: [Infinity, 0], a: [Infinity, 0] };
  for (let s = 0; s < 3000; s += 0.05) { const p = smokePuff(s, k); r.w = [Math.min(r.w[0], p.w), Math.max(r.w[1], p.w)]; r.a = [Math.min(r.a[0], p.a), Math.max(r.a[1], p.a)]; }
  return r;
}
test('thin at birth (under 0.15 m at its widest puff, as an air show\'s trail at the same distance), thickening as it ages to 3 to 5 times that', () => {
  const widest = Math.max(puffRange(0).w[1], puffRange(1).w[1]);
  assert.ok(smokeWidth(0) * widest <= 0.15, `${(smokeWidth(0) * widest).toFixed(3)} m wide at birth, its widest puff`);
  let last = smokeWidth(0);
  for (const age of [5, 20, SMOKE.lifeS[1]]) { assert.ok(smokeWidth(age) > last && smokeWidth(age) <= 5 * smokeWidth(0), `${smokeWidth(age).toFixed(3)} m at ${age} s`); last = smokeWidth(age); }
  assert.ok(smokeWidth(SMOKE.lifeS[1]) >= 3 * smokeWidth(0), `${(smokeWidth(SMOKE.lifeS[1]) / smokeWidth(0)).toFixed(1)} × its birth width at its end`);
});

test('a soft line at any depth: its core at most 2.5 px a side at 1x and 5 px at 2x and the feather beyond it a px or so, down to a metre from the eye; far off a faint line, not gone', () => {
  const fy = 1 / Math.tan((55 * Math.PI) / 360);   // a 55° view
  for (const resY of [720, 1440]) {
    const k = resY / 720;
    for (const depth of [1, 3, 5, 10]) {
      const d = smokePx(smokeWidth(0), depth, fy, resY);
      assert.ok(d.half <= 2.5 * k && d.wide <= d.half + 1.7 * k && d.wide >= d.half + 1.2 * k && d.alpha === 1,
        `${resY} lines, ${depth} m off: ${d.half.toFixed(2)} px a side, ${d.wide.toFixed(2)} with the feather`);
    }
    // 300 m off, 15 s old: thinner than its floor, it keeps at least a third of its alpha; 800 m off, fresh, under a half
    const mid = smokePx(smokeWidth(15), 300, fy, resY), far = smokePx(smokeWidth(0), 800, fy, resY);
    assert.ok(mid.half === SMOKE.minPx * k && mid.alpha >= 0.7, `300 m off: alpha ${mid.alpha.toFixed(2)}`);
    // visible over a busy background: a core at least 1.6 px a side and, even at 800 m, over half of its alpha
    assert.ok(far.half >= 1.6 * k && far.alpha >= 0.55 && far.alpha < 0.8, `800 m off: ${far.half} px a side at alpha ${far.alpha.toFixed(2)}`);
  }
});

test('the stretch nearest the eye stays dark: most of its alpha at the eye, rising evenly to all of it from 10 m; its width never grows there', () => {
  assert.ok(smokeNear(0) === SMOKE.nearMin && smokeNear(2) === SMOKE.nearMin && SMOKE.nearMin >= 0.8 && SMOKE.nearMin < 1, `at the eye ${smokeNear(0)}: dark, a touch softer`);
  assert.ok(smokeNear(10) === 1 && smokeNear(400) === 1, 'from 10 m all of it');
  let last = 0;
  for (let d = 0; d <= 40; d += 0.5) { const v = smokeNear(d); assert.ok(v >= last, `rising at ${d} m`); last = v; }
  // no band by a chase camera: however close, the core stays the cap and the whole width stays a few pixels (at most 4 a side)
  const fy = 1 / Math.tan((55 * Math.PI) / 360);
  for (const d of [0.5, 2, 4, 8]) { const p = smokePx(smokeWidth(0) * 1.3, d, fy, 720); assert.ok(p.wide <= 4, `${d} m: ${p.wide.toFixed(2)} px a side`); }
});

test('it puffs and thins along the trail: wider where denser, its core a touch lighter at the thin stretches, never translucent, each tip its own', () => {
  for (const k of [0, 1]) {
    const r = puffRange(k);
    assert.ok(r.w[0] <= 0.85 && r.w[1] >= 1.2 && r.a[0] <= 0.95 && r.a[0] >= 0.9 && r.a[1] >= 0.99, `tip ${k}: width × ${r.w.map((v) => v.toFixed(2))}, alpha × ${r.a.map((v) => v.toFixed(2))}`);
  }
  const p = smokePuff(50, 0), q = smokePuff(50, 1);
  assert.ok(p.w !== q.w);
  assert.ok(SMOKE.alpha === 1, `the core ${SMOKE.alpha}: opaque, so it reads dark over the forest (the puffs thin it, the grain and the rag its feather)`);
});

// the trail's line seen side on (along it, across it) every h m from fromM over lenM, at an age
const line = (k, age, fromM, lenM, axis, h) => Array.from({ length: Math.round(lenM / h) + 1 }, (_, i) => smokeKink(fromM + i * h, age, k)[axis]);
test('straight from the tip, then curling as it ages into fine, dense, uneven, jagged crinkles of mixed small sizes: no large meander, '
  + '450 or more bends per 400 m, the trail keeping its direction', () => {
  for (const k of [0, 1]) for (const axis of [0, 1]) {
    // the bends: where the line's direction changes by more than 0.25 rad between two points 0.1 m either side (a sharp turn, not a loop)
    const h = 0.05, Y = line(k, 15, 40, 400, axis, h), turns = [];
    for (let i = 2; i < Y.length - 2; i++) {
      const a = Math.atan((Y[i] - Y[i - 2]) / (2 * h)), b = Math.atan((Y[i + 2] - Y[i]) / (2 * h));
      turns.push(Math.abs(b - a));
    }
    const peaks = [];
    for (let i = 1; i < turns.length - 1; i++) if (turns[i] > 0.12 && turns[i] > turns[i - 1] && turns[i] >= turns[i + 1]) peaks.push(i * h);
    const gaps = peaks.slice(1).map((x, i) => x - peaks[i]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const cv = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / mean;
    assert.ok(peaks.length >= 450, `tip ${k}, axis ${axis}: ${peaks.length} bends in 400 m (dense: 450 or more; a garden-hose meander has under 100)`);
    assert.ok(cv >= 0.4, `irregular, not a sine: the gaps between bends vary by ${cv.toFixed(2)} of their mean`);
    // jagged: the finest wobble has corners, so a 4 mm step turns as sharply as a 2 cm one (a round curve's turn falls with the step)
    const turn = (g) => { const Z = line(k, 15, 40, 400, axis, g); let m = 0; for (let i = 2; i < Z.length; i++) m = Math.max(m, Math.abs(Math.atan((Z[i] - Z[i - 1]) / g) - Math.atan((Z[i - 1] - Z[i - 2]) / g))); return m; };
    assert.ok(turn(0.004) >= 0.5 * turn(0.02), `corners: ${((turn(0.004) * 180) / Math.PI).toFixed(1)}° at a 4 mm step, ${((turn(0.02) * 180) / Math.PI).toFixed(1)}° at 2 cm`);
    // crinkled, not a meander: an rms slope under a garden hose's (its 9 m and 27 m loops are 0.45 to 0.55), the line's range over 20 m
    // under 0.6 m, its reach off the axis at most 0.4 m
    const hh = 0.02, W = line(k, 15, 40, 400, axis, hh);
    const slope = Math.sqrt(W.slice(1).reduce((a, y, i) => a + ((y - W[i]) / hh) ** 2, 0) / (W.length - 1));
    assert.ok(slope >= 0.1 && slope <= 0.42, `rms slope ${slope.toFixed(2)}: dense crinkles, not a meander`);
    let range = 0;
    for (let i = 0; i + 1000 < W.length; i += 250) { const w = W.slice(i, i + 1000); range = Math.max(range, Math.max(...w) - Math.min(...w)); }
    assert.ok(range <= 0.6 && Math.max(...W.map(Math.abs)) <= 0.4, `no large meander: ${range.toFixed(2)} m over 20 m, at most ${Math.max(...W.map(Math.abs)).toFixed(2)} m off its axis`);
  }
  assert.ok(Math.max(...SMOKE.curl.m) <= 0.15, 'the reach of each layer at most 15 cm');
  // fresh from the nozzle the trail is still nearly straight
  assert.ok(Math.max(...line(0, 0.05, 40, 40, 0, 0.02).map(Math.abs)) < 0.05, 'fresh: straight');
  // it curls as it ages: the reach's rms at 2 s under half of it at 15 s, and still growing from 15 s to 30 s
  const rms = (age) => { const Y = line(0, age, 40, 400, 0, 0.05); return Math.sqrt(Y.reduce((a, y) => a + y * y, 0) / Y.length); };
  assert.ok(rms(2) < 0.5 * rms(15) && rms(30) > rms(15), `rms reach ${[2, 15, 30].map((a) => rms(a).toFixed(3)).join(', ')} m at 2, 15, 30 s`);
});

// a trail seen d m off by a 55° lens at `lines` lines: a pixel is mpp m across, k720 the lines over 720
const seenAt = (d, lines = 720) => ({ mpp: d / (0.5 * lines * (1 / Math.tan((55 * Math.PI) / 360))), k720: Math.max(1, lines / 720) });
// the screen-sized wobble in 720-line pixels along 400 m of tip k's trail, sampled each 0.01 m
const screenLine = (d, k, axis, lines = 720) => {
  const v = seenAt(d, lines);
  return Array.from({ length: 40001 }, (_, i) => smokeScreen(40 + i * 0.01, 15, k, v.mpp, v.k720)[axis] / (v.mpp * v.k720));
};

test('a wobble sized on the screen, so the thread reads jagged at chase and far range: a few pixels of lateral jitter in dense small cells at 40 to 900 m, no big meander, each tip its own', () => {
  for (const d of [40, 150, 400, 900]) for (const k of [0, 1]) for (const axis of [0, 1]) {
    const Y = screenLine(d, k, axis), rms = Math.sqrt(Y.reduce((a, y) => a + y * y, 0) / Y.length), peak = Math.max(...Y.map(Math.abs));
    assert.ok(rms >= 0.8 && rms <= 4.5 && peak <= 14, `${d} m, tip ${k}, axis ${axis}: ${rms.toFixed(2)} px rms, ${peak.toFixed(1)} px at most`);
    // dense: the line along the trail turns (a local extreme) at least every 14 px of its run
    const pxPerM = 1 / seenAt(d).mpp, step = 0.01;
    let turns = 0;
    for (let i = 1; i < Y.length - 1; i++) if ((Y[i] - Y[i - 1]) * (Y[i + 1] - Y[i]) < 0) turns++;
    const run = 400 * pxPerM;
    assert.ok(turns >= run / 14 || d >= 900, `${d} m: ${turns} turns over ${run.toFixed(0)} px of the line`);
  }
  assert.notEqual(smokeScreen(100, 15, 0, 0.2)[0], smokeScreen(100, 15, 1, 0.2)[0], 'each tip its own');
});

test('the screen-sized wobble reads the same at 1x and 2x (the same metres), is gone at birth, and drops its cells that fall under a pixel or grow past a meander', () => {
  for (const d of [60, 300]) {
    const a = seenAt(d, 720), b = seenAt(d, 1440);
    for (const s of [41.3, 210.7, 377.2]) {
      const p = smokeScreen(s, 15, 0, a.mpp, a.k720), q = smokeScreen(s, 15, 0, b.mpp, b.k720);
      assert.ok(Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9, `${d} m, s ${s}: the same offset at 1x and 2x`);
    }
  }
  assert.deepEqual(smokeScreen(100, 0, 0, 0.3), [0, 0], 'fresh: straight');
  // the finest cells alone (0.3 m) are sub-pixel at 1 m a pixel and so dropped; the coarsest (9.6 m) is a meander at 0.05 m a pixel and so dropped
  const only = (i) => ({ ...SMOKE, screen: { ...SMOKE.screen, lambda: [SMOKE.screen.lambda[i]] } });
  assert.deepEqual(smokeScreen(100, 15, 0, 1, 1, only(0)), [0, 0], 'a 0.3 m cell under a pixel');
  assert.deepEqual(smokeScreen(100, 15, 0, 0.05, 1, only(5)), [0, 0], 'a 9.6 m cell of 190 px');
  assert.notDeepEqual(smokeScreen(100, 15, 0, 0.1, 1, only(0)), [0, 0], 'a 0.3 m cell of 3 px is kept');
});

test('a ragged edge in cells of about 3 pixels at any range, 1x or 2x: the core\'s width and the density break up between 1 less their share and 1, never wider than the quad', () => {
  for (const d of [30, 200, 800]) for (const lines of [720, 1440]) {
    const v = seenAt(d, lines), r = [];
    for (let i = 0; i < 6000; i++) r.push(smokeRag(40 + (i * v.mpp * v.k720) / 10, 0, v.mpp, v.k720));   // a tenth of a 720-line pixel a step
    const e = r.map((x) => x.edge), al = r.map((x) => x.a);
    assert.ok(Math.max(...e) <= 1 && Math.min(...e) <= 0.75 && Math.min(...al) >= 1 - SMOKE.rag.a - 1e-9,
      `${d} m, ${lines} lines: core × ${Math.min(...e).toFixed(2)} to ${Math.max(...e).toFixed(2)}`);
    // cells about 3 px: along 600 px of the line the edge turns (a local extreme) between 36 and 240 times
    let turns = 0;
    for (let i = 1; i < e.length - 1; i++) if ((e[i] - e[i - 1]) * (e[i + 1] - e[i]) < 0) turns++;
    assert.ok(turns >= 36 && turns <= 240, `${d} m, ${lines} lines: ${turns} turns over 600 px`);
  }
  // the same metres at 1x and 2x; each tip its own
  const a = seenAt(100, 720), b = seenAt(100, 1440);
  assert.deepEqual(smokeRag(77.7, 0, a.mpp, a.k720), smokeRag(77.7, 0, b.mpp, b.k720));
  assert.notEqual(smokeRag(77.7, 0, a.mpp).edge, smokeRag(77.7, 1, a.mpp).edge);
});

test('the shader holds the screen-sized wobble: every octave in it, added after the ink (a few pixels never stretch a piece), the pixel taken at the point\'s depth', () => {
  const w = SMOKE_WGSL('');
  assert.equal((w.match(/lin1\(q\)/g) ?? []).length, SMOKE.screen.lambda.length, 'an octave each');
  assert.ok(/let p0 = lensed\(w0, a, b, f0, k\); let p1 = lensed\(w1, a, b, f1, k\);/.test(w), 'the pieces are the wobbled points');
  assert.ok(/distance\(w0, w1\)/.test(w) && !/distance\(p0, p1\)/.test(w), 'the ink from the metres\' wobble alone');
  assert.ok(/distance\(p, F\.cam\.xyz\) \/ \(0\.5 \* F\.res\.y \* lensY\(\)\)/.test(w), 'a pixel\'s size at the point');
});

test('a fuzzy, broken-up thread: its density and its edge vary along it in fine and coarse cells, each tip its own; the finest cells fade out where they fall under a pixel', () => {
  for (const k of [0, 1]) {
    const a = [], e = [];
    for (let s = 0; s < 800; s += 0.02) { const g = smokeGrain(s, k); a.push(g.a); e.push(g.edge); }
    assert.ok(Math.min(...a) <= 0.85 && Math.min(...a) >= 0.75 && Math.max(...a) >= 0.95 && Math.min(...e) <= 0.8 && Math.max(...e) >= 0.95,
      `tip ${k}: alpha × ${Math.min(...a).toFixed(2)} to ${Math.max(...a).toFixed(2)}, core × ${Math.min(...e).toFixed(2)} to ${Math.max(...e).toFixed(2)}`);
    // fine: neighbouring 2 cm steps differ (cells 0.13 m), so it is not just a slow swell
    let moves = 0; for (let i = 1; i < a.length; i++) if (Math.abs(a[i] - a[i - 1]) > 0.0008) moves++;
    assert.ok(moves > 0.9 * a.length, 'fine-grained');
  }
  assert.notEqual(smokeGrain(100, 0).a, smokeGrain(100, 1).a);
  // sub-pixel cells are dropped: with no fine share the alpha moves only with the coarse cells (1.1 m), not the 0.13 m ones
  let swing = 0; for (let s = 0; s < 0.5; s += 0.02) swing = Math.max(swing, Math.abs(smokeGrain(300 + s, 0, 0).a - smokeGrain(300, 0, 0).a));
  let swingFine = 0; for (let s = 0; s < 0.5; s += 0.02) swingFine = Math.max(swingFine, Math.abs(smokeGrain(300 + s, 0, 1).a - smokeGrain(300, 0, 1).a));
  assert.ok(swing < 0.6 * swingFine, `over 0.5 m: ${swing.toFixed(2)} without the fine grain, ${swingFine.toFixed(2)} with it`);
  assert.ok(smokeFine(0.3) === 0 && smokeFine(3) === 1 && smokeFine(1.5) > 0 && smokeFine(1.5) < 1, 'under a pixel gone, over 2.5 px all');
});

test('the ink kept: a piece\'s alpha falls as its wobbles stretch it, so a tight wobble seen from afar never stacks into a dark bead', () => {
  const ds = SMOKE.spacingM / SMOKE.sub;
  for (const k of [0, 1]) {
    let worst = 0, least = 1;
    for (let s = 40; s < 440; s += ds) {
      const a = smokeKink(s, 15, k), b = smokeKink(s + ds, 15, k), len = Math.hypot(ds, b[0] - a[0], b[1] - a[1]), ink = smokeInk(s, s + ds, 15, k);
      // the ink a piece lays (its alpha × its curled length) never more than its share of the trail's run, but at the floor inkMin
      if (ink > SMOKE.inkMin) worst = Math.max(worst, (ink * len) / ds);
      least = Math.min(least, ink);
    }
    assert.ok(worst <= 1 + 1e-9 && least < 0.97 && least >= SMOKE.inkMin, `tip ${k}: at most ${worst.toFixed(3)} of the run's ink; the least kept ${least.toFixed(2)}`);
  }
  assert.equal(smokeInk(50, 50 + ds, 0, 0), 1, 'fresh and straight: all of it');
});

test('two threads a span apart: the longest cells shared, the tips\' own wobbles never closing the gap by more than a fifth of the smallest span', () => {
  const span = Math.min(dist(wingTips(level('para'))), HANG.spanM, SAIL_WING.spanM);
  let worst = 0;
  for (const age of [5, 15, 30]) for (let s = 0; s < 2000; s += 0.25) {
    const a = smokeKink(s, age, 0), b = smokeKink(s, age, 1);
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  assert.ok(worst <= 0.2 * span, `the threads' offsets differ by at most ${worst.toFixed(2)} m (the span ${span.toFixed(1)} m)`);
  assert.notDeepEqual(smokeKink(100, 15, 0), smokeKink(100, 15, 1), 'each its own wobbles');
});

// the sun's light at the lake (render/sky.js's atmosphere: Rayleigh, Mie and ozone along the ray to the top) at an elevation (deg)
function sunAt(elevDeg) {
  const r0 = ATMO.Rg + SUN.lakeAltKm, mu = Math.sin((elevDeg * Math.PI) / 180), b = r0 * mu, d = -b + Math.sqrt(b * b - r0 * r0 + ATMO.Rt ** 2), n = 400, od = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * d, h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu) - ATMO.Rg;
    const ray = Math.exp(-h / ATMO.rayleighH), mie = Math.exp(-h / ATMO.mieH), oz = Math.max(0, 1 - Math.abs(h - ATMO.ozoneCentre) / ATMO.ozoneWidth);
    for (let c = 0; c < 3; c++) od[c] += (ATMO.rayleigh[c] * ray + (ATMO.mie + ATMO.mieAbs) * mie + ATMO.ozone[c] * oz) * (d / n);
  }
  return od.map((o) => SUN.illuminance * Math.exp(-o));
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);

test('dark neutral grey in any sun: backlit or at golden hour, never warm, never orange, never bright', () => {
  for (const elev of [2, 4, 8, 15, 30, 60]) {
    const sun = sunAt(elev);
    // the sun alone (no sky light to grey it): the colour's saturation and its share of the sun's light
    const back = smokeLit([0, 0, 0], sun, 1), side = smokeLit([0, 0, 0], sun, 0);
    assert.ok(sat(back) <= 0.02 && sat(side) <= 0.02, `sun ${elev}°: backlit saturation ${sat(back).toFixed(3)} (the sun's own ${sat(sun).toFixed(2)}; ${back.map((v) => v.toFixed(4))})`);
    assert.ok(lum(back) <= 1.5 * lum(side), `sun ${elev}°: backlit ${(lum(back) / lum(side)).toFixed(2)} × the side-lit trail`);
    assert.ok(lum(back) <= 0.012 * lum(sun), `sun ${elev}°: backlit, ${((100 * lum(back)) / lum(sun)).toFixed(2)} % of the sun's light: dark`);
  }
});

test('the air: the trail takes the land\'s share of the aerial perspective, greyed, so the haze never paints it paler or tan', () => {
  const lit = [0.002, 0.002, 0.002], T = [0.7, 0.75, 0.8];
  for (const inS of [[0.5, 0.45, 0.4], [0.6, 0.38, 0.18]]) {   // a warm haze, a golden one
    const seen = smokeSeen(lit, T, inS);
    // the ground's air (sky.js aerialLand: mix(col, col × T + inS, hazeK)) for a shadowed forest as dark as the trail
    const land = lit.map((c, i) => c + (c * T[i] + inS[i] - c) * LAND_LOOK.hazeK);
    assert.ok(lum(seen) <= lum(land) + 1e-9, `the trail ${lum(seen).toFixed(4)}, the land ${lum(land).toFixed(4)}`);
    assert.ok(lum(seen) < 0.2 * lum(inS), `the air on it ${(lum(seen) / lum(inS)).toFixed(2)} of the full in-scatter`);
    assert.ok(sat(seen) <= 0.02, `through the haze (its own saturation ${sat(inS).toFixed(2)}): ${sat(seen).toFixed(2)}, grey`);
  }
  // lit by a golden sky and a low sun, backlit: the light greyed too
  const gold = smokeLit([0.9, 0.55, 0.3], sunAt(3), 1);
  assert.ok(sat(gold) <= 0.02, `a golden sky's light on it: saturation ${sat(gold).toFixed(2)}`);
});

// a blend state's result for a source and a destination (rgba), the factors the pipelines name
function blended(b, src, dst) {
  const k = { zero: () => 0, one: () => 1, 'src-alpha': () => src[3], 'one-minus-src-alpha': () => 1 - src[3], 'dst-alpha': () => dst[3] }, ch = (op, i) => src[i] * k[op.srcFactor]() + dst[i] * k[op.dstFactor]();
  return [0, 1, 2].map((i) => ch(b.color, i)).concat(ch(b.alpha, 3));
}
test('the sun\'s rays are never lit over the smoke: the smoke leaves the share of the frame it does not cover in the frame\'s alpha, and the rays add their light scaled by it', () => {
  const smokeReg = {}, raysReg = {}, noop = () => ({});
  const g = fakeGpu();
  createWingSmoke({ device: g.device, reg: { shader: noop, add: (n, d) => { smokeReg[n] = d; }, get: noop }, frameBGL: {}, frameStruct: '', sky: { skyBGL: {}, skyBG: 0 }, hdrTarget: { format: 'rgba16float' } });
  const had = { u: globalThis.GPUBufferUsage, s: globalThis.GPUShaderStage };
  globalThis.GPUBufferUsage ??= { UNIFORM: 64, COPY_DST: 8 }; globalThis.GPUShaderStage ??= { FRAGMENT: 2, VERTEX: 1 };
  try {
    createSunRays({ device: { ...g.device, createBindGroupLayout: noop, createPipelineLayout: noop }, reg: { shader: noop, add: (n, d) => { raysReg[n] = d; }, has: () => true }, frameBGL: {}, sky: { skyBGL: {} }, frameStruct: '', hdrFormat: 'rgba16float' });
  } finally { globalThis.GPUBufferUsage = had.u; globalThis.GPUShaderStage = had.s; if (had.u === undefined) delete globalThis.GPUBufferUsage; if (had.s === undefined) delete globalThis.GPUShaderStage; }
  const smoke = smokeReg['glider-smoke'].fragment.targets[0].blend, rays = raysReg['sun-rays-up'](1).fragment.targets[0].blend;
  const scene = [0.5, 0.4, 0.3, 1], haze = [0.8, 0.7, 0.6, 0];
  for (const cover of [0, 0.5, 1]) {
    const black = blended(smoke, [0, 0, 0, cover], scene), end = blended(rays, haze, black);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(end[c] - (scene[c] * (1 - cover) + haze[c] * (1 - cover))) < 1e-9, `cover ${cover}: the rays on a black thread ${end[c].toFixed(3)}`);
    assert.ok(Math.abs(end[3] - (1 - cover)) < 1e-9, 'the rays leave the frame\'s alpha');
  }
  assert.deepEqual(blended(rays, haze, scene).slice(0, 3), [1.3, 1.1, 0.9].map((v, i) => scene[i] + haze[i]), 'off the smoke the rays add all their light');
});

// a device that keeps every write: [buffer label, byte offset, the floats written]
function fakeGpu() {
  const writes = [], destroyed = [];
  const device = { createBuffer: (d) => ({ ...d, destroy() { destroyed.push(d.label); } }), createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    queue: { writeBuffer: (b, o, data, off = 0, n) => writes.push([b.label, o, Float32Array.from(n == null ? data : data.subarray(off, off + n))]) } };
  const reg = { shader: (n, code) => ({ n, code }), add() {}, get: () => 'smoke-pipe' };
  return { device, reg, writes, destroyed };
}
const make = (g, slots) => createWingSmoke({ device: g.device, reg: g.reg, frameBGL: {}, frameStruct: 'struct Frame { cam: vec4f }',
  sky: { skyBGL: {}, skyBG: 'sky' }, hdrTarget: { format: 'rgba16float' }, slots });
const lay = (x, s) => ({ tips: [x - 5, 100, 0, x + 5, 100, 0], s, dir: [1, 0], drift: [2, -1] });
// the points the ring holds, in the order written: for the left tip { x, t0, s, cut }
const points = (writes) => writes.filter(([l]) => l === 'glider-smoke').flatMap(([, , f]) => Array.from({ length: f.length / 16 }, (_, i) => {
  const o = i * 16;
  return { x: f[o], t0: f[o + 3], drift: [f[o + 4], f[o + 5]], s: f[o + 6], cut: f[o + 7] > 5 };
}));

test('a point each spacingM flown through the air, placed and timed between the frames, in one write a frame; nothing laid while off', () => {
  const g = fakeGpu(), S = make(g);
  S.update(0, null);
  assert.equal(g.writes.length, 0, 'never smoked: nothing written'); assert.equal(S.stats.alive, false);
  const c = { calls: 0, triangles: 0 }; S.draw({ setPipeline() { throw new Error('recorded'); } }, c);
  // 20 m/s through the air (2 m of ground a frame at 10 fps): the first point at the tips, then one each 0.5 m
  for (let i = 0; i <= 10; i++) S.update(i * 0.1, lay(i * 2, i * 2));
  const P = points(g.writes);
  assert.equal(P.length, 1 + 20 / SMOKE.spacingM, `${P.length} points over 20 m`);
  assert.ok(P[0].cut && P.slice(1).every((p) => !p.cut), 'the first starts the trail');
  assert.ok(P.every((p, i) => Math.abs(p.s - i * SMOKE.spacingM) < 1e-4 && Math.abs(p.x - (i * SMOKE.spacingM - 5)) < 1e-4), 'evenly along the air, each between its frames');
  assert.ok(P.every((p, i) => i === 0 || p.t0 > P[i - 1].t0), 'each later than the one before');
  assert.deepEqual(P[3].drift, [2, -1], 'drifting with the wind it was laid in');
  assert.equal(g.writes.filter(([l]) => l === 'glider-smoke').length, 11, 'one write a frame');
  const n = P.length;
  S.update(1.1, null); S.update(1.2, null);
  assert.equal(points(g.writes).length, n, 'off: nothing more laid'); assert.equal(S.stats.alive, true, 'the trail still hangs');
  S.draw({ setPipeline() {}, setBindGroup() {}, draw: (v, k) => { c.v = v; c.k = k; } }, c);
  assert.deepEqual([c.v, c.k, c.calls], [6 * SMOKE.sub, 2 * SMOKE.slots, 1], 'both tips\' ribbons in one instanced draw, each segment in SMOKE.sub pieces');
  S.update(1 + SMOKE.lifeS[1], null);
  assert.equal(S.stats.alive, false, 'gone once the last point has lived its longest');
  S.draw({ setPipeline() { throw new Error('recorded'); } }, c);
});

test('a jump starts a new trail; a fast frame lays its points in one write, two where the ring wraps; free gives the buffers back', () => {
  const g = fakeGpu(), S = make(g, 8);
  S.update(0, lay(0, 0)); S.update(0.1, lay(1, 1));
  S.update(0.2, lay(500, 1.5));   // a retry: far from the last tips
  let P = points(g.writes);
  assert.ok(P.at(-1).cut && Math.abs(P.at(-1).x - 495) < 1e-4, 'the jump: a new trail at the tips');
  const before = g.writes.length;
  S.update(0.3, lay(503, 4.5));   // 3 m in a frame: 6 points, over the ring's end
  const ring = g.writes.slice(before).filter(([l]) => l === 'glider-smoke');
  assert.equal(ring.length, 2, 'wrapped: two writes');
  assert.ok(ring[0][1] > 0 && ring[1][1] === 0, `the second at the ring's start (${ring.map((w) => w[1])})`);
  P = points(g.writes);
  assert.equal(P.slice(-6).length, 6); assert.ok(P.slice(-6).every((p) => !p.cut));
  assert.equal(S.stats.points, 8, 'the ring full');
  S.free();
  assert.deepEqual(g.destroyed.sort(), ['glider-smoke', 'glider-smoke-u']); assert.equal(S.stats.alive, false);
});

// the glider headless on flat ground, its smoke a spy; pick: G's kept choice (null: none made, off), set again by G (setSmoke);
// course: a course's id to fly from its start, else a free flight
function flyer(pick, course = '') {
  const sun = createSun(), fed = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, pro: () => false, height: () => 50, windField: { sample: () => ({ vx: 3, vz: 0, speed: 3 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update() {} }), services: () => null, reduced: () => false, veil: null, headless: true,
    aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => 'hang',
    birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass: () => null, glider() {} }),
    smoke: () => ({ update: (t, L) => fed.push(L && { ...L, tips: [...L.tips] }), stats: { points: fed.length } }), smokePick: () => pick, setSmoke: (v) => { pick = v; }, course: () => course });
  G.swap();
  for (let i = 0; i < 120; i++) { G.camera(1 / 60, {}, null); G.step(1 / 60); }
  return { G, fed };
}

test('the glider lays its smoke only when G\'s choice has it on (off by default, in a course too), from its drawn tips, drifting downwind', () => {
  const off = flyer(null), course = flyer(null, 'narrows'), offPick = flyer(false, 'narrows');
  assert.ok(off.fed.length > 0 && off.fed.every((L) => L === null), 'free flight, no choice made: no smoke');
  assert.equal(off.G.stats().smoke.on, false);
  assert.ok(course.G.stats().course && course.fed.length > 0 && course.fed.every((L) => L === null), 'a course, no choice made: no smoke');
  assert.equal(course.G.stats().smoke.on, false);
  course.G.toggleSmoke();   // G (and the craft menu's row): on, kept
  assert.equal(course.G.stats().smoke.on, true, 'a course, no choice made: G turns it on');
  assert.ok(offPick.fed.every((L) => L === null), 'G\'s choice off: no smoke');
  const coursePick = flyer(true, 'narrows');
  assert.equal(coursePick.G.stats().smoke.on, true, 'a course, G\'s choice on: smoke');
  const on = flyer(true), L = on.fed.at(-1), c = on.G.stats().craft;
  assert.equal(on.G.stats().smoke.on, true);
  assert.ok(L && L.s > 0 && on.fed.filter(Boolean).every((x, i, a) => i === 0 || x.s > a[i - 1].s), 'the air flown grows each frame');
  const mid = [(L.tips[0] + L.tips[3]) / 2, (L.tips[2] + L.tips[5]) / 2];
  assert.ok(Math.hypot(mid[0] - c.x, mid[1] - c.z) < 3 && Math.abs(dist(L.tips) - HANG.spanM) < 0.5, `the tips about the craft (${mid.map((v) => v.toFixed(1))} by ${c.x}, ${c.z})`);
  assert.ok(Math.abs(L.drift[0] - 3) < 0.5 && Math.abs(L.drift[1]) < 0.5, `drifting with the wind (${L.drift})`);
  assert.ok(Math.abs(Math.hypot(...L.dir) - 1) < 1e-9, 'the trail\'s axis a unit vector');
});

test('the shader is its twins: the width by age, the core and its feather in pixels, the floor\'s alpha and the near fade compute as the WGSL does', () => {
  const W = SMOKE_WGSL(''), close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: the shader's ${a} vs the twin's ${b}`);
  for (const age of [0, 0.5, 2, 8, 30]) close(wgslScope(W, 'o.w = ').expr('o.w = ', { o: { age } }), smokeWidth(age), `the width at ${age} s`);
  for (const [w, depth, fy, resY] of [[0.3, 20, 1.6, 720], [0.6, 400, 1.6, 1440], [2, 3000, 1.2, 2160], [0.4, 2, 1.6, 1080]]) {
    const env = { w, fy, half: { y: resY / 2 }, P0: { w: depth }, F: { res: { y: resY } } }, S = wgslScope(W, 'let px = 0.5 * w');
    const { core, wide } = S.lets(['px', 'k720', 'floorPx', 'core', 'wide'], env), want = smokePx(w, depth, fy, resY);
    close(core, want.half, `the core at ${depth} m`); close(wide, want.wide, `the feather at ${depth} m`);
    const alpha = S.expr('o.alpha = ', { ...env, a: { a: 1 }, b: { a: 1 }, fv: 0, pf: { y: 1 }, ink: 1, near: 1 });
    close(alpha, want.alpha, `the floor's alpha at ${depth} m`);
  }
  for (const dist of [0, 5, 20, 60, 500]) {
    const near = wgslScope(W, 'let wide = core').lets(['near'], { distance: () => dist, wp: 0, F: { cam: { xyz: 0 } } }).near;
    close(near, smokeNear(dist), `the near fade at ${dist} m`);
  }
});
