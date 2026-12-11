// The glider's air (v2/sim/glider/lift.js): ridge lift's sign, fades, caps and crest hold; no ridge over the lake; lake
// sink; the height blend of the wind; the one-frame cache and a clock cut; the storm terms; no NaN; spanDiff; the motes'
// cues; one seed, one turbulence; a column's lean eased over a gust at its source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAir, LIFT } from '../sim/glider/lift.js';
import { createThermals, THERMALS } from '../sim/thermals.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const NOON = { x: 0, y: 0.95, z: 0.31, elevDeg: 72 };
const wind = (vx, vz) => ({ sample: () => ({ vx, vz, speed: Math.hypot(vx, vz) }) });
const none = { T: createThermals({ height: () => -50 }).T, near: () => 0 };
function make(o = {}) {
  let hour = o.hour ?? 13, t = o.t ?? 0;
  const air = createAir({
    windField: o.windField ?? wind(0, 0), aloft: o.aloft ?? (() => null), height: o.height ?? (() => 0),
    thermals: o.thermals ?? none, sun: () => NOON, hour: () => hour, tReal: () => t, storm: o.storm ?? null, seed: o.seed ?? 1, L: o.L,
  });
  return { air, setHour: (h) => { hour = h; }, setT: (v) => { t = v; } };
}
const plane = (x) => 0.3 * x + 100;   // rises east at 0.3
const wyAt = (air, p) => { air.frame(p); return air.at(p, {}).wy; };
const ridgeAt = (air, p) => { air.frame(p); air.at(p, {}); return air.view().terms.ridge; };
const noRamp = { ...LIFT, ridge: { ...LIFT.ridge, rampM: 0 } };

test('L1 L16: ridge lift on a 0.3 plane in 6 m/s: +1.80 at the surface, +0.90 at 300 m, −1.08 in the lee; the ground ramp halves the surface', () => {
  const up = make({ windField: wind(6, 0), height: plane, L: noRamp }).air, lee = make({ windField: wind(-6, 0), height: plane, L: noRamp }).air;
  const at = (z) => ({ x: 2000, y: plane(2000) + z, z: 0 });
  near(wyAt(up, at(0)), 1.80, 0.01, 'surface'); near(wyAt(up, at(300)), 0.90, 0.01, '300 m'); near(ridgeAt(lee, at(0)), -1.08, 0.01, 'lee');
  const ramp = make({ windField: wind(6, 0), height: plane }).air;
  near(wyAt(ramp, at(0)), 0.5 * 1.80, 1e-9, 'ramp at the surface');
  for (const z of [40, 100, 400]) near(wyAt(ramp, at(z)), wyAt(up, at(z)), 1e-9, `ramp at ${z} m`);
});

test('L2 L15: the best ridge lift moves upwind with height and holds over the crest', () => {
  const ridge = (x) => Math.max(0, 400 - Math.abs(x) * 0.4);   // a 2-D ridge, crest at x = 0, the wind from the west
  const air = make({ windField: wind(6, 0), height: ridge }).air;
  // the best lift at a fixed height above the crest (450 m and 700 m above the lake) sits further upwind the higher it is
  const best = (y) => { let bx = 0, bw = -Infinity; for (let x = -1000; x <= 300; x += 5) { const w = ridgeAt(air, { x, y, z: 0 }); if (w > bw) { bw = w; bx = x; } } return bx; };
  assert.ok(best(700) < best(450), `best at 450 m: ${best(450)}; at 700 m: ${best(700)}`);
  const crest = ridgeAt(air, { x: 0, y: 450, z: 0 }), mid = ridgeAt(air, { x: -500, y: ridge(-500) + 50, z: 0 });
  assert.ok(crest >= 0.5 * mid, `crest ${crest} vs mid-slope ${mid}`);
});

test('L3 L4: ridge lift stays inside −2.5..+3.0; nothing over the lake', () => {
  for (const U of [5, 15, 25]) for (const s of [0.5, 1.0, 1.5]) for (const sgn of [1, -1]) {
    const air = make({ windField: wind(sgn * U, 0), height: (x) => s * x + 50, L: noRamp }).air;
    air.frame({ x: 500, y: 0, z: 0 }); air.at({ x: 500, y: s * 500 + 50 + 5, z: 0 }, {});
    const r = air.view().terms.ridge;
    assert.ok(r >= -2.5 && r <= 3.0, `ridge ${r}`);
  }
  const lake = make({ windField: wind(8, 0), height: () => -40 }).air;
  lake.frame({ x: 0, y: 200, z: 0 }); lake.at({ x: 0, y: 200, z: 0 }, {});
  assert.equal(lake.view().terms.ridge, 0);
});

test('L5 L14: lake sink −0.30 at midday over deep water, 0 at the beach; at night no thermals', () => {
  near(wyAt(make({ height: () => -80 }).air, { x: 0, y: 300, z: 0 }), -0.30, 0.01, 'deep water at 13:00');
  near(wyAt(make({ height: () => -2 }).air, { x: 0, y: 300, z: 0 }), 0, 0.01, 'the beach');
  const th = createThermals({ seed: 1, height: () => 200, anchors: [[0, 0]] });
  const night = make({ thermals: th, hour: 23, height: () => 200 }).air;
  night.frame({ x: 0, y: 400, z: 0 }); night.at({ x: 0, y: 400, z: 0 }, {});
  assert.equal(night.view().terms.thermal, 0);
});

test('L6: the wind blends from the surface to the flow aloft between 300 and 600 m', () => {
  const air = make({ windField: wind(4, 0), aloft: () => ({ vx: 0, vz: 10 }) }).air;
  const h = (zg) => { air.frame({ x: 0, y: zg, z: 0 }); return air.at({ x: 0, y: zg, z: 0 }, {}); };
  assert.deepEqual([h(200).wx, h(200).wz], [4, 0]); assert.deepEqual([h(700).wx, h(700).wz], [0, 10]);
  near(h(450).wx, 2, 1e-9, 'halfway x'); near(h(450).wz, 5, 1e-9, 'halfway z');
});

test('L7 L8: at() reads zeros after a cut until frame(); a clock cut moves a core\'s lift over seconds, not in a tick', () => {
  const th = createThermals({ seed: 1, height: () => 200, anchors: [[0, 0]] });
  const m = make({ thermals: th, height: () => 200, hour: 12 }), p = { x: 0, y: 500, z: 0 }, o = {};
  m.air.cut();
  assert.equal(m.air.at(p, o).wy, 0);
  m.air.frame(p);
  const w12 = m.air.at(p, o).wy;
  assert.ok(w12 > 1);
  m.setHour(19.5);
  const fresh = make({ thermals: createThermals({ seed: 1, height: () => 200, anchors: [[0, 0]] }), height: () => 200, hour: 19.5 }).air;
  fresh.frame(p);
  const target = fresh.at(p, {}).wy;
  m.air.cut();
  let t = 0;
  m.setT(t += 1 / 60); m.air.frame(p);
  const first = m.air.at(p, o).wy;
  assert.ok(Math.abs(first - w12) <= 0.05 * Math.abs(w12 - target), `first tick moved ${first - w12}`);
  while (t < 15) { m.setT(t += 1 / 60); m.air.frame(p); }
  const late = m.air.at(p, o).wy;
  assert.ok(Math.abs(late - target) <= 0.05 * Math.abs(w12 - target), `after 15 s ${late} vs ${target}`);
});

test('L9: the storm sinks under its cell and lifts on its gust front', () => {
  const storm = { shade: () => 1, rainAt: () => 0, cellMask: (x) => (x < 0 ? 1 : 0), front: (x) => (x > 1000 ? Math.max(0, 1 - Math.abs(x - 2000) / 400) : 0) };
  const air = make({ height: () => 100, storm }).air;
  near(wyAt(air, { x: -500, y: 400, z: 0 }), -2.0, 1e-9, 'under the cell');
  near(wyAt(air, { x: 2000, y: 400, z: 0 }), 1.0, 1e-9, 'on the front');
  near(wyAt(air, { x: 2400, y: 400, z: 0 }), 0, 1e-9, '400 m off');
});

test('L10 L11: no NaN anywhere; at() reuses the caller\'s record', () => {
  const th = createThermals({ seed: 2, height: (x, z) => 300 * Math.sin(x / 700) * Math.cos(z / 900) });
  const air = make({ thermals: th, windField: wind(7, 3), height: (x, z) => 300 * Math.sin(x / 700) * Math.cos(z / 900) }).air;
  const o = {};
  let s = 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < 10000; i++) {
    const p = i % 50 === 0 ? { x: NaN, y: Infinity, z: 0 } : { x: r() * 3000, y: r() * 5000 - 200, z: r() * 3000 };
    if (i % 100 === 0) air.frame(Number.isFinite(p.x) ? p : { x: 0, y: 0, z: 0 });
    const out = air.at(p, o);
    assert.equal(out, o);
    assert.ok(Number.isFinite(o.wx) && Number.isFinite(o.wz) && o.wy >= LIFT.wyMin && o.wy <= LIFT.wyMax, `point ${i}`);
  }
});

test('L12 L13: spanDiff is positive with the core on the left, 0 in uniform air; cues list working bases, the pin first', () => {
  const th = createThermals({ seed: 3, height: () => 200 });
  const id = th.pin({ x: 1250, z: 1250, tReal: 0 });
  const m = make({ thermals: th, height: () => 200 });
  const row = th.cell(2, 2), p = { x: row.sx, y: 500, z: row.sz + 30 };   // 30 m south of the core, heading east: the core on the left
  m.air.frame(p);
  assert.ok(m.air.spanDiff(p, Math.PI / 2, 9.9) > 0);
  const flat = make({}).air; flat.frame(p);
  assert.equal(flat.spanDiff(p, 0, 9.9), 0);
  const cues = [];
  const n = m.air.cues({ x: row.sx, y: 600, z: row.sz }, cues, 6);
  assert.ok(n >= 1 && n <= 6); assert.equal(cues[0].id, id);
  for (let i = 0; i < n; i++) assert.ok(cues[i].strength >= 0.25 && Math.hypot(cues[i].x - row.sx, cues[i].z - row.sz) <= 600);
});

test('T18: the lee turbulence repeats for one seed and changes with another', () => {
  const ridge = (x) => Math.max(0, 400 - Math.abs(x) * 0.4);
  const sample = (seed) => {
    const m = make({ windField: wind(8, 0), height: ridge, seed }), out = [];
    for (let i = 0; i < 40; i++) { m.setT(i * 0.7); out.push(wyAt(m.air, { x: 300 + i * 13, y: ridge(300 + i * 13) + 60, z: 0 })); }
    return out;
  };
  assert.deepEqual(sample(5), sample(5));
  assert.notDeepEqual(sample(5), sample(6));
});

// the launch pin's drift with the air at the wing: bounded at 2 km, and back over its source once she has left it
function pinned(vx) {
  let t = 0;
  const thermals = createThermals({ seed: 1, height: (x, z) => (Math.hypot(x, z) < 3000 ? 300 : -50) });
  const id = thermals.pin({ x: 0, z: 0, tReal: 0 });
  const air = createAir({ windField: wind(vx, 0), height: () => 300, thermals, sun: () => NOON, hour: () => 13, tReal: () => t });
  let wing = thermals.pinSource(id);
  const column = () => { const out = []; const n = air.cues(wing, out, 6); const c = out.slice(0, n).find((q) => q.launch); return c ? { x: c.x, z: c.z } : null; };
  return { air, thermals, id, step: (p, s) => { wing = p; for (let i = 0; i < s * 10; i++) { t += 0.1; air.frame(p); } }, column, src: () => thermals.pinSource(id) };
}
test('the launch column drifts with a wing circling in it, but never more than 2 km from its source', () => {
  const P = pinned(6);
  for (let k = 0; k < 600; k++) { const c = P.column() ?? P.src(); P.step({ x: c.x, y: 600, z: c.z }, 1); }   // 10 min circling in it at 6 m/s
  const drift = (() => { const c = P.column(); return c ? Math.hypot(c.x - P.src().x, c.z - P.src().z) : null; })();
  assert.ok(drift != null && drift <= 2000 + 1 && drift >= 1900, `the column ${drift} m from its source after 10 min at 6 m/s`);
});
test('a wing that flies away from the drifted column for 30 s leaves it standing over its source again', () => {
  const P = pinned(6);
  for (let k = 0; k < 60; k++) { const c = P.column() ?? P.src(); P.step({ x: c.x, y: 600, z: c.z }, 1); }   // a minute in it: 360 m of drift
  const before = (() => { const c = P.column(); return Math.hypot(c.x - P.src().x, c.z - P.src().z); })();
  assert.ok(before > 300, `drifted ${before} m first`);
  P.step({ x: -1250, y: 600, z: 125 }, 35);   // 1.4 km upwind of the source, over 1 km from the drifted column, 35 s
  const after = (() => { const out = []; const n = P.air.cues(P.src(), out, 6); const c = out.slice(0, n).find((q) => q.launch); return c ? Math.hypot(c.x - P.src().x, c.z - P.src().z) : null; })();
  assert.ok(after != null && after < 31, `the column ${after} m from its source after she left it (5 s of drift since)`);
});
test('a gust passing a column\'s source swings its lean over 30 s, not at once', () => {
  let t = 0, U = 2;
  const field = { sample: (x) => (x < 500 ? { vx: U, vz: 0, speed: U } : { vx: 2, vz: 0, speed: 2 }) };   // the gust at the source only
  const thermals = createThermals({ seed: 3, height: () => 200, anchors: [[0, 0]] });
  const air = createAir({ windField: field, height: () => 200, thermals, sun: () => NOON, hour: () => 13, tReal: () => t });
  const lean = () => { const out = []; const n = air.cues({ x: 0, z: 0 }, out, 6); return out.slice(0, n).find((q) => q.id === -1).leanX; };
  const wing = { x: 900, y: 700, z: 0 };
  air.frame(wing); const l0 = lean();
  U = 8;   // the gust: 8 m/s at the source
  for (let i = 0; i < 10; i++) { t += 0.1; air.frame(wing); }
  const l1 = lean(), full = THERMALS.lean.max * 8 / THERMALS.lean.atMs;
  near((l1 - l0) / (full - l0), 1 - Math.exp(-1 / LIFT.leanS), 0.02, 'a second of the gust moves the lean a 30 s ease\'s share');
  for (let i = 0; i < 1800; i++) { t += 0.1; air.frame(wing); }
  near(lean(), full, 1e-3, 'three minutes on it leans as the gust does');
});
