// The moored boats in the water, not on it: the parts drawn under the waterline (the hulls, a sloop's fin and rudder, the drives, the
// tubes), Tahoe's water over them (the red lost first, deeper is bluer and darker), and each boat's shade on the bed (where it falls,
// and where none is drawn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoored, VF, SLOT } from '../render/mooredCraftMesh.js';
import { SUBMERGED } from '../render/runaboutShade.js';
import { bedShade, MOORED_SHADE } from '../render/mooredCraft.js';

test('the parts under the line: the hull, the drive and the tubes go on down; deck gear, fenders and seats are cut', () => {
  for (const s of [SLOT.hull, SLOT.leg, SLOT.prop, SLOT.tube]) assert.ok(SUBMERGED.keep.includes(s), `slot ${s} drawn under the water`);
  for (const s of [SLOT.fender, SLOT.seat, SLOT.deck, SLOT.line, SLOT.canvas]) assert.ok(!SUBMERGED.keep.includes(s), `slot ${s} cut`);
  assert.ok(SUBMERGED.cut < 0 && SUBMERGED.cut > -0.1);
});

test('the water over a submerged part: red goes first, so a white hull turns blue-green with depth', () => {
  const T = (dw) => SUBMERGED.k.map((k) => Math.exp(-k * dw));
  const [r, g, b] = T(1);
  assert.ok(r < g && g <= b + 0.03, `${r} ${g} ${b}`);
  assert.ok(T(2)[0] < T(0.5)[0], 'deeper is darker');
  assert.ok(SUBMERGED.body[2] > SUBMERGED.body[1] && SUBMERGED.body[1] > SUBMERGED.body[0], 'the in-scatter is the lake blue');
});

test('the sloop has her fin keel and spade rudder under the water at both levels (a 25 ft sloop draws about 1.4 m)', () => {
  for (const lod of ['near', 'far']) {
    const v = buildMoored('sloop', { lod });
    let minY = 0, rudder = false;
    for (let i = 0; i < v.length; i += VF) {
      if (v[i + 6] !== SLOT.hull) continue;
      minY = Math.min(minY, v[i + 1]);
      if (v[i + 1] < -0.8 && v[i + 2] > 2.8) rudder = true;
    }
    assert.ok(minY < -1.3 && minY > -1.6, `${lod}: the fin's tip at ${minY.toFixed(2)} m`);
    assert.ok(rudder, `${lod}: the rudder aft`);
  }
});

test('the shade on the bed: under a boat over clear shallows near the eye; none for a ball, far off, over deep water or a hull aground', () => {
  assert.deepEqual(bedShade('bowrider', -4, 0, 20), [-4, 4]);
  assert.deepEqual(bedShade('sloop', -9, 0.1, 150), [-9, 9.1]);
  assert.equal(bedShade('ball', -4, 0, 20), null);
  assert.equal(bedShade('bowrider', -4, 0, MOORED_SHADE.nearM + 1), null);
  assert.equal(bedShade('cruiser', -MOORED_SHADE.maxDepthM - 1, 0, 20), null);
  assert.equal(bedShade('bowrider', -0.1, 0, 20), null);
  assert.equal(bedShade('bowrider', NaN, 0, 20), null);
});
