// The sailplane's finishes read at their call sites (tests/helpers/wgslEval.mjs runs the shader's own lines): the gelcoat lit by the
// world it faces (worldShare), the canopy's frit and seal over the pane's mirror, the face under the cap's brim, the gloves' build,
// and the handles' moulded knobs (render/sailplaneMesh.js KNOB_SHAPE) with their grip and rubbed ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, SAIL_GLASS, KNOB_GRIP, KNOB_COLOUR } from '../render/glider.js';
import { GLIDER_LOOK_WGSL, WORLD_LIGHT } from '../render/gliderLook.js';
import { pilotSkinWgsl, GLOVE } from '../render/gliderPilot.js';
import { KNOBS, KNOB_SHAPE, KNOB_CODE } from '../render/sailplaneMesh.js';
import { SLOT, VF } from '../render/gliderMesh.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { sailMesh, sailCockpit } from './helpers/sailplane.mjs';

const W = GLIDER_WGSL(''), SKIN = pilotSkinWgsl('');
const first = (...a) => a[0];

test('the gelcoat takes the sky light its world sends: a face turned down to the shore down to the floor, a face turned up all of it, smooth between', () => {
  const share = (ny, ridge = 0.02) => { const S = wgslScope(GLIDER_LOOK_WGSL, 'fn worldShare('); const { below } = S.lets(['below'], { n: { y: ny }, skylineAt: () => ridge }); return S.expr('return ', { below }); };
  assert.ok(Math.abs(share(-1, 0.02) - WORLD_LIGHT.floor) < 0.01, 'a belly turned down to the shore: the floor');
  assert.ok(share(1, 0.02) > 0.98, 'a face turned up: the whole sky');
  const side = share(0, 0.02), hills = share(0, 0.2);
  assert.ok(side > 0.55 && side < 0.75 && hills < side, `a side: about half its hemisphere the shore (${side.toFixed(3)}), less light under a high ridge (${hills.toFixed(3)})`);
  // smooth with the tilt: no step where the face's look crosses the skyline (the fuselage's sides banded)
  for (let y = -0.2; y < 0.2; y += 0.01) assert.ok(Math.abs(share(y + 0.01) - share(y)) < 0.01, `smooth at ${y.toFixed(2)}`);
  // wired: the gelcoat's sky light is ambientAt × worldShare
  const eSky0 = wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').expr('let eSky0 = ', { ambientAt: () => 2, worldShare: () => 0.4, n: 0 });
  assert.ok(Math.abs(eSky0 - 0.8) < 1e-9, `${eSky0}`);
});

test('the gelcoat\'s mirror rides the laminate\'s long waves only; the orange peel\'s fine bumps break up the sun\'s glint, never the mirrored shore', async () => {
  const { LOOK } = await import('../render/gliderLook.js');
  const env = { gn: () => 1, vec2f: first, v: { lp: { x: 0, y: 0, z: 0 }, rp: 0 }, wing: false, top: false, c: 0, ch: 1, n: 0, fine: 1 };
  const S = wgslScope(W, 'let lam = '); S.lets(['lam'], env);
  const [, , hm] = S.args('bumpN(', env, [2]); const [, , hn] = S.args('bumpN(', env, [2]);
  assert.ok(Math.abs(hm - LOOK.waveM) < 1e-9, `the mirror's normal: the waves ${hm}`);
  assert.ok(Math.abs(hn - LOOK.waveM - LOOK.peelM) < 1e-9, `the shading normal: the waves and the peel ${hn}`);
  assert.deepEqual(S.args('gelcoat(', { ...env, n: 'n', nm: 'nm' }, [1, 2]).slice(1, 3), ['n', 'nm'], 'both reach the gelcoat');
});

test('the canopy\'s frit: solid at the band, its dots\' share falling to none across it; black under the pane\'s own mirror; the seal at the sill', () => {
  const at = (x, fwx = 1e-4) => wgslScope(W, 'let fw = max(fwidth(v.uc.x)').lets(['fw', 'edge', 'fW', 'frame', 'cov'], { v: { uc: { x, y: 0.5 } }, fwidth: () => fwx, inside: false });
  assert.equal(at(SAIL_GLASS.frameW).cov, 1); assert.equal(at(SAIL_GLASS.frameW + SAIL_GLASS.frit + 0.001).cov, 0);
  const mid = at(SAIL_GLASS.frameW + SAIL_GLASS.frit / 2).cov; assert.ok(mid > 0.3 && mid < 0.7, `half way ${mid}`);
  // far off (a pixel over many dots) the frit is its share, never a moire of dots
  const far = wgslScope(W, 'let fw = max(fwidth(v.uc.x)').lets(['fw', 'edge', 'fW', 'frame', 'cov', 'cell', 'cpx', 'dotD', 'dotR', 'frit'], {
    v: { uc: { x: SAIL_GLASS.frameW + SAIL_GLASS.frit / 2, y: 0.5 } }, fwidth: () => 5, length: () => 5, inside: false });
  assert.ok(Math.abs(far.frit - far.cov) < 1e-9, `far: ${far.frit} vs ${far.cov}`);
  // up close each dot's radius grows with the share (a dot 0.35 of a cell from its centre: inside at a half share, outside at a tenth);
  // a cell of a few pixels (cpx over fritFade[1] cells a pixel) draws the share alone, never a screen door
  const dotAt = (x, cpx, d) => { const ls = [cpx, d]; return wgslScope(W, 'let fw = max(fwidth(v.uc.x)').lets(['fw', 'edge', 'fW', 'frame', 'cov', 'cell', 'cpx', 'dotD', 'dotR', 'frit'], {
    v: { uc: { x, y: 0.5 } }, fwidth: () => 1e-4, length: () => ls.shift(), vec2f: first, inside: false }); };
  const covAt = (c) => SAIL_GLASS.frameW + SAIL_GLASS.frit * (1 - c);   // near where the share is c
  const half = dotAt(covAt(0.5), 1e-3, 0.35), tenth = dotAt(covAt(0.1), 1e-3, 0.35);
  assert.ok(half.frit > 0.99 && tenth.frit < 0.01, `the dot's radius by its share: ${half.cov.toFixed(2)} → ${half.frit}, ${tenth.cov.toFixed(2)} → ${tenth.frit}`);
  const fewPx = dotAt(covAt(0.5), 1 / 4, 0.35);
  assert.ok(Math.abs(fewPx.frit - fewPx.cov) < 1e-9, `a cell of 4 px draws the share: ${fewPx.frit} vs ${fewPx.cov}`);
  // the black under the pane's mirror (refl) and the seal's matte rubber, each where its share says
  const black = wgslScope(W, 'let black = ').expr('let black = ', { frame: 0, frit: 1, inside: false, select: (f, t, c) => (c ? t : f) });
  assert.equal(black, 1, 'the frit from outside');
  assert.equal(wgslScope(W, 'let black = ').expr('let black = ', { frame: 0, frit: 1, inside: true, select: (f, t, c) => (c ? t : f) }), 0, 'no dots from the seat');
  const rgb = wgslScope(W, 'if (black > 0.0) {').expr('rgb = ', { rgb: 5, refl: 0.3, black: 1, vec3f: first, ambientAt: () => 0, n: 0, PI: Math.PI });
  assert.ok(Math.abs(rgb - 0.3) < 1e-9, `the pane's mirror over the black: ${rgb}`);
  const seal = (x) => wgslScope(W, 'let fw = max(fwidth(v.uc.x)').lets(['fw', 'edge', 'fW', 'frame', 'cov', 'cell', 'cpx', 'dotD', 'dotR', 'frit', 'seal'], {
    v: { uc: { x, y: 0.5 } }, fwidth: () => 1e-4, length: () => 0.5, vec2f: (a) => a, inside: false }).seal;
  assert.equal(seal(SAIL_GLASS.sealW / 2), 1); assert.equal(seal(SAIL_GLASS.frameW), 0);
  // the seal drawn where it is: opaque matte rubber over the pane
  assert.equal(wgslScope(W, 'let black = ').cond('seal > 0.0', { seal: 1 }), true, 'the seal applied');
  const sa = wgslScope(W, 'if (seal > 0.0) {').expr('a = ', { a: 0.2, seal: 1 }); assert.equal(sa, 1, 'opaque');
});

test('the sailplane pilot\'s collar stands up the nape, 8 cm over the throat\'s line, so no bare neck shows between the cap and the shirt from the wingtip', async () => {
  const { shirtLine } = await import('../render/gliderPilot.js');
  assert.ok(shirtLine([0, 0, -0.1]) - shirtLine([0, 0, 0.05]) >= 0.075, `${(shirtLine([0, 0, -0.1]) - shirtLine([0, 0, 0.05])).toFixed(3)} m`);
});

test('the gloves\' build: the knuckles\' ridge, the creases over it and the gauntlet\'s seam bend the normal, gone where a pixel covers them', () => {
  const S = () => wgslScope(SKIN, '// the gloves\' build');
  const h = (gx, gw = 1e-4) => { const s = S(); const L = s.lets(['gx', 'gw', 'kn', 'cr', 'sm', 'fine'], { v: { bp: { x: 0.74 + gx, y: 1.4 } }, INS: [{}, {}, {}, {}, {}, {}, { w: 0.74 }], I: 0, abs: Math.abs, length: () => gw, fwidth: () => gw, vnoise3: () => 0.5, vec3f: first });
    return { ...L, h: s.args('bumpN(', { ...L, nS: 0, v: { rp: 0 } }, [2])[2] }; };
  const k = h(GLOVE.knuckle[0]);
  assert.ok(k.kn > 0.99 && k.h > GLOVE.knuckle[2] * 0.5, `the knuckles ${k.h}`);
  assert.ok(h(GLOVE.seam[0]).sm === 1 && h(GLOVE.seam[0]).h < 0, 'the seam a groove');
  assert.equal(h(GLOVE.knuckle[0], 0.01).h, 0, 'far off: a smooth glove');
  assert.ok(GLOVE.palm[0] > GLOVE.palm[2] * 1.5, 'brown leather');
});

test('the handles\' knobs are moulded: each swells and narrows along its length to a closed end (never a plain cylinder), its share of the length carried for the grip; the release a T', () => {
  const M = sailCockpit(), R = M.runs.cockpit;
  for (const k of KNOBS) {
    const code = KNOB_CODE[k.code], d = k.to.map((x, i) => x - k.from[i]), l = Math.hypot(...d), ax = d.map((x) => x / l), rad = new Map(); let tee = 0;
    for (let i = R.first; i < R.first + R.count; i++) {
      const o = i * VF; if (M.data[o + 6] !== SLOT.knob || M.data[o + 7] !== code) continue;
      const p = [0, 1, 2].map((r) => M.data[o + r] - k.to[r]), along = p[0] * ax[0] + p[1] * ax[1] + p[2] * ax[2];
      if (Math.hypot(...p) > 0.1) continue;   // the other side's canopy lock
      const r = Math.hypot(...p.map((x, j) => x - along * ax[j])); const c = M.data[o + 8];
      if (k.tee && r > k.knob[0] + 1e-5) { tee = Math.max(tee, r); continue; }   // the release's T: a bar across its end
      assert.ok(Math.abs(along - c * k.knob[1]) < 1e-5, `${k.code}: c is the share of its length`);
      rad.set(c.toFixed(3), r);
    }
    const rs = [...rad.values()], mx = Math.max(...rs);
    assert.ok(Math.abs(mx - k.knob[0]) < 1e-5 && Math.min(...rs) < 1e-5, `${k.code}: its widest at its radius, closed at its end`);
    assert.ok(KNOB_SHAPE[k.code].length >= 4 && new Set(rs.map((r) => r.toFixed(4))).size >= 3, `${k.code}: shaped`);
    if (k.tee) assert.ok(Math.abs(tee - Math.hypot(...k.tee)) < 1e-4, `the release's T ${(2 * k.tee[0] * 100).toFixed(1)} cm across`);
  }
});

test('the knobs\' finish: grime in the grip\'s valleys, the end rubbed paler, a satin moulding (never a candy gloss), dull dyes but the release\'s saturated yellow', () => {
  const S = wgslScope(W, 'let k = u32(clamp(round(v.uc.x)');
  const L = S.lets(['k', 'ring', 'rk'], { v: { uc: { x: 0, y: 0.5 } }, u32: (x) => x, round: Math.round, aa: 1e-5 });
  assert.ok(L.rk === 1, 'the grip up close');
  const grime = S.expr('alb *= 1.0 - ', { ...L, ring: -1 }); assert.ok(Math.abs(grime - KNOB_GRIP.grime) < 1e-9, `${grime}`);
  const paint = S.args('paint(', { n: 0, alb: 0 }, [3, 4]); assert.ok(paint[3] >= 0.5 && paint[4] <= 0.15, `rough ${paint[3]}, coat ${paint[4]}`);
  for (const [k, c] of KNOB_COLOUR.entries()) {
    if (k === KNOB_CODE.release) assert.ok(c[0] > 0.5 && c[1] > 0.55 * c[0] && c[1] < 0.75 * c[0] && c[2] < 0.1 * c[0], `the release a saturated yellow ${c}`);
    else assert.ok(Math.max(...c) <= 0.4 && Math.min(...c) >= 0.2 * Math.max(...c), `a dull, greyed dye ${c}`);
  }
  // the end rubbed paler by the thumb (the knob's far end, v.uc.y 1), the dye untouched down the grip
  const rub = (y) => { const K = wgslScope(W, 'let k = u32(clamp(round(v.uc.x)'), env = { alb: 0.1, ring: 0, rk: 1, v: { uc: { y } }, vec3f: first, dot: (a) => a };
    K.expr('alb *= ', env); return K.expr('alb = ', env); };
  assert.ok(rub(1) > 0.1 + 1e-3 && Math.abs(rub(0.5) - 0.1) < 1e-9, `the end ${rub(1)}, the grip ${rub(0.5)}`);
});

test('the pilot\'s stand-in (a replay\'s far tripod, the mid level) keeps the figure\'s colours: its kit, its gloves, the sailplane pilot\'s face and cap', async () => {
  const { STAND_IN } = await import('../render/glider.js');
  const { PILOT_LOOK } = await import('../render/gliderPilot.js');
  const { hexLinear } = await import('../render/boat/colour.js');
  assert.deepEqual([...STAND_IN.top], hexLinear(PILOT_LOOK.kit.top)); assert.deepEqual([...STAND_IN.cap], [...PILOT_LOOK.cap.slice(0, 3)]);
  const pick = (slot, u) => wgslScope(W, `case \${SLOT.${slot}}u: { col = shadeM(`.replace('${SLOT.' + slot + '}', String(SLOT[slot]))).args('shadeM(', { v: { uc: { x: u } }, vec3f: first, n: 0 }, [2])[2];
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-4, `${what}: ${a} vs ${b}`);   // the shader's four decimals
  near(pick('glove', 1), STAND_IN.skin[0], 'the face'); near(pick('glove', 0), STAND_IN.glove[0], 'a glove');
  near(pick('trouser', 1), STAND_IN.cap[0], 'the cap'); near(pick('trouser', 0), STAND_IN.trouser[0], 'the trousers');
  near(pick('sleeve', 0), STAND_IN.top[0], 'the shirt');
  // the sailplane's stand-in head carries both (u 1)
  const M = sailMesh(), R = M.runs.proxy, kinds = new Set();
  for (let i = R.first; i < R.first + R.count; i++) { const o = i * VF; if (M.data[o + 7] === 1 && (M.data[o + 6] === SLOT.glove || M.data[o + 6] === SLOT.trouser)) kinds.add(M.data[o + 6]); }
  assert.equal(kinds.size, 2, 'the face and the cap');
});
