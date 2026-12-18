// A controlled soaring day over a flat meadow. This exercises the real
// thermals, both private air caches and the player's hands-off physics.
// Visibility here is only a bearing estimate. Review the real terrain in Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGliderPlayer } from '../../living/gliderPlayer.js';
import { createSun } from '../../sim/sun.js';

const sun = createSun(), dt = 1/60;
function flight(craft, seed) {
  const B = { state:{x:0,z:0}, phys:{state:{heading:0,trueWind:{angle:0}}}, driven:true, drive(){}, drivenBy:()=>false };
  const traffic = { enabled:true, clear(){this.peers=[];}, wings(id,mesh,peers){this.peers=peers;} };
  const heli = { traffic, fleet:[], gliderPass(){return null;}, glider(){} };
  const render = { meshFor:()=>null, update(){} };
  const g = createGliderPlayer({
    B, seed, height:()=>50, windField:{sample:()=>({vx:1.5,vz:0,speed:1.5})},
    windT:()=>0, aloft:()=>null, hour:()=>15, sunAt:h=>sun.sunAt(h), towns:[],
    render:()=>render, services:()=>null, reduced:()=>false, headless:true, aspect:()=>16/9,
    card:()=>false, wheelOpen:()=>false, played:()=> 'boat', craft:()=>craft,
    birds:()=>({guide(){},setAir(){}}), heli:()=>heli, skyActivity:()=>traffic,
  });
  assert.ok(g.swap().ok);
  let nearest=Infinity, ahead=0;
  const states=new Set();
  for (let i=0;i<9000;i++) {
    g.camera(dt,{},null); g.step(dt);
    const c=g.craft;
    if (!c || !traffic.peers?.length) break;
    let seen=false;
    for (const b of traffic.peers) if (b.on) {
      const a=b.pose, x=a.x-c.p.x, y=a.y-c.p.y, z=a.z-c.p.z, d=Math.hypot(x,y,z);
      nearest=Math.min(nearest,d); states.add(b.state);
      if ((Math.sin(c.heading)*x-Math.cos(c.heading)*z)/d>.86 && Math.abs(y)<.35*d && d<440) seen=true;
    }
    if (seen) ahead+=dt;
  }
  return {nearest,ahead,states};
}
for (const craft of ['hang','para','sailplane']) test(craft+' club flights over 12 seeds',()=>{
  let climbs=0, visible=0;
  for (let seed=1;seed<=12;seed++) {
    const {nearest,ahead,states}=flight(craft,seed);
    assert.ok(nearest>60 && Number.isFinite(nearest),craft+' '+seed+' closest '+nearest);
    if (ahead>1) visible++;
    if (states.has('probe') && states.has('circle') && states.has('depart')) climbs++;
  }
  assert.ok(climbs>=8 && visible>=8,craft+' climb '+climbs+' ahead '+visible);
});
