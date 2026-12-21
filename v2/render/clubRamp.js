// Static airport details share the club's vertex buffer and shadow pass.
// The high-wing singles are sized for the 24 m tie-down spacing. Position
// the wheels separately on the survey surface and lean each wing with it.
import { onRunway } from '../sim/airfieldGround.js';

export const RAMP_LOOK = Object.freeze({
  oxblood: { a: 0x802f23, rough: 0.48 }, ocean: { a: 0x23476b, rough: 0.54 },
  marigold: { a: 0xdc972a, rough: 0.67 }, enamel: { a: 0xbebeb8, rough: 0.42 },
  zinc: { a: 0x817f78, rough: 0.68 }, fascia: { a: 0x484949, rough: 0.72 },
});

export function dressRamp({ ground, north, quad, tube, box, cyl, drape, cross, unit }) {
  const at = (a, b) => {
    const [x, z] = onRunway(a, b);
    return [x, ground(x, z), z];
  };
  // The club's southern maintenance bays. Individual plinths follow the slope.
  for (let i = 0; i < 3; ++i) {
    const b = -219 + 24 * i;
    const [x, y, z] = at(2263, b);
    const slab = (material, da, db, dy, length, width, height) => {
      const [cx, cz] = onRunway(2263 + da, b + db);
      box(material, cx, y + dy, cz, north, length / 2, width / 2, height);
    };
    box('plinth', x, y - 3.6, z, north, 9.2, 11.8, 4.1);
    slab('clad', 0, 0, 0.5, 18, 23.3, 6.8);
    slab('fascia', 9.1, 0, 0.46, 0.28, 20.2, 6.21);
    for (let j = 0; j < 4; ++j) {
      const q = 4.97 * (j - 1.5);
      slab('door', 9.25, q, 0.55, 0.2, 4.86, 5.86);
      slab('glass', 9.37, q, 4.36, 0.05, 4.39, 0.81);
    }
    slab(i === 1 ? 'ocean' : 'oxblood', 9.18, 0, 6.75, 0.43, 23.2, 0.51);
    for (const sign of [-1, 1]) {
      const p = (a, t) => {
        const [px, pz] = onRunway(2263 + a, b + sign * t);
        return [px, y + 8.95 - 0.14 * t, pz];
      };
      const normal = unit([sign * .14 * Math.cos(north), 1, sign * .14 * Math.sin(north)]);
      const plane = [p(-9.6, 0), p(9.6, 0), p(9.6, 11.92), p(-9.6, 11.92)];
      quad(i === 0 ? 'roof' : 'zinc', sign < 0 ? plane : plane.reverse(), normal);
      for (let k = -9; k <= 9; k += 3) tube('steel', p(k, 0), p(k, 11.92), 0.042);
      for (const end of [-1, 1]) {
        const a = 9 * end;
        const wall = [p(a, 0), p(a, 11.66), [...p(a, 0)], [...p(a, 0)]];
        wall[2][1] = y + 7.3;
        wall[3][1] = y + 7.3;
        quad('clad', sign * end < 0 ? wall : wall.reverse(), [end * Math.sin(north), 0, -end * Math.cos(north)]);
      }
    }
    for (const db of [-10.6, 10.6]) slab('marigold', 9.86, db, -.9, .21, .21, 2.45);
  }

  for (const [slot, color, angle] of [[-2, 'ocean', -4], [-1, 'oxblood', 3], [1, 'ocean', -6], [2, 'marigold', 5]]) {
    const [x, y, z] = at(2352 + 24 * slot, -213.5);
    const yaw = north + Math.PI / 2 + angle * Math.PI / 180;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const slope = (a,b) => ground(x + s * a + c * b, z - c * a + s * b);
    const pitch = (slope(2,0) - slope(-2,0)) / 4;
    const roll = (slope(0,2) - slope(0,-2)) / 4;
    const P = (a,b,h) => [x+s*a+c*b, y+h+pitch*a+roll*b, z-c*a+s*b];
    const face = (look, a, b, d, e) => {
      const delta = q => q.map((v, k) => v - a[k]);
      quad(look, [a,b,d,e], unit(cross(delta(b), delta(e))));
    };
    // Cross sections from the tail cone through the glazed cabin to the spinner.
    const stations = [[-5.45,.075,1.28,1.56],[-1.23,.45,.93,2.03],[.55,.59,.78,2.21],[1.22,.55,.83,1.56],[2.18,.43,1,1.53],[2.43,.23,1.07,1.42]];
    const section = ([a,w,lo,hi]) => [[-.72,0],[.72,0],[1,.23],[1,.54],[.82,.95],[.5,1],[-.5,1],[-.82,.95],[-1,.54],[-1,.23]].map(([b,t])=>P(a,b*w,lo+t*(hi-lo)));
    const rings = stations.map(section);
    for (let i=1; i<rings.length; ++i) for(let j=0; j<10; ++j) {
      const k=(j+1)%10;
      const pane = i===2 ? j>=3 && j<=7 : i===3 && (j===3 || j===7);
      const mat = pane ? 'glass' : j===2 || j===8 ? color : 'enamel';
      face(mat, rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);
    }
    for (const side of [-1,1]) {
      const wing = (a,b,t) => P(a,b*side,t+0.038*b);
      const sheet = (mat, points) => face(mat,...(side>0 ? points : points.reverse()));
      sheet('enamel',[wing(.85,0,2.25),wing(-.89,0,2.25),wing(-.51,5.3,2.25),wing(.65,5.3,2.25)]);
      sheet(color,[wing(.65,5.3,2.25),wing(-.51,5.3,2.25),wing(-.35,5.65,2.25),wing(.53,5.65,2.25)]);
      sheet('enamel',[P(-4.36,0,1.52),P(-5.49,0,1.52),P(-5.45,2*side,1.56),P(-4.83,2*side,1.56)]);
      tube('zinc',P(.35,.43*side,1),wing(.13,3.44,2.22),.043);
      tube('steel',P(-.34,.43*side,1),P(-.35,1.14*side,.17),.058);
      cyl('tyre',P(-.35,1.03*side,.23),P(-.35,1.24*side,.23),.23,8);
      tube('steel',P(2.45,0,1.25),P(2.45,.61*side,1.25+.78*side),.047);
    }
    const fin = [P(-4.14,0,1.49),P(-5.01,0,2.86),P(-5.43,0,2.88),P(-5.5,0,1.49)];
    face(color,...fin);
    face(color,...fin.reverse());
    tube('steel',P(1.64,0,1.13),P(1.5,0,.19),.047);
    cyl('tyre',P(1.5,-.09,.2),P(1.5,.09,.2),.2,8);
    cyl('enamel',P(2.17,0,1.25),P(2.46,0,1.25),.28,8);
    drape('contact',x,z,yaw,4.75,1.3,.11,8);
    drape('contactWing',x,z,yaw+Math.PI/2,5.95,1.41,.1,10);
  }
}
