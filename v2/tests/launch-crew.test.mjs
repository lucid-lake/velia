import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { launchPose, createLaunchCrew } from '../render/launchCrew.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const clips = createClips(asset), rig = createFigureRig(asset.json, clips), J = asset.json;
const sortie = (t,gap) => ({elapsed:t, heat:Math.max(0,Math.sin(t*1.13))**5,
  boat:{x:4800,y:.012,z:-3100,heading:.8},basket:{x:4798.42,y:3.862+gap,z:-3098.47,heading:.8}});
const joint = (pal,sex,id) => {
  const i=J.bones.indexOf(id), pos=J.figures[sex].joints[i];
  return [0,1,2].map(k=>{
    const at=12*i+4*k;
    return pos[0]*pal[at]+pos[1]*pal[at+1]+pos[2]*pal[at+2]+pal[at+3];
  });
};
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
test('the pilot keeps a grip and the two handlers brace through release and recovery',()=>{
  for(const i of [0,3,4]){
    const sex=i===3?'female':'male';
    let high=0,drift=0,grip=0;
    for(const reverse of [false,true]){
      let prev;
      for(let j=0;j<=180;j++){
        const t=j/60,gap=(reverse?3-t:t)*1.66;
        const pose=launchPose(i,sortie((reverse?96:20)+t,gap));
        const pal=rig.pose(sex,pose,new Float32Array(J.slots*12));
        assert.ok(pal.every(Number.isFinite));
        const points=['hand_l','hand_r','foot_l','foot_r'].map(id=>joint(pal,sex,id));
        if(prev)high=Math.max(high,...points.map((p,k)=>distance(p,prev[k])));
        drift=Math.max(drift,...pose.feet.map((p,k)=>distance(points[k+2],p)));
        if(i===0 || gap<0.05)grip=Math.max(grip,distance(points[0],pose.hands[0]));
        prev=points;
      }
    }
    assert.ok(grip<.06,'distance to handle or basket '+grip);
    assert.ok(drift<.04,'ankles '+drift);
    assert.ok(high<.135,'one frame at 60 fps '+high);
  }
});
test('the shared skin binds only for a close launch, then retires the group when it leaves the view',t=>{
  const saved=globalThis.GPUBufferUsage;
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2};
  t.after(()=>{if(saved)globalThis.GPUBufferUsage=saved;else delete globalThis.GPUBufferUsage;});
  const buffers=[],device={createBuffer(q){buffers.push(q);return {};},createBindGroup(){return {};}};
  const kayakRender={json:J,clips};
  const launch=createLaunchCrew({device,reg:{},sky:{},shadow:{},kayakRender});
  const s=sortie(22,2.4);
  launch.begin();
  assert.equal(launch.add(s,true,20),false);
  kayakRender.share={writeInst(){},colours(){}};
  assert.equal(launch.add(s,true,290),false);
  assert.equal(buffers.length,0);
  for(let j=0;j<5;j++){
    launch.begin();
    assert.equal(launch.count,0);
    assert.equal(launch.add(s,false,74),true);
    assert.equal(launch.add(s,true,72),true);
    assert.equal(launch.count,10);
    assert.equal(buffers.length,2);
  }
});
