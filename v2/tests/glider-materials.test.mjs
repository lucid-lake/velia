// The gliders' materials as their shaders compute them (v2/render/glider.js, render/gliderPilot.js, render/pilotLight.js,
// render/sailplaneMesh.js COCKPIT_SUN_WGSL): each read from the shader's own lines (tests/helpers/wgslEval.mjs), a vector's lines one
// channel at a time. The sailplane's polish (the root's mirror of the fuselage, the ailerons on their hinge, the hinge's tape, the
// airbrake's seam), its cockpit (the sills' shade, the tub's moulding, the panel's screen light, the compass glass, the canopy from the
// seat), its pilot (leather gloves, the trousers' creases, the cap's brim, the sky only above the sills), the hang glider's pod and the
// paraglider's cells and its glow on the pilot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, TUB, AIRBRAKE, CANOPY, SAIL_MIRROR, SAIL_AIL, SAIL_TAPE, PANEL, PLACARD, COMPASS_GLASS, SAIL_GLASS, POD_FOLD, POD_CLOTH } from '../render/glider.js';
import { PILOT_LIGHT_WGSL, PARA_GLOW } from '../render/pilotLight.js';
import { pilotSkinWgsl, GLOVE, SUIT, SEAT_ENV, SEAT_HARNESS, PILOT_LOOK, underGlove } from '../render/gliderPilot.js';
import { COCKPIT_SUN_WGSL, COCKPIT_SUN, CANOPY as SAIL_CANOPY, PANEL_POD, bodyAt, chordAt } from '../render/sailplaneMesh.js';
import { PANELS } from '../render/gliderMesh.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const ch = (c) => (...a) => (a.length === 1 ? a[0] : a[c]);   // a vecNf constructor read as its channel c
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('the paraglider\'s canopy glows down on its seated pilot in its dyes\' colour by the sun\'s height, none from a sun under the horizon', () => {
  const glow = (sy, ny, c = 0) => wgslScope(PILOT_LIGHT_WGSL, 'if (para >= 0.0)').expr('skyAdd = ', { groundBounce: () => 0, sunPerp: () => 1, s: { y: sy }, nw: { y: ny }, vec3f: ch(c) });
  assert.ok([0, 1, 2].every((c) => Math.abs(glow(1, 1, c) - PARA_GLOW[c]) < 1e-4), `the canopy's colour on a face turned up: ${glow(1, 1).toFixed(3)}`);
  assert.equal(glow(-0.2, 1), 0, 'no sun, no glow');
  assert.ok(glow(1, -0.5) < 1e-9, 'none on the faces turned to the ground');
  assert.ok(CANOPY.transmit >= 0.25 && PANELS.transmit.film >= 0.35 && PANELS.transmit.te >= 0.25, 'the sun through the cloth the hero of a backlit shot');
});

test('each paraglider cell its own dye lot: the cloth a few per cent apart cell by cell', () => {
  const alb = (ch1) => wgslScope(W, 'let crinkle = 0.04').expr('alb *= ', { crinkle: 0, ch1, rs: 0, rib: 0, seam: 0 });
  const r = alb(1) / alb(0);
  assert.ok(Math.abs(r - (1 + CANOPY.lot / 2) / (1 - CANOPY.lot / 2)) < 1e-9 && r > 1.04, `the lots ${((r - 1) * 100).toFixed(1)} % apart`);
});

test('from under the paraglider each cell\'s lower skin sags up between its ribs, flush at the ribs; the top skin\'s own bulge is the mesh\'s', () => {
  const sag = (fc, top = false) => wgslScope(W, 'let sagH = ').lets(['sagH'], { fc, top, gather: 0 }).sagH;
  assert.ok(Math.abs(sag(0.5) + CANOPY.sagM) < 1e-4 && Math.abs(sag(0)) < 1e-9 && sag(0.5, true) === 0, `${sag(0.5)} m mid-cell`);
});

test('each cell\'s mouth breathes its own: its height apart from its width cell by cell', () => {
  const md = (ch1) => wgslScope(W, 'let mk = ').lets(['mk', 'mc', 'mq', 'md'], { ch1, ch2: 0.5, fc: 0.5, c: CANOPY.mouth.c + CANOPY.mouth.vary * CANOPY.mouth.hc * (ch1 - 0.5) + CANOPY.mouth.hc,
    vec2f: (x, y) => [x, y], length: (a) => Math.hypot(...a) }).md;
  assert.ok(md(0) > 1.2 && md(1) < 0.85, `the same height in a pinched and a breathing cell: ${md(0).toFixed(2)}, ${md(1).toFixed(2)} of its radius`);
});

test('the paraglider\'s and the hang glider\'s pods: the folds uneven (some deep, some gone, never a caterpillar\'s rings), the nylon matte', () => {
  const amp = (g) => { let hi = 0; for (let z = 0; z < POD_FOLD.waveM * 1.5; z += 0.002) hi = Math.max(hi, Math.abs(wgslScope(W, 'fn podFold(').lets(['ang', 'waist', 'ring'],
    { p: { x: 0.2, y: -0.12, z: POD_FOLD.waistZ + z - POD_FOLD.waveM / 2 }, gn: () => g, atan2: Math.atan2 }).ring)); return hi; };
  assert.ok(amp(1) > 4 * amp(0) && amp(0) < 0.3, `the folds' depth runs apart: ${amp(0).toFixed(2)} … ${amp(1).toFixed(2)}`);
  assert.ok(POD_FOLD.sheen <= 0.2, 'no pool float\'s sheen round the outline');
  const gl = (d, w, a) => (1 - Math.min(1, Math.abs(d) / Math.max(w, a))) * Math.min(1, w / a);
  const cs = (x) => wgslScope(W, 'let cseam = ').lets(['cseam'], { lp: { x }, aa: 1e-4, backW: 1, gline: gl }).cseam;
  assert.ok(cs(POD_CLOTH.seamX) === 1 && cs(-POD_CLOTH.seamX) === 1 && cs(0) === 0, 'the back\'s centre panel sewn in along the body');
  const wv = (aa) => wgslScope(W, 'let cseam = ').lets(['cseam', 'weaveP'], { lp: { x: 0, z: 0 }, aa, backW: 0, gline: gl, gn: () => 1, vec2f: (x) => x }).weaveP;
  assert.ok(wv(1e-4) === 0.5 && wv(0.003) === 0, 'the weave up close, gone at a distance');
});

test('the sailplane\'s cockpit tub: dark in the crease where the walls meet the floor and under the sills, the floor\'s middle in the legs\' shade, a bond line under the sills', () => {
  const occ = (ac) => wgslScope(W, 'let occ = ').lets(['occ'], { ac }).occ;
  assert.ok(Math.abs(occ(TUB.floor) - (1 - TUB.crease[0])) < 0.01 && occ(0.5) > 0.99 && Math.abs(occ(1) - (1 - TUB.sill[0])) < 0.01, `${occ(TUB.floor).toFixed(2)}, ${occ(0.5).toFixed(2)}, ${occ(1).toFixed(2)}`);
  const col = (ac) => { const S = wgslScope(W, 'let occ = '); S.lets(['occ'], { ac }); return S.expr('col = ', { shadeM: () => 1, v: { world: 0 }, n: 0, alb: 0, pocket: 0, well: 1, up: 1, ac }); };
  assert.ok(Math.abs(col(0) / col(0.5) - TUB.legs) < 0.02, `the legs' shade: ${(col(0) / col(0.5)).toFixed(2)}`);
  // the tub darkens down from the walls into the floor (TUB.low of the walls' light), never one flat grey
  const depth = (up) => { const S = wgslScope(W, 'let occ = '); S.lets(['occ'], { ac: 0.5 }); return S.expr('col = ', {
    shadeM: () => 1, v: { world: 0 }, n: 0, alb: 0, pocket: 0, well: 0, up, ac: 0.5 }); };
  assert.ok(Math.abs(depth(0) / depth(1) - TUB.low) < 1e-9 && TUB.low < 0.8, `the floor ${(depth(0) / depth(1)).toFixed(2)} of the walls' light`);
  const bond = (ac) => wgslScope(W, 'let occ = ').lets(['bond'], { ac, aa: 1e-4, gline: (d, w, a) => (1 - Math.min(1, Math.abs(d) / Math.max(w, a))) * Math.min(1, w / a) }).bond;
  assert.ok(bond(TUB.bond[0]) > 0.9 && bond(0.6) === 0, 'the bond line just under the sills');
});

test('the airbrake\'s cover a hairline seam, lighter than a hinge\'s gap', () => {
  assert.equal(wgslScope(W, 'let box = ').expr('gap = ', { gap: 0, box: 1, top: true }), AIRBRAKE.dark);
});

test('the sailplane\'s wing root mirrors the fuselage beside it: a ray from the root\'s top inboard meets the fuselage within reach, outboard or up it misses', () => {
  const hit = (p, R) => { const b = bodyAt(p[2]); return wgslScope(W, 'fn sailFuseT(').lets(['ia', 'ih', 'dy', 'A', 'B', 'C', 'disc', 't', 'hit'],
    { p: { x: p[0], y: p[1], z: p[2] }, R: { x: R[0], y: R[1], z: R[2] }, s: { x: b.yc, y: b.a, z: b.top } }).hit; };
  const root = [0.6, 0.12, 0.1], t = hit(root, [-0.95, 0.2, -0.1]);
  assert.ok(t > 0.2 && t < SAIL_MIRROR.reachM, `inboard: ${t.toFixed(2)} m to the fuselage`);
  assert.equal(hit(root, [0.95, 0.2, -0.1]), -1, 'outboard: none');
  assert.equal(hit(root, [0, 1, 0]), -1, 'straight up: the sky');
  assert.equal(hit([4.0, 0.25, 0.3], [-0.98, 0.15, 0]), -1, 'past its reach: none');
});

function sailChord(a) {
  const S = wgslScope(W, 'fn sailChord(');
  S.lets(['brk', 'panel', 'tip'], { a });
  return S.expr('return ');
}

test('both wing surfaces follow the model taper through the break and rounded tip', () => {
  for (let i = 0; i <= 1000; i++) {
    const a = i / 1000;
    assert.ok(Math.abs(sailChord(a) - chordAt(a)) < 1e-6, 'span fraction ' + a);
  }
});

test('a reflected ray at the panel plane or behind it cannot invert the edge filter', () => {
  for (const z of [-1.85, -1.78, -1.33, -0.7]) for (const dz of [-1, -0.1, 0, 0.1, 1]) {
    const S = wgslScope(W, 'fn fsGlass(');
    const { distPanel, blur } = S.lets(['distPanel', 'blur'], { v: { lp: { z } }, ray: { z: dz } });
    assert.ok(distPanel >= 0 && Number.isFinite(distPanel) && blur >= 0.006 && blur <= 0.055);
    if (z <= SAIL_CANOPY.panelZ) assert.equal(distPanel, 0);
  }
});

test('the ailerons turn on their hinge with the roll: the rising wing\'s trailing edge down, the falling wing\'s up, none inboard or ahead of the hinge', () => {
  const at = (x, c, roll) => { const S = wgslScope(W, 'let ca = abs(uc.y)'); const r = S.lets(['ca', 'ua', 'ail', 'dA'], { uc: { x, y: c }, GI: [0, 0, 0, { y: roll }], tan: Math.tan });
    return { dA: r.dA, dy: S.expr('p.y += ', { uc: { x, y: c }, tan: Math.tan, sailChord }) }; };
  const right = at(0.75, 0.95, 1), left = at(-0.75, 0.95, 1);
  assert.ok(Math.abs(right.dA - SAIL_AIL.maxDeg * Math.PI / 180) < 1e-4 && right.dy > 0.01, `the right aileron up on a right roll: ${right.dy.toFixed(3)} m`);
  assert.ok(left.dA < 0 && left.dy < -0.01, 'the left one down');
  assert.equal(at(0.3, 0.95, 1).dA, 0, 'none inboard'); assert.equal(at(0.75, 0.6, 1).dA, 0, 'none ahead of the hinge'); assert.equal(at(0.75, 0.95, 0).dA, 0, 'none without a roll');
});

test('the hinge\'s sealing tape a cooler, greyer white than the gelcoat (a band a chase camera still sees)', () => {
  const env = { gap: 0, bugs: 0, belly: 0, ink: 0, sailMarks: () => 0, v: {}, wing: false, tail: false, au: 0, aa: 0.8, spanPixel: 0.02 };
  const alb = (tape, c) => wgslScope(W, 'let ink = select(0.0, sailLetters').lets(['paint', 'alb'], { ...env, tape, vec3f: ch(c) }).alb;
  assert.ok(alb(1, 2) / alb(1, 0) > alb(0, 2) / alb(0, 0) + 0.02 && alb(1, 1) < 0.95 * alb(0, 1), `the tape ${[0, 1, 2].map((c) => alb(1, c).toFixed(3))}`);
  assert.ok(SAIL_TAPE[2] > SAIL_TAPE[0], 'cool');
});

test('the cockpit in the sills\' shade: lit where the sun climbs in over the sills between the canopy\'s front and rear frames, through the acrylic', () => {
  const lip = SAIL_CANOPY.z0, a = 0.3, mid = (lip + SAIL_CANOPY.z1) / 2;
  const sun = (x, z) => { const r = wgslScope(COCKPIT_SUN_WGSL, 'fn cockpitSun(').lets(['w', 'side', 'fore', 'aft'], { t: 0.3, q: { x, z }, s1: { y: a } }); return r.side * r.fore * r.aft; };
  assert.ok(sun(0, mid) > 0.99 && sun(a + 0.03, mid) === 0 && sun(-a - 0.03, mid) === 0, 'in over the sills only');
  assert.equal(sun(0, lip - 0.05), 0, 'never ahead of the canopy'); assert.equal(sun(0, SAIL_CANOPY.z1 + 0.05), 0, 'nor behind the canopy');
  assert.ok(COCKPIT_SUN.glass > 0.7 && COCKPIT_SUN.glass < 1, 'through the acrylic');
});

test('the pod\'s face: each instrument\'s screws outside its bezel, the placards on the face clear of the instruments, a small black limits card with its red band', () => {
  for (const [, , r] of PANEL_POD.gauges) assert.ok(PANEL.screw * r > r + PANEL_POD.bezelR * 2 + PANEL.screwR, `the screws outside the ${r * 2000} mm bezel`);
  const H = PANEL_POD, onFace = (x, y) => y > H.y0 && (Math.abs(x) / H.half) ** H.e + ((y - H.y0) / (H.top - H.y0)) ** H.e < 1;
  for (const [x, y, w, h] of PANEL.placards) {
    for (const [cx, cy] of [[x - w, y - h], [x + w, y - h], [x - w, y + h], [x + w, y + h]]) assert.ok(onFace(cx, cy), `the placard at ${x}, ${y} on the face`);
    for (const [gx, gy, r] of PANEL_POD.gauges) assert.ok(Math.hypot(Math.max(Math.abs(gx - x) - w, 0), Math.max(Math.abs(gy - y) - h, 0)) > r + PANEL_POD.bezelR, `the placard at ${x}, ${y} clear of the instrument at ${gx}`);
  }
  const lim = PANEL.placards.filter((c) => c[4] === PLACARD.limits);
  assert.ok(lim.length === 1 && lim[0][2] <= 0.045 && lim[0][3] <= 0.035 && PANEL.placards.some((c) => c[4] === PLACARD.warning), 'one limits card, a small one, and a warning card');
  // the limits card black with a red band under its heading, a white keyline round its edge and white print on both (the photo's)
  const gline = (x, w) => Math.max(0, 1 - Math.abs(x) / w);
  const card = (fromTop, edge) => { const S = wgslScope(W, '// the limits card as the photo'), L = S.lets(['band', 'key'], { fromTop, d: { x: -edge, y: -edge }, aa: 1e-5, gline });
    return [S.expr('base = ', { ...L, vec3f: (a) => a }), S.expr('inkC = ', { vec3f: (a) => a })]; };
  assert.ok(card(0.6, 0.01)[0] < 0.03 && card(0.25, 0.01)[0] > 0.3 && card(0.6, 0.0012)[0] > 0.5 && card(0.6, 0.01)[1] > 0.5,
    `black ${card(0.6, 0.01)[0]}, the red band ${card(0.25, 0.01)[0]}, the keyline ${card(0.6, 0.0012)[0]}, the print ${card(0.6, 0.01)[1]}`);
});

test('the pod\'s paint worn through only in its worn patches, as ragged flecks at the noise\'s peaks, never an even spread of dots; the patches '
  + 'on the bare face, clear of the instruments, the placards and the radio', () => {
  const worn = (zone, g) => wgslScope(W, 'let wq = q / ').lets(['wq', 'fl', 'cut', 'sd', 'scratch', 'worn'],
    { q: 0.01, zone, gn: () => g, gline: () => 0, dot: () => 0, vec2f: () => 0, face: 0, aa: 1 }).worn;
  assert.equal(worn(0, 1), 0, 'none outside a patch, even at the noise\'s peak');
  assert.ok(worn(1, 1) === 1 && worn(1, 0.5) === 0, 'in a patch only at the noise\'s peaks');
  for (const [x, y] of PANEL.wear.at) {
    for (const [gx, gy, r] of PANEL_POD.gauges) assert.ok(Math.hypot(x - gx, y - gy) > r + 0.01, `the patch at ${x}, ${y} off the instrument at ${gx}`);
    for (const [cx, cy, hx, hy] of [...PANEL.placards, [...PANEL.radio.c, ...PANEL.plate], [...PANEL.height.c, ...PANEL.height.half]]) {
      assert.ok(Math.abs(x - cx) > hx || Math.abs(y - cy) > hy, `the patch at ${x}, ${y} off the card at ${cx}, ${cy}`);
    }
  }
});

test('the instruments\' dials as a club sailplane\'s: each a scale of eight or more majors with fine graduations between and a figure at '
  + 'each, the needle\'s own range on it; the figures inside the graduations, clear of the hub; the airspeed\'s green and yellow arcs on its scale', () => {
  for (const [k, [a0, step, majors, minors]] of PANEL.dials.entries()) {
    const r = PANEL_POD.gauges[k][2];
    assert.ok(majors >= 8 && minors >= 2 && (majors - 1) * step <= 360 + 1e-9, `dial ${k}: ${majors} majors, ${minors} steps between`);
    assert.ok((PANEL.numeral[0] + PANEL.numeral[2]) * r < 0.72 * r && (PANEL.numeral[0] - PANEL.numeral[2]) * r > 0.006, `dial ${k}'s figures inside the graduations, off the hub`);
    assert.ok(PANEL.numeral[3] < PANEL.numeral[1] * r, 'a fine stroke');
  }
  // the needles' own ranges (render/glider.js ang): the vario ±5 m/s at ±135° from nine o'clock, the airspeed 0 to 140 kn round 300° from −150°,
  // the altimeter a turn a 1000 ft: each scale's ends where its needle reads them
  const [va, as, al] = PANEL.dials;
  assert.ok(va[0] === -90 - 27 * 5 && va[1] === 27 && va[4] === -5 && va[4] + (va[2] - 1) * va[5] === 5, 'the vario\'s scale');
  assert.ok(as[0] === -150 && Math.abs((as[2] - 1) * as[1] - 300) < 1e-9 && (as[2] - 1) * as[5] === 140, 'the airspeed\'s scale');
  assert.ok(al[1] * al[2] === 360 && al[2] * al[5] === 10, 'the altimeter\'s');
  assert.ok(PANEL.arcs[0][0] < PANEL.arcs[0][1] && PANEL.arcs[0][1] === PANEL.arcs[1][0] && PANEL.arcs[1][1] < as[2] - 1, 'the green arc into the yellow, under the never-exceed');
});

test('the compass\'s domed glass mirrors the sky under a white card\'s light: a bright sky near the sun never fills the dome', () => {
  const envL = (bright) => wgslScope(W, 'let cardLit = ').lets(['envL'], { env: 0, envAt: () => 0, R: 0, dot: () => bright, cardLit: 1 }).envL;
  assert.equal(envL(5), COMPASS_GLASS.envMax); assert.equal(envL(0.1), 0.1);
  assert.ok(COMPASS_GLASS.rough <= 0.04 && COMPASS_GLASS.share <= 0.3, 'one tight glint, a faint gloss');
});

test('the canopy from the seat: the side panes mirror the lit tub, ahead the black pod; its frame a band along the sills', () => {
  const low = (fwd) => wgslScope(W, 'let fwd = dot(R').lets(['fwd', 'tubLit', 'low'], { dot: () => fwd, R: 0, GI: [{ z: 0 }, { z: 0 }, { z: 0 }], normalize: () => 0, vec3f: ch(1), ambientAt: () => 1, sunPerp: () => 1, n: 0 }).low;
  assert.ok(low(0) > 0.05 && low(0) / low(1) > 8, `the tub's pale mirror at the sides ${low(0).toFixed(3)}, dark ahead ${low(1).toFixed(4)}`);
  const frame = (x, inside = false) => wgslScope(W, 'let fw = max(fwidth(v.uc.x)').lets(['fw', 'edge', 'fW', 'frame'], { v: { uc: { x, y: 0.5 } }, fwidth: () => 0.002, inside }).frame;
  assert.ok(frame(SAIL_GLASS.frameW / 2) === 1 && frame(0.3) === 0 && SAIL_GLASS.frameW >= 0.02, 'a frame a few centimetres wide along each sill');
  // from the seat the band narrows to the seal's line, so the gelcoat's lip meets the glass with no black sill outboard of it
  assert.ok(frame(SAIL_GLASS.frameIn / 2, true) === 1 && frame(SAIL_GLASS.frameW / 2, true) === 0 && SAIL_GLASS.frameIn <= SAIL_GLASS.frameW / 3, 'a thin band from the seat');
  assert.ok(SAIL_GLASS.tubRefl > 0.3, 'the acrylic carries the cockpit');
});

test('the pilots\' gloves: dark leather with a soft gloss, its wrist strap black (never pale where the warm bounce read as skin), no velvet rim', () => {
  const S = wgslScope(SKIN, 'let cuffBand = ');
  const rough = S.expr('rough = '), fabric = S.expr('fabric = '), sheen = S.expr('sheen = ');
  assert.ok(rough === GLOVE.rough && fabric <= 0.2 && sheen <= 0.1, `rough ${rough}, fabric ${fabric}, sheen ${sheen}`);
  assert.ok(lum(GLOVE.cuff) < 0.03 && lum(GLOVE.palm) < 0.04, 'dark all over');
  const cuff = PILOT_LOOK.cut.cuff;
  assert.ok(underGlove([cuff - 0.07, 1.4, 0], cuff) && !underGlove([PILOT_LOOK.cut.elbow, 1.4, 0], cuff), 'the gauntlet 7 cm over the sleeve\'s pale cuff edge, short of the elbow');
});

test('the seated pilot\'s trousers: the knee\'s creases bunched unevenly (never a stack of even rings); the weave\'s mottle gone before it stipples a close thigh', () => {
  const kneeK = (nz) => wgslScope(SKIN, 'let kneeK = ').lets(['kneeK'], { vnoise3: () => nz, v: { bp: 0 }, vec3f: () => 0 }).kneeK;
  assert.ok(kneeK(1) - kneeK(0) >= 1.2 && kneeK(0) >= 0, `the creases' depth ${kneeK(0).toFixed(2)} … ${kneeK(1).toFixed(2)}`);
  const weave = (fp) => wgslScope(SKIN, 'let fp = length(fwidth(v.bp))').lets(['weave'], { fp, vnoise3: () => 1, v: { bp: 0 } }).weave;
  assert.equal(weave(0.0015), 0, 'gone at a close thigh\'s 1.5 mm pixel'); assert.ok(weave(0.0002) > 0.4, 'there at a macro\'s');
  assert.ok(SUIT.knee[0] < 150, 'longer than a paddler\'s even ripples');
  // shallow broad folds round the bent knee, never deep swirls that shine like latex: the creases' height at their deepest (m) and
  // the share of the jacket's valley shade the trousers take
  const kneeH = (kn, gy) => wgslScope(SKIN, 'let kneeK = ').lets(['kneeK', 'crease'], { vnoise3: () => 1, v: { bp: 0 }, vec3f: () => 0, sin: () => 1, y: 0, wob: 0, drape: 0, ax: 0, knee: kn, elb: 0 }).crease * SUIT.crease * gy;
  assert.ok(kneeH(1, 1) > 0 && kneeH(1, 1) <= 0.0025, `the knee's creases ${(kneeH(1, 1) * 1000).toFixed(2)} mm deep`);
  assert.ok(2 * Math.PI / SUIT.knee[0] >= 0.08, 'folds 8 cm or more apart');
  const shade = (gy) => wgslScope(SKIN, 'let nearA = ').expr('        alb *= ', { alb: 1, cloth: 1, ridge: -1, cutLine: 1, gy, mix: (a, b, t) => a + (b - a) * t });
  assert.ok(1 - shade(1) <= 0.25 && Math.abs(1 - shade(0) - SUIT.shade) < 1e-9, `the trousers' valleys ${(1 - shade(1)).toFixed(2)} darker, the jacket's ${(1 - shade(0)).toFixed(2)}`);
});

test('the seated pilot mirrors the sky only where the reflection looks up out of the cockpit; the other pilots everywhere', () => {
  const env = (up, set = true) => wgslScope(SKIN, 'fn shadeM(').lets(['env'], { skyMirror: () => 1, specRough: (r) => r, fres: 1, rough: 0, fabric: 0, skin: 0, R: 0, V: 0, n: 0, reflect: () => 'R',
    seatUp: 'U', dot: (a, b) => (a === 'U' && b === 'U' ? (set ? 1 : 0) : up) }).env;
  assert.equal(env(-0.4), 0, 'down into the tub: no sky'); assert.equal(env(0.8), 1, 'up out of the cockpit');
  assert.equal(env(-0.4, false), 1, 'no seat: the sky as ever');
  assert.ok(SEAT_ENV[0] < 0 && SEAT_ENV[1] > 0.2, 'the sills\' horizon');
});

test('the sailplane\'s four-point harness reads on the pilot\'s shirt: its webbing a mid grey, not the shirt\'s navy', () => {
  assert.ok(lum(SEAT_HARNESS.web) > 0.1 && lum(SEAT_HARNESS.web) < 0.2, `webbing ${lum(SEAT_HARNESS.web).toFixed(3)}`);
});

test('the counter crosses the analogue rollover and stays clear of the dials and radio', () => {
  const height = (ft) => wgslScope(W, 'let feet = u32(').lets(['feet'], { ft, round: Math.round, u32: Math.trunc }).feet;
  assert.equal(height(-1), 0);
  assert.equal(height(3993.1), 3990);
  assert.equal(height(4001.9), 4000);
  assert.equal(height(13549), 13550);
  const { c: [x, y], half: [w, h] } = PANEL.height;
  for (const [cx, cy, r] of PANEL_POD.gauges) {
    assert.ok(Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, Math.abs(y - cy) - h)) > r + PANEL_POD.bezelR);
  }
  for (const [cx, cy, hw, hh] of [...PANEL.placards, [...PANEL.radio.c, ...PANEL.plate]]) {
    assert.ok(Math.abs(x - cx) > w + hw || Math.abs(y - cy) > h + hh);
  }
});

test('a dial stroke covers its full centre up close and conserves width below one pixel', () => {
  const coverage = (d, halfWidth, pixel) => wgslScope(W, 'fn dialStroke(').expr('return ', { d, halfWidth, pixel });
  assert.equal(coverage(0, 1, 1), 1);
  assert.equal(coverage(1, 1, 1), 0.5);
  assert.equal(coverage(0, 0.1, 1), 0.2);
  assert.equal(coverage(0.7, 0.1, 1), 0);
});
