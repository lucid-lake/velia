import { spectatorBoats } from '../regatta/spectators.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ridePosture } from '../render/craftPosture.js';
import { createSmallCraftRender, CRAFT_FIG } from '../render/smallCraft.js';
import { createClips } from '../sim/kayak-clip.js';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createBoatCrew } from '../render/boat/crew.js';

test('a glance leads the chest, with no synchronized nod or change to fixed grips', () => {
  const pose = (t, seat, held = false) => {
    const p = {hip:[0,1,0], across:[1,0,0], up:[0,1,0], headPitch:0, headYaw:0,
      hands:[[.2,held ? 1.5 : 1.2,0],[-.2,1.2,0]], feet:[[0,.1,0],[.3,.1,0]]};
    return ridePosture(p,{roll:.07,pitch:.028},6,t,0,seat);
  };
  const start = pose(0,0), lift = pose(1,0), hold = pose(1.7,0);
  assert.ok(lift.headYaw > .5 && lift.across[2] < .05);
  assert.ok(hold.across[2] > .18 && hold.up[0] > .08);
  assert.ok(pose(1.7,1).headYaw < 0);
  assert.deepEqual(pose(1,0), lift);
  for (const key of ['hands','feet','hip']) assert.deepEqual(hold[key],start[key]);
  for (let i=0;i<600;i++) {
    const p = pose(i/60,1,true);
    assert.ok(Math.abs(p.headYaw + Math.atan2(p.across[2],p.across[0])) < 1e-6);
  }
});

test('at the helm, follow the trimmer’s extended arm to the closing launch', () => {
  const c = createBoatCrew();
  let indicated=0, checked=0;
  for (let i=0;i<720;i++) {
    const boat = i>480 ? {dir:[.92,0,-.39],dist:36,cpa:14,tcpa:7} : null;
    c.step(1/60,{u:4,heel:.08,pitch:0,boom:.4,rudder:0,awa:-.8,aws:6,jibSheet:.4,boat});
    const h = c.targets('helm',1);
    c.targets('crew',1);
    if (c.state.mind.point.k > .95) {
      indicated++;
      if (h.headYaw + Math.atan2(h.across[2],h.across[0]) > .96) checked++;
    }
  }
  assert.ok(indicated > 30 && checked > 18, JSON.stringify({indicated,checked}));
});

test('open boats and rentals use the near rig, leave the docks empty and stay within budget', async t => {
  const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
  const share = {skinBGL:{},writeInst(){},colours(){}};
  const kayakRender = {share, clips:createClips(asset), json:asset.json};
  const shader = globalThis.GPUShaderStage, usage = globalThis.GPUBufferUsage;
  globalThis.GPUShaderStage ??= {VERTEX:1, FRAGMENT:2};
  globalThis.GPUBufferUsage ??= {COPY_DST:8, UNIFORM:64, STORAGE:128, VERTEX:32};
  t.after(() => {
    if (!shader) delete globalThis.GPUShaderStage;
    if (!usage) delete globalThis.GPUBufferUsage;
  });
  let last;
  const device = {
    createBuffer:d=>d, createBindGroupLayout:d=>d, createBindGroup:d=>d, createPipelineLayout:d=>d,
    queue: {writeBuffer(buffer, offset, data, start, size) {
      if (buffer.label === 'craft-figure-palette') last = data.slice(start,start+size);
    }},
  };
  const opts = {device, reg:{shader(){},add(){}}, sky:{},shadow:{},hdrTarget:{format:'rgba16float'},frameStruct:'', kayakRender, kits:['pontoon','wake'],jetski:false};
  const renderer = createSmallCraftRender(opts);
  const frame = {eye:[0,3,8],heightAt:()=>0,focal:900,time:0};
  for (const kit of opts.kits) {
    const boat = {id:kit,kind:'power',row:{kit},heading:0,v:4,x:0,z:0};
    renderer.update([boat], frame);
    assert.equal(renderer.stats.figures,3);
    const original = last;
    renderer.update([boat], {...frame,time:2.15});
    assert.ok(last.every(Number.isFinite));
    const stride = last.length / 3;
    for (let i=0;i<3;i++) assert.notDeepEqual(last.slice(i*stride,(i+1)*stride), original.slice(i*stride,(i+1)*stride));
    renderer.update([boat],frame);
    assert.deepEqual(last,original);
    renderer.update([{...boat,docked:true}],frame);
    assert.equal(renderer.stats.figures,0);
    renderer.update(Array.from({length:7},(_,i)=>({...boat,id:kit+i,x:i*4})),frame);
    assert.equal(renderer.stats.figures, CRAFT_FIG.max+2);
    renderer.update([boat],{...frame,eye:[0,10,850]});
    assert.equal(renderer.stats.figures,0);
  }
  const [launch] = spectatorBoats('wednesday-sail');
  const press = {...launch, x:0, z:0};
  renderer.update([press], frame);
  assert.equal(renderer.stats.groups.camera, 1);
  assert.equal(renderer.stats.figures, 3);
  for (const boats of [[{...press, press:false}], [{...press, z:850}], [{...press, press:false, id:'first'}, press]]) {
    renderer.update(boats, frame);
    assert.equal(renderer.stats.groups.camera, undefined);
  }
});

test('a free seat can shade the eyes, with staggered attention and planted feet', () => {
  const at = (time, seat) => ridePosture({freeSeat:true, hip:[0,1,0], across:[1,0,0], up:[0,1,0],
    headPitch:0, headYaw:0, hands:[[-.17,1.12,-.34],[.16,1.12,-.31]],
    feet:[[0,.1,0],[.3,.1,0]]}, {}, 3, time, 0, seat);
  assert.ok(at(5,0).hands[0][1] > 1.62);
  assert.deepEqual(at(3,0).feet, at(5,0).feet);
  assert.deepEqual(at(3,1).hands, at(4.6,1).hands);
  assert.deepEqual(at(3,-1).hands, at(5,-1).hands);
  assert.deepEqual(at(3,0).hands, at(7,0).hands);
});
