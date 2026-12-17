// The hang glider's wing as drawn (v2/render/gliderMesh.js, v2/render/glider.js): its three levels and their pick by the span's size
// on the screen, the wires as their own list, the wing's and the pilot's shadow on the ground or the lake, and the pilot in the
// sail's shade; the wing's construction (the nose cone, the keel pocket, the film's X-ply, its tension wrinkles) and the pod's folds;
// the sail as one taut thin sheet (faint batten lines, flat bays, a crisp hem, a thin tip) and the light through it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HANG, SLOT, VF, WIRE, PLANFORM, PANELS, POD, POD_SUB, CROSSBAR, chordAt, leZ, sailTop, sailLower } from '../render/gliderMesh.js';
import { lodOfPx, LOD_PX, gliderShadow, SHADE, WRINKLE, XPLY, POD_FOLD, SAIL_THROUGH, GLIDER_WGSL } from '../render/glider.js';
import { GLIDER_LOOK_WGSL } from '../render/gliderLook.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { sailTransmit, pilotKey, KEY, PILOT_LIGHT_WGSL } from '../render/pilotLight.js';
import { poseRows } from '../sim/kayak-clip.js';
import { hangMesh } from './helpers/crafts.mjs';

const m = hangMesh();
const span = (r) => { let lo = Infinity, hi = -Infinity; for (let i = r.first; i < r.first + r.count; i++) if (m.data[i * VF + 6] <= SLOT.under) { lo = Math.min(lo, m.data[i * VF]); hi = Math.max(hi, m.data[i * VF]); } return hi - lo; };
const slots = (r) => { const s = new Set(); for (let i = r.first; i < r.first + r.count; i++) s.add(m.data[i * VF + 6]); return s; };

test('three levels: the mid one keeps the silhouette in under 1,000 triangles, the far one the planform in under 100', () => {
  const { near, proxy, mid, far } = m.runs;
  assert.equal(mid.first, proxy.first + proxy.count); assert.equal(far.first, mid.first + mid.count); assert.equal(far.first + far.count, m.count);
  assert.ok(mid.count / 3 < 1000 && mid.count / 3 > 300, `mid ${mid.count / 3} triangles`);
  assert.ok(far.count / 3 < 100, `far ${far.count / 3} triangles`);
  assert.ok(near.count / 3 > 5 * mid.count / 3, `near ${near.count / 3} triangles`);
  for (const r of [near, mid, far]) assert.ok(Math.abs(span(r) - HANG.spanM) < 0.05, `span ${span(r).toFixed(2)} m`);
  for (const s of [SLOT.film, SLOT.under, SLOT.tube, SLOT.carbon, SLOT.pod, SLOT.helmet, SLOT.sleeve]) assert.ok(slots(mid).has(s), `mid draws slot ${s}`);
  for (const s of [SLOT.film, SLOT.tube, SLOT.carbon, SLOT.pod]) assert.ok(slots(far).has(s), `far draws slot ${s}`);
});

test('the level by the span on the screen: near from 160 px, mid to 16, far to 3, none under; 8 % hysteresis each way', () => {
  assert.equal(lodOfPx(500), 'near'); assert.equal(lodOfPx(100), 'mid'); assert.equal(lodOfPx(10), 'far'); assert.equal(lodOfPx(2), null);
  assert.equal(lodOfPx(LOD_PX.near * 0.95, 'near'), 'near', 'near holds a little under its line');
  assert.equal(lodOfPx(LOD_PX.near * 1.05, 'mid'), 'mid', 'mid holds a little over it');
  assert.equal(lodOfPx(LOD_PX.near * 1.1, 'mid'), 'near');
  assert.equal(lodOfPx(LOD_PX.mid * 0.95, 'mid'), 'mid'); assert.equal(lodOfPx(LOD_PX.mid * 0.9, 'mid'), 'far');
});

test('the wires: eight, each from a basetube corner to the nose, the keel\'s end or the leading edge; only the leading-edge ends flex', () => {
  const W = m.wires, n = W.length / WIRE, F = HANG.frame;
  assert.equal(n, 8);
  const ends = { nose: 0, tail: 0, le: 0 };
  for (let i = 0; i < n; i++) {
    const a = W.subarray(i * WIRE, i * WIRE + 4), b = W.subarray(i * WIRE + 4, i * WIRE + 8);
    assert.ok(Math.abs(Math.abs(a[0]) - F.base[0]) < 0.05 && Math.abs(a[1] - F.base[1]) < 0.05, `wire ${i} starts at a basetube corner`);
    assert.equal(a[3], 0, 'the corner end never moves');
    if (Math.abs(b[0]) < 1e-6 && b[2] < 0) { ends.nose++; assert.equal(b[3], 0); }
    else if (Math.abs(b[0]) < 1e-6) { ends.tail++; assert.equal(b[3], 0); }
    else { ends.le++; assert.ok(Math.abs(b[3]) > 0.3 && Math.sign(b[3]) === Math.sign(b[0]), 'a leading-edge end follows the flex at its own side\'s span'); }
  }
  assert.deepEqual(ends, { nose: 2, tail: 2, le: 4 });
  const wireSlot = [...slots({ first: 0, count: m.count })].filter((s) => s > Math.max(...Object.values(SLOT)));
  assert.deepEqual(wireSlot, [], 'no wire is drawn as triangles');
});

const level = (y) => poseRows({ x: 0, y, z: 0, yaw: 0, pitch: 0, roll: 0 }, new Float32Array(12));
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const flat = () => 0, lake = () => -20;
const polyArea = (o) => { let a = 0; for (let i = 0, j = 5; i < 6; j = i++) a += o[12 + 2 * j] * o[13 + 2 * i] - o[12 + 2 * i] * o[13 + 2 * j]; return Math.abs(a) / 2; };

test('the shadow: under a high sun the planform lands under the wing at its own size, darker on land than on the lake', () => {
  const out = new Float32Array(SHADE.rec), sun = unit(0.3, 1, 0.2), rows = level(40), eye = [0, 45, 15];
  assert.ok(gliderShadow(rows, sun, () => 5, eye, 0, out));
  const t = (40 + HANG.keelY - 5) / sun.y;   // about: the wing's keel to the ground along the sun
  assert.ok(Math.hypot(out[0] + sun.x * (40 - 5) / sun.y, out[2] + sun.z * (40 - 5) / sun.y) < 1, `the hit at (${out[0].toFixed(2)}, ${out[2].toFixed(2)})`);
  assert.ok(Math.abs(out[1] - 5) < 1e-6, 'on the ground');
  const area = polyArea(out), want = HANG.areaM2 / sun.y * 0.95;   // the planform stretched by the sun's slant (the sun's way is not across the span)
  assert.ok(area > HANG.areaM2 * 0.98 && area < HANG.areaM2 / sun.y, `the outline ${area.toFixed(1)} m² (the wing ${HANG.areaM2} m², ${want.toFixed(1)} slanted)`);
  assert.ok(Math.abs(out[7] - t * SHADE.disc) < 0.05, `blurred by the sun's disc: ${out[7].toFixed(3)} m`);
  const land = out[3];
  assert.ok(gliderShadow(rows, sun, lake, eye, 0, out)); assert.equal(out[11], 1, 'on the lake');
  assert.ok(out[3] < land && out[3] > 0.2, `lake ${out[3].toFixed(2)} lighter than land ${land.toFixed(2)}`);
});

test('the shadow fades with the height and the low sun, and goes past 600 m, under a 3° sun or 1.2 km from the eye', () => {
  const out = new Float32Array(SHADE.rec), sun = unit(0, 1, 0.3);
  const op = (y) => (gliderShadow(level(y), sun, flat, [0, y, 15], 0, out) ? out[3] : 0);
  assert.ok(op(10) > op(150) && op(150) > op(450) && op(450) > 0, `${op(10).toFixed(2)} > ${op(150).toFixed(2)} > ${op(450).toFixed(2)}`);
  assert.equal(op(700), 0);
  assert.equal(gliderShadow(level(30), unit(0, Math.sin(2 * Math.PI / 180), 1), flat, [0, 30, 15], 0, out), null);
  assert.equal(gliderShadow(level(30), sun, flat, [0, 30, 1500], 0, out), null);
  const low = gliderShadow(level(30), unit(0, Math.sin(5 * Math.PI / 180), 1), flat, [0, 30, 15], 0, out) ? out[3] : 0;
  assert.ok(low > 0 && low < op(30) * 0.6, `a 5° sun's shadow ${low.toFixed(2)} fainter`);
});

test('the shadow falls on the first ground along the sun: a ridge between the wing and the flat below takes it', () => {
  const out = new Float32Array(SHADE.rec), sun = unit(0, 0.5, -1);   // the sun to the north, low: the shadow goes south (+z)
  const ridge = (x, z) => (z > 60 && z < 90 ? 80 : 0);
  assert.ok(gliderShadow(level(100), sun, ridge, [0, 100, -15], 0, out));
  assert.ok(out[2] > 60 && out[2] < 90 && Math.abs(out[1] - 80) < 1e-6, `on the ridge at z ${out[2].toFixed(1)}, y ${out[1].toFixed(1)}`);
});

test('the sun through the sail at the pilot: the double surface\'s share of the panel over the body, the batten pockets darker, the open sky past the planform or under its plane', () => {
  const chest = [0.12, 0.0, -0.6], T = PANELS.transmit;
  const over = sailTransmit(chest, [0, 1, 0]);   // overhead: the leading-edge Dacron over the shoulder, under the double surface
  assert.ok([0, 1, 2].every((k) => Math.abs(over[k] - T.le * PANELS.ds * PANELS.tint.le[k]) < 1e-9), `overhead ${over.map((v) => v.toFixed(3))}: the leading edge's dye, ${T.le} × ${PANELS.ds}`);
  const aft = sailTransmit([0.12, -0.13, 0.12], [0, 1, 0]);   // the hips under the film aft of the lower surface: the film alone, in its dye
  assert.ok(Math.abs(aft[0] - T.film * PANELS.tint.film[0]) < 1e-9 && aft[0] > aft[2], `aft ${aft.map((v) => v.toFixed(3))}`);
  assert.deepEqual(sailTransmit(chest, [0, -0.1, -1]), [1, 1, 1], 'the sun under the wing\'s plane');
  assert.deepEqual(sailTransmit([6, 0, 0], [0, 1, 0]), [1, 1, 1], 'past the tip');
  const u = 3 / HANG.battens, x = u * HANG.spanM / 2;   // straight under the third batten
  const bat = sailTransmit([x, 0, 0.3], [0, 1, 0]), off = sailTransmit([x + 0.1, 0, 0.3], [0, 1, 0]);
  assert.ok(bat[0] < 0.3 * off[0] + 1e-9, `the batten's pocket ${bat[0].toFixed(3)} against ${off[0].toFixed(3)} beside it`);
  assert.ok(PLANFORM.length === 6);
});

test('the pilot\'s key: a high sun from ahead reaches the chest under the leading edge\'s edge (its bearing kept); a sun no higher than the key\'s elevation is the sun', () => {
  const chest = [0.12, -0.1, -0.4], high = [0, Math.sin(61 * Math.PI / 180), -Math.cos(61 * Math.PI / 180)];   // 15:00, flying toward the sun
  assert.ok(sailTransmit(chest, high)[0] < 0.1, 'the sun itself: under the double-surfaced leading edge');
  const k = pilotKey(high);
  assert.deepEqual(sailTransmit(chest, k), [1, 1, 1], `the key ${k.map((v) => v.toFixed(2))}: past the nose`);
  assert.ok(Math.abs(Math.hypot(...k) - 1) < 1e-9 && Math.abs(Math.asin(k[1]) * 180 / Math.PI - KEY.elevDeg) < 1e-9 && k[0] === 0 && k[2] < 0, 'the same bearing, at the key\'s elevation');
  const low = [0.6, 0.5, -0.6].map((v, _, a) => v / Math.hypot(...a));
  assert.deepEqual(pilotKey(low), low, 'a low sun unchanged');
});

test('the trailing edge is a shallow arc in each bay, drawn smooth: under 8° of turn at each vertex between the batten tips, 1.5 to 4 cm deep', () => {
  // the top surface's trailing-edge vertices (chord c = 1) on the right half of the near level, by span
  const te = new Map();
  for (let i = m.runs.near.first; i < m.runs.near.first + m.runs.near.count; i++) {
    const o = i * VF; if (m.data[o + 6] !== SLOT.film || m.data[o + 8] !== 1 || m.data[o + 7] < 0) continue;
    te.set(m.data[o + 7].toFixed(5), [m.data[o + 7], m.data[o], m.data[o + 2]]);
  }
  const P = [...te.values()].sort((a, b) => a[0] - b[0]);
  assert.ok(P.length > 8 * HANG.battens, `${P.length} trailing-edge vertices`);
  let worst = 0, deep = 0;
  for (let k = 1; k < P.length - 1; k++) {
    const f = (P[k][0] * HANG.battens) % 1;
    if (Math.min(f, 1 - f) < 1e-3 || P[k][0] > 0.97) continue;   // a batten's tip (the cloth's soft point) or the tip's closure
    const a = Math.atan2(P[k][2] - P[k - 1][2], P[k][1] - P[k - 1][1]), b = Math.atan2(P[k + 1][2] - P[k][2], P[k + 1][1] - P[k][1]);
    worst = Math.max(worst, Math.abs(b - a) * 180 / Math.PI);
  }
  // the scallop's depth mid-bay: the chord there short of the straight line between its two batten tips
  const bay = P.filter((p) => p[0] >= 3 / HANG.battens - 1e-6 && p[0] <= 4 / HANG.battens + 1e-6), A = bay[0], B = bay.at(-1);
  for (const p of bay) deep = Math.max(deep, (A[2] + (B[2] - A[2]) * (p[1] - A[1]) / (B[1] - A[1])) - p[2]);
  assert.ok(worst < 8, `${worst.toFixed(1)}° of turn at a trailing-edge vertex`);
  assert.ok(deep > 0.015 && deep < 0.04, `the scallop ${(deep * 100).toFixed(1)} cm deep`);
});

test('the pilot\'s sail shade: the shader\'s batten edge and its JS mirror are one rule (a soft edge, the same thresholds)', () => {
  const g = PILOT_LIGHT_WGSL.match(/k \*= mix\(0\.25, 1\.0, smoothstep\(([\d.]+), ([\d.]+), bd\)\);/);
  assert.ok(g, 'the shader\'s batten line');
  const [lo, hi] = [+g[1], +g[2]], u = 3 / HANG.battens, half = HANG.spanM / 2, at = (bd) => sailTransmit([u * half + bd, 0, 0.3], [0, 1, 0])[0];
  const open = at(0.1);
  assert.ok(Math.abs(at(0) / open - 0.25) < 1e-3 && Math.abs(at(lo) / open - 0.25) < 1e-3, 'full shade on the batten');
  assert.ok(Math.abs(at(hi + 1e-4) / open - 1) < 1e-3, 'none past the edge');
  assert.ok(Math.abs(at((lo + hi) / 2) / open - 0.625) < 1e-3, `half way at the edge's middle: ${(at((lo + hi) / 2) / open).toFixed(3)}`);
});

test('the nose cone caps the nose plate and the keel pocket closes round the keel aft of the sail, both cloth, at the near level', () => {
  const N = m.runs.near; let cone = false, pocket = false;
  const rootTE = leZ(0) + chordAt(0);
  for (let i = N.first; i < N.first + N.count; i++) {
    const x = m.data[i * VF], y = m.data[i * VF + 1], z = m.data[i * VF + 2], sl = m.data[i * VF + 6];
    if (sl === SLOT.dacronLE && Math.abs(x) < 0.03 && z < HANG.noseZ - 0.05 && Math.abs(y - HANG.keelY) < 0.05) cone = true;
    if (sl === SLOT.dacronTE && Math.abs(x) < 0.05 && z > rootTE + 0.3 && z < HANG.noseZ + HANG.keelM + 0.02) pocket = true;
  }
  assert.ok(cone, 'a cone ahead of the nose plate');
  assert.ok(pocket, 'a pocket along the keel behind the sail');
});

test('the wing\'s construction reads at a clip\'s range: the X-ply\'s fibres a few pixels apart at 5 m, the tension wrinkles and the pod\'s folds steep enough to shade', () => {
  const px5 = 5 * 2 * Math.tan(25 * Math.PI / 180) / 720;   // a pixel at 5 m (720 px, 50°)
  assert.ok(XPLY.pitchM / px5 >= 8 && XPLY.wM >= px5 / 3 && XPLY.dark >= 0.5, `X-ply ${(XPLY.pitchM / px5).toFixed(1)} px apart`);
  // a scrim's diamond (a few centimetres: Wills Wing's X-ply), never a coarse lattice across the panel: many diamonds across a 1.5 m panel
  assert.ok(XPLY.pitchM >= 0.03 && XPLY.pitchM <= 0.15 && 1.5 / XPLY.pitchM >= 10, `the diamond ${XPLY.pitchM} m`);
  const noseSpacing = (1 * Math.PI / 2) / WRINKLE.noseN;   // at 1 m from the nose
  assert.ok(noseSpacing > 0.04 && noseSpacing < 0.15 && WRINKLE.m >= 0.002 && WRINKLE.m <= 0.008, `nose wrinkles ${noseSpacing.toFixed(3)} m apart`);
  assert.ok(WRINKLE.lower >= 0.4 && WRINKLE.lower <= 1, 'the lower skin wrinkled too (seen from under the wing), a little less');
  assert.ok(2 * Math.PI * POD_FOLD.m / POD_FOLD.waveM >= 0.4 && POD_FOLD.cavity >= 0.2, 'the folds\' slope and their troughs\' shade');
});

test('the pod\'s folds: rings of bunched cloth at the waist and behind the knees, none at the shoulders or the tail; its near skin in rows a few centimetres apart, so the folds move its outline', () => {
  const fold = (z, a = 0) => wgslScope(GLIDER_WGSL(''), 'fn podFold(').lets(['ang', 'waist', 'ring'], { p: { x: 0.2 * Math.cos(a), y: 0.2 * Math.sin(a) - 0.12, z }, gn: () => 0.5, atan2: Math.atan2 });
  assert.ok(fold(POD_FOLD.waistZ).waist > 0.95 && fold(-0.45).waist < 0.05 && fold(1.45).waist < 0.05, 'the folds at the waist, gone at the shoulders and the tail');
  let lo = Infinity, hi = -Infinity; for (let z = 0; z < 0.25; z += 0.005) { const r = fold(z).ring; lo = Math.min(lo, r); hi = Math.max(hi, r); }
  assert.ok(lo < -0.8 && hi > 0.8, `a full ring of folds across the waist: ${lo.toFixed(2)} … ${hi.toFixed(2)}`);
  assert.ok(POD_FOLD.lumpM >= 0.008 && POD_FOLD.lumpM <= 0.03, 'slack lumps a centimetre or two: the outline breaks, the body still reads');
  // the near pod's rows along z between the waist and the knees: the folds' wavelength needs a row every POD_FOLD.waveM / 2 at most
  const zs = new Set(); const R = m.runs.near;
  for (let i = R.first; i < R.first + R.count; i++) if (m.data[i * VF + 6] === SLOT.pod) zs.add(+m.data[i * VF + 2].toFixed(4));
  const rows = [...zs].filter((z) => z > POD[3].z && z < POD[10].z).sort((a, b) => a - b);
  let gap = 0; for (let i = 1; i < rows.length; i++) gap = Math.max(gap, rows[i] - rows[i - 1]);
  assert.ok(POD_SUB >= 2 && gap <= POD_FOLD.waveM / 2, `the rows ${gap.toFixed(3)} m apart at most`);
});

test('the control frame\'s tubes are closed: an end plug at each end of both downtubes and the basetube, never an open cut pipe', () => {
  const F = HANG.frame, R = m.runs.near, ends = [];
  for (const s of [1, -1]) ends.push([s * F.top[0], F.top[1], F.top[2]], [s * F.base[0], F.base[1], F.base[2]]);
  for (const e of ends) {
    let hit = 0;
    for (let i = R.first; i < R.first + R.count; i++) { const o = i * VF; if (m.data[o + 6] === SLOT.fitting && Math.hypot(m.data[o] - e[0], m.data[o + 1] - e[1], m.data[o + 2] - e[2]) < 1e-6) hit++; }
    assert.ok(hit >= 10, `a plug's centre at ${e.map((x) => x.toFixed(2))}: ${hit} fan triangles`);
  }
});

test('a landed wing\'s shadow is soft: never sharper than SHADE.softM, the high wing\'s blur the sun\'s disc as before', () => {
  const out = new Float32Array(SHADE.rec), sun = unit(0.3, 1, 0.2);
  for (const y of [1.5, 3, 10]) { assert.ok(gliderShadow(level(y), sun, flat, [0, y + 5, 15], 0, out)); assert.equal(out[7], Math.fround(SHADE.softM), `${y} m up: the edge ${out[7]} m soft`); }
  assert.ok(SHADE.softM >= 0.25 && SHADE.softM < 0.5 * SHADE.chordM, 'soft, and the planform still reads');
  assert.ok(gliderShadow(level(200), sun, flat, [0, 205, 15], 0, out)); assert.ok(out[7] > 2 * SHADE.softM, `200 m up the sun's disc blurs it more (${out[7].toFixed(2)} m)`);
});

// the sail's case in the solid shader, read in JS (gline: render/gliderLook.js's thin line)
const sailCase = () => wgslScope(GLIDER_WGSL(''), `case ${SLOT.film}u, ${SLOT.dacronLE}u, ${SLOT.dacronTE}u, ${SLOT.under}u: {`);
const gline = (d, w, aa) => { const ww = Math.max(w, aa), k = Math.min(1, Math.max(0, Math.abs(d) / ww)); return (1 - k * k * (3 - 2 * k)) * Math.min(1, w / Math.max(aa, 1e-5)); };

test('the sail from above is one taut sheet: the batten pockets faint lines, each bay flat over the battens\' run and billowing a few degrees only at the trailing edge, a thin hem', () => {
  // the billow's tilt of the normal across the span (rad) at a batten (cos = 1), fully lit
  const slope = (c) => sailCase().expr('let slope = ', { bu: 3, c, lit: 1 });
  assert.equal(slope(0.4), 0, `no tilt over the battens' run: ${slope(0.4).toFixed(3)} rad at 40 % of the chord`);
  assert.ok(slope(1) > 0 && slope(1) < 3 * Math.PI / 180, `the trailing edge's billow ${(slope(1) * 180 / Math.PI).toFixed(1)}°`);
  const pocket = sailCase().expr('let pocketK = ', { top: true, batten: 1 });
  assert.ok(pocket > 0 && pocket <= 0.1, `a batten's pocket takes ${pocket} of the top's light: a faint line, never a dark rib`);
  const hem = (c) => sailCase().expr('let hemK = ', { c });
  assert.ok(hem(1) > 0 && hem(1) <= 0.08 && hem(0.985) === 0, `the hem ${hem(1)} in the last centimetre only, never a dark rim`);
  assert.ok(WRINKLE.m <= 0.003, `the tension wrinkles ${WRINKLE.m} m: a taut top, never a lumpy one`);
});

test('the sail is cloth millimetres thick: the tip under a centimetre, the double surface a shallow pocket (under 2 % deep, closing by 60 % of the chord), one sheet aft', () => {
  // the tip's closure (the near level's Dacron outboard of the last station): its depth at each chord station
  const N = m.runs.near, tip = new Map(), te = [];
  for (let i = N.first; i < N.first + N.count; i++) {
    const o = i * VF, x = Math.abs(m.data[o]), y = m.data[o + 1], z = m.data[o + 2], sl = m.data[o + 6];
    if (sl === SLOT.dacronTE && x > 4.9) { const k = z.toFixed(3), r = tip.get(k) ?? [Infinity, -Infinity]; tip.set(k, [Math.min(r[0], y), Math.max(r[1], y)]); }
    if (sl <= SLOT.under) te.push([x, y, z]);
  }
  const tipM = Math.max(...[...tip.values()].map(([lo, hi]) => hi - lo));
  assert.ok(tip.size > 5 && tipM > 0 && tipM <= 0.01, `the tip ${(tipM * 1000).toFixed(1)} mm deep`);
  // every sail vertex near a trailing-edge point within a few millimetres of it in height: one sheet, no second skin there
  for (const u of [0.2, 0.5, 0.8]) {
    const p = sailTop(u, 1), near = te.filter((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.06);
    const spread = Math.max(...near.map((q) => q[1])) - Math.min(...near.map((q) => q[1]));
    assert.ok(near.length > 0 && spread < 0.006, `at the trailing edge (u ${u}) ${(spread * 1000).toFixed(1)} mm of sail`);
  }
  let deep = 0;
  for (let u = 0; u <= 0.8; u += 0.05) for (let c = 0.2; c <= 1; c += 0.05) {
    deep = Math.max(deep, (sailTop(u, c * HANG.lower.closeAt)[1] - sailLower(u, c)[1] - 2 * HANG.leR * (1 - c) ** 3) / chordAt(u));
  }
  assert.ok(deep > 0.01 && deep <= 0.02, `the double surface ${(deep * 100).toFixed(1)} % of the chord deep`);
  const L = HANG.lower;
  assert.ok(L.closeAt >= 0.5 && L.closeAt <= 0.6 && L.spanShare <= PANELS.tipS, `the lower surface to ${L.closeAt} of the chord, ${L.spanShare} of the half span`);
  assert.ok(HANG.leR * 2 >= 0.06 && HANG.leR * 2 <= 0.08, `the leading edge's tube ${HANG.leR * 2} m`);
});

test('the light through the sail: the cream glows against the sun, the navy a fifth as much or less; the sky\'s too (a thin sheet); the battens, the keel and the crossbar shadows in it', () => {
  // the share of the sun each panel passes in its brightest channel (transmit × tint): the cream half the sun or more, the navy dark
  const glow = (k, tint) => PANELS.transmit[k] * Math.max(...tint);
  assert.ok(glow('film', PANELS.tint.film) >= 0.45 && glow('te', PANELS.tint.te) >= 0.35, `the cream passes ${glow('film', PANELS.tint.film).toFixed(2)}, ${glow('te', PANELS.tint.te).toFixed(2)}`);
  const navyTip = sailCase().expr('tipP); tr = ', { tr: PANELS.transmit.film, tipP: 1 }) * Math.max(...PANELS.tint.tip);
  const cream = glow('film', PANELS.tint.film), navy = glow('le', PANELS.tint.le);
  assert.ok(navy <= cream / 5 && navyTip <= cream / 5, `the navy passes ${navy.toFixed(3)}, its tip ${navyTip.toFixed(3)}`);
  // a batten's line in the light through the top sheet: dark at its middle, thin (gone 2 cm off it)
  const bat = (bd) => sailCase().expr('if (!low) { back *= ', { bd, aa: 0.002, c: 0.5, seam: 0, gline });
  assert.ok(bat(0) <= 0.3 && bat(0.02) === 1, `the batten ${bat(0).toFixed(2)} at its middle, ${bat(0.02).toFixed(2)} 2 cm off`);
  assert.ok(sailCase().args('col = cloth(', {}, [7])[7] === SAIL_THROUGH.sky && SAIL_THROUGH.sky > 0, 'the sky through the hang glider\'s sail');
  // the cloth's light through it with the sun on the near side (through 0): the far face's sky light (1 here) comes through when sky is on
  const through = (sky) => wgslScope(GLIDER_LOOK_WGSL, 'fn cloth(').expr('col += ', { back: 1, transmit: 0.3, through: 0, sky, n: 0, sunPerp: () => 1, ambientAt: () => 1 });
  assert.ok(Math.abs(through(1) - 0.3 / Math.PI) < 1e-4 && through(0) === 0, `the far face's sky light through the cloth: ${through(1).toFixed(4)}`);
  const shade = (x, z) => sailCase().lets(['xbarK', 'xbar', 'frameShade'], { lp: { x, z }, aa: 0.004, gline }).frameShade;
  const mid = CROSSBAR.x / 2, zMid = CROSSBAR.z0 + (CROSSBAR.z - CROSSBAR.z0) / 2;
  assert.ok(shade(mid, zMid) >= 0.4 && shade(0, 0.6) >= 0.4, `the crossbar ${shade(mid, zMid).toFixed(2)} and the keel ${shade(0, 0.6).toFixed(2)} shade the light through`);
  assert.equal(shade(mid, zMid + 0.3), 0, 'clear of the frame the cloth glows');
  assert.equal(shade(CROSSBAR.x + 0.3, CROSSBAR.z), 0, 'none past the crossbar\'s end');
});
