// The sailplane's pilot as a person in a real glider (v2/render/sailplaneMesh.js SEAT, SEAT_BACK, CANOPY; render/glider.js fsGlass,
// SAIL_GEAR; render/gliderPilot.js HEAD): reclined deep in the seat, so over the sills only the head, the shoulders and the harness show;
// the head against the headrest, the parachute pack and the seat's shell behind the back; the canopy close over the head; the acrylic's
// two faces and its own Fresnel; the wheels retracted into the fuselage in flight, the doors' seams round their bays; the head's ears,
// stubble and the throat's shade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSailMesh, bodyAt, bulgeAt, sailTargets, seatPt, SEAT, SEAT_BACK, SEAT_PART, CANOPY, WHEELS } from '../render/sailplaneMesh.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { GLIDER_WGSL, SAIL_GEAR, SAIL_GLASS } from '../render/glider.js';
import { pilotSkinWgsl, PILOT_LOOK, HEAD, earAt, SUIT, SEAT_HARNESS } from '../render/gliderPilot.js';
import { parseKayakAsset, CLASSES } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const M = buildSailMesh(), W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const rig = createFigureRig(asset.json, createClips(asset)), B = asset.json.bones, sex = PILOT_LOOK.o.sex;
const part = asset.json.parts.find((p) => p.name === sex);
const pal = new Float32Array(67 * 12); rig.pose(sex, sailTargets(), pal, 0);
// the posed figure: each vertex's place in the airframe and its bone of most weight
const posed = [];
for (let i = part.firstVertex; i < part.firstVertex + part.vertexCount; i++) {
  const v = asset.vertices.vertex(i), p = [0, 0, 0]; let dom = 0;
  for (let q = 0; q < 4; q++) { if (v.w[q] > v.w[dom]) dom = q; if (!v.w[q]) continue; const o = v.j[q] * 12; for (let r = 0; r < 3; r++) p[r] += v.w[q] * (pal[o + r * 4] * v.p[0] + pal[o + r * 4 + 1] * v.p[1] + pal[o + r * 4 + 2] * v.p[2] + pal[o + r * 4 + 3]); }
  posed.push({ p, bind: v.p, bone: B[v.j[dom]], cls: v.cls });
}
// the fuselage's skin at a point: under 1 inside (its section a superellipse about the centre line)
const inSkin = (p) => { const b = bodyAt(p[2]); return (Math.abs(p[0]) / b.a) ** BODY_E + (Math.abs(p[1] - b.yc) / (p[1] > b.yc ? b.top + bulgeAt(p[2]) : b.low)) ** BODY_E; };
const BODY_E = 2.3;
const lean = SEAT.leanDeg * Math.PI / 180, UP = [0, Math.cos(lean), Math.sin(lean)], AFT = [0, -Math.sin(lean), Math.cos(lean)];
const chest = (p) => { const d = [p[0] - SEAT.hip[0], p[1] - SEAT.hip[1], p[2] - SEAT.hip[2]]; return { along: d[1] * UP[1] + d[2] * UP[2], behind: d[1] * AFT[1] + d[2] * AFT[2] }; };

test('reclined deep in the seat: over the sills only the head, the neck and the shoulders\' tops; the back 40° or more aft of upright', () => {
  const above = posed.filter((q) => q.p[1] > bodyAt(q.p[2]).yc + 0.02 && q.cls !== CLASSES.paddler_hat);
  const low = above.filter((q) => /spine_01|pelvis|thigh|calf/.test(q.bone));
  assert.equal(low.length, 0, `the belly and the hips under the sills: ${low.length} points over`);
  const chestTop = Math.max(...above.filter((q) => q.bone === 'spine_02').map((q) => q.p[1] - bodyAt(q.p[2]).yc));
  assert.ok(chestTop < 0.1, `a little of the chest over the sills: ${(chestTop * 100).toFixed(1)} cm`);
  const shoulders = ['upperarm_l', 'upperarm_r'].map((n) => posed.find((q) => q.bone === n && Math.abs(q.bind[0]) > 0.2));
  // the back's line from the hip to the neck's base, against the airframe's up
  const neck = posed.filter((q) => q.bone === 'neck_01'), ny = neck.reduce((s, q) => s + q.p[1], 0) / neck.length, nz = neck.reduce((s, q) => s + q.p[2], 0) / neck.length;
  const back = Math.atan2(nz - SEAT.hip[2], ny - SEAT.hip[1]) * 180 / Math.PI;
  assert.ok(back >= 40 && back <= 60, `the back ${back.toFixed(1)}° aft of upright`);
  assert.ok(shoulders.every(Boolean));
});

test('the canopy close over the head (4 to 12 cm of air over the cap), the body inside the fuselage\'s skin', () => {
  let gap = Infinity;
  for (const q of posed) { if (q.p[1] < 0) continue; const b = bodyAt(q.p[2]); gap = Math.min(gap, b.yc + b.top + bulgeAt(q.p[2]) - q.p[1]); }
  assert.ok(gap > 0.04 && gap < 0.12, `${(gap * 100).toFixed(1)} cm over the cap`);
  let worst = 0; for (const q of posed) if (q.p[1] < bodyAt(q.p[2]).yc) worst = Math.max(worst, inSkin(q.p));
  assert.ok(worst < 1, `nothing through the belly or the sides (${worst.toFixed(3)})`);
});

test('what the pilot lies against: the parachute pack between the back and the seat\'s shell, the headrest at the back of the head; all inside the fuselage, drawn near only', () => {
  const seat = []; const R = M.runs;
  for (let i = R.near.first; i < R.near.first + R.near.count; i++) { const o = i * VF; if (M.data[o + 6] === SLOT.seat) seat.push({ p: [M.data[o], M.data[o + 1], M.data[o + 2]], u: M.data[o + 7] }); }
  for (const r of ['mid', 'far']) for (let i = R[r].first; i < R[r].first + R[r].count; i++) assert.notEqual(M.data[i * VF + 6], SLOT.seat, `not at the ${r} level`);
  for (const k of ['shell', 'chute', 'rest', 'post']) assert.ok(seat.some((s) => s.u === SEAT_PART[k]), `the ${k} drawn`);
  assert.ok(seat.every((s) => inSkin(s.p) < 1), 'inside the skin');
  // the pack on the back: its front behind the back's points over its height, its rear ahead of the shell's front
  const backAt = (a) => { const b = posed.filter((q) => Math.abs(q.p[0]) < 0.12 && /spine/.test(q.bone)).map((q) => chest(q.p)).filter((c) => Math.abs(c.along - a) < 0.03).map((c) => c.behind); assert.ok(b.length > 0, `the back at ${a}`); return Math.max(...b); };
  for (const a of [0.25, 0.4, 0.5]) assert.ok(SEAT_BACK.chute.behind[0] >= backAt(a) - 0.01, `the pack behind the back at ${a}`);
  assert.ok(SEAT_BACK.chute.behind[1] <= SEAT_BACK.shell.behind[0] + 1e-9, 'the shell behind the pack');
  // the headrest's pad within a centimetre of the back of the skull, never into it
  const skull = posed.filter((q) => q.bone === 'Head' && q.bind[1] > 1.65 && q.bind[1] < 1.75 && Math.abs(q.bind[0]) < 0.04).map((q) => chest(q.p))
    .filter((c) => c.along > SEAT_BACK.rest.along[0] && c.along < SEAT_BACK.rest.along[1]);
  const headBack = Math.max(...skull.map((c) => c.behind));
  assert.ok(skull.length > 0 && SEAT_BACK.rest.behind[0] >= headBack - 0.002 && SEAT_BACK.rest.behind[0] - headBack < 0.012, `the pad ${((SEAT_BACK.rest.behind[0] - headBack) * 100).toFixed(1)} cm off the head`);
  const top = seatPt(SEAT_BACK.rest.along[1], SEAT_BACK.rest.behind[1]);
  assert.ok(top[1] > bodyAt(top[2]).yc, 'the headrest shows over the sills behind the head');
});

test('the canopy\'s acrylic: its own Fresnel over Schlick\'s at the bubble\'s mid angles, two faces mirroring, never under the smoked pane\'s floor; a tint over the cockpit', () => {
  const lets = (deg) => { const ci = Math.cos(deg * Math.PI / 180); return wgslScope(W, 'let ci = clamp(abs(dot(n, V))').lets(['ci', 'ct', 'rs', 'rp', 'fa', 'fr2'], { dot: () => ci, n: 0, V: 0 }); };
  const two = (deg) => lets(deg).fr2;
  const schlick = (deg) => 0.04 + 0.96 * (1 - Math.cos(deg * Math.PI / 180)) ** 5;
  const fa = lets(0).fa, plain = 2 * fa / (1 + fa);
  assert.ok(plain > 0.07 && plain < 0.085, `head on ${plain.toFixed(3)}: two faces of 4 %`);
  assert.ok(two(0) === SAIL_GLASS.mirror && SAIL_GLASS.mirror > plain && SAIL_GLASS.mirror <= 0.2, `head on the floor ${two(0)}: the sky reads on the side panes`);
  assert.ok(two(60) > 1.9 * schlick(60), `at 60° ${two(60).toFixed(3)} against one Schlick face's ${schlick(60).toFixed(3)}`);
  assert.ok(two(85) > 0.5 && two(85) < 1, `at grazing a mirror (${two(85).toFixed(2)})`);
  assert.ok(SAIL_GLASS.smoke >= 0.35 && SAIL_GLASS.smoke <= 0.5, 'a smoked pane, the pilot behind it a shade darker');
});

test('the wheels retract into the fuselage in flight (the record\'s gear 0) and stand at the flight\'s foot when down (1); the doors\' seams round each bay', () => {
  const R = M.runs.near, rise = (z, gear) => {
    const S = wgslScope(W, `if (sl == ${SLOT.tyre}u) {`);
    const { nose } = S.lets(['nose'], { pIn: { z } });
    return S.expr('p.y += ', { GI: Array.from({ length: 64 }, () => ({ z: gear })), pIn: { z }, nose });
  };
  let lowDown = Infinity, worstUp = 0, n = 0;
  for (let i = R.first; i < R.first + R.count; i++) {
    const o = i * VF; if (M.data[o + 6] !== SLOT.tyre) continue; n++;
    const p = [M.data[o], M.data[o + 1], M.data[o + 2]];
    assert.equal(rise(p[2], 1), 0, 'down: where the mesh has it');
    lowDown = Math.min(lowDown, p[1]);
    worstUp = Math.max(worstUp, inSkin([p[0], p[1] + rise(p[2], 0), p[2]]));
  }
  assert.ok(n > 0 && Math.abs(lowDown - WHEELS.footY) < 1e-6, 'down, the main wheel\'s foot on the ground line');
  assert.ok(worstUp < 1, `up, every tyre point inside the skin (${worstUp.toFixed(3)})`);
  // the seams: a line on each bay's edge, none on the closed door's middle off its centre line
  const rbox = (p, b, r) => { const q = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - r; };
  const gline = (d, w, aa) => { const ww = Math.max(w, aa); const k = Math.min(1, Math.max(0, Math.abs(d) / ww)); return (1 - k * k * (3 - 2 * k)) * Math.min(1, w / Math.max(aa, 1e-5)); };
  const seam = (x, z) => { const S = wgslScope(W, '// the gear doors\' seams'); S.lets(['dm', 'dn'], { v: { lp: { x, y: -0.4, z } }, vec2f: (a, b) => [a, b], rbox });
    return S.expr('gap = ', { gap: 0, aa: 0.001, gline, vec2f: (a, b) => [a, b], rbox, v: { lp: { x, y: -0.4, z } } }); };
  assert.ok(seam(SAIL_GEAR.door.main[0], WHEELS.main.z) > 0.5 && seam(0.03, WHEELS.main.z + 0.1) === 0, 'the main door\'s edge drawn, its middle clean');
  assert.ok(seam(0, WHEELS.nose.z + SAIL_GEAR.door.nose[1]) > 0.5, 'the nose door\'s edge drawn');
});

test('the capped pilot\'s head: an ear on each side (a rim over a bowl), the stubble on the jaw, the throat in the jaw\'s shade; the hair a dark brown', () => {
  // the ear's rule finds the head's side points and none on the face or the back of the head
  const side = posed.filter((q) => q.bone === 'Head' && earAt(q.bind) < 1);
  assert.ok(side.length >= 4 && side.every((q) => Math.abs(q.bind[0]) > HEAD.ear.x && Math.abs(q.bind[2]) < 0.06), `${side.length} points of the head under the ears`);
  const S = (bp, nS = 'N') => wgslScope(SKIN, 'if (INS[I + 11u].w > 0.5 && v.bp.y > 1.5) {').lets(['ax', 'hw', 'dy', 'dz', 'eu', 'ew', 'ed', 'side', 'onEar'], { v: { bp: { x: bp[0], y: bp[1], z: bp[2] } }, fwidth: () => 0, length: (a) => (Array.isArray(a) ? Math.hypot(...a) : Math.abs(a)), vec2f: (a, b) => [a, b] });
  assert.equal(S([HEAD.ear.x + 0.008, HEAD.ear.y, HEAD.ear.z]).onEar, 1, 'on the ear');
  assert.equal(S([0.0, HEAD.ear.y, 0.1]).onEar, 0, 'not on the face');
  assert.equal(S([HEAD.ear.x + 0.008, HEAD.ear.y + 0.06, HEAD.ear.z]).onEar, 0, 'not over it');
  const stub = (y, z) => { const L = wgslScope(SKIN, '// the stubble (HEAD.stubble)'); return L.lets(['stub'], { v: { bp: { x: 0, y, z } } }).stub; };
  assert.equal(stub(1.62, 0.08), 1, 'the jaw\'s front'); assert.equal(stub(1.70, 0.08), 0, 'not the cheeks under the glasses'); assert.equal(stub(1.62, -0.05), 0, 'not the nape');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(HEAD.hair) < 0.03 && HEAD.hair[0] > HEAD.hair[2], 'dark brown hair');
  assert.ok(lum(HEAD.stubble.shade) < 1 && HEAD.jaw.dark >= 0.25, 'a real shade under the jaw');
});

test('the head\'s and the shirt\'s finishes are applied where the pilot is shaded: the stubble\'s shade, the hair\'s brown, the harness\'s pull on the shirt, the webbing\'s rolled edges', () => {
  const first = (...a) => a[0];
  const stubbed = wgslScope(SKIN, '// the stubble (HEAD.stubble)').expr('alb *= ', { alb: 1, stub: 1, vnoise3: () => 1, v: { bp: 0 }, hw: 0, vec3f: first });
  assert.ok(Math.abs(stubbed - HEAD.stubble.shade[0]) < 1e-9, `the jaw shaded by the stubble (${stubbed})`);
  assert.equal(wgslScope(SKIN, `case ${CLASSES.paddler_hair}u:`).cond('INS[I + 11u].w > 0.5) { let hw = max(length(fwidth(v.bp)), 1e-4); alb = ', { INS: Array.from({ length: 16 }, () => ({ w: 1 })), I: 0 }), true, 'the capped pilot\'s hair');
  const h = wgslScope(SKIN, 'let pull = select(').expr('let h = ', { drape: 0, drapeA: 0, gy: 0, gx: 0, crease: 0, gath: 0, ripple: 0, pull: 1, near: 1 });
  assert.equal(h, +SUIT.pull[0].toFixed(4), 'the harness\'s pull in the shirt\'s folds');
  const web = wgslScope(SKIN, 'let wStitch = ').expr('\n        alb = ', { alb: 0, web: 1, wEdge: 1, wStitch: 0, vec3f: first });
  assert.ok(web < SEAT_HARNESS.web[0] * 0.6, `the webbing's rolled edge darker (${web})`);
});

test('the seat\'s parts each shaded as their own: the parachute pack in Cordura, the headrest, the post, the shell', () => {
  const part = (p) => wgslScope(W, '// the seat (render/sailplaneMesh.js SEAT_BACK)').cond(`part == ${SEAT_PART.chute}u`, { part: p });
  assert.equal(part(SEAT_PART.chute), true); assert.equal(part(SEAT_PART.shell), false);
});
