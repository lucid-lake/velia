// Fixed fittings and deck groups for the three-deck boat. All transformed
// once at mesh build time, in the boat's space and its existing draw.
import { bridge, capRoof, finial, gable, head, jacket } from './steamerParts.js';

function place(B, [points, faces], slot, x, y, z, angle = 0, scale = 1) {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  const v = points.map(([u, h, t]) => [x + u * c - t * s, y + h * scale, z + t * c + u * s]);
  for (const [a, b, d] of faces) B.tri(v[a], v[b], v[d], slot);
}

// Rail groups look out over the water, turn to a companion or raise a
// camera. Positions are stable across detail levels. Last row is the pilot.
const GROUPS = [
  [-3.96, 7.25, -4.1, -1.8, 1, 0], [-3.9, 7.25, -3.37, -1.1, .94, 1],
  [-4, 7.25, 1.2, -1.54, 1.07, 2], [-4, 7.25, 6.3, -2, .98, 3],
  [-3.94, 7.25, 7.04, -.85, .9, 4], [-3.3, 7.25, 9.6, -2.65, 1.04, 5],
  [3.92, 7.25, -3.2, 1.56, 1.06, 3], [3.88, 7.25, -2.55, 1.25, .91, 2],
  [4, 7.25, 2.7, 1.85, .98, 1], [3.96, 7.25, 6.3, 1.2, 1.07, 0],
  [3.87, 7.25, 7.2, 1.91, .96, 4], [3.45, 7.25, 9.4, 2.35, 1, 5],
  [-3.74, 4.65, -13, -1.28, .95, 5], [3.7, 4.65, -12.9, 1.7, 1, 2],
  [2.73, 7.25, -9.2, .4, 1.04, 4],
];
export function deckPeople(B, S, near) {
  const shirts = [S.ochre, S.berry, S.sea, S.night, S.linen, S.sea];
  for (const [x, y, z, a, k, style] of GROUPS) {
    const coat = shirts[style], skin = style % 3 === 0 ? S.tan : S.face;
    const at = (w, h, f) => [x + k * (w * Math.cos(a) + f * Math.sin(a)), y + k*h, z + k * (w * Math.sin(a) - f * Math.cos(a))];
    if (!near) {
      B.tri(at(-.38,.75,0), at(.38,.75,0), at(0,1.6,.08), coat);
      B.tri(at(0,.75,-.26), at(0,.75,.26), at(0,1.6,.08), coat);
      B.tri(at(-.16,1.41,.08), at(.16,1.41,.08), at(0,1.78,.08), skin);
      continue;
    }
    place(B, jacket, coat, x, y, z, a, k);
    place(B, head, skin, x, y, z, a, k);
    const hat = style === 4 || style === 2;
    B.cyl(at(0,1.59,.07), at(0,1.72,.07), hat ? .146 : .13, 5, hat ? S.linen : S.dark, { cap: true, r1: .084 });
    if (hat) B.quad(at(-.12,1.62,.15), at(.12,1.62,.15), at(.10,1.60,.31), at(-.10,1.60,.31), S.linen);
    if (style !== 2 && style !== 4) {
      B.quad(at(-.106,1.56,.19),at(.106,1.56,.19),at(.104,1.51,.206),at(-.104,1.51,.206),S.dark);
    }
    for (const sign of [-1,1]) {
      const resting = style === 3 || (style === 1 && sign < 0);
      const elbow = at(.28*sign, style === 2 ? 1.21 : 1.05, .14);
      const hand = resting ? at(.21*sign,.79,.03) : style === 2 ? at(.08*sign,1.5,.31) : at(.14*sign,1.02,.37);
      B.cyl(at(.105*sign,.86,0), at(.15*sign,0,.06*sign), .108, 4, S.dark, { r1: .075 });
      B.cyl(at(.15*sign,.065,.06*sign-.07), at(.15*sign,.065,.06*sign+.18), .074, 4, S.dark);
      B.cyl(at(.18*sign,1.32,.04), elbow, .087, 4, coat, { r1: .069 });
      B.cyl(elbow, hand, .069, 4, skin, { r1: .049 });
    }
    if (style === 2) B.cyl(at(-.11,1.51,.32), at(.11,1.51,.32), .081, 4, S.dark);
  }
}

export function deckFittings(B, S, shape, near, far) {
  const { pilotRoof: roof, stacks: st } = shape;
  const h = roof.y1;
  place(B, bridge, S.under, 0, 2.55, -18.5);
  if (far) return;
  place(B, capRoof, S.under, 0, h, roof.zc);
  for (const sign of [-1,1]) {
    const x = sign * st.x, z = st.z;
    B.cyl([x,st.y1,z],[x,st.y1+.58,z],.49,near?16:8,S.crown);
    // Forecastle stanchions support the open gallery. The boarding
    // bridge hoist clears the centreline through the pair of stacks.
    B.cyl([x,1.9,z],[x,4.46,z],.24,6,S.dark);
    B.cyl([sign*3.8,1.9,-11.73],[sign*3.8,4.46,-11.73],.115,4,S.rail);
    B.cyl([sign*3.13,1.9,-15.55],[sign*3.13,4.46,-15.55],.105,4,S.dark);
    B.cyl([sign*1.36,2.64,-18.5],[sign*1.36,5.88,-18.5],.085,4,S.night);
    B.cyl([sign*1.36,5.88,-18.5],[sign*1.36,3.76,-21.85],.035,3,S.dark);
    if (!near) continue;
    for (let i=0;i<12;i++) place(B, finial, S.crown, x, st.y1+.58, z, i*Math.PI/6);
    for (const dy of [.1,.41]) B.cyl([x,st.y1+dy,z],[x,st.y1+dy+.062,z],.506,12,S.dark);
    place(B, gable, S.rail, 0, h, roof.zc+sign*2.19);
    const r = sign * 1.28;
    B.cyl([r,3.63,-18.5],[r,4.67,-21.85],.045,4,S.trim);
    for (let j=0;j<=4;j++) {
      const f = j*3.35/4;
      B.cyl([r,2.66+f*.31,-18.5-f],[r,3.63+f*.31,-18.5-f],.033,4,S.rail);
    }
    // Wheel braces and sockets, ladder up the forward face of the cabin.
    B.cyl([sign*4,1.95,15.5],[sign*4,4.6,15.5],.09,6,S.rail);
    B.cyl([sign*4,4.6,15.5],[sign*4,2.4,21.2],.11,5,S.rail);
    const sx = sign * 3.34;
    B.cyl([sx,5.67,-14.8],[sx,8.26,-11.24],.047,4,S.trim);
    B.cyl([sx,4.63,-14.8],[sx,7.2,-11.24],.11,4,S.rail);
    for (let j=0;j<=5;j++) {
      B.cyl([sx,4.63+j*.515,-14.8+j*.712],[sx,5.67+j*.515,-14.8+j*.712],.033,4,S.rail);
    }
  }
  B.cyl([-1.36,5.88,-18.5],[1.36,5.88,-18.5],.09,4,S.night);
  if (near) {
    for (const side of [-1,1]) {
      // Liferaft canisters lashed to the upper deck.
      for (const z of [-1.77,-.99,-.21]) {
        B.cyl([side*3.44,7.96,z],[side*4.38,7.96,z],.29,7,S.rail,{cap:true});
        B.box(side*3.88-.12,7.25,z-.13,side*3.88+.12,7.71,z+.13,S.rail);
      }
      const x = side*2.94;
      for (let j=0;j<13;j++) {
        const y = 4.65+j*.2, z = -14.8+j*.274;
        B.box(x-.42,y,z,x+.42,y+.2,z+.275,S.deck,{bottom:false});
      }
    }
    for (const dy of [-.22,.22]) {
      for (const sign of [-1,1]) B.cyl([0,10.4+dy,st.z],[sign*st.x,10.4,st.z],.044,4,S.rail);
    }
    B.cyl([0,10.18,st.z],[0,10.62,st.z],.038,4,S.rail);
  }
}
