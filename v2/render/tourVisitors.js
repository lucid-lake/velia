// Cabin coordinates in metres. A seated figure is anchored on the cushion,
// facing -Z before yaw. Hands are placed at the wheel, lap or well rail.
export const fabrics = [
  [0.57,0.295,0.16], [0.27,0.113,0.061], [0.84,0.50,0.31],
  [0.034,0.022,0.016], [0.29,0.142,0.051], [0.015,0.032,0.053],
  [0.77,0.73,0.62], [0.67,0.092,0.045], [0.024,0.25,0.29],
  [0.93,0.51,0.072], [0.13,0.24,0.38], [0.27,0.065,0.14],
];
export function tourVisitors(B, range = {}) {
  function visitor(x, y, z, yaw, size, shirt, skin, hair, hat, lean, helm = false, standing = false, rail = false) {
    const c = Math.cos(yaw)*size, s = Math.sin(yaw)*size;
    const p = (a,b,d) => {
      // Tilt the head about the neck for the two people looking into the well.
      if (standing && !rail && b > .56) {
        const dy=b-.56, dz=d+lean;
        b=.56+.84*dy+.54*dz; d=-lean+.84*dz-.54*dy;
      }
      return [x+c*a+s*d, y+b*size, z-s*a+c*d];
    };
    // Only close exposed ends. The remaining joints overlap adjacent solids.
    const limb = (a,b,r,r1,m,exposed = false) => B.cyl(a,b,r*size,5,40+m,{r1:r1*size,cap:exposed});
    const shape = (mat, rings) => B.loft(rings.map(([h,w,r,f]) =>
    Array.from({length:8},(_,i) => p(w*Math.cos(i*Math.PI/4),h,-f-r*Math.sin(i*Math.PI/4)))),
    40+mat,{capEnd:true});
    const arms = [];
    const part = range.motion?.guest(B, {a:-yaw, hip:p(0,.08,0), neck:p(0,.55,-lean),
      arms, helm, role: z === -4.96 ? 1 : z === .34 ? 5 : 0, hold:rail && z>0}) ?? ((_,fn)=>fn());
    const f = lean + .055;
    part('body', () => {
      shape(shirt, [[.04,.16,.12,0],[.17,.15,.118,lean*.2],[.38,.185,.13,lean*.72],
        [.49,.203,.103,lean],[.535,.085,.078,lean]]);
      limb(p(0,.5,-lean),p(0,.655,-f),.067,.058,skin);
    });
    part('head', () => {
      shape(skin, [[.584,.04,.053,f+.033],[.63,.082,.094,f],[.71,.089,.105,f],
        [.775,.078,.083,f],[.8,.03,.04,f]]);
      shape(hair, [[.706,.092,.107,f-.013],[.769,.095,.106,f],[.811,.065,.072,f],[.82,.015,.02,f]]);
      limb(p(0,.676,-f-.095),p(0,.66,-f-.127),.014,.012,skin,true);
      // The hairline wraps the back of the head below the crown.
      limb(p(0,.725,-f+.035),p(0,.636,-f+.072),.084,.057,hair);
      if (hat !== null) {
        shape(hat, [[.722,.102,.121,f],[.782,.097,.107,f],[.826,.054,.064,f]]);
        shape(hat, [[.719,.098,.096,f+.092],[.731,.098,.096,f+.092]]);
      } else {
        limb(p(0,.751,-f+.062),p(0,.53,-f+.138),.087,.048,hair);
      }
    });
    if (rail && z > 0) {
      part('phone', () => {
        B.cyl(p(-.073,.325,-.455),p(.073,.325,-.455),.038,4,45,{cap:true});
      });
    }
    for (const a of [-1,1]) {
      if (standing) {
        const knee=p(a*.1,-.356,-.045), foot=p(a*.115,-.774,a*.06);
        limb(p(a*.081,.083,0),knee,.10,.064,10);
        limb(knee,foot,.066,.037,10);
        limb(foot,p(a*.115,-.791,a*.06-.158),.062,.047,6,true);
      } else {
        const hip=p(a*.075,.069,0), knee=p(a*.122,.044,-.395);
        const ankle=p(a*.11,helm?-.565:-.365,-.41);
        limb(hip,knee,.103,.073,5);
        limb(knee,ankle,.063,.032,skin);
        limb(ankle,p(a*.11,helm?-.61:-.39,-.55),.051,.043,6,true);
      }
      const shoulder=p(a*.166,.435,-lean), elbow=p(a*.219,.212,-lean-(helm ? .215:.126));
      const cuff=shoulder.map((v,i)=>v*0.4+elbow[i]*0.6);
      // The aft guest holds a phone. The pair at the bow rest on the grab rail.
      const hand=rail && z>0 ? p(a*.06,.318,-.436) : rail ? p(a*.168, .02, -.485) : standing?p(a*.193,.064,-.445):helm?p(a*.178,.462,-.715):p(a*.12,lean > .14 ? .414:.166,lean>.14?-.535:-.345);
      const j = arms.push([shoulder,elbow])-1;
      part('arm'+j, () => {
        limb(cuff,elbow,.052,.044,skin);
        B.ball(elbow,.044*size,40+skin,4);
        B.ball(shoulder,.079*size,40+shirt,4);
        limb(shoulder,cuff,.079,.066,shirt);
      });
      part('head', () => {
        limb(p(a*.079,.692,-f-.081),p(a*.091,.69,-f+.013),.005,.006,5);
        limb(p(a*.084,.69,-f+.009),p(a*.084,.652,-f+.009),.017,.011,skin);
      });
      part('hand'+j, () => {
        limb(elbow,hand,.051,.029,skin);
        B.ball(hand,.042*size,40+skin,4);
      });
      part('head', () => {
        limb(p(a*.008,.694,-f-.106),p(a*.084,.697,-f-.084),.024,.021,5,true);
      });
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
    [1,-1.11,.18,1,7,0,3,null,.12],[1,.34,.86,1.03,9,2,4,6,.08],
    [1,1.87,.34,.91,8,2,3,6,.04],[1,2.69,-.46,1.04,10,1,3,9,.07],
    [-1,3.22,-.12,.98,11,0,4,null,.03],
  ]) visitor(side*1.36,1.06,z,side*Math.PI/2+turn,scale,shirt,skin,hair,hat,lean);
  // Two at the port bow, clear of the gate and the helm. Both leaning forward at the rail.
  visitor(-.86,1.458,-5.18,-.08,1,8,0,3,6,.141,false,true,true);
  visitor(-1.372,1.43,-4.96,.91,.96,7,2,4,null,.104,false,true,true);
  visitor(1.14,1.458,4.22,-2.17,1,10,0,3,5,.114,false,true,true);
  return B.v;
}
