import { standingGuest } from './deckGuest.js';

const clothes = { face: 42, tan: 40, dark: 45, linen: 46, berry: 47, sea: 48, ochre: 49, night: 50 };

// Cabin coordinates in metres. A seated figure is anchored on the cushion,
// facing -Z before yaw. Hands are placed at the wheel, lap or well rail.
export const fabrics = [
  [0.57,0.295,0.16], [0.27,0.113,0.061], [0.84,0.50,0.31],
  [0.034,0.022,0.016], [0.29,0.142,0.051], [0.015,0.032,0.053],
  [0.77,0.73,0.62], [0.67,0.092,0.045], [0.024,0.25,0.29],
  [0.93,0.51,0.072], [0.13,0.24,0.38], [0.27,0.065,0.14],
];
export function tourVisitors(B, range = {}) {
  function visitor(x, y, z, yaw, size, shirt, skin, hair, hat, lean, helm = false, standing = false) {
    const c = Math.cos(yaw)*size, s = Math.sin(yaw)*size;
    const p = (a,b,d) => {
      // Tilt the head about the neck for the two people looking into the well.
      if (standing && b > .56) {
        const dy=b-.56, dz=d+lean;
        b=.56+.84*dy+.54*dz; d=-lean+.84*dz-.54*dy;
      }
      return [x+c*a+s*d, y+b*size, z-s*a+c*d];
    };
    const limb = (a,b,r,r1,m) => B.cyl(a,b,r*size,5,40+m,{r1:r1*size,cap:true});
    const shape = (mat, rings) => B.loft(rings.map(([h,w,r,f]) =>
      Array.from({length:8},(_,i) => p(w*Math.cos(i*Math.PI/4),h,-f-r*Math.sin(i*Math.PI/4)))),
      40+mat,{capEnd:true});
    const f = lean + .055;
    shape(shirt, [[.04,.16,.12,0],[.17,.15,.118,lean*.2],[.38,.185,.13,lean*.72],
      [.49,.203,.103,lean],[.535,.085,.078,lean]]);
    limb(p(0,.5,-lean),p(0,.655,-f),.067,.058,skin);
    shape(skin, [[.584,.04,.053,f+.033],[.63,.082,.094,f],[.71,.089,.105,f],
      [.775,.078,.083,f],[.8,.03,.04,f]]);
    shape(hair, [[.706,.092,.107,f-.013],[.769,.095,.106,f],[.811,.065,.072,f],[.82,.015,.02,f]]);
    limb(p(0,.676,-f-.095),p(0,.66,-f-.127),.014,.012,skin);
    // The hairline wraps the back of the head below the crown.
    limb(p(0,.725,-f+.035),p(0,.636,-f+.072),.084,.057,hair);
    if (hat !== null) {
      shape(hat, [[.722,.102,.121,f],[.782,.097,.107,f],[.826,.054,.064,f]]);
      shape(hat, [[.719,.098,.096,f+.092],[.731,.098,.096,f+.092]]);
    } else {
      limb(p(0,.751,-f+.062),p(0,.53,-f+.138),.087,.048,hair);
    }
    for (const a of [-1,1]) {
      if (standing) {
        const knee=p(a*.1,-.356,-.045), foot=p(a*.115,-.774,a*.06);
        limb(p(a*.081,.083,0),knee,.10,.064,10);
        limb(knee,foot,.066,.037,10);
        limb(foot,p(a*.115,-.791,a*.06-.158),.062,.047,6);
      } else {
        const hip=p(a*.075,.069,0), knee=p(a*.122,.044,-.395);
        const ankle=p(a*.11,helm?-.565:-.365,-.41);
        limb(hip,knee,.103,.073,5);
        limb(knee,ankle,.063,.032,skin);
        limb(ankle,p(a*.11,helm?-.61:-.39,-.55),.051,.043,6);
      }
      const shoulder=p(a*.166,.435,-lean), elbow=p(a*.219,.212,-lean-(helm ? .215:.126));
      const cuff=shoulder.map((v,i)=>v*0.4+elbow[i]*0.6);
      const hand=standing?p(a*.193,.064,-.445):helm?p(a*.178,.462,-.715):p(a*.12,lean > .14 ? .414:.166,lean>.14?-.535:-.345);
      limb(cuff,elbow,.052,.044,skin);
      B.ball(elbow,.044*size,40+skin,4);
      B.ball(shoulder,.079*size,40+shirt,5);
      limb(shoulder,cuff,.079,.066,shirt);
      limb(p(a*.079,.692,-f-.081),p(a*.091,.69,-f+.013),.005,.006,5);
      limb(p(a*.084,.69,-f+.009),p(a*.084,.652,-f+.009),.017,.011,skin);
      limb(elbow,hand,.051,.029,skin);
      B.ball(hand,.042*size,40+skin,4);
      limb(p(a*.008,.694,-f-.106),p(a*.084,.697,-f-.084),.024,.021,5);
    }
  }
  // The close rig replaces only this prefix. All other guests and
  // the high-detail hull stay contiguous for a single draw.
  visitor(1.18,1.33,-3.365,0,1,6,0,3,5,.084,true);
  visitor(-.38,1.454,2.065,0,1,9,1,3,6,.203,false,true);
  visitor(.34,1.454,2.065,0,1,8,0,4,null,.173,false,true);
  range.rigCount = B.v.length / 7;
  for (const [side,z,turn,scale,shirt,skin,hair,hat,lean] of [
    [-1,-3.36,.37,1,8,1,3,6,.02],[-1,-2.46,-.41,.92,6,2,4,null,.09],
    [1,-1.07,0,1,7,0,3,null,.19],[-1,.42,0,.95,9,2,4,10,.17],
    [1,1.87,.34,.91,8,2,3,6,.04],[1,2.69,-.46,1.04,10,1,3,9,.07],
    [-1,3.22,-.12,.98,11,0,4,null,.03],
  ]) visitor(side*1.36,1.06,z,side*Math.PI/2+turn,scale,shirt,skin,hair,hat,lean);
  // Two at the port bow, clear of the gate and the helm. One looking aft.
  standingGuest(B, clothes, -.86, .62, -5.04, -.16, 1.03, 2, 'cabin');
  standingGuest(B, clothes, -1.39, .62, -4.61, -.78, .95, 1, 'cabin');
  standingGuest(B, clothes, .52, .62, 4.21, 2.45, .98, 0, 'cabin');
  return B.v;
}
