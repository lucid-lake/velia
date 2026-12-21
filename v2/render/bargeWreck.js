// Emerald Bay Barge II. California State Parks Maritime Heritage Trail dive cards 3–4.
// The site fix is for the pair. Fit this hull parallel to the local 6 m contour.
// The estimated beam and cross-slope siting are artistic reconstruction.
import { parseGlb, meshPrimitives } from '../engine/gltf.js';
import { mulberry32 } from '../../src/sim/core/rng.js';
import { createShelf } from './fannetteShelf.js';
import { habitat } from './fannetteHabitat.js';

const N = Math.sqrt(1-.56**2);
export const site = (u,v) => [859.4+.56*u+N*v,86.6-N*u+.56*v];
export function bargeGeometry(bytes) {
  const g=parseGlb(bytes);
  const parts=meshPrimitives(g,0);
  const model=new Float32Array(parts.reduce((sum,p)=>sum+p.indices.count*8,0));
  let off=0;
  for(const {attributes,indices,material} of parts) {
    const a=attributes.POSITION.array;
    for(const i of indices.array) {
      const u=a[3*i], h=a[3*i+1], v=a[3*i+2];
      // Roll the complete timber structure as a rigid hull.
      const [x,z]=site(u,.9*v-.436*h);
      const y=-6.48-.031*u+.436*v+.9*h;
      model.set([x,y,z,material,u,h,v,0],off);
      off+=8;
    }
  }
  return {model,instances:new Float32Array([0,0,0,1,0,0,0,0,4,1,0,0])};
}

export function wreckLife(height) {
  const rand=mulberry32(3612);
  const groups=[];
  // Reuse the nearshore models. Scatter only at the timbers and the adjacent
  // gravel pockets. The schools cruise outside the exposed outer rail.
  for(const {kind,model} of habitat(()=>-6)) {
    if(kind==='pine')continue;
    const instances=[];
    const fish=kind==='shiners', plant=kind==='pondweed';
    const pockets=fish ? [[-11,-5.95],[-7.2,-4.66],[1,-7],[11,-6],[-16,-1],[5,-2],[-10,-2.5]] :
      [[-14,-5.3],[-17.6,-2.8],[-17,-5.4],[-13,-5.55],[-16,-5],[2,-5.1],[-6,-5.5],[13,-5.7],[16,1],[7,5.2],[-6,5.2]];
    for(const [cx,cz] of pockets)for(let i=0;i<(fish?38:plant?23:29);i++) {
      const u=cx+(rand()-.5)*4.3, v=cz+(rand()-.5)*1.51;
      const [x,z]=site(u,v),y=height(x,z);
      if(y>=-1.8 || y < -15)continue;
      if(fish) {
        const fy=(cx< -6 ? -4.52 : -3.55)+rand()*1.12+(cz<-4?-.47:0);
        if(fy<y+1)continue;
        instances.push(x,fy,z,.087+rand()*.063,cx*.26+rand()*.42,.7+rand()*.3,rand()*6,0,3,.74+rand()*.5,0,0);
      } else if(plant) {
        if(y< -11.7)continue;
        instances.push(x,y-.085,z,.32+rand()*1.07,rand()*6.28,0,0,0,2,.5+rand()*.53,rand()*6,0);
      } else {
        const r=.048+.51*rand()**4;
        instances.push(x,y-.055*r,z,r,rand()*6.28,r*(.46+rand()*.52),.76+rand()*.47,.13,0,.58+rand()*.54,rand()*12,0);
      }
    }
    if(instances.length)groups.push({model,instances:new Float32Array(instances)});
  }
  return groups;
}
export async function createWreck(options) {
  const response=await fetch(new URL('../assets/wreck/barge-II.glb',import.meta.url));
  if(!response.ok)throw new Error('Barge II '+response.status);
  const detailGroups=[bargeGeometry(await response.arrayBuffer()),...wreckLife(options.height)];
  return createShelf({...options,detailGroups});
}
