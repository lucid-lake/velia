import test from 'node:test';
import assert from 'node:assert/strict';
import { guestMotion } from '../render/guestMotion.js';
import { buildTourMeshes } from '../render/tourBoatMesh.js';
import { buildPaddleMeshes } from '../render/paddleWheelerMesh.js';

for (const build of [buildTourMeshes, buildPaddleMeshes]) {
  test(build.name + ' keeps its material slots and vertex allocation with articulated guests', () => {
    const rig = guestMotion(), m = build(rig), plain = build();
    assert.deepEqual(m.runs, plain.runs);
    assert.equal(m.data.length, plain.data.length);
    const tags = new Set();
    for (let i=6; i<m.data.length; i+=7) {
      const slot = plain.data[i], id=(m.data[i]-slot)*1024;
      assert.equal(Math.round(m.data[i]),slot);
      assert.ok(Number.isInteger(id) && id >= 0);
      if (id) tags.add(id);
    }
    assert.ok(tags.size > 10);
    assert.equal(Math.max(...tags)*12,rig.length);
    const pose = new Float32Array(rig.length).fill(NaN);
    rig.update(pose,0,30);
    assert.ok(pose.every(Number.isFinite));
    const start = pose.slice();
    rig.update(pose,0,31);
    assert.notDeepEqual(pose,start);
  });
}
test('a sighting prompts only the near rail and the gesture settles', () => {
  const idle=guestMotion(), live=guestMotion();
  buildPaddleMeshes(idle); buildPaddleMeshes(live);
  const a=new Float32Array(idle.length), b=new Float32Array(live.length);
  for (const t of [0,2,10]) {
    idle.update(a,0,t);
    live.update(b,0,t,t<5?{x:42,z:9}:null);
    if (t===2) {
      assert.notDeepEqual(a,b);
      assert.deepEqual(a.slice(0,12),b.slice(0,12));
    } else assert.deepEqual(a,b);
  }
});
