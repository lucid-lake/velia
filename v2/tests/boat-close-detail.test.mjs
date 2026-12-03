// The close chase camera's boat and crew detail (look/close-boat-detail, 2026-11-27): the transom's gold-leaf-over-cream lettering,
// the crew's sailing kit painted by the figure's bones (render/kayaks.js KIT), the stainless speckle's fade by the pixel footprint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { v1Material, KIND, NAME_LOOK } from '../render/boat/models.js';
import { STAIN_FADE_M } from '../render/boatModels.js';
import { KIT, KIT_SLOTS, kitWeights, kitGarments, kitPuffM, KIT_PUFF, kitBridgeM } from '../render/kayaks.js';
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
  for (const who of ['helm', 'crew']) assert.ok(/^#[0-9A-F]{6}$/i.test(CREW_LOOKS[who].kit.top));
});

test('the sailing kit: his navy shorts over base-layer tights, her loose trousers near the ankle, both loose', () => {
  const { helm, crew } = CREW_LOOKS;
  const cutOf = (c) => [c.shirtHem, c.cuff, c.hem, c.knee];
  // the hems: his a hand (5-10 cm) above the knee, hers near the ankle (the figure's knee 0.52-0.55 m, its shoe top about 0.1 m)
  assert.ok(helm.cut.hem - helm.cut.knee > 0.04 && helm.cut.hem - helm.cut.knee < 0.11, `shorts hem over the knee (${helm.cut.hem})`);
  assert.ok(crew.cut.hem > 0.1 && crew.cut.hem < 0.18, `trousers to the ankle (${crew.cut.hem})`);
  // painted where they belong: a mid-thigh vertex is cloth on both, a mid-shin one skin on his and cloth on hers
  const thigh = [0.1, 0.75, 0], shin = [0.1, 0.35, 0], legBones = [0, 1];
  assert.equal(kitGarments(thigh, 0, legBones, cutOf(helm.cut)).leg, 1);
  assert.equal(kitGarments(shin, 0, legBones, cutOf(helm.cut)).leg, 0);
  assert.equal(kitGarments(shin, 0, legBones, cutOf(crew.cut)).leg, 1);
  assert.equal(kitGarments([0.1, 0.05, 0], 1, legBones, cutOf(crew.cut)).leg, 0, 'the shoe stays a shoe');
  // loose, not skin-tight: every garment stands 6 mm or more off the skin, the shorts flare toward the hem, the trousers fall
  // looser below the knee, the shirt blouses over the waistband (and is gone again under the buoyancy aid's hem)
  const at = (bp, g, c) => kitPuffM(bp, 0, g, cutOf(c));
  assert.ok(at(thigh, legBones, helm.cut) >= 0.012);
  assert.ok(at([0.1, helm.cut.hem + 0.01, 0], legBones, helm.cut) > at([0.1, 0.9, 0], legBones, helm.cut), 'the shorts flare');
  assert.ok(at(shin, legBones, crew.cut) > at(thigh, legBones, crew.cut), 'the trousers fall loose below the knee');
  assert.ok(at([0.1, 0.35, 0], legBones, helm.cut) === 0, 'his bare shin stays on the skin');
  assert.ok(at([0.05, helm.cut.shirtHem + 0.03, 0.1], [0, 0], helm.cut) >= KIT_PUFF.blouse * 0.9, 'the shirt hangs over the waist');
  assert.ok(at([0.05, 1.14, 0.1], [0, 0], helm.cut) < 0.002, 'clear of the vest (its hem at 1.15 m, 10-15 mm off the body)');
  assert.ok(at([0.4, 1.45, 0], [1, 0], helm.cut) >= 0.006, 'a loose sleeve');
  assert.equal(at([0.66, 1.45, 0], [1, 0], helm.cut), 0, 'his forearm bare past the pushed-up cuff');
  // one surface over the hips: the seat's cleft filled (pushed back), the side of the hip left where it is
  assert.ok(kitBridgeM([0, 0.95, -0.12]) < -0.025, 'the cleft bridged');
  assert.equal(kitBridgeM([0.12, 0.95, -0.12]), 0, 'the hip untouched');
  assert.equal(kitBridgeM([0, 1.3, -0.12]), 0, 'the back untouched');
  // his layers: navy shorts over charcoal base-layer tights to the ankle (a shin is tights, not skin; the shorts' hem stands
  // off them); her trousers a navy lifted off black; the shorts lighter than the tights so the two layers read
  const lum = (h) => { const g = parseInt(h.slice(1), 16); return (0.2126 * (g >> 16) + 0.7152 * ((g >> 8) & 255) + 0.0722 * (g & 255)) / 255; };
  const hc = [...cutOf(helm.cut), helm.cut.tights];
  assert.equal(kitGarments(shin, 0, legBones, hc).tights, 1, 'his shin in tights');
  assert.equal(kitGarments(thigh, 0, legBones, hc).tights, 0, 'under the shorts, not over them');
  assert.equal(kitGarments([0.1, 0.05, 0], 1, legBones, hc).tights, 0, 'the shoe stays a shoe');
  assert.equal(kitGarments(shin, 0, legBones, [...cutOf(crew.cut), crew.cut.tights]).tights, 0, 'none on her');
  assert.ok(helm.cut.tights > 0.04 && helm.cut.tights < 0.14, `tights into the shoe (${helm.cut.tights})`);
  assert.ok(lum(helm.kit.shorts) > lum(helm.kit.tights) * 1.05 && lum(helm.kit.shorts) < 0.3, `navy shorts over darker tights (${helm.kit.shorts} / ${helm.kit.tights})`);
  const g = parseInt(helm.kit.shorts.slice(1), 16); assert.ok((g & 255) > (g >> 16) + 0x20, 'the shorts a navy');
  assert.ok(lum(crew.kit.shorts) > 0.15 && lum(crew.kit.shorts) < 0.35, `navy trousers (${crew.kit.shorts})`);
});

test('the stainless tea stain fades to its mean once a pixel spans a spot: the pushpit rail from the chase camera, not the helm view', () => {
  // the speckle: 4 mm spots on a 14 mm lattice (70 cycles a metre); the chase camera sees the rail at about 6 mm a pixel, the helm view at 1 mm
  assert.ok(STAIN_FADE_M[0] >= 0.001 && STAIN_FADE_M[0] <= 0.002, `kept at 1 mm a pixel (${STAIN_FADE_M[0]})`);
  assert.ok(STAIN_FADE_M[1] >= 0.003 && STAIN_FADE_M[1] <= 0.005, `gone by 5 mm a pixel (${STAIN_FADE_M[1]})`);
  assert.ok(STAIN_FADE_M[1] < 1 / 70, 'gone before a pixel spans a whole cycle');
});
