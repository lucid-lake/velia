import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { balloon,forecast } from '../sim/balloon.js';
import { companions } from '../sim/glider/companions.js';
import { createCraft } from '../sim/glider/flight.js';
import { POLARS } from '../sim/glider/polars.js';
import { trimMs } from '../sim/glider/glide.js';
import { propData,createTraffic } from '../render/skyTraffic.js';
const calm={vx:1.5,vz:-.7};
const open={x:0,z:0,wind:()=>calm,wet:()=>false,blocked:()=>false,depth:()=>30,waves:()=>0};
test('two reachable deep intercepts before release, no departure into rain, shore or strong wind',()=>{
  const plan=forecast(open,calm,open.depth,open.blocked);
  assert.equal(plan.length,2); assert.ok(plan[1].t-plan[0].t>=40);
  for (const conditions of [{wet:()=>true},{depth:x=>x>170?1:30},{wind:()=>({vx:4,vz:0})},{blocked:()=>true}]) {
    const b=balloon({...open,...conditions}); b.step(30,6.2);
    assert.equal(b.state.phase,'held'); assert.ok(b.state.folded);
  }
  const b=balloon(open); b.step(1,12); assert.ok(!b.state.on);
});
test('catch the drifting basket at deck height, go around when the first pass is blocked',()=>{
  for(const block of [false,true]) {
    let t=0;
    const b=balloon({...open,blocked:()=>block && t>63 && t<79});
    const phases=new Set();
    for (;t<190;t+=.1) {
      b.step(.1,6.3); const {boat,basket,phase}=b.state; phases.add(phase);
      if(phase==='gather') {
        assert.equal(basket.y,3.85); assert.ok(Math.abs(Math.hypot(basket.x-boat.x,basket.z-boat.z)-2.2)<.001);
      }
    }
    assert.ok(phases.has('drift')); assert.equal(phases.has('retry'),block);
    assert.equal(b.state.phase,'packed');
  }
});
test('actual Blender files are finite and fit together within the graphics budget',()=>{
  let bytes=0;
  for(const name of ['tender','sierra','stowed','deckhands','passengers','tender-mid','tender-far','sierra-mid','sierra-far']) {
    const a=propData(readFileSync(new URL('../assets/sky/'+name+'.glb',import.meta.url)));
    assert.equal(a.length%21,0); assert.ok(a.every(Number.isFinite));
    if (name==='sierra-mid' || name==='sierra-far') {
      assert.equal(a.length/21,name==='sierra-mid' ? 3538 : 394);
      assert.ok(a.some((v,i)=>i%7===1 && v<.5),'basket floor retained in '+name);
    }
    bytes+=a.byteLength;
  }
  assert.ok(bytes<4*1024*1024);
  const t=createTraffic(null,()=>assert.fail('unexpected asset request'),false);
  t.update([0,0,0],new Float32Array(160)); assert.equal(t.stats.calls,0);
});
for(const polar of Object.values(POLARS)) test(polar.id+' pilots read lift independently without steering the player',()=>{
  const speed=y=>trimMs(polar,y), player=createCraft(polar,{p:{x:0,y:400,z:0},heading:0,speedMs:speed(400),w:{x:0,y:0,z:0}});
  const before=JSON.stringify(player);
  const simulate=lite=>{
    let up=4;
    const g=companions({player,polar,cue:{x:40,z:-320},side:1,seed:42,lite,speed,ground:()=>0,surface:()=>0,
      makeAir:()=>({frame(){},feel(p,h,b,k,a){Object.assign(a,{wx:0,wz:0,wy:up,dw:0,dg:0,dq:0,gw:0,gx:0,gz:0});}})});
    const seen=new Set();
    for(let i=0;i<2400;i++) {
      if(i===900) up=-2;
      g.step(1/60,[]); seen.add(g.peers[0].state);
    }
    assert.equal(g.peers.length,lite?1:2); assert.ok(seen.has('circle')); assert.ok(seen.has('depart'));
    for(const b of g.peers) assert.ok(Number.isFinite(b.pose.y) && b.pose.y>150);
    assert.equal(JSON.stringify(player),before);
    return g.peers.map(b=>b.pose);
  };
  assert.deepEqual(simulate(false),simulate(false)); simulate(true);
});
test('accelerated sunset and shear hold the flight. Two missed approaches divert over a flat shore',()=>{
  for (const o of [{rate:()=>80},{wind:(x,z,y)=>y>20 ? {vx:5,vz:0} : calm}]) {
    const b=balloon({...open,...o}); b.step(5,6.3); assert.equal(b.state.phase,'held');
  }
  let t=0;
  const b=balloon({...open,wind:()=>({vx:2,vz:0}),depth:x=>x<305?20:-2,blocked:x=>t>55 && x<300});
  for(;t<190;t+=.1) b.step(.1,6.3);
  assert.equal(b.state.phase,'landed'); assert.ok(b.state.boat.x<305);
  assert.equal(b.state.basket.y,2);
});

function flightFixture() {
  const polar = POLARS.hang, speed = y => trimMs(polar, y);
  const player = createCraft(polar, { p: { x: 0, y: 400, z: 0 }, heading: 0, speedMs: speed(400), w: { x: 0, y: 0, z: 0 } });
  const still = { wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, dq: 0, gw: 0, gx: 0, gz: 0 };
  return companions({
    player, polar, speed, cue: { x: 0, z: -600 }, side: 1, seed: 1, lite: true, hill: true,
    ground: () => 0, surface: () => 0,
    makeAir: () => ({ frame() {}, feel(p, h, b, k, a) { Object.assign(a, still); } }),
  });
}

test('avoid the closest traffic on either side, even when the player is on the opposite side', () => {
  for (const side of [-1, 1]) {
    const flight = flightFixture(), b = flight.peers[0], { c } = b;
    const at = m => ({
      ...c.p, x: c.p.x + m * Math.cos(c.heading), z: c.p.z + m * Math.sin(c.heading),
      vx: c.v.x, vy: c.v.y, vz: c.v.z, on: true,
    });
    Object.assign(flight.player.p, at(-side * 40));
    Object.assign(flight.player.v, c.v);
    flight.step(1/60, [{ pose: at(side * 15) }, { pose: at(-side * 70) }]);
    assert.equal(b.state, 'yield');
    assert.equal(Math.sign(b.bank), -side);
  }
});

test('the same ramp flight at 30, 60 and 120 Hz integrates identically', () => {
  function flown(hz) {
    const flight = flightFixture();
    for (let i = 0; i < 10 * hz; i++) flight.step(1/hz, []);
    return flight.peers[0].pose;
  }
  assert.deepEqual(flown(30), flown(60));
  assert.deepEqual(flown(120), flown(60));
});

test('tender holds its line through launch gusts and can turn under twin thrust after a reversal', () => {
  for (const hz of [10, 60, 120]) for (const reversal of [false, true]) {
    let t = 0;
    const b = balloon({ ...open, wind() {
      const angle = t < 3 ? 0 : reversal ? Math.PI : .09 * Math.cos(t * 2);
      return { vx: 1.6 * Math.sin(angle), vz: -1.6 * Math.cos(angle) };
    } });
    for (let i = 0; i < 180 * hz; i++) {
      t = i / hz;
      const boat = b.state.boat, rate = boat.yawRate;
      b.step(1 / hz, 6.3);
      assert.ok(Math.abs(boat.yawRate) <= .115);
      assert.ok(Math.abs(boat.yawRate - rate) * hz < .043);
      if (!reversal && t < 12) assert.ok(Math.abs(boat.heading) < .08);
    }
    assert.equal(b.state.phase, 'packed');
  }
});
test('the pressure lobes match the sixteen load tapes in both close meshes',()=>{
  for(const name of ['sierra','sierra-mid']) {
    const mesh=propData(readFileSync(new URL('../assets/sky/'+name+'.glb',import.meta.url)));
    const full=new Set(),sewn=new Set();
    for(let i=0;i<mesh.length;i+=7) {
      const x=mesh[i],y=mesh[i+1],z=mesh[i+2];
      if(Math.abs(y-17)>.001) continue;
      const phase=16+Math.atan2(z,x)*8/Math.PI;
      // At the widest station the sewn profile is 9.79 m with a
      // 41% pressure bulge. Check crowns and valleys to within 2 mm.
      const radius=Math.hypot(x,z);
      if(Math.abs(radius-9.8743)<.002) full.add(Math.floor(phase)%16);
      if(Math.abs(radius-9.6214)<.002) sewn.add(Math.round(phase)%16);
    }
    assert.equal(full.size,16,name+' rounded lobes');
    assert.equal(sewn.size,16,name+' recessed seams');
  }
});
test('the launch has open netting on both sides and a clear basket landing area',()=>{
  const mesh=propData(readFileSync(new URL('../assets/sky/tender.glb',import.meta.url)));
  const edges=[new Set(),new Set()];
  for(let i=0;i<mesh.length;i+=7) {
    const x=mesh[i],y=mesh[i+1],z=mesh[i+2];
    if(Math.abs(x)<1.07&&Math.abs(z-2.2)<.75) assert.ok(y<=3.851);
    if(Math.abs(Math.abs(x)-6.06)<.005&&Math.abs(y-6.03)<.005) {
      edges[Number(x>0)].add(Math.round(z*10));
    }
  }
  assert.equal(edges[0].size,edges[1].size);
  assert.ok(edges[0].size>=110,'open cells spanning all seven bays on each side');
});
