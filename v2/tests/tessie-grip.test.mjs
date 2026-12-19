import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessieHits } from '../sim/tessieHits.js';
import { contactPoint } from '../sim/tessiePlay.js';
import { gripAt, gripPoint } from '../sim/tessieGrip.js';

const cases = [
  ['port', -2, 0, 0, 3], ['starboard', 2, 0, 0, 3],
  ['bow', 0, -5, Math.PI, 3], ['stern', 0, 5, 0, 3],
  ['stationary', 2, 2, 0, 0], ['heeled', -2, 2, 0, 2, 0.55],
];
for (const [name, x, z, psi, u, heel = 0] of cases) {
  test(name + ' keeps one local contact through heel and turn, miss and repeat do nothing', () => {
    const boat = { id: 'a', kind: 'sail', x: 0, z: 0, heading: 0, L: 8.5, B: 3, u, heel };
    const H = createTessieHits(), h = { x, z, locked: true, targetId: boat.id, speed: 6, psi };
    assert.equal(H.contact({ ...h, x: x * 4, z: z * 4 }, [boat], 1).hit, null);
    const r = H.contact(h, [boat], 2);
    assert.equal(r.hit, boat);
    const point = contactPoint({ ...boat, heel: 0 }, x, z);
    const g = gripAt(boat, point, h, 2);
    assert.equal(g.side, r.side);
    assert.equal(g.time, 2);
    assert.equal(g.relativeMs, psi ? 9 : 6 - u);
    const [px, py, pz] = gripPoint(g, { ...boat, heading: Math.PI / 2, x: 20, z: 3, heel: 0.6 });
    assert.ok(Math.abs(px - 20 - g.along) < 1e-6);
    assert.ok(Math.abs(py - g.up * Math.cos(0.6) + g.across * Math.sin(0.6)) < 1e-6);
    assert.ok(Math.abs(pz - 3 - g.across * Math.cos(0.6) - g.up * Math.sin(0.6)) < 1e-6);
    assert.equal(H.contact(h, [boat], 2.1).hit, null);
  });
}
