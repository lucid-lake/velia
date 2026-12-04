// The chart's sailor layers (v2/ui/chart/sailor.js, sailorCodec.js; tools/v2-chart-sailor-bake.mjs): the data file decodes, its lines
// lie where the lake bed says, the 5 mph line stands 600 ft off the shore, soundings are the shallowest point and clear of contours, the
// zoom table, the drawing's work counts, and the rows' remembered state. Behaviour: the modules are called and their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { encodeSailor, decodeSailor } from '../ui/chart/sailorCodec.js';
import { prepare, drawSailorDial, sailorWanted, drawSailorGround, soundingsIn, soundingParts, markBoxes, SAILOR as Z } from '../ui/chart/sailor.js';
import { SAILOR_BAKE } from '../ui/chart/sailorData.js';
import { readSailorRows, SAILOR_KEY } from '../ui/chart/mapUx.js';
import { chartView } from '../ui/chart/chartModel.js';
import { sheetHeightAt } from '../../tools/v2-chart-bake.mjs';
import { STARTS, SAILOR as BAKE, MOUTH } from '../../tools/v2-chart-sailor-bake.mjs';

const bin = readFileSync(new URL('../assets/chart/sailor.bin', import.meta.url));
const raw = decodeSailor(new Uint8Array(bin)), S = prepare(decodeSailor(new Uint8Array(bin)));
const heightAt = await sheetHeightAt();
const near = (pts, x, z, r) => { for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i] - x, pts[i + 1] - z) <= r) return true; return false; };

test('the file: round trip, its sha and size in the bake record, at most 80 KB gzipped', () => {
  const again = decodeSailor(encodeSailor(raw));
  assert.deepEqual([...again.contours.keys()], [2, 5, 10, 30, 100, 9000, 9001, 9003, 9002]);
  for (const [lvl, lines] of raw.contours) assert.deepEqual(again.contours.get(lvl).map((l) => [...l.pts]), lines.map((l) => [...l.pts]), `level ${lvl}`);
  assert.deepEqual(again.soundings, raw.soundings); assert.deepEqual(again.marks, raw.marks); assert.deepEqual(again.moorings, raw.moorings); assert.deepEqual(again.hazards, raw.hazards);
  assert.equal(createHash('sha256').update(bin).digest('hex'), SAILOR_BAKE.sha);
  assert.ok(gzipSync(bin, { level: 9 }).length <= 80 * 1024, `gzip ${gzipSync(bin, { level: 9 }).length} B`);
  assert.throws(() => decodeSailor(new Uint8Array([1, 2, 3, 4, 5])));
});

test('each contour level lies at its depth, in every ring tier the lake has it; the 2 m line is never on land', () => {
  for (const [lvl, lines] of [...raw.contours].filter(([l]) => l < 9000)) {
    let n = 0, bad = 0;
    for (const L of lines) for (let i = 0; i < L.pts.length; i += 2) { n++; 
      const x = L.pts[i], z = L.pts[i + 1], d = -heightAt(x, z), gr = Math.max(Math.hypot(heightAt(x + 8, z) - heightAt(x - 8, z), heightAt(x, z + 8) - heightAt(x, z - 8)) / 16, 1e-3);
      if (Math.abs(d - lvl) > Math.max(1.5, lvl * 0.35) && Math.abs(d - lvl) / gr > 60) bad++;   // off its depth and more than 60 m from the level on the bed (the field is feathered over about 40 m)
    }
    assert.ok(n > 100 && bad / n < 0.03, `${lvl} m: ${bad}/${n} points off its depth`);
  }
  for (const L of raw.contours.get(2)) for (let i = 0; i < L.pts.length; i += 2) assert.ok(heightAt(L.pts[i], L.pts[i + 1]) < 1.5, '2 m line on land (a smoothed line may lie on a beach under 1.5 m up)');
  for (const [sx, sz] of STARTS) for (const lvl of [2, 5, 10]) {
    assert.ok(raw.contours.get(lvl).some((L) => near(L.pts, sx, sz, 2000)), `${lvl} m within 2 km of the start at ${sx}, ${sz}`);
  }
});

test('the 5 mph line stands 600 ft off the shore and closes Emerald Bay at the mouth', () => {
  const dist = (x, z) => { for (let r = 2; r <= 260; r += 2) for (let a = 0; a < 48; a++) if (heightAt(x + r * Math.cos((a * Math.PI) / 24), z + r * Math.sin((a * Math.PI) / 24)) >= 0) return r; return Infinity; };
  const pts = []; for (const L of raw.mph) for (let i = 0; i < L.pts.length; i += 2) pts.push([L.pts[i], L.pts[i + 1]]);
  assert.ok(pts.length > 500);
  let checked = 0, off = 0;
  for (let k = 0; k < pts.length; k += Math.floor(pts.length / 200)) {
    const [x, z] = pts[k], onMouth = Math.hypot(x - 1540, z + 1265) < 330;
    if (onMouth) continue;
    checked++; const d = dist(x, z); if (Math.abs(d - 182.9) > 12) off++;
  }
  assert.ok(checked >= 150 && off / checked < 0.05, `${off}/${checked} samples off 182.9 m by more than 12 m`);
  const segAt = (x, z) => { let m = Infinity; for (const L of raw.mph) for (let i = 2; i < L.pts.length; i += 2) {
    const ax = L.pts[i - 2], az = L.pts[i - 1], dx = L.pts[i] - ax, dz = L.pts[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
  // the bar's shoals keep the mouth inside the 600 ft zone, so the line closes just outside it; no line runs inside the bay
  assert.ok(segAt(1640, -1372) < 30, 'the line closes the mouth');
  assert.ok(!pts.some(([x, z]) => x > -2400 && x < 1750 && z > -1150 && z < 1400), 'a 5 mph line inside Emerald Bay');
  assert.ok(MOUTH.length === 2);
});

test('soundings: one a cell at their depth, off every contour, none in the Tahoe Keys, the sill forced', () => {
  assert.ok(raw.soundings.length > 1500 && raw.soundings.length < 6000, `${raw.soundings.length} soundings`);
  const K = BAKE.keys, forced = raw.soundings.filter((s) => s.must);
  assert.equal(forced.length, 1);
  assert.ok(Math.hypot(forced[0].x - 1583, forced[0].z + 1242) < 30 && forced[0].dm >= 30 && forced[0].dm <= 50, 'the sill: the channel floor, about 4 m');
  const cells = new Map();
  // F7: no pair of near-identical figures: no two soundings nearer than 60 m (0.6 of the finest cell), none 36 m apart in the ring tier's shoals
  const list = raw.soundings.filter((q) => !q.must);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].z - list[i].z < 60; j++) assert.ok(Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z) >= 60, 'a pair of soundings under 60 m apart');
  // F2: deep water is sparse: at most 25 soundings deeper than 100 m in any 3200 x 1800 m window (a 1280 x 720 view at 2.5 m/px)
  for (const [cx, cz] of [[1000, -900], [7900, 1300], [-2650, -24075], [6000, -14000], [0, -6000]]) {
    const n = raw.soundings.filter((q) => q.dm >= 1000 && Math.abs(q.x - cx) < 1600 && Math.abs(q.z - cz) < 900).length;
    assert.ok(n <= 25, `${n} deep soundings in a 1280 view at ${cx}, ${cz}`);
  }
  for (const s of raw.soundings) {
    if (s.must) continue;
    assert.ok(!(s.x > K.x0 && s.x < K.x1 && s.z > K.z0 && s.z < K.z1), 'a sounding inside the Keys');
    const d = -heightAt(s.x, s.z);
    assert.ok(Math.abs(d * 10 - s.dm) <= (s.dm < 100 ? 5 : 30) + 6, `depth ${d} vs ${s.dm / 10}`);
    for (const L of BAKE.levels) {   // the gradient's distance to a level
      const g = Math.max(Math.hypot(-heightAt(s.x + 8, s.z) + heightAt(s.x - 8, s.z), -heightAt(s.x, s.z + 8) + heightAt(s.x, s.z - 8)) / 16, 1e-4);
      assert.ok(Math.abs(d - L) / g >= 20, `a sounding ${Math.round(Math.abs(d - L) / g)} m from the ${L} m line`);
    }
    cells.set(`${s.x},${s.z}`, s);
  }
});

test('marks, moorings and hazards: counts, sources and the rules behind each hazard', () => {
  assert.ok(raw.marks.length >= 30 && raw.marks.every((m) => ['buoy', 'beacon', 'special'].includes(m.kind)));
  assert.ok(raw.marks.some((m) => m.kind === 'beacon') && raw.marks.some((m) => m.kind === 'buoy' && m.green) && raw.marks.some((m) => m.kind === 'buoy' && !m.green));
  assert.ok(raw.moorings.length >= 1040 + 22, `${raw.moorings.length} moorings`);
  assert.equal(raw.hazards.filter((h) => h.kind === 2).length, 1, 'one wreck');
  // Sand Harbor's boulders come from its own finer level: not read against this bed
  for (const h of raw.hazards.filter((x) => x.kind !== 2 && !(x.x > 14000 && x.z < -26500))) assert.ok(-heightAt(h.x, h.z) > -0.5 && -heightAt(h.x, h.z) < 3.5, 'a rock where the bed is shallow');
});

test('the zoom table: Depth and Marks by m per pixel, a finger, and rows off', () => {
  const on = { depth: true, marks: true };
  assert.deepEqual(sailorWanted(40, on).levels, [10, 100]);
  assert.deepEqual(sailorWanted(12, on).levels, [10, 30, 100]);
  assert.deepEqual(sailorWanted(4, on).levels, [2, 5, 10, 30, 100]);
  assert.ok(sailorWanted(12, on).mph && !sailorWanted(40, on).mph && !sailorWanted(12, on).laterals);
  const b = sailorWanted(4, on), c = sailorWanted(2, on);
  assert.ok(b.laterals && b.hazards && !b.warning && c.warning && b.moorings === 'none' && b.fields && !c.fields && c.moorings === 'buoy');
  assert.equal(b.soundings, 'ring300'); assert.equal(c.soundings, 'all'); assert.equal(sailorWanted(12, on).soundings, 'none');
  assert.equal(sailorWanted(4, on, true).soundings, 'ring600'); assert.equal(sailorWanted(4, on, true).moorings, 'none');
  const off = sailorWanted(2, { depth: false, marks: false });
  assert.deepEqual(off.levels, []); assert.equal(off.soundings, 'none'); assert.ok(!off.mph && !off.laterals && !off.hazards && off.moorings === 'none');
  assert.deepEqual(sailorWanted(2, { depth: true, marks: false }).levels, [2, 5, 10, 30, 100]);
  assert.ok(!sailorWanted(2, { depth: true, marks: false }).hazards);
});

test('soundings in view: a z-sorted range, the coarse cells at B, whole metres with a small decimal under 10 m', () => {
  const v = chartView({ cx: 1000, cz: -900, mpp: 2, w: 900, h: 600 });
  const all = soundingsIn(S, v, 900, 600, 'all'), c300 = soundingsIn(S, v, 900, 600, 'ring300'), c600 = soundingsIn(S, v, 900, 600, 'ring600');
  assert.ok(all.length > 20 && c300.length < all.length && c600.length <= c300.length);
  const [x0, z0] = v.toWorld(-12, -12), [x1, z1] = v.toWorld(912, 612);
  for (const s of all) assert.ok(s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1);
  assert.deepEqual(soundingParts(34), { whole: '3', frac: '4' }); assert.deepEqual(soundingParts(120), { whole: '12', frac: '' }); assert.deepEqual(soundingParts(2340), { whole: '234', frac: '' });
  assert.deepEqual(soundingsIn(S, v, 900, 600, 'none'), []);
});

// a recording context: counts strokes and marks
const rec = () => {
  const log = { strokes: 0, paths: 0, dashes: [], moves: 0, lines: 0, fills: 0, texts: 0 };
  const g = new Proxy({}, { get: (t, k) => {
    if (k === 'stroke') return () => { log.strokes++; };
    if (k === 'moveTo') return () => { log.moves++; };
    if (k === 'lineTo') return () => { log.lines++; };
    if (k === 'fill') return () => { log.fills++; };
    if (k === 'strokeText' || k === 'fillText') return () => { log.texts++; };
    if (k === 'setLineDash') return (d) => { log.dashes.push(d.join(',')); };
    if (k in t) return t[k];
    return () => {};
  }, set: (t, k, val) => { t[k] = val; return true; } });
  return { g, log };
};
test('drawing: a zoom sweep stays inside the work budget; layers off draw nothing; the 2 m line is dotted', () => {
  const sweep = [160, 100, 60, 40, 24, 12, 6, 4, 2.5, 1.6, 1.2];
  for (const [cx, cz] of [[1000, -900], [7900, 1300], [12900, -600], [-2650, -24075]]) {
    for (const mpp of sweep) {
      const { g, log } = rec(), v = chartView({ cx, cz, mpp, w: 1376, h: 816 });
      const work = drawSailorGround(g, v, 1376, 816, S, sailorWanted(mpp, { depth: true, marks: true }), {});
      assert.ok(work.segments <= 20000, `${cx} ${mpp}: ${work.segments} segments`);
      assert.ok(work.stamps <= 1500, `${cx} ${mpp}: ${work.stamps} stamps`);
      assert.ok(log.fills <= 1600);
    }
  }
  const { g, log } = rec(), v = chartView({ cx: 1000, cz: -900, mpp: 3, w: 900, h: 600 });
  const w0 = drawSailorGround(g, v, 900, 600, S, sailorWanted(3, { depth: false, marks: false }), {});
  assert.deepEqual([w0.segments, w0.stamps, log.strokes], [0, 0, 0]);
  const r2 = rec(); drawSailorGround(r2.g, v, 900, 600, S, sailorWanted(3, { depth: true, marks: false }), {});
  assert.ok(r2.log.strokes >= 5 && r2.log.dashes.includes('1.6,2.6') && !r2.log.dashes.includes('4,4'), 'a stroke each level, the 2 m dotted, no 5 mph line with Marks off');
  assert.equal(drawSailorGround(rec().g, v, 900, 600, null, sailorWanted(3), {}).segments, 0);
  assert.ok(markBoxes(S, chartView({ cx: 7800, cz: 1300, mpp: 3, w: 900, h: 600 }), 900, 600, sailorWanted(3)).length > 5, 'the Keys\' buoys keep names off');
  assert.equal(markBoxes(S, v, 900, 600, sailorWanted(3, { depth: true, marks: false })).length, 0);
});

test('the rows remember: defaults, a stored choice, rubbish and a throwing storage', () => {
  assert.deepEqual(readSailorRows(null), { depth: true, marks: true, wind: true, services: false }, 'Wind is on by default, Services off');
  assert.deepEqual(readSailorRows({ getItem: () => JSON.stringify({ depth: false, marks: true, wind: true }) }), { depth: false, marks: true, wind: true, services: false }, 'a stored Wind is remembered');
  assert.deepEqual(readSailorRows({ getItem: () => JSON.stringify({ wind: false }) }), { depth: true, marks: true, wind: false, services: false }, 'a stored off is remembered');
  assert.deepEqual(readSailorRows({ getItem: () => '{not json' }), { depth: true, marks: true, wind: true, services: false });
  assert.deepEqual(readSailorRows({ getItem: () => { throw new Error('blocked'); } }), { depth: true, marks: true, wind: true, services: false });
  assert.equal(SAILOR_KEY, 'lakeshore.chartLayers');
  assert.ok(Z.maxSoundings <= 300);
});

test('the dial: the keel line, the 5 m line, rocks and the 5 mph line within its radius, none without data', () => {
  const view = { toPx: (x, z, o = [0, 0]) => { o[0] = 110 + (x - 1000) / 4; o[1] = 110 + (z + 900) / 4; return o; } };
  const { g, log } = rec();
  const n = drawSailorDial(g, view, S, { wc: [1000, -900], rWorld: 440, ink: [28, 35, 64], halo: [228, 218, 198], mpp: 4 });
  assert.ok(n > 20 && n < 3000, `${n} traced`);
  assert.ok(log.dashes.includes('1.6,2.6') && log.dashes.includes('4,4'), 'the keel line dotted, the 5 mph line dashed');
  assert.equal(drawSailorDial(rec().g, view, null, { wc: [1000, -900], rWorld: 440, ink: [0, 0, 0], halo: [0, 0, 0], mpp: 4 }), 0);
  const far = rec(); drawSailorDial(far.g, view, S, { wc: [1000, -900], rWorld: 440, ink: [0, 0, 0], halo: [0, 0, 0], mpp: 20 });
  assert.ok(!far.log.dashes.includes('1.6,2.6'), 'the keel line only close in');
});

test('the 5 mph line shows from 12 m/px in; its words go on a finger device; Emerald Bay carries one of its own at B', () => {
  const on = { depth: true, marks: true };
  assert.ok(sailorWanted(12, on).mph && !sailorWanted(13, on).mph && !sailorWanted(24, on).mph, 'the line from 12 m/px in');
  assert.ok(sailorWanted(2, on).words && !sailorWanted(2, on, true).words, 'no words on a finger device');
  assert.ok(sailorWanted(4, on).bay && !sailorWanted(8, on).bay && !sailorWanted(4, on, true).bay, 'the bay\'s own words at B, not on a finger device');
  const boxes = markBoxes({ hazards: [], marks: [] }, { toWorld: (x, y) => [x, y], toPx: (x, z, o) => { o[0] = x; o[1] = z; return o; } }, 400, 300, { ...sailorWanted(4, on), hazards: false, laterals: false });
  assert.equal(boxes.length, 1, 'the bay\'s words keep a name off their spot');
});

test('F3: contours are smooth surfaces: no tiny rings, no long straight run along a grid axis', () => {
  for (const [lvl, lines] of [...raw.contours].filter(([l]) => l < 9000)) {
    for (const L of lines) {
      const holds = (raw.contours.get(9000) ?? []).filter((q) => q.pts.length >= 8 && Math.abs(q.pts[0] - q.pts.at(-2)) < 1 && Math.abs(q.pts[1] - q.pts.at(-1)) < 1);   // an island's shelf ring is small and stays
      const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
      if (L.closed && holds.some((q) => { for (let i = 0; i < q.pts.length; i += 2) if (!inside(L.pts, q.pts[i], q.pts[i + 1])) return false; return true; })) continue;
      if (L.closed) { let a = 0; const n = L.pts.length / 2; for (let i = 0; i < n - 1; i++) a += L.pts[2 * i] * L.pts[2 * i + 3] - L.pts[2 * i + 2] * L.pts[2 * i + 1]; assert.ok(Math.abs(a) / 2 >= BAKE.minLoopArea * 0.9, `${lvl} m: a ring under ${BAKE.minLoopArea} m²`); }
      for (let i = 2; i < L.pts.length; i += 2) {
        const dx = L.pts[i] - L.pts[i - 2], dz = L.pts[i + 1] - L.pts[i - 1], d = Math.hypot(dx, dz), ang = Math.abs((Math.atan2(dz, dx) * 180) / Math.PI), ax = Math.min(ang, Math.abs(ang - 90), Math.abs(180 - ang));
        assert.ok(!(d > 600 && ax < 0.5), `${lvl} m: a ${Math.round(d)} m run along an axis at ${L.pts[i]}, ${L.pts[i + 1]}`);   // the flat shelves keep a few shorter ones (their bed is flat to the data's step)
      }
    }
  }
});

test('the island keeps its shelf: Fannette is land with a 2, 5 and 10 m ring round it, and no tiny shore loop is left', () => {
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  for (const lvl of [2, 5, 10]) assert.ok(raw.contours.get(lvl).some((L) => L.closed && inside(L.pts, 0, 0) && L.pts.length < 400), `${lvl} m ring round Fannette`);
  const area = (p) => { let a = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } return Math.abs(a) / 2; };
  for (const L of raw.contours.get(9000)) if (Math.abs(L.pts[0] - L.pts.at(-2)) < 1 && Math.abs(L.pts[1] - L.pts.at(-1)) < 1) assert.ok(area(L.pts) >= 1500, 'a closed shore loop under 1,500 m2');
});

test('the dotted lines read apart: keel line dashes, mooring field dash-dot, danger line heavy dots, the 5 mph dash', () => {
  const S = Z, key = (d) => d.join(',');
  const set = new Set([key(S.style[2].dash), key(S.fields.dash), key(S.danger.dash), key(S.mph.dash)]);
  assert.equal(set.size, 4, 'four different dash patterns');
  assert.ok(S.danger.w >= 2 * S.style[2].w, 'the danger dots are heavier than the keel line');
});
