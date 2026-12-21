import { test } from 'node:test';
import assert from 'node:assert/strict';
import { habitat } from '../render/fannetteHabitat.js';

test('Fannette detail stays local, submerged and reproducible', () => {
  assert.deepEqual(habitat(()=>2), []);
  const height = (x,z)=>-5-.36*(x-59)+.024*z;
  const groups = habitat(height);
  assert.deepEqual(groups,habitat(height));
  assert.deepEqual(new Set(groups.map(g=>g.kind)),new Set(['pine','granite','pondweed','shiners']));
  for (const {kind,model,instances} of groups) {
    assert.equal(model.length%24,0);
    assert.equal(instances.length%12,0);
    assert.ok(model.every(Number.isFinite) && instances.every(Number.isFinite));
    for (let i=0;i<instances.length;i+=12) {
      const [x,y,z,scale]=instances.subarray(i,i+4);
      assert.ok(Math.hypot(x-59,z) < 39 && y < -1);
      if(kind==='pondweed') assert.ok(Math.abs(y-height(x,z)+.1)<.0001);
      if(kind==='shiners') assert.ok(scale<.13 && y>height(x,z)+.59);
    }
  }
});

test('Reused Fannette meshes keep a fixed upper bound on commands and buffer space', () => {
  const groups=habitat(()=>-6);
  assert.ok(groups.length<=6);
  assert.ok(groups.reduce((bytes,g)=>bytes+g.model.byteLength+g.instances.byteLength,0)<180*1024);
  assert.ok(groups.reduce((tris,g)=>tris+g.model.length/24*g.instances.length/12,0)<220000);
});
