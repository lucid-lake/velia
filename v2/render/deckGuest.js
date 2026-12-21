// Shared boat-local geometry. Yaw zero looks towards the bow (-Z).
import { head, jacket } from './steamerParts.js';

export function place(B, [points, faces], slot, x, y, z, angle = 0, scale = 1) {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  const v = points.map(([u, h, t]) => [x + u * c - t * s, y + h * scale, z + t * c + u * s]);
  for (const [a, b, d] of faces) B.tri(v[a], v[b], v[d], slot);
}

export function standingGuest(B, S, x, y, z, a, k, style, detail, motion) {
  const shirts = [S.ochre, S.berry, S.sea, S.night, S.linen, S.sea];
  const coat = shirts[style], skin = style % 3 === 0 ? S.tan : S.face;
  const at = (w, h, f) => [x + k * (w * Math.cos(a) + f * Math.sin(a)), y + k*h, z + k * (w * Math.sin(a) - f * Math.cos(a))];
  const close = detail === 'cabin';
  if (detail === 'mid') {
    B.tri(at(-.38,.75,0), at(.38,.75,0), at(0,1.6,.08), coat);
    B.tri(at(0,.75,-.26), at(0,.75,.26), at(0,1.6,.08), coat);
    B.tri(at(-.16,1.41,.08), at(.16,1.41,.08), at(0,1.78,.08), skin);
    return;
  }
  const arms = [];
  const role = [2,1,3,0,4,0][style];
  const part = motion?.guest(B,{hip:at(0,.86,0),neck:at(0,1.42,.055),a,boat:true,arms,role,hold:style===2}) ?? ((_,fn)=>fn());
  part('body',()=>place(B, jacket, coat, x, y, z, a, k));
  part('head', () => {
    place(B, head, skin, x, y, z, a, k);
    const hat = style === 4 || style === 2;
    B.cyl(at(0,1.59,.07), at(0,1.72,.07), hat ? .146 : .13, close ? 8 : 5, hat ? S.linen : S.dark, { cap: true, r1: close ? .102 : .084 });
    if (hat) B.quad(at(-.12,1.62,.15), at(.12,1.62,.15), at(.10,1.60,.31), at(-.10,1.60,.31), S.linen);
    if (style !== 2 && style !== 4) {
      B.quad(at(-.106,1.56,.19),at(.106,1.56,.19),at(.104,1.51,.206),at(-.104,1.51,.206),S.dark);
    }
  });
  for (const sign of [-1,1]) {
    const resting = style === 3 || (style === 1 && sign < 0);
    const elbow = at(.28*sign, style === 2 ? 1.21 : 1.05, .14);
    const hand = resting ? at(.21*sign,.79,.03) : style === 2 ? at(.08*sign,1.5,.31) : at(.14*sign,1.02,.37);
    B.cyl(at(.105*sign,.86,0), at(.15*sign,0,.06*sign), .108, 4, S.dark, { r1: .075 });
    B.cyl(at(.15*sign,.065,.06*sign-.07), at(.15*sign,.065,.06*sign+.18), .074, 4, S.dark);
    const shoulder=at(.18*sign,1.32,.04);
    const index=arms.push([shoulder,elbow])-1;
    part('arm'+index, () => {
      B.cyl(shoulder, elbow, .087, 4, coat, { r1: .069 });
    });
    part('hand'+index, () => {
      B.cyl(elbow, hand, .069, 4, skin, { r1: .049 });
      if (close) B.ball(hand, .06*k, skin, 3);
    });
  }
  if (style === 2) {
    part('phone', () => {
      B.cyl(at(-.11,1.51,.32), at(.11,1.51,.32), close ? .058 : .081, 4, S.dark, {cap: close});
      if (close) B.cyl(at(0,1.51,.35), at(0,1.51,.43), .046, 5, S.dark, {cap:true});
    });
  }
}
