// Minden–Tahoe (KMEV). Thresholds in the Tahoe grid, projected from FAA
// coordinates published at https://airnav.com/airport/MEV . Scenic only.
// The valley in the far terrain grid is flattened just above lake datum.
import { mindenApron } from './mindenApron.js';

export const STRIPS = [
  ['16', '34', 30183.1, -6420.9, 30200.0, -4166.2, 30.5],
  ['12', '30', 29617.1, -5754.0, 30767.3, -4620.7, 22.9],
  ['12G', '30G', 30481.5, -5137.8, 30926.5, -4699.3, 18.3],
];
const digits = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', '', 'afgecd'];
const segments = [[9,0,2,10],[5,4,9,2],[-5,4,9,2],[-9,0,2,10],[-5,-4,9,2],[5,-4,9,2],[0,0,2,10]];

export function mindenParts() {
  const parts = new Map();
  function quad(vertices, n, a, kind = 6) {
    const key = a + kind * 0x1000000;
    if (!parts.has(key)) parts.set(key, { who: 'minden', kind, double: false, a, b: a, rough: 0.85, pos: [], nrm: [], idx: [] });
    const p = parts.get(key), i = p.pos.length / 3;
    for (const v of vertices) { p.pos.push(...v); p.nrm.push(...n); }
    p.idx.push(i, i+1, i+2, i, i+2, i+3);
  }
  function slab(x,z,y,a,l,w,c,kind) {
    const s = Math.sin(a), t = Math.cos(a);
    const pt = (f,r) => [x + (s*f*l+t*r*w)/2, y, z + (-t*f*l+s*r*w)/2];
    quad([pt(-1,-1),pt(-1,1),pt(1,1),pt(1,-1)], [0,1,0], c, kind);
  }
  function box(x,z,y,a,l,w,h,c) {
    slab(x,z,y+h,a,l,w,c);
    const s = Math.sin(a), t = Math.cos(a);
    const pt = (f,r,u) => [x + (s*f*l+t*r*w)/2, y+u*h, z + (-t*f*l+s*r*w)/2];
    for (const k of [-1,1]) {
      quad([pt(k,k,0),pt(k,-k,0),pt(k,-k,1),pt(k,k,1)], [k*s,0,-k*t], c);
      quad([pt(-k,k,0),pt(k,k,0),pt(k,k,1),pt(-k,k,1)], [k*t,0,k*s], c);
    }
  }
  slab(30200,-5300,0.09,0,14600,13100,0xa99674,13);
  slab(29887.5,-6060,0.16,0,760,335,0x888680);
  mindenApron({box,slab});
  const yellow = 0xd4ac55, white = 0xd7d5c7;
  for (const [id,rev,x,z,X,Z,w] of STRIPS) {
    const a = Math.atan2(X-x,z-Z), L = Math.hypot(X-x,Z-z), turf = id === '12G', main = id === '16';
    const mark = (f,r,l,b,c,y,angle = 0) => slab(x+Math.sin(a)*f+Math.cos(a)*r,z-Math.cos(a)*f+Math.sin(a)*r,y,a+angle,l,b,c);
    if (turf) {
      mark(L/2,0,L,w,0x9e8860,0.18);
      for (const k of [-1,1]) mark(L/2,k*3,L,1.5,0x927f60,0.19);
      for (const f of [0,L]) for (const r of [-1,1]) {
        mark(f,r*w/2,4,5,white,0.2);
        mark(f,r*(w/2+5),4,5,0xf16b26,0.2);
      }
      continue;
    }
    const side = main ? 95 : -73;
    mark(L/2,side,L,13,0x605d56,0.18);
    for (const t of [10,L*0.22,L*0.42,L*0.68,L-10]) {
      mark(t,side/2,Math.abs(side),14,0x605d56,0.19,Math.PI/2);
      mark(t,side/2,Math.abs(side),0.38,yellow,0.20,Math.PI/2);
    }
    mark(L/2,side,L,0.4,yellow,0.21);
    if (main) for (const t of [24,190,380,586]) mark(t,125,80,18,0x77736a,0.22,Math.PI/2);
    if (!main) mark(L-39,-96,70,14,0x605d56,0.19,Math.PI/2);
    const y = main ? 0.34 : 0.25;
    mark(L/2,0,L+10,w+12,0x968564,0.15);
    mark(L/2,0,L,w,main ? 0x434344 : 0x484747,y);
    for (const k of [-1,1]) {
      for (const r of [-1,1]) {
        mark(L/2+k*(L/2-224),r*2,220,1.1,0x343434,y+0.012);
        mark(L/2+k*(L/2-224),r*3.4,142,0.5,0x383837,y+0.012);
      }
    }
    for (const k of [-1,1]) mark(L/2,k*(w/2-0.65),L,0.65,white,y+0.03);
    for (let t=110;t<L-95;t+=60) mark(t,0,35,0.92,white,y+0.04);
    for (const k of [1,-1]) {
      const at = (f,r,l,b) => mark(k === 1 ? f : L-f,k*r,l,b,white,y+0.04);
      for (const sign of [-1,1]) {
        for (let j=0;j<(main?4:3);j++) at(28,sign*(2+j*3),34,1.65);
        if (main) at(305,sign*9,45,5);
      }
      for (const [i,d] of [...(k === 1 ? id : rev)].entries()) for (const seg of digits[d]) {
        const [f,r,l,b] = segments[seg.charCodeAt(0)-97];
        at(70+f,(i-0.5)*11+r,l,b);
      }
    }
  }
  return [...parts.values()];
}
