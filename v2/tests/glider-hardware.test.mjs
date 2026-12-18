// Test the exported near meshes, including both mirrored assemblies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hangMesh, paraMesh } from './helpers/crafts.mjs';
import { sailMesh } from './helpers/sailplane.mjs';
import { HANG, SLOT, VF } from '../render/gliderMesh.js';
import { BODY } from '../render/sailplaneMesh.js';
import { PARA } from '../render/paraMesh.js';

function fittings(mesh, run = 'near') {
  const { first, count } = mesh.runs[run], points = [];
  for (let i = first; i < first + count; ++i) {
    const offset = i * VF;
    if (mesh.data[offset + 6] === SLOT.fitting) points.push(mesh.data.subarray(offset, offset + 3));
  }
  return points;
}

test('the pressure inlet is recessed behind a metal lip and clears the nose', () => {
  const lip = fittings(sailMesh()).filter(([, , z]) => z < BODY.noseZ - 0.027);
  const radii = lip.map(([x, y]) => Math.hypot(x, y - BODY.rows[0][1]));
  assert.ok(lip.length >= 18 && Math.min(...radii) < 0.009 && Math.max(...radii) > 0.011);
});

test('the hang glider corner pins and the two locking sleeves are paired', () => {
  const hang = fittings(hangMesh()), para = fittings(paraMesh());
  for (const side of [-1, 1]) {
    const [bx, by, bz] = HANG.frame.base;
    assert.ok(hang.some(([x, y, z]) => side * x > bx + 0.053 && Math.hypot(y - by, z - bz) < 0.02));
    assert.ok(para.some(([x, y, z]) => side * x > 0.197 && Math.abs(y - PARA.pivot[1]) < 0.028 && z < -0.018));
  }
});
