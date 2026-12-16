// The paraglider's drawing, pure parts (v2/render/paraMesh.js, render/glider.js canopyRows, SHAPES, pilotSunShare, gliderShadow):
// the canopy from its published figures (flat span and area, 45 cells bulging between their ribs, the arc's tips under the centre,
// the projected span, the trailing edge's soft scallop, the coated cloth's satin finish, the cells' mouths), its lines (cascaded from
// the risers to the ribs of the lower skin, the mains first), the brake's pull, the seated
// pilot's pose and hands on the brakes, the swing's rows about the carabiners, the canopy's shade on the pilot and its shadow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARA, LINE, LINE_ROW, LINE_LOOK, RISER_MAILLON, ROOT_CHORD, chordAt, canopyTop, canopyUnder, paraDefl, seatedTargets, PARA_PLANFORM, cellBulge, HARNESS_SIDE } from '../render/paraMesh.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { canopyRows, SHAPES, pilotSunShare, gliderShadow, CANOPY, RISER_LOOK, PARA_HARNESS, GLIDER_WGSL } from '../render/glider.js';
import { PARA_GLOW } from '../render/pilotLight.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { POLARS } from '../sim/glider/polars.js';
import { paraMesh } from './helpers/crafts.mjs';
import { seatedFigure } from '../../tools/gliders/seated_figure.mjs';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const M = paraMesh();

test('the canopy: its flat area and span, the arc\'s tips 2.4 m under the centre, the projected span the flight\'s, finite, its slots', () => {
  let area = 0; for (let i = 0; i < 400; i++) { const s = -1 + (i + 0.5) / 200; area += chordAt(s) * PARA.flatSpanM / 400; }
  near(area, PARA.flatAreaM2, 0.05, 'flat area m²'); near(chordAt(1) / ROOT_CHORD, 0.475, 0.01, 'tip chord share');
  const tip = canopyUnder(1, 0.3), mid = canopyUnder(0, 0.3);
  near(mid[1] - tip[1], 2.4, 0.15, 'tips under the centre m'); near(2 * PARA_PLANFORM[1][0], POLARS.para.spanM, 0.1, 'projected span m');
  near((canopyTop(0, 0.3)[1] + mid[1]) / 2, POLARS.para.wingUpM, 0.2, 'the canopy over the CG at the lift point');
  const slots = new Set(), R = M.runs;
  for (let i = 0; i < R.near.count + R.proxy.count; i++) { for (let k = 0; k < VF; k++) assert.ok(Number.isFinite(M.data[i * VF + k]), 'finite'); slots.add(M.data[i * VF + 6]); }
  for (const s of ['cell', 'cellUnder', 'riser', 'pod', 'chute', 'helmet', 'strap', 'fitting']) assert.ok(slots.has(SLOT[s]), `slot ${s} drawn`);
  assert.ok(M.tris < 12000, `${M.tris} triangles at the near level`);
  assert.ok(R.proxy.first === R.near.count && R.mid.count < R.near.count / 5 && R.far.count < 300, 'the stand-in after the near level; mid and far a fraction');
});

test('each of the 45 cells bulges between its ribs: the top skin stands out mid-cell, flush at the ribs; the trailing edge scallops', () => {
  const w = 2 / PARA.cells;
  for (const k of [10, 22, 30, 35]) {
    const rib = -1 + k * w, midS = rib + w / 2, c = 0.4;
    const out = (s) => { const p = canopyTop(s, c), q = canopyUnder(s, c); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    assert.ok(out(midS) > out(rib) + 0.005 * chordAt(midS), `cell ${k}: ${out(midS).toFixed(3)} mid vs ${out(rib).toFixed(3)} m at the rib`);
    assert.ok(canopyTop(midS, 1)[2] < (canopyTop(rib, 1)[2] + canopyTop(rib + w, 1)[2]) / 2 - 0.01, `cell ${k}: the trailing edge scalloped forward between the ribs`);
    // a soft wave, never a saw: a twelfth of a cell either side of a rib the edge has moved under an eighth of the scallop
    const z = (s) => canopyTop(s, 1)[2] - (canopyTop(rib, 1)[2] + (s - rib) * (canopyTop(rib + w, 1)[2] - canopyTop(rib, 1)[2]) / w);
    for (const e of [-w / 12, w / 12]) assert.ok(Math.abs(z(rib + e)) < PARA.scallopM / 8, `cell ${k}: the edge at its rib ${e > 0 ? 'aft' : 'ahead'} ${(z(rib + e) * 1000).toFixed(1)} mm`);
  }
});

test('the canopy thins and pulls taut toward the tips: a thin tip section, its cells\' bulge flatter than the centre\'s', () => {
  const depth = (s) => { let d = 0; for (let c = 0.05; c < 0.95; c += 0.01) { const p = canopyTop(s, c), q = canopyUnder(s, c); d = Math.max(d, Math.hypot(p[0] - q[0], p[1] - q[1])); } return d / chordAt(s); };
  assert.ok(depth(0.95) < 0.10 && depth(0.95) < 0.62 * depth(0), `the tip ${(depth(0.95) * 100).toFixed(1)} % of its chord deep against the root's ${(depth(0) * 100).toFixed(1)} %`);
  assert.ok(depth(0.5) > 0.8 * depth(0), 'held over the inner span');
  const w = 2 / PARA.cells, bulge = (k) => { const rib = -1 + k * w, mid = rib + w / 2, o = (s) => { const p = canopyTop(s, 0.4), q = canopyUnder(s, 0.4); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    return (o(mid) - (o(rib) + o(rib + w)) / 2) / chordAt(mid) / cellBulge(mid); };
  assert.ok(bulge(43) < 0.55 * bulge(22), `the tip cell's bulge ${(bulge(43) * 1000).toFixed(1)} against the centre's ${(bulge(22) * 1000).toFixed(1)} per mil`);
});

test('the lines: 198, the 26 mains first from the risers\' tops; every line hangs from another or a riser; leaves end on the lower skin\'s ribs', () => {
  const n = M.lines.length / LINE, L = (i) => M.lines.subarray(i * LINE, (i + 1) * LINE);
  assert.equal(n, 198); assert.equal(M.mains, 26);
  const key = (x, y, z) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
  const ends = new Set(); for (let i = 0; i < n; i++) { const l = L(i); ends.add(key(l[4], l[5], l[6])); }
  let leaves = 0;
  for (let i = 0; i < n; i++) {
    const l = L(i), top = Math.abs(l[0]) > 0.2 && l[1] < 1;
    if (i < M.mains) assert.ok(top, `main ${i} starts at a riser's top (${l[0].toFixed(2)}, ${l[1].toFixed(2)})`);
    else assert.ok(ends.has(key(l[0], l[1], l[2])), `line ${i} hangs from another line's end`);
    if (l[7] === 1) {
      leaves++;
      const [s, c] = [l[10], l[11]], p = canopyUnder(s, c);
      near(Math.hypot(p[0] - l[4], p[1] - l[5], p[2] - l[6]), 0, 1e-4, `leaf ${i} on the lower skin`);
    }
    assert.ok(l[5] > l[1] - 0.3, `line ${i} runs up (out to a tip, a little across)`);
  }
  assert.equal(leaves, 2 * (3 * 16 + 8), 'per side: 16 attachments for each of the A, B, C rows and 8 on the trailing edge');
});

test('the brakes: each pulls its own side\'s trailing edge down, nothing ahead of mid-chord, more outboard; the hands come down with them', () => {
  assert.deepEqual(paraDefl(0.5, 0.3, 1, 1), [-0, -0]);
  const r = paraDefl(0.6, 1, 0, 1), l = paraDefl(-0.6, 1, 0, 1);
  assert.ok(r[1] < -0.3 && l[1] === 0, `right brake: right edge ${r[1].toFixed(2)} m, left ${l[1]}`);
  assert.ok(paraDefl(0.8, 1, 0, 1)[1] < paraDefl(0.05, 1, 0, 1)[1], 'more outboard');
  near(Math.hypot(...paraDefl(0.9, 1, 0, 1)), PARA.defl.m * (0.4 + 0.6), 0.02, 'along the section, the full pull at the tip');
  const up = seatedTargets(0, [0, 0]), down = seatedTargets(0, [1, 0]);
  assert.ok(down.hands[0][1] < up.hands[0][1] - 0.3 && down.hands[1][1] === up.hands[1][1], 'the left hand down with the left brake, the right stays');
  const stand = seatedTargets(1);
  assert.ok(stand.feet[0][1] < up.feet[0][1] - 0.3 && Math.abs(stand.feet[0][2]) < 0.1, 'standing for the landing: the feet under the hips');
});

test('the swing\'s rows: none for no swing; the carabiners stay put; the canopy rolls with a turn\'s lead and surges ahead (−z) on the bar', () => {
  const R = canopyRows(null, new Float32Array(12));
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0].forEach((v, i) => near(R[i], v, 1e-9, `identity [${i}]`));
  const at = (rows, p) => [0, 1, 2].map((r) => rows[r * 4] * p[0] + rows[r * 4 + 1] * p[1] + rows[r * 4 + 2] * p[2] + rows[r * 4 + 3]);
  const S = canopyRows({ roll: 0.2, pitch: 0.3 }, new Float32Array(12));
  at(S, PARA.pivot).forEach((v, i) => near(v, PARA.pivot[i], 1e-6, 'the pivot'));
  const top = at(canopyRows({ roll: 0, pitch: 0.2 }, new Float32Array(12)), [0, 7.6, 0]);
  assert.ok(top[2] < -1, `the bar: the canopy ${top[2].toFixed(2)} m ahead`);
  // a right turn (+bank): the frame's roll is −bank; the canopy's lead turns it the same way as more bank
  const right = at(canopyRows({ roll: 0.2, pitch: 0 }, new Float32Array(12)), [0, 7.6, 0]);
  assert.ok(right[0] > 1, `leading into a right turn the canopy swings right of the pilot (${right[0].toFixed(2)} m)`);
});

test('the canopy shades the pilot under a high sun and casts its shadow from 7.6 m up, moved with the canopy when it swings', () => {
  const rows = new Float32Array([1, 0, 0, 0, 0, 1, 0, 100, 0, 0, 1, 0]);
  const sun = { x: 0, y: 1, z: 0 };
  near(pilotSunShare(rows, sun, 0, SHAPES.para), SHAPES.para.transmit, 1e-9, 'the whole pilot under the canopy: only its glow');
  assert.equal(pilotSunShare(rows, { x: 0.9, y: 0.2, z: 0 }, 0, SHAPES.para), 1, 'a low sun from the side: in the sun');
  const out = new Float32Array(28), flat = () => 0;
  assert.ok(gliderShadow(rows, { x: 0, y: 0.9, z: 0.436 }, flat, [0, 100, 20], 0, out, SHAPES.para));
  const a = [...out.slice(12, 24)];
  assert.ok(gliderShadow(rows, { x: 0, y: 0.9, z: 0.436 }, flat, [0, 100, 20], 0, out, SHAPES.para, canopyRows({ roll: 0, pitch: 0.3 }, new Float32Array(12))));
  assert.ok(a.some((v, i) => Math.abs(v - out[12 + i]) > 0.5), 'the swung canopy moves its shadow');
});

test('the lines are colour-coded by row as a maker does (A, B, C, brakes), each line its row\'s from its riser to the canopy, thinner up the cascade', () => {
  const n = M.lines.length / LINE, L = (i) => M.lines.subarray(i * LINE, (i + 1) * LINE), rowAt = [...PARA.rows, 0.99];
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const l = L(i), row = l[8], lvl = l[9]; seen.add(row);
    assert.ok(Number.isInteger(row) && row >= 0 && row <= LINE_ROW.brake, `line ${i}: row ${row}`);
    if (i < M.mains) assert.equal(lvl, 0, `main ${i} at the cascade's foot`); else assert.ok(lvl >= 1, `line ${i} up the cascade`);
    if (l[7] > 0.5) near(l[11], rowAt[row], 1e-6, `leaf ${i}: its row's chord station`);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3], 'all four rows');
  for (let k = 1; k < LINE_LOOK.r.length; k++) assert.ok(LINE_LOOK.r[k] < LINE_LOOK.r[k - 1], 'each level up thinner');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) assert.ok(Math.max(...LINE_LOOK.colour[a].map((x, j) => Math.abs(x - LINE_LOOK.colour[b][j]))) > 0.1, `rows ${a} and ${b} apart`);
  for (const c of LINE_LOOK.colour) assert.ok(lum(c) < 0.35, 'sun-faded, never neon');
});

test('the canopy\'s coated ripstop is satin cloth, not wet plastic: its sky mirror at grazing (render/kayaks.js shadeM) a low sheen; the lower skin matte', () => {
  const mirror = (rough, fabric) => (1 - 0.8 * rough) * (1 - 0.92 * fabric);
  assert.ok(mirror(CANOPY.rough[0], CANOPY.fabric[0]) <= 0.3, `top ${mirror(CANOPY.rough[0], CANOPY.fabric[0]).toFixed(2)}`);
  assert.ok(CANOPY.rough[1] >= CANOPY.rough[0], 'the lower skin no glossier than the top');
});

test('each cell\'s mouth is a rounded opening behind the nose, inside its ribs with its lip, the cell lit inside (never a black dash)', () => {
  const m = CANOPY.mouth;
  assert.ok(m.hw * (1 + m.vary) * (1 + m.shark) * (1 + m.lip) < 0.5, 'the largest mouth\'s lip clear of the ribs');
  // its lip as the shader draws it: a reinforced band just outside the opening (md: the distance in the mouth's own radii), none inside
  // the opening or far from it
  const lip = (md) => wgslScope(GLIDER_WGSL(''), 'let mq = ').lets(['inMouth', 'lip'], { md, me: 0.02, top: false }).lip;
  assert.ok(m.lip >= 0.12 && lip(1 + m.lip / 2) > 0.9 && lip(0.8) < 0.01 && lip(1 + 2 * m.lip) < 0.01, `the lip a band ${m.lip} of the radius wide`);
  assert.ok(m.c - m.hc >= 0 && m.c + m.hc * (1 + m.lip) < 0.06, 'behind the nose, in the first few per cent of the chord');
  assert.ok(m.deep[1] < m.deep[0] && m.deep[1] >= 0.2, `inside: ${m.deep}`);
});

test('each riser\'s top carries its steel maillon where the lines meet it (it swings with the riser); the webbing runs from over the carabiners', () => {
  const N = M.runs.near; let tops = 0;
  for (const sg of [1, -1]) for (const dz of [-0.025, 0.02]) {
    const t = [sg * PARA.riserTop[0], PARA.riserTop[1], PARA.riserTop[2] + dz]; let hit = 0;
    for (let i = N.first; i < N.first + N.count; i++) {
      const o = i * VF;
      if (M.data[o + 6] === SLOT.riser && M.data[o + 7] === RISER_MAILLON && Math.hypot(M.data[o] - t[0], M.data[o + 1] - t[1], M.data[o + 2] - t[2]) < 0.05) hit++;
    }
    if (hit > 0) tops++;
  }
  assert.equal(tops, 4, 'a maillon on all four risers');
  // the maillon's mark only at the tops: the webbing below is webbing (never steel down the riser)
  let web = 0, low = 0;
  for (let i = N.first; i < N.first + N.count; i++) {
    const o = i * VF; if (M.data[o + 6] !== SLOT.riser) continue;
    if (M.data[o + 7] === RISER_MAILLON) { if (M.data[o + 1] < PARA.riserTop[1] - 0.08) low++; } else web++;
  }
  assert.ok(web > 0 && low === 0, `${web} webbing vertices; ${low} steel ones down the riser`);
  // the webbing's foot where the shader's bar-tacks count from
  let foot = Infinity;
  for (let i = N.first; i < N.first + N.count; i++) { const o = i * VF; if (M.data[o + 6] === SLOT.riser && M.data[o + 7] !== RISER_MAILLON) foot = Math.min(foot, M.data[o + 1]); }
  near(foot, PARA.pivot[1] + RISER_LOOK.foot, 0.005, 'the webbing\'s foot over the carabiners m');
});

test('the risers\' bar-tacks are a few narrow stitches a shade over the webbing where its loops are sewn, soft and short of its edges: never pale full-width bands up the riser', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const gline = (d, w, aa) => { const ww = Math.max(w, aa); const k = Math.min(1, Math.max(0, Math.abs(d) / ww)); return (1 - k * k * (3 - 2 * k)) * Math.min(1, w / Math.max(aa, 1e-5)); };
  const tack = (y, c = 0, aa = 0.0005) => wgslScope(GLIDER_WGSL(''), `case ${SLOT.riser}u: {`).lets(['inM', 'tack'], { lp: { y }, v: { uc: { y: c } }, aa, gline }).tack;
  const y0 = PARA.pivot[1] + RISER_LOOK.foot, y1 = PARA.riserTop[1];
  // up the riser: count the stitches and measure each one's width along it where it shows (over half its strength)
  const runs = []; let on = null;
  for (let y = y0; y <= y1; y += 0.0002) { const t = tack(y); if (t > 0.5 && on === null) on = y; if (t <= 0.5 && on !== null) { runs.push(y - on); on = null; } }
  if (on !== null) runs.push(y1 - on);
  assert.ok(runs.length >= 2 && runs.length <= 4, `${runs.length} bar-tacks up the ${((y1 - y0) * 100).toFixed(0)} cm riser: a few at its sewn ends, never a stripe every few cm`);
  assert.ok(Math.max(...runs) <= 0.004, `each stitch ${(Math.max(...runs) * 1000).toFixed(1)} mm along the webbing: a narrow line, never a band`);
  // the stitch's own spot: short of the webbing's edges, its edge soft (a few mm from its middle it is fading, not full)
  const at = y0 + RISER_LOOK.tackIn[0];
  assert.ok(tack(at) > 0.9 && tack(at, 0.95) < 0.05, `the stitch across ${tack(at).toFixed(2)} in the middle, ${tack(at, 0.95).toFixed(2)} at the edge`);
  const half = tack(at + RISER_LOOK.tackW / 2);
  assert.ok(half > 0.2 && half < 0.8, `its edge soft: ${half.toFixed(2)} half its width out`);
  // its thread a shade over the webbing, never a pale grey
  const r = lum(RISER_LOOK.tack) / lum(RISER_LOOK.web);
  assert.ok(r > 1.2 && r < 2.2 && lum(RISER_LOOK.tack) < 0.09, `the thread lum ${lum(RISER_LOOK.tack).toFixed(3)}, ${r.toFixed(2)}x the webbing's`);
});

test('the seated harness reads as cloth kit, never a toy\'s plastic: its Cordura a dark navy and the airbag a navy-charcoal a shade apart, both matte, the piping a welt, the reserve\'s handle on the seat\'s side', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  assert.ok(lum(PARA_HARNESS.seat) >= 0.015 && lum(PARA_HARNESS.seat) < 0.04 && PARA_HARNESS.seat[2] > 1.8 * PARA_HARNESS.seat[0], `the Cordura a dark navy (lum ${lum(PARA_HARNESS.seat).toFixed(3)}), never a pale grey slab`);
  assert.ok(lum(PARA_HARNESS.airbag) >= 0.02 && PARA_HARNESS.airbag[2] > 1.3 * PARA_HARNESS.airbag[0] && sat(PARA_HARNESS.airbag) < sat(PARA_HARNESS.seat), 'the airbag a greyer navy-charcoal');
  assert.ok(sat(PARA_HARNESS.airbag) < 0.4, `a faded dye, never a saturated blue: ${sat(PARA_HARNESS.airbag).toFixed(2)}`);
  assert.ok(lum(PARA_HARNESS.pipe) < lum(PARA_HARNESS.seat) && PARA_HARNESS.seam < 1 && lum(PARA_HARNESS.handleC) > 4 * lum(PARA_HARNESS.seat), 'the piping and the seams darker welts, never pale; the handle reads');
  assert.ok(lum(PARA_HARNESS.handleC) < 0.15, `the handle a worn webbing loop, never a pale plastic tag: lum ${lum(PARA_HARNESS.handleC).toFixed(3)}`);
  for (const bag of [true, false]) {
    const sh = wgslScope(GLIDER_WGSL(''), '// the paraglider\'s seated harness (PARA_HARNESS)').args('shadeM(', { bag, handle: 0, mix: (a, b, t) => a + (b - a) * t, select: (a, b, c) => (c ? b : a) }, [3, 5, 6]);
    assert.ok(sh[3] >= 0.9 && sh[5] <= 0.15 && sh[6] === 1, `${bag ? 'the airbag' : 'the seat and the back'} matte cloth: rough ${sh[3]}, sheen ${sh[5]}, fabric ${sh[6]}`);
  }
  const h = PARA_HARNESS.handle; assert.ok(h[0] > -0.36 && h[0] < 0.17 && Math.abs(h[1] + 0.15) < 0.05, 'the handle on the seat cushion\'s side');
});

test('the harness\'s shape: the airbag one rounded cushion under the seat and behind the hips (no horn up the back), the back protector padded and webbed, the seat\'s front a rounded bolster', () => {
  const N = M.runs.near, pts = (slot) => { const out = []; for (let i = N.first; i < N.first + N.count; i++) { const o = i * VF; if (M.data[o + 6] === slot) out.push([M.data[o], M.data[o + 1], M.data[o + 2]]); } return out; };
  const bag = pts(SLOT.chute), shell = pts(SLOT.pod), web = pts(SLOT.strap);
  // the airbag: its top no higher than just over the hips (y 0 at the hips), its back end a hand's width or so behind the back
  // protector, never a scoop sweeping up behind it; under the seat it grows out of the shell's floor (its top inside the cushion)
  const top = Math.max(...bag.map((p) => p[1])), aft = Math.max(...bag.map((p) => p[2])), backZ = Math.max(...shell.filter((p) => Math.abs(p[1] - 0.1) < 0.03).map((p) => p[2]));
  assert.ok(top < 0.06, `the airbag's top ${top.toFixed(3)} m over the hips`);
  assert.ok(aft - backZ < 0.15 && aft < 0.33, `its back end ${aft.toFixed(3)} m aft, ${(aft - backZ).toFixed(3)} m behind the back protector`);
  const under = bag.filter((p) => p[2] > -0.1 && p[2] < 0.0), floor = Math.min(...shell.filter((p) => p[2] > -0.1 && p[2] < 0.0 && Math.abs(p[0]) < 0.1).map((p) => p[1]));
  assert.ok(Math.max(...under.map((p) => p[1])) > floor, 'the airbag\'s top tucked inside the seat\'s cushion');
  // its back end blunt: 2 cm in from its end it is still a third of its full depth deep
  const depthAt = (z) => { const s = bag.filter((p) => Math.abs(p[2] - z) < 0.006); return Math.max(...s.map((p) => p[1])) - Math.min(...s.map((p) => p[1])); };
  const full = Math.max(...[-0.1, 0, 0.1].map(depthAt));
  assert.ok(depthAt(aft - 0.02) > full / 3, `its end ${depthAt(aft - 0.02).toFixed(3)} m deep against ${full.toFixed(3)} m: a dome, never a tip`);
  // the back protector: its pillow swells the middle of the back out past its edges; two straps run down it
  const backAt = (x) => Math.max(...shell.filter((p) => Math.abs(p[1] - 0.2) < 0.03 && Math.abs(p[0] - x) < 0.02).map((p) => p[2]));
  assert.ok(backAt(0) - backAt(0.16) > 0.02, `the pillow ${((backAt(0) - backAt(0.16)) * 1000).toFixed(0)} mm proud of the back's edges`);
  for (const sg of [1, -1]) {
    const run = web.filter((p) => Math.abs(p[0] - sg * 0.105) < 0.025 && p[2] > 0.15 && p[1] > -0.05 && p[1] < 0.35);
    assert.ok(run.length > 20, `the back's webbing on side ${sg}: ${run.length} points`);
  }
  // the seat's front: a roll (its front a few cm deep, not a board's edge) whose middle runs ahead of its corners
  const fz = Math.min(...shell.map((p) => p[2])), front = shell.filter((p) => p[2] < fz + 0.04 && Math.abs(p[0]) < 0.05), fy = front.map((p) => p[1]);
  assert.ok(Math.max(...fy) - Math.min(...fy) > 0.04, `the front edge rolled over ${((Math.max(...fy) - Math.min(...fy)) * 1000).toFixed(0)} mm`);
  const cornerZ = Math.min(...shell.filter((p) => Math.abs(Math.abs(p[0]) - 0.15) < 0.01 && p[1] < -0.1).map((p) => p[2]));
  assert.ok(cornerZ - fz > 0.02, `the front's middle ${((cornerZ - fz) * 1000).toFixed(0)} mm ahead of its corners: rounded in plan`);
});

test('the harness\'s webbing (the leg loops, the back\'s and shoulder straps) is dark nylon a shade off its navy Cordura, matte, its edges rolled darker: never a pale band on the pilot', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const W = (c) => wgslScope(GLIDER_WGSL(''), `case ${SLOT.strap}u: {`).lets(['webC', 'webShade'], { v: { uc: { y: c } } });
  const mid = W(0), edge = W(1);
  assert.ok(lum(mid.webC) < lum(PARA_HARNESS.seat) && lum(mid.webC) > 0.4 * lum(PARA_HARNESS.seat), `the webbing lum ${lum(mid.webC).toFixed(3)} against the Cordura's ${lum(PARA_HARNESS.seat).toFixed(3)}`);
  assert.ok(mid.webC[2] > 1.4 * mid.webC[0], 'a navy cast, as the harness');
  assert.ok(mid.webShade === 1 && edge.webShade < 0.7 && W(0.75).webShade > edge.webShade, `its middle full, its edges rolled to ${edge.webShade.toFixed(2)}`);
  const sh = wgslScope(GLIDER_WGSL(''), `case ${SLOT.strap}u: {`).args('shadeM(', {}, [3, 5, 6]);
  assert.ok(sh[3] >= 0.85 && sh[5] <= 0.2 && sh[6] === 1, `matte cloth: rough ${sh[3]}, sheen ${sh[5]}, fabric ${sh[6]}`);
});

test('the harness fits the seated pilot (tools/gliders/seated_figure.mjs): no shell, airbag or webbing sunk in the figure; the seat\'s rolled front clears the calves; each leg loop flush round its thigh', async () => {
  const F = await seatedFigure(), N = M.runs.near;
  // the figure cut by the plane through the point across axis a (2: z, its sections; 1: y, its plan), as 2-D segments in the other two
  const cuts = new Map(), cut = (a, v) => {
    const key = `${a}:${Math.round(v * 2000)}`; if (cuts.has(key)) return cuts.get(key);
    const [i, j] = a === 2 ? [0, 1] : [0, 2], out = [];
    for (const t of F.tris) {
      const s = [];
      for (let e = 0; e < 3; e++) { const A = t[e], B = t[(e + 1) % 3]; if ((A[a] - v) * (B[a] - v) < 0) { const f = (v - A[a]) / (B[a] - A[a]); s.push([A[i] + f * (B[i] - A[i]), A[j] + f * (B[j] - A[j])]); } }
      if (s.length === 2) out.push(s);
    }
    cuts.set(key, out); return out;
  };
  // inside: an odd count of the outline's edges across the ray toward +x and across the one toward −x (both: the bridged cloth in the
  // crotch leaves a seam in the outline that one ray alone miscounts); off: the distance to the outline
  const at = (p, a) => {
    const v = Math.round(p[a] * 2000) / 2000 + 1e-6, q = a === 2 ? [p[0], p[1]] : [p[0], p[2]]; let n = 0, m = 0, d = Infinity;
    for (const [A, B] of cut(a, v)) {
      if ((A[1] > q[1]) !== (B[1] > q[1])) { if (q[0] < A[0] + (q[1] - A[1]) * (B[0] - A[0]) / (B[1] - A[1])) n++; else m++; }
      const e = [B[0] - A[0], B[1] - A[1]], t = Math.max(0, Math.min(1, ((q[0] - A[0]) * e[0] + (q[1] - A[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1)));
      d = Math.min(d, Math.hypot(q[0] - A[0] - t * e[0], q[1] - A[1] - t * e[1]));
    }
    return { inside: n % 2 === 1 && m % 2 === 1, off: d };
  };
  const pts = (slot) => { const out = []; for (let i = N.first; i < N.first + N.count; i++) { const o = i * VF; if (M.data[o + 6] === slot) out.push([M.data[o], M.data[o + 1], M.data[o + 2]]); } return out; };
  // (a few millimetres the cloth gives: where a leg loop's inner edge meets the crotch's bridged cloth, render/kayaks.js kitBridgeM)
  for (const s of ['pod', 'chute', 'strap']) {
    const sunk = pts(SLOT[s]).filter((p) => { const q = at(p, 2); return q.inside && q.off > 0.003; });
    assert.equal(sunk.length, 0, `${s}: ${sunk.length} points sunk in the pilot, e.g. ${JSON.stringify(sunk.slice(0, 3).map((p) => p.map((x) => +x.toFixed(3))))}`);
  }
  // the seat's front under the knees: a centimetre or more clear of the legs hanging past it, seen in plan
  const front = pts(SLOT.pod).filter((p) => p[2] < -0.25 && p[1] < -0.12), gap = Math.min(...front.map((p) => (at(p, 1).inside ? -1 : at(p, 1).off)));
  assert.ok(front.length > 20 && gap >= 0.01, `the seat's front ${(gap * 1000).toFixed(0)} mm from the calves`);
  // the leg loops: every point of the webbing near the thigh's outline (its inner face on the trousers, its outer face and edges a few
  // millimetres out), none sunk in it (above), round the whole thigh
  const { c } = HARNESS_SIDE.loop, loop = pts(SLOT.strap).filter((p) => Math.abs(p[2] - c[2]) < 0.02 && Math.hypot(Math.abs(p[0]) - c[0], p[1] - c[1]) < 0.14);
  const offs = loop.map((p) => at(p, 2).off), round = new Set(loop.map((p) => Math.round(4 * Math.atan2(p[1] - c[1], Math.abs(p[0]) - c[0]) / Math.PI)));
  assert.ok(loop.length > 100 && round.size >= 8 && Math.max(...offs) < 0.016, `${loop.length} loop points round ${round.size} eighths, at most ${(Math.max(...offs) * 1000).toFixed(1)} mm off the thigh`);
});

test('the pilot sits in the harness, not on a chair: side panels wrap each hip from the back protector to the seat\'s front and up to the carabiner; leg loops round the thighs', () => {
  const N = M.runs.near, side = { 1: { lo: 9, hi: -9, n: 0 }, [-1]: { lo: 9, hi: -9, n: 0 } }; let loops = 0;
  for (let i = N.first; i < N.first + N.count; i++) {
    const o = i * VF, x = M.data[o], y = M.data[o + 1], z = M.data[o + 2], s = M.data[o + 6];
    if (s === SLOT.pod && Math.abs(x) >= 0.18 && z > -0.2 && z < 0.2) { const k = side[Math.sign(x)]; k.n++; k.lo = Math.min(k.lo, y); k.hi = Math.max(k.hi, y); }
    if (s === SLOT.strap && Math.abs(Math.hypot(Math.abs(x) - HARNESS_SIDE.loop.c[0], y - HARNESS_SIDE.loop.c[1]) - HARNESS_SIDE.loop.r) < 0.02 && Math.abs(z - HARNESS_SIDE.loop.c[2]) < 0.02) loops++;
  }
  for (const sg of [1, -1]) {
    const k = side[sg];
    assert.ok(k.n > 20 && k.lo < -0.1 && k.hi > PARA.pivot[1] - 0.06, `side ${sg}: ${k.n} points from ${k.lo.toFixed(2)} to ${k.hi.toFixed(2)} m`);
  }
  assert.ok(loops >= 40, `${loops} leg loop points`);
  const st = seatedTargets(0); assert.ok(HARNESS_SIDE.loop.c[0] - Math.abs(st.feet[0][0]) < 0.05, 'each loop on its own leg');
});

test('each cell its own: the mouths sized and placed apart cell by cell, the top skin\'s bulge apart, the dye lots apart; the centre panel whole cells, the main cloth, the tips', () => {
  const mk = (cell) => wgslScope(GLIDER_WGSL(''), 'let mk = ').lets(['mk'], { ch2: ((Math.sin(cell * 7.3) * 43758.5) % 1 + 1) % 1 }).mk;
  const ks = [0, 1, 2, 3, 4, 5].map(mk);
  assert.ok(Math.max(...ks) - Math.min(...ks) > 0.1 && Math.max(...ks) <= 1 + CANOPY.mouth.vary + 1e-9 && Math.min(...ks) >= 1 - CANOPY.mouth.vary - 1e-9, `mouth sizes ${ks.map((k) => k.toFixed(2))}`);
  const b = Array.from({ length: PARA.cells }, (_, c) => cellBulge(-1 + (2 * c + 0.5) / PARA.cells));
  assert.ok(Math.max(...b) - Math.min(...b) > 0.3 && Math.max(...b) <= 1 + PARA.bulgeVary && Math.min(...b) >= 1 - PARA.bulgeVary, `bulges ${Math.min(...b).toFixed(2)} … ${Math.max(...b).toFixed(2)}`);
  const w = 2 / PARA.cells; assert.equal(cellBulge(-1 + w * 3.1), cellBulge(-1 + w * 3.9), 'one bulge across a cell');
  assert.ok(CANOPY.lot > 0.02 && CANOPY.lot < 0.12, 'dye lots a few per cent apart');
  // the cloth's colour by span, as the shader picks it: the centre panel over the middle cells, the main cloth, the tips past their seam
  const dye = (au) => wgslScope(GLIDER_WGSL(''), 'case ' + SLOT.cell + 'u').expr('var alb = ', { au });
  const close = (a, b) => a.every((x, k) => Math.abs(x - b[k]) < 1e-4);
  assert.ok(close(dye(0), CANOPY.centre) && close(dye(0.4), CANOPY.main) && close(dye(0.85), CANOPY.tip), `${dye(0)} | ${dye(0.4)} | ${dye(0.85)}`);
  const edge = (CANOPY.centreS + 1) * PARA.cells / 2;
  assert.ok(Math.abs(edge - Math.round(edge)) < 1e-9, `the centre panel ends on a rib (${edge})`);
  assert.equal(Math.round(2 * CANOPY.centreS * PARA.cells / 2), 5, 'five centre cells');
});

test('the lines read at a clip\'s range: each level keeps a share of its pixel however far (the mains most), as the shader draws it; the hang glider\'s wires their true width', () => {
  for (let k = 1; k < 3; k++) assert.ok(LINE_LOOK.minCover[k] < LINE_LOOK.minCover[k - 1], 'the uppers lighter than the mains');
  assert.ok(LINE_LOOK.minCover[0] <= 0.5 && LINE_LOOK.minCover[2] >= 0.1, 'a line, never a cable');
  const weight = (w, row, lvl) => wgslScope(GLIDER_WGSL(''), '@fragment fn fsWire(').lets(['least', 'weight'], { v: { w, row, lvl } }).weight;
  assert.ok(Math.abs(weight(0.02, 0, 0) - LINE_LOOK.minCover[0]) < 1e-6 && Math.abs(weight(0.02, 2, 2) - LINE_LOOK.minCover[2]) < 1e-6, 'a far line keeps its weight');
  assert.ok(Math.abs(weight(0.02, -1, 0) - 0.02) < 1e-9, 'a wire its true width');
  assert.equal(weight(2, 1, 1), 1, 'a near line whole');
});

test('the seated pilot under the canopy: lit by its cloth glowing down, a share of the sun', () => {
  const lum = 0.2126 * PARA_GLOW[0] + 0.7152 * PARA_GLOW[1] + 0.0722 * PARA_GLOW[2];
  assert.ok(lum > 0.02 && lum < CANOPY.transmit, `a fill, never a second sun: ${lum.toFixed(3)}`);
});
