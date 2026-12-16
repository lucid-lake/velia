// The gliders up close (v2/render/glider.js, gliderPilot.js, gliderMesh.js): the canopy's crown carries the low sky through its gloss
// lobe; the hang glider's helmet has a round visor pivot with a black screw, a sheen that runs from a polished crown to a dull low
// side, a two-tone shell and fine scratches; the pilot's jacket is a dull dark nylon whose folds are creases; the pod's cloth folds
// run diagonally and along the body, the leg straps cinch it lightly, its tail fairing is the same Cordura with its own seams, and its
// near skin is round enough that its outline shows no facets. Each test runs the shader's own line where the feature is applied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, SAIL_GLASS, POD_FOLD, POD_SIDE, HELMET } from '../render/glider.js';
import { SLOT, VF, POD, POD_ROUND } from '../render/gliderMesh.js';
import { pilotSkinWgsl, SUIT, PILOT_LOOK } from '../render/gliderPilot.js';
import { hexLinear } from '../render/boat/colour.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { hangMesh } from './helpers/crafts.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];
const gline = (d, w, aa) => { const ww = Math.max(w, aa); const k = Math.min(1, Math.max(0, Math.abs(d) / ww)); return (1 - k * k * (3 - 2 * k)) * Math.min(1, w / Math.max(aa, 1e-5)); };
const mix = (a, b, t) => a + (b - a) * t;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('the canopy\'s crown carries the low sky over the skyline through its gloss lobe, at the band\'s own grazing Fresnel', () => {
  const lobe = (el, sk = 0.05) => wgslScope(W, 'let Rl = reflect(-levelView(').lets(['el', 'sk', 'lobe'], { Rl: { y: Math.sin(el) }, asin: Math.asin, skylineAt: () => sk }).lobe;
  assert.equal(lobe(0.05 + SAIL_GLASS.streak[1] / 2), 1, 'the low sky\'s band itself');
  assert.equal(lobe(0.05 - SAIL_GLASS.streak[0] - 0.01), 0, 'none under the skyline');
  assert.equal(lobe(0.05 + SAIL_GLASS.streak[1] + SAIL_GLASS.streak[0] + 0.01), 0, 'none toward the zenith');
  assert.ok(SAIL_GLASS.streak[0] >= 0.1 && SAIL_GLASS.streak[0] <= 0.3, `a lobe of ${SAIL_GLASS.streak[0]} rad: the crown's curve spreads it, never a mirror ball`);
  // wired: the mirror lifted toward the low sky where the lobe sees it, at the band's Fresnel over the pane's own
  const env0 = (l) => wgslScope(W, 'let env1 = envSkyline(Rl').expr('let env0 = ', { env1: 0.1, low: 0.5, fb: 0.22 / (2 - 0.22), fr2: 0.22, lobe: l, vec3f: first });
  assert.ok(Math.abs(env0(1) - 0.5) < 1e-9 && Math.abs(env0(0) - 0.1) < 1e-9, `the streak: ${env0(1)} over ${env0(0)}`);
  const fb = (c) => wgslScope(W, 'let env1 = envSkyline(Rl').lets(['cb', 'tb', 'rsb', 'rpb', 'fb'], { dot: () => c, n: 0, normalize: () => 0, vec3f: first, Rl: { x: 0, z: 0 }, sk: 0 }).fb;
  assert.ok(fb(0.1) > 0.3 && fb(0.9) < 0.05, `the acrylic at grazing ${fb(0.1).toFixed(3)}, head on ${fb(0.9).toFixed(3)}`);
});

// the helmet's direction from its centre at a point d, a component k of a vector expression at a time
const vecK = (k) => (...a) => (a.length === 1 ? a[0] : a[k]);
test('the helmet\'s visor pivot is a round disc on the side with a black screw, never a lit slot along it', () => {
  const pv = (d) => Math.hypot(...[0, 1, 2].map((k) => wgslScope(W, '// the visor pivot: a round disc').lets(['pv'], { d, length: (x) => x, vec3f: vecK(k) }).pv));
  const P = HELMET.pivot, l = Math.hypot(P[0], P[1], P[2]), c = { x: P[0] / l, y: P[1] / l, z: P[2] / l };
  assert.ok(pv(c) < 1e-3, 'its centre');
  // along the side's curve (z) at the centre's height: outside the disc past its radius (a disc in the across and up plane ran along z)
  const along = { x: Math.sqrt(1 - c.y * c.y - (c.z - 2 * P[3]) ** 2), y: c.y, z: c.z - 2 * P[3] };
  assert.ok(pv(along) > P[3], `two radii aft: ${pv(along).toFixed(3)}`);
  const pivot = (p) => wgslScope(W, '// the visor pivot: a round disc').lets(['pv', 'pivot'], { d: c, dw: 0.001, length: () => p, vec3f: () => 0 }).pivot;
  assert.equal(pivot(0), 1); assert.equal(pivot(P[3] + 0.01), 0);
  const screw = wgslScope(W, 'let shell = paint(').args('metalShade(', { v: { world: 0 }, n: 0, vec3f: first }, [2])[2];
  assert.ok(screw < 0.1, `the screw black oxide: ${screw}`);
});

test('the helmet\'s sheen runs from a polished crown to a dull scuffed low side, and the shell takes it', () => {
  const g = (y, scratch = 0) => wgslScope(W, 'let shell = paint(').lets([], {}) && wgslScope(W, '// the coat\'s sheen by height').lets(['gy', 'gRough', 'gCoat'], { d: { y }, scratch });
  const crown = g(0.9), low = g(-0.4);
  assert.ok(crown.gRough < low.gRough - 0.2 && crown.gCoat > low.gCoat + 0.2, `crown ${crown.gRough}/${crown.gCoat}, low ${low.gRough}/${low.gCoat}`);
  assert.ok(g(0.9, 1).gCoat < crown.gCoat && g(0.9, 1).gRough > crown.gRough, 'a scratch dulls the coat');
  const args = wgslScope(W, '// the coat\'s sheen by height').args('let shell = paint(', { v: { world: 0 }, n: 0, alb: 0, gRough: 0.31, gCoat: 0.42, carbon: 0, hole: 0, mix }, [3, 4]);
  assert.equal(args[3], 0.31, 'wired: the roughness'); assert.equal(args[4], 0.42, 'wired: the coat\'s share');
});

test('the helmet\'s two-tone shell: a dark lower panel behind the visor under a swept line, pale scratches over the paint', () => {
  const fl = (d) => wgslScope(W, '// the two-tone shell').lets(['FL', 'behind', 'flash'], { d, dw: 0.001 }).flash;
  assert.equal(fl({ x: 0.85, y: -0.15, z: -0.3 }), 1, 'low on the side behind the visor');
  assert.equal(fl({ x: 0.3, y: 0.9, z: -0.2 }), 0, 'the crown grey');
  assert.equal(fl({ x: 0.4, y: -0.1, z: 0.85 }), 0, 'none ahead, on the chin bar\'s side');
  // the line sweeps down toward the nape: higher over the visor than at the back
  const edge = (z) => { let lo = -1, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fl({ x: 0.7, y: m, z }) > 0.5) lo = m; else hi = m; } return lo; };
  assert.ok(edge(0.2) > edge(-0.6) + 0.2, `the line ${edge(0.2).toFixed(2)} over the visor, ${edge(-0.6).toFixed(2)} behind`);
  const alb = wgslScope(W, '// the two-tone shell').expr('\n      alb = ', { alb: 0.17, flash: 1, hole: 0, vec3f: first });
  assert.equal(alb, HELMET.flash.colour[0], 'wired: the panel\'s paint');
  assert.ok(lum(HELMET.flash.colour) < lum(HELMET.shell) / 3, 'a dark panel against the grey');
  const sc = wgslScope(W, '// the two-tone shell');
  assert.ok(Math.abs(sc.expr('alb *= 1.0 + ', { alb: 1, scratch: 1 }) + 1 - (1 + HELMET.scratch.lift)) < 1e-9, 'wired: a scratch paler');
});

test('the free-flight pilot\'s jacket: a dull dark nylon, its folds creases with the valleys shaded more than the ridges are lit', () => {
  const S = wgslScope(SKIN, '// the free-flight pilot\'s jacket');
  assert.equal(S.expr('rough = ', { rough: 0.55, cloth: 1 }), SUIT.finish[0], 'wired: the nylon\'s roughness');
  assert.equal(S.expr('sheen = ', { sheen: 0.55, cloth: 1 }), SUIT.finish[1], 'wired: its grazing sheen');
  assert.ok(SUIT.finish[0] >= 0.9 && SUIT.finish[1] <= 0.25, 'matte, never a satin\'s pale rim');
  const shade = (ridge) => wgslScope(SKIN, 'let nearA = ').expr('        alb *= ', { alb: 1, cloth: 1, ridge, cutLine: 1, gy: 0, mix: (a, b, t) => a + (b - a) * t });
  assert.ok(Math.abs(shade(-1) - (1 - SUIT.shade)) < 1e-9 && Math.abs(shade(1) - (1 + SUIT.lift)) < 1e-9, `valley ${shade(-1)}, ridge ${shade(1)}`);
  assert.ok(SUIT.lift < SUIT.shade / 2, 'the ridges paled far less than the valleys darken');
  const crease = (g) => wgslScope(SKIN, 'let drapeA = ').expr('let drapeA = ', { vnoise3: () => g, v: { bp: 0 }, vec3f: () => 0 });
  assert.equal(crease(0.5), -0.5, 'a crease: the noise\'s middle the fold\'s deepest'); assert.equal(crease(0), 0.5); assert.equal(crease(1), 0.5);
  // a dyed, faded blue: its blue never clips pale in the sun
  const top = hexLinear(PILOT_LOOK.kit.top);
  assert.ok(top[2] < 0.1 && top[2] / top[0] < 3.5 && top[2] > top[1], `the jacket ${top.map((c) => c.toFixed(3))}`);
});

test('the pod\'s cloth: folds turning round the body, long creases down it, a light cinch under each leg strap', () => {
  const ring = (z, a) => wgslScope(W, 'fn podFold(').lets(['ang', 'waist', 'ring'], { p: { x: 0.2 * Math.cos(a), y: 0.2 * Math.sin(a) - 0.12, z }, gn: () => 0.5, atan2: Math.atan2 }).ring;
  // once round the body at the waist a fold's phase turns through POD_FOLD.spiral cycles: the crests cross a line round it several times
  let flips = 0, prev = ring(POD_FOLD.waistZ, -Math.PI + 1e-3);
  for (let a = -Math.PI + 0.05; a < Math.PI; a += 0.05) { const r = ring(POD_FOLD.waistZ, a); if (Math.sign(r) !== Math.sign(prev)) flips++; prev = r; }
  assert.ok(flips >= 4 && POD_FOLD.spiral >= 1.5, `a fold's crests cross a ring round the body ${flips} times (diagonal folds, never rings)`);
  const L = (g, z = 0.5) => wgslScope(W, 'fn podFold(').lets(['ang', 'waist', 'ring', 'lump', 'lw', 'lc', 'longK'], { p: { x: 0.1, y: 0, z }, gn: () => g, vec2f: () => 0, atan2: Math.atan2 });
  assert.ok(Math.abs(L(0.5).lc + 0.3) < 1e-9 && Math.abs(L(0).lc - 0.7) < 1e-9, 'a sharp valley between broad crowns');
  assert.equal(L(0.5).longK, 1, 'down the body'); assert.equal(L(0.5, -0.45).longK, 0, 'none on the chest\'s front');
  const ret = (soft) => wgslScope(W, 'fn podFold(').expr('  return ', { ring: 0, lump: 0, gather: 0, soft, lc: 1, longK: 1 });
  assert.ok(Math.abs(ret(1) - POD_FOLD.long[0]) < 1e-9 && ret(0) === 0, 'wired: the creases, faded over the rounded end');
  const g = wgslScope(W, 'fn podFold(').every('gather += ', { dz: 0, ang: 0, k: 0, gn: () => 0.5, vec2f: () => 0, f32: Number })[0];
  assert.ok(g < 0 && g > -POD_FOLD.cinch - 0.05 && POD_FOLD.cinch <= 0.4, `under the strap: ${g.toFixed(3)} (a light cinch)`);
  assert.ok(POD_FOLD.gather[0] <= 0.01, 'the gathers beside each strap a few millimetres, never a segment\'s bulge');
});

test('the pod\'s seams run along the bag by its UV map\'s place round the body (never by the normal: a fold made rings of them); its near skin round, no facets in its outline', () => {
  const m = hangMesh(), R = m.runs.near, z0 = POD[6].z, pts = new Set();
  // Blender's UV map: u the place round the body from the top's centre line (0) to the belly's (±1), signed by the side
  const rings = new Map(), pod = [];
  for (let i = R.first; i < R.first + R.count; i++) {
    const o = i * VF; if (m.data[o + 6] !== SLOT.pod || m.data[o + 2] < -0.3 || m.data[o + 2] > 1.2) continue;
    const k = m.data[o + 2].toFixed(4), r = rings.get(k) ?? { x: 0, y0: 9, y1: -9 }; rings.set(k, r);
    r.x = Math.max(r.x, Math.abs(m.data[o])); r.y0 = Math.min(r.y0, m.data[o + 1]); r.y1 = Math.max(r.y1, m.data[o + 1]); pod.push(o);
  }
  let n = 0;
  for (const o of pod) {
    const g = rings.get(m.data[o + 2].toFixed(4)), r = { a: g.x, b: (g.y1 - g.y0) / 2, y: (g.y1 + g.y0) / 2 }, x = m.data[o], y = m.data[o + 1] - r.y, u = m.data[o + 7];
    if (Math.abs(x) < 0.03 * r.a || Math.abs(x) > 0.97 * r.a) continue;
    const want = Math.atan2(Math.abs(x) / r.a, y / r.b) / Math.PI;   // 0 over the top … 1 under the belly
    const uu = Math.abs(u) > 1 ? 2 - Math.abs(u) : Math.abs(u);   // a face across the belly's centre line carries its u unwrapped past 1
    assert.ok((uu > 0.9 || Math.sign(u) === Math.sign(x)) && Math.abs(uu - want) < 0.12, `a pod point at x ${x.toFixed(3)}: u ${u.toFixed(3)} against ${want.toFixed(3)}`); n++;
  }
  assert.ok(n > 1000, `${n} pod points checked`);
  const L = (ru) => wgslScope(W, 'let ru = abs(v.uc.x)').lets(['ru', 'nu', 'along', 'backW', 'pipe', 'zipD', 'zip', 'tape', 'belly'], { v: { uc: { x: ru } }, fwidth: () => 0.004, lp: { z: 0.5 }, gline, max: Math.max, abs: Math.abs });
  assert.ok(L(0).backW === 1 && L(POD_SIDE.back + 0.01).backW === 0 && L(POD_SIDE.back).pipe > 0.99, 'the back panel and its piping');
  assert.ok(L(POD_SIDE.zip).zip > 0.99 && L(POD_SIDE.zip + POD_SIDE.tape).tape > 0.99 && L(0.4).zip === 0, 'the zip along the flank between its tapes');
  assert.ok(L(1).belly === 1 && L(0.5).belly === 0, 'the belly panel');
  for (let i = R.first; i < R.first + R.count; i++) if (m.data[i * VF + 6] === SLOT.pod && Math.abs(m.data[i * VF + 2] - z0) < 1e-6) pts.add(`${m.data[i * VF].toFixed(5)},${m.data[i * VF + 1].toFixed(5)}`);
  assert.equal(pts.size, POD_ROUND, `${pts.size} points round the waist's ring`);
  assert.ok(POD_ROUND >= 32, 'a facet under 6 cm round the pod\'s flank');
});
