// The hang glider into a low sun reads as cloth and aluminium, never painted metal (v2/render/glider.js, gliderPilot.js, gliderLook.js,
// duskRim.js): the film laminate's gloss is a soft sheen, not a pane's mirror with a hot streak; the low sun's glow lights the craft
// and its pilot by a small share, so the dark harness, the navy Dacron and the grey tubes keep their own colours instead of one warm
// beige. Each test runs the shader's own line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDER_WGSL, FILM } from '../render/glider.js';
import { SLOT } from '../render/gliderMesh.js';
import { CRAFT_RIM, LOOK } from '../render/gliderLook.js';
import { DUSK_RIM_WGSL, DUSK_RIM } from '../render/duskRim.js';
import { pilotSkinWgsl } from '../render/gliderPilot.js';
import { wgslScope } from './helpers/wgslEval.mjs';

const W = GLIDER_WGSL('');
const first = (...a) => a[0];

test('the film\'s mirror is a soft sheen: under a fifth of the light at a grazing view, blurred over the world, its sun lobe broad', () => {
  const film = () => wgslScope(W, '// the film over the scrim');
  const fF = (nv) => film().expr('let fF = ', { n: 0, V: 0, dot: () => nv, max: Math.max, pow: Math.pow });
  assert.ok(fF(0.1) < 0.2, `a grazing view mirrors ${fF(0.1).toFixed(3)} of the world`);
  assert.ok(fF(1) < 0.02, `head on ${fF(1).toFixed(3)}`);
  const [, blur] = Object.values(film().args('envSkyline(', { reflect: first, V: 0, n: 0 }, [1]));
  assert.ok(blur >= 0.15, `the mirrored sky and shore blurred over ${blur} rad, never a sharp streak`);
  assert.ok(FILM.rough >= 0.4, 'the sun\'s highlight a broad lobe');
});

test('the crafts and the pilot take a small share of the low sun\'s glow; the sky\'s fill stays whole', () => {
  assert.ok(CRAFT_RIM > 0 && CRAFT_RIM <= 0.25, `share ${CRAFT_RIM}`);
  const solid = wgslScope(W, '@fragment fn fsSolid(').expr('rimGlow = ', {});
  const pilot = wgslScope(pilotSkinWgsl(''), 'sunVis = shadowAt(v.world').expr('rimGlow = ', {});
  assert.equal(solid, CRAFT_RIM); assert.equal(pilot, CRAFT_RIM);
  // the glow's light on a face turned to the sun at that share: under its whole sky's fill plus a few times the glow's radiance
  const k = (wrap, back) => (Math.PI * DUSK_RIM.rim * wrap ** DUSK_RIM.wrapPow + Math.PI * DUSK_RIM.back * back) * solid;
  assert.ok(k(1, 1) < 3, `the glow's gain on a craft ${k(1, 1).toFixed(2)} (whole: ${(k(1, 1) / solid).toFixed(1)})`);
  assert.equal(wgslScope(DUSK_RIM_WGSL).expr('var<private> rimGlow: f32 = ', {}), 1, 'the boats and the crews keep the whole glow');
});

test('the frame\'s tubes a dark grey satin oxide: no metal\'s mirror tinted by the low sun, never a painted beige', () => {
  const [, , , rough, metal, , matte] = wgslScope(W, `case ${SLOT.tube}u: {`).args('shadeM(', { v: { world: 0 }, n: 0 }, [3, 4, 6]);
  assert.ok(rough >= 0.5 && metal === 0 && matte >= 0.6, `the tubes' roughness ${rough}, metal ${metal}, their mirror's cut ${matte}`);
  assert.ok(Math.max(...LOOK.anodised) < 0.15, `a dark grey: ${LOOK.anodised}`);
});
