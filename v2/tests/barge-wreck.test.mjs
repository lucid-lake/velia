import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bargeGeometry, site, wreckLife} from '../render/bargeWreck.js';

test('Barge II retains 55 floors, 106 ft span and timber/iron materials through the Blender export',()=>{
  const bytes=readFileSync(new URL('../assets/wreck/barge-II.glb',import.meta.url));
  const {model}=bargeGeometry(bytes);
  assert.ok(bytes.length < 3*1024*1024);
  assert.equal(model.length%24,0);
  assert.ok(model.every(Number.isFinite));
  const mats=new Set(), floors=new Set();
  let lo=Infinity,hi=-Infinity;
  for(let k=0;k<model.length;k+=8) {
    const y=model[k+1],mat=model[k+3],u=model[k+4],h=model[k+5];
    assert.ok(y<-.9 && y> -12);
    mats.add(mat);
    if(mat===1 && h>.05 && h<.2)floors.add(Math.round(u/.58));
    if(mat===0 && h>.3 && h<1.09 && Math.abs(model[k+6])<4.92) {
      lo=Math.min(lo,u);hi=Math.max(hi,u);
    }
  }
  assert.equal(floors.size,55);
  assert.deepEqual(mats,new Set([0,1,2,3,4]));
  assert.ok(Math.abs((hi-lo)-106*.3048)<.15);
});

test('Wreck habitat stays at the site, skips dry ground and has deterministic motion seeds',()=>{
  const [x,z]=site(0,0), h=()=>-6;
  const g=wreckLife(h);
  assert.deepEqual(wreckLife(()=>2),[]);
  assert.deepEqual(g,wreckLife(h));
  assert.equal(g.length,5);
  for(const {instances,model} of g) {
    assert.equal(model.length%24,0);
    for(let i=0;i<instances.length;i+=12) {
      assert.ok(Math.hypot(instances[i]-x,instances[i+2]-z)<23);
      assert.ok(instances[i+1]<-1);
    }
  }
});
