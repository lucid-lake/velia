// The glider's thermals (v2/sim/thermals.js): Allen's check case as his Appendix B codes it, the launch pin's profile, the
// sink-only ring, the day curve, determinism, life on real seconds, never off in one tick, placement on sunlit faces, the
// cover rules, anchors first, the pin's floor, the ceiling, the wind break, storm shade and the work counts; a column's lean and
// wind break by its own source's wind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThermals, allenW, dayCurve, heat, zTopAt, THERMALS } from '../sim/thermals.js';
import { createSun } from '../sim/sun.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const col = (wStar, zi, o = {}) => ({ sy: 0, wStar, zi, zTop: zi, zRel: 0, cx: 0, cz: 0, leanX: 0, leanZ: 0, ...o });
const sunAt = (h) => { const s = createSun().sunAt(h); return { x: s.x, y: s.y, z: s.z, elevDeg: s.elevDeg }; };
const pool = (n = 16) => Array.from({ length: n }, () => ({}));
// a cone of granite in a lake: 15 m up at r 1,500 m, rising 1.2 a metre inward (50°: one cover, so the sun alone differs)
const cone = (x, z) => Math.max(-30, 15 + (1500 - Math.hypot(x - 250, z - 250)) * 1.2);
const flatLand = () => 200;

test('T1: Allen\'s check case (w* 2.56, zi 1,401, z 280) with and without the environment sink', () => {
  const t = col(2.56, 1401);
  [2.74, 2.59, 1.87, 0.82, 0.15].forEach((w, i) => near(allenW(t, i * 20, 280, 0, Infinity), w, 0.02, `w at ${i * 20} m`));
  const A = 1e6 / 5;   // five updrafts in a square kilometre
  [2.74, 2.58, 1.83, 0.73, 0.03].forEach((w, i) => near(allenW(t, i * 20, 280, 0, A), w, 0.02, `w with sink at ${i * 20} m`));
  near(allenW(t, 120, 280, 0, A), -0.128, 0.005, 'sink at 120 m');
});

test('T2 T3: the launch pin\'s profile; the ring only sinks, only between 0.5 and 0.9 of the top', () => {
  const at = (w, r) => allenW(col(w, 900), r, 300, 0, Infinity);
  near(at(3.05, 0), 3.23, 0.02, 'core'); near(at(3.05, 22), 2.74, 0.02, '22 m'); near(at(3.05, 29.7), 2.17, 0.02, '29.7 m'); near(at(3.05, 40), 1.28, 0.02, '40 m');
  near(at(2.4, 0), 2.54, 0.02, 'core at 2.4'); near(at(2.4, 29.7), 1.71, 0.02, '29.7 m at 2.4'); near(at(2.8, 29.7), 1.99, 0.02, '29.7 m at 2.8');
  near(allenW(col(3.0, 1400), 40, 980, 0, Infinity), 1.17, 0.02, 'q 0.7 at 40 m');
  for (let q = 0.05; q < 0.9; q += 0.05) {
    let neg = false;
    for (let r = 0; r < 200; r += 2) if (allenW(col(3, 1000), r, q * 1000, 0, Infinity) < 0) neg = true;
    assert.equal(neg, q > 0.5 && q < 0.9, `sink at q ${q.toFixed(2)}`);
  }
  assert.ok(allenW(col(3, 1000), 0, 950, 0) < 0, 'above 0.9 of the top the mean turns to sink: a soft top');
  assert.equal(allenW(col(3, 1000), 0, 1000, 0), 0); assert.equal(allenW(col(3, 1000), 0, 0, 0), 0); assert.equal(allenW(col(3, 1000), 0, -5, 0), 0);
});

test('T4: the day curve', () => {
  near(dayCurve(9), 0, 1e-12, '9:00'); for (const h of [12, 13, 14, 15, 16]) near(dayCurve(h), 1, 1e-12, `${h}:00`);
  near(dayCurve(18.75), 0.29, 0.01, '18:45'); near(dayCurve(20), 0, 1e-12, '20:00');
});

const snapshot = (th, x, z, t, h, sun) => { const out = pool(); const n = th.near(x, z, 1000, t, h, sun, null, out); return out.slice(0, n).map((o) => ({ ...o })); };

test('T5 T6: one seed gives the same air on two instances; another seed changes it; life runs on real seconds', () => {
  const sun = sunAt(13);
  const a = createThermals({ seed: 7, height: cone }), b = createThermals({ seed: 7, height: cone }), c = createThermals({ seed: 8, height: cone });
  let same = true, diff = 0, total = 0;
  for (let t = 0; t < 20000; t += 400) {
    assert.deepEqual(snapshot(a, 250, 250, t, 13, sun), snapshot(b, 250, 250, t, 13, sun));
    const ka = snapshot(a, 250, 250, t, 13, sun).map((o) => o.id).join(), kc = snapshot(c, 250, 250, t, 13, sun).map((o) => o.id).join();
    total++; if (ka !== kc) diff++;
  }
  assert.ok(same && diff >= total / 2, `a new seed changed ${diff} of ${total} frames`);
  let found = 0;
  for (let t = 0; t < 20000 && !found; t += 100) {
    const x = snapshot(a, 250, 250, t, 13, sun), y = snapshot(a, 250, 250, t, 15.5, sunAt(15.5));
    for (const o of x) { const m = y.find((q) => q.id === o.id); if (m) { assert.equal(m.born, o.born); assert.equal(m.life, o.life); if (m.wStar !== o.wStar) found++; } }
  }
  assert.ok(found > 0, 'w* follows the hour');
});

test('T7 T8: a thermal never switches off in one tick; lives stay in 300–1,200 s with 120 s gaps', () => {
  const th = createThermals({ seed: 3, height: flatLand });
  const sun = { x: 0, y: 1, z: 0, elevDeg: 90 };
  const cells = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) cells.push([i, j]);
  const out = pool(32);
  const last = new Map();
  let maxStep = 0;
  for (let t = 0; t < 7200; t += 1 / 60) {
    const n = th.near(1000, 1000, 1000, t, 13, sun, null, out);
    const seen = new Set();
    for (let k = 0; k < n; k++) { const o = out[k]; seen.add(o.id); const p = last.get(o.id) ?? (t > 0 ? 0 : o.amp); maxStep = Math.max(maxStep, Math.abs(o.amp - p)); last.set(o.id, o.amp); }
    for (const [id, a] of last) if (!seen.has(id)) { maxStep = Math.max(maxStep, a); last.delete(id); }
  }
  assert.ok(maxStep <= 0.0005, `amp step ${maxStep}`);
  const lives = new Map();
  for (let t = 0; t < 30000; t += 5) {
    const n = th.near(1000, 1000, 1000, t, 13, sun, null, out);
    for (let k = 0; k < n; k++) { const o = out[k]; lives.set(o.id, { i: o.i, j: o.j, born: o.born, life: o.life }); }
  }
  const byCell = new Map();
  for (const l of lives.values()) { assert.ok(l.life >= 300 && l.life <= 1200, `life ${l.life}`); const k = `${l.i},${l.j}`; (byCell.get(k) ?? byCell.set(k, []).get(k)).push(l); }
  for (const ls of byCell.values()) {
    ls.sort((p, q) => p.born - q.born);
    for (let k = 1; k < ls.length; k++) {
      const gap = (ls[k].born - THERMALS.fadeS) - (ls[k - 1].born + ls[k - 1].life + THERMALS.fadeS);
      assert.ok(gap >= 120 - 1e-6, `gap ${gap}`);
    }
  }
});

test('T9 T10: sources on land, apart, stronger on the sunlit face; snow and steep-rock rules', () => {
  const th = createThermals({ seed: 1, height: cone }), sun = sunAt(13);
  const rows = [];
  for (let j = -3; j <= 5; j++) for (let i = -3; i <= 5; i++) { const r = th.cell(i, j); if (r) rows.push(r); }
  assert.ok(rows.length >= 8);
  for (const r of rows) assert.ok(r.sy >= THERMALS.minH, `source at ${r.sy} m`);
  for (let a = 0; a < rows.length; a++) for (let b = a + 1; b < rows.length; b++)
    assert.ok(Math.hypot(rows[a].sx - rows[b].sx, rows[a].sz - rows[b].sz) >= 250 - 1e-9, 'sources 250 m apart');
  const mean = (f) => { const s = rows.filter(f); return s.reduce((x, r) => x + heat(r, sun), 0) / s.length; };
  const south = mean((r) => r.sz - 250 > Math.abs(r.sx - 250)), north = mean((r) => 250 - r.sz > Math.abs(r.sx - 250));   // each face's 90° sector
  assert.ok(south >= 2 * north, `south ${south} vs north ${north}`);
  // a north face at 3,100 m above sea level (1,202 m above the lake) is snow; a 50° face is rock
  const northSlope = (x, z) => 1202 - 0.3 * (z - 250);   // rises to the south: faces north
  assert.equal(createThermals({ height: northSlope }).cell(0, 0).k, 0.2);
  const steep = (x, z) => 100 + Math.tan((50 * Math.PI) / 180) * x;
  assert.equal(createThermals({ height: steep }).cell(0, 0).k, 1.0);
});

test('T11 T12: anchors come first; the launch pin is born full with its floor, and gives nothing in the dark', () => {
  const anchors = [[300, 300], [800, 900]];
  const th = createThermals({ seed: 2, height: flatLand, anchors });
  const out = pool(), sun = sunAt(13);
  const n = th.near(500, 500, 1000, 1000, 13, sun, null, out);
  assert.ok(n >= 2); assert.equal(out[0].id, -1); assert.equal(out[1].id, -2); assert.equal(out[0].kind, 'anchor');
  const p = createThermals({ seed: 2, height: flatLand });
  const id = p.pin({ x: 2600, z: 2600, tReal: 5000 });
  const at = (t, h) => { const m = p.near(2600, 2600, 1000, t, h, sunAt(h), null, out); return out.slice(0, m).find((o) => o.id === id); };
  const first = at(5000, 18.75);
  near(first.amp, 1, 1e-12, 'amp'); assert.ok(first.life >= 900); near(zTopAt(first, 5000), first.zi, 1e-9, 'born full');
  const [lo, hi] = THERMALS.pin.w;   // the floor at 3° of sun and at 15° or more
  assert.ok(first.wStar >= hi - 1e-9, `w* at 18:45 (sun 17.8°) ${first.wStar}`); assert.ok(first.zi >= 900);
  assert.ok(at(5000, 20).wStar >= lo - 1e-9, 'w* at 20:00 (sun 4.2°)');
  assert.equal(at(5000, 21.5), undefined, 'no lift after dark');
});

test('T13 T14 T15: the ceiling, the wind break and storm shade', () => {
  const high = () => THERMALS.ceilM - 200;
  const th = createThermals({ seed: 4, height: high }), out = pool(), sun = sunAt(13);
  let n = 0;
  for (let t = 0; t < 20000; t += 300) n += th.near(1000, 1000, 1000, t, 13, sun, null, out);
  assert.equal(n, 0, 'a source 200 m under the ceiling never fires');
  const low = createThermals({ seed: 4, height: flatLand });
  // the lift fades out under the ceiling (no positive air at or over it) and the column below the fade keeps Allen's shape
  let seen = 0;
  for (let t = 0; t < 20000; t += 300) {
    const m = low.near(1000, 1000, 1000, t, 13, sun, null, out);
    for (let k = 0; k < m; k++) {
      const o = out[k], free = { ...o, ceil: null }, cx = o.cx + o.leanX * (THERMALS.ceilM - o.sy), cz = o.cz + o.leanZ * (THERMALS.ceilM - o.sy);
      for (const y of [THERMALS.ceilM, THERMALS.ceilM + 50]) assert.ok(allenW(o, cx, y, cz) <= 1e-9, `lift ${allenW(o, cx, y, cz)} at ${y} m`);
      const yb = THERMALS.ceilM - THERMALS.ceilFadeM - 20, bx = o.cx + o.leanX * (yb - o.sy), bz = o.cz + o.leanZ * (yb - o.sy);
      near(allenW(o, bx, yb, bz), allenW(free, bx, yb, bz), 1e-12, 'below the fade');
      if (allenW(free, cx, THERMALS.ceilM - 1, cz) > 0) seen++;
    }
  }
  assert.ok(seen > 0, 'some columns would lift at the ceiling without the fade');
  const dark = createThermals({ seed: 4, height: flatLand, anchors: [[1000, 1000]] });
  const env = ({ windU = 0, ...o } = {}) => ({ windAt: () => ({ vx: windU, vz: 0 }), ceilM: 1800, ...o });
  const w = (e) => { dark.near(1000, 1000, 1000, 100, 13, sun, e, out); return out[0].wStar; };
  near(w(env({ windU: 13 })) / w(env({ windU: 5 })), 0.4, 1e-9, 'wind break');
  const aw = (shade) => { const m = dark.near(1000, 1000, 1000, 100, 13, sun, env({ shade: () => shade }), out); return out.slice(0, m).find((o) => o.id === -1)?.wStar ?? 0; };
  assert.equal(aw(0.2), 0); assert.ok(aw(1) > 0); assert.equal(aw(1), w(env({})), 'full sun leaves w* unchanged');
});

test('a column leans and breaks by the wind at its own source, so it is the same column wherever the wing reads it from', () => {
  const th = createThermals({ seed: 4, height: flatLand, anchors: [[1000, 1000]] }), sun = sunAt(13), out = pool();
  // the surface wind 2 m/s east at the source, 9 m/s 600 m away (a crest's speed-up where the wing is)
  const env = { windAt: (x) => ({ vx: x < 1300 ? 2 : 9, vz: 0 }), ceilM: 1800 };
  const read = (x) => { const n = th.near(x, 1000, 1000, 100, 13, sun, env, out); const o = out.slice(0, n).find((q) => q.id === -1); return { lean: o.leanX, w: o.wStar }; };
  const a = read(1000), b = read(1600);
  assert.equal(a.lean, b.lean, 'the same lean from the source and from 600 m off');
  assert.equal(a.w, b.w, 'the same wind break');
  near(a.lean, THERMALS.lean.max * 2 / THERMALS.lean.atMs, 1e-12, 'the lean of a 2 m/s wind');
});

test('T16 T19: work counts; a young thermal grows from the ground up', () => {
  const th = createThermals({ seed: 5, height: flatLand }), out = pool(), sun = sunAt(13);
  th.near(5000, 5000, 1000, 0, 13, sun, null, out);
  assert.ok(th.stats.visited <= 25, `visited ${th.stats.visited}`);
  const made = th.stats.cells;
  th.near(5000, 5000, 1000, 0, 13, sun, null, out);
  assert.equal(th.stats.cells, made, 'a second call makes no new cells');
  const young = { kind: 'house', born: 1000, zi: 900 };
  near(zTopAt(young, 1000 - 60 + 30), 900 * (() => { const t = 30 / 180; return t * t * (3 - 2 * t); })(), 1e-9, 'z_top at 30 s');
  near(zTopAt(young, 1120), 900, 1e-9, 'z_top full at born + 120');
  let maxRise = 0;
  for (let t = 940; t < 1130; t += 1 / 60) maxRise = Math.max(maxRise, zTopAt(young, t + 1 / 60) - zTopAt(young, t));
  assert.ok(maxRise <= 0.2, `z_top rises ${maxRise} m a tick`);
  const t = col(3, 900, { zTop: 200 });
  assert.equal(allenW(t, 0, 300, 0), 0); assert.ok(allenW(t, 0, 150, 0) > 0);
});

test('a broad tow thermal spreads aloft, leaves final approach intact and expires with its pin', () => {
  const p = createThermals({ seed: 2, height: flatLand }), out = pool();
  const read = width => {
    const id = p.pin({ x: 2600, z: 2600, tReal: 0, width });
    const n = p.near(2600, 2600, 1000, 0, 15, sunAt(15), null, out);
    const source = { ...out.slice(0, n).find(t => t.id === id) };
    p.unpin(id);
    return source;
  };
  const broad = read(2), ordinary = read(1);
  const lift = (t, r, h) => allenW(t, t.cx + r, t.sy + h, t.cz);
  assert.equal(ordinary.width, 1);
  assert.equal(broad.width, 2);
  for (const r of [0, 50, 100, 200]) assert.equal(lift(broad, r, 30), lift(ordinary, r, 30));
  assert.ok(lift(broad, 100, 600) > lift(ordinary, 100, 600));
  assert.equal(lift(broad, 0, THERMALS.ceilM - broad.sy), 0);
});
