// The close chase camera's boat and crew detail (look/close-boat-detail, 2026-11-27): the transom's gold-leaf-over-cream lettering,
// the crew's sailing kit painted by the figure's bones (render/kayaks.js KIT), the stainless speckle's fade by the pixel footprint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { v1Material, KIND, NAME_LOOK } from '../render/boat/models.js';
import { STAIN_FADE_M } from '../render/boatModels.js';
import { KIT, KIT_SLOTS, kitWeights } from '../render/kayaks.js';
import { CREW_LOOKS } from '../render/boatCrew.js';

test('the transom name: gold leaf that keeps its colour in shade over a cream drop shadow', () => {
  const m = { name: 'gold_leaf', base: [0.8, 0.6, 0.22, 1], metal: 0.9, rough: 0.32, clearcoat: [0, 0], tex: { base: null, normal: null, mr: null } };
  const letters = v1Material(m, { node: 'name_letters', canvas: { canvas: [1, 1, 1], trim: [1, 1, 1], shade: [0, 0, 0] } });
  const shadow = v1Material({ ...m, name: 'vinyl_navy' }, { node: 'name_shadow', canvas: { canvas: [1, 1, 1], trim: [1, 1, 1], shade: [0, 0, 0] } });
  assert.equal(letters.kind, KIND.name); assert.equal(shadow.kind, KIND.name);
  assert.deepEqual(letters.base.slice(0, 3), [...NAME_LOOK.gold]);
  assert.ok(letters.metal > 0.3 && letters.metal < 0.8, `half metal, so the diffuse term carries the gold in shade (${letters.metal})`);
  assert.ok(letters.base[0] > letters.base[1] && letters.base[1] > letters.base[2] * 2, 'a warm gold');
  assert.deepEqual(shadow.base.slice(0, 3), [...NAME_LOOK.shadow]);
  assert.equal(shadow.metal, 0);
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(shadow.base) > 0.6, 'the outline is light: it reads on the navy at the golden hour');
});

test('the sailing kit: sleeves over the arm bones, trousers over the leg bones, the hands and head bare; the crew asks for it, kayakers do not', () => {
  assert.equal(KIT.kayak, 1); assert.equal(KIT.sailing, 2);
  // kayak.kyb.gz bones: 7-9 and 31-33 the clavicle, upper and lower arms; 55-56 and 60-61 the thighs and calves; 10 and 34 the hands; 6 the head
  for (const s of [7, 8, 9, 31, 32, 33]) assert.ok(KIT_SLOTS.sleeve.includes(s), `sleeve ${s}`);
  for (const s of [55, 56, 60, 61]) assert.ok(KIT_SLOTS.trouser.includes(s), `trouser ${s}`);
  for (const s of [6, 10, 34, 57, 62, 1, 2]) assert.ok(!KIT_SLOTS.sleeve.includes(s) && !KIT_SLOTS.trouser.includes(s), `bare ${s}`);
  assert.deepEqual(kitWeights([8, 9, 0, 0], [0.7, 0.3, 0, 0]), [1, 0]);           // a forearm vertex: all sleeve
  assert.deepEqual(kitWeights([9, 10, 0, 0], [0.4, 0.6, 0, 0]), [0.4, 0]);        // the wrist: the cuff fades into the hand
  assert.deepEqual(kitWeights([60, 61, 0, 0], [0.5, 0.5, 0, 0]), [0, 1]);         // a knee: trousers
  assert.deepEqual(kitWeights([6, 5, 0, 0], [0.8, 0.2, 0, 0]), [0, 0]);           // the head: skin
  assert.deepEqual(kitWeights([2, 3, 4, 0], [0.5, 0.3, 0.2, 0]), [0, 0]);         // the chest: the top's own weights paint it, not the kit
  // the crew's kit: a signal-colour shell, graphite salopettes (not black), the same two people every sail
  for (const who of ['helm', 'crew']) {
    const k = CREW_LOOKS[who].kit, g = parseInt(k.shorts.slice(1), 16), r = g >> 16, gg = (g >> 8) & 255, b = g & 255;
    assert.ok(r > 0x20 && gg > 0x20 && b > r, `${who}: graphite salopettes (${k.shorts})`);
    assert.ok(/^#[0-9A-F]{6}$/i.test(k.top));
  }
});

test('the stainless tea stain fades to its mean once a pixel spans a spot: the pushpit rail from the chase camera, not the helm view', () => {
  // the speckle: 4 mm spots on a 14 mm lattice (70 cycles a metre); the chase camera sees the rail at about 6 mm a pixel, the helm view at 1 mm
  assert.ok(STAIN_FADE_M[0] >= 0.001 && STAIN_FADE_M[0] <= 0.002, `kept at 1 mm a pixel (${STAIN_FADE_M[0]})`);
  assert.ok(STAIN_FADE_M[1] >= 0.003 && STAIN_FADE_M[1] <= 0.005, `gone by 5 mm a pixel (${STAIN_FADE_M[1]})`);
  assert.ok(STAIN_FADE_M[1] < 1 / 70, 'gone before a pixel spans a whole cycle');
});
