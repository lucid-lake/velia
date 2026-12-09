// The moored boats in the water, not on it: the parts drawn under the waterline (the hulls, a sloop's fin and rudder, the drives, the
// tubes), Tahoe's water over them (the red lost first, deeper is bluer and darker), and each boat's shade on the bed (where it falls,
// and where none is drawn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoored, VF, SLOT } from '../render/mooredCraftMesh.js';
import { SUBMERGED } from '../render/runaboutShade.js';
import { bedShade, MOORED_SHADE, WATERPLANES, WP_N, MOORED_CONTACT, fadeShare, MOORED_FADE } from '../render/mooredCraft.js';
import { waterplane } from '../render/loft.js';
import { HULLS as RB_HULLS } from '../render/runaboutMesh.js';
import { MOORED_KINDS } from '../render/mooredCraftMesh.js';
import { TRITOON } from '../render/boatShapes.js';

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

test('the Catalina 28 has her fin keel and spade rudder under the water at her two near levels (she draws 1.60 m)', () => {
  for (const lod of ['L0', 'L1']) {
    const v = buildMoored('sloop', { lod });
    let minY = 0, rudder = false;
    for (let i = 0; i < v.length; i += VF) {
      if (v[i + 6] !== SLOT.hull) continue;
      minY = Math.min(minY, v[i + 1]);
      if (v[i + 1] < -0.8 && v[i + 2] > 2.4) rudder = true;
    }
    assert.ok(minY < -1.5 && minY > -1.7, `${lod}: the fin's tip at ${minY.toFixed(2)} m`);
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

test('the waterplane: where the skin crosses her waterline, inside her sheer, the forefoot clear of the water at the stem', () => {
  for (const [name, H] of Object.entries(RB_HULLS)) {
    const st = waterplane(H, 16);
    assert.equal(st.length, 17);
    assert.equal(st[0][1], 0, `${name}: the stem's forefoot is over the water`);
    const widest = Math.max(...st.map((p) => p[1]));
    assert.ok(widest > H.B * 0.25 && widest < H.B / 2, `${name}: the waterplane's half-beam ${widest.toFixed(2)} inside the sheer's ${H.B / 2}`);
    for (let i = 1; i < st.length; i++) assert.ok(st[i][0] > st[i - 1][0], `${name}: the stations run aft`);
  }
});

test('the contact plans: every kind on even stations, a ball a 0.25 m circle, the pontoon its tubes\' width', () => {
  assert.deepEqual(Object.keys(WATERPLANES), [...MOORED_KINDS]);
  for (const k of MOORED_KINDS) {
    const st = WATERPLANES[k];
    assert.equal(st.length, WP_N + 1, k);
    const dz = st[1][0] - st[0][0];
    for (let i = 1; i < st.length; i++) assert.ok(Math.abs(st[i][0] - st[i - 1][0] - dz) < 1e-9, `${k}: even in z`);
    assert.ok(st.every((p) => p.every(Number.isFinite) && p[1] >= 0 && p[2] > 0), k);
  }
  assert.ok(Math.abs(Math.max(...WATERPLANES.ball.map((p) => p[1])) - 0.247) < 0.01);
  assert.ok(Math.abs(Math.max(...WATERPLANES.pontoon.map((p) => p[1])) - (TRITOON.tubeX + TRITOON.tubeR)) < 1e-9);
  assert.ok(MOORED_CONTACT.reach > 1 && MOORED_CONTACT.nearM <= 300 && MOORED_CONTACT.lift > 0 && MOORED_CONTACT.lift < 0.2);
});

test('a change of level cross-fades over half a second: the new level\'s share rises from 0 to 1, a clock set back ends it', () => {
  assert.equal(MOORED_FADE.fadeS, 0.5);
  assert.equal(fadeShare(10, 10), 0);
  assert.ok(Math.abs(fadeShare(10.25, 10) - 0.5) < 1e-9);
  assert.equal(fadeShare(10.5, 10), 1);
  assert.equal(fadeShare(12, 10), 1);
  assert.equal(fadeShare(9, 10), 1);
});
