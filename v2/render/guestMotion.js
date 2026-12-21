// Rigid joints in boat coordinates. The three affine rows per joint share
// the instance buffer. The mesh stays static and the boat keeps one draw.
const clamp = x => Math.min(1, Math.max(0, x));
const ease = x => (x = clamp(x), x*x*(3-2*x));
const I = [1,0,0,0, 0,1,0,0, 0,0,1,0];
function pivot(m, [x,y,z], a, b, c, r) {
  const v = 1-Math.cos(r), s = Math.sin(r), h = 1-v;
  const p = [h+a*a*v,a*b*v-c*s,a*c*v+b*s,0, a*b*v+c*s,h+b*b*v,b*c*v-a*s,0, a*c*v-b*s,b*c*v+a*s,h+c*c*v,0];
  for (let i=0;i<12;i+=4) p[i+3] = [x,y,z][i/4]-x*p[i]-y*p[i+1]-z*p[i+2];
  const out = [];
  for (let i=0;i<12;i+=4) for (let j=0;j<4;j++)
    out.push(m[i]*p[j]+m[i+1]*p[4+j]+m[i+2]*p[8+j]+(j===3?m[i+3]:0));
  return out;
}

// During construction only, label each range of triangles with its joint.
// 1/1024 steps are exact even for the highest material index. Round back to
// the integer for shading. The exported assets retain their integer slots.
export function guestMotion() {
  const guests = [];
  let joints = 0, since = -1, last = -1, side = 0;
  function guest(B, config) {
    const g = { ...config, joints: {} };
    guests.push(g);
    return (name, fn) => {
      const start = B.v.length;
      fn();
      const id = g.joints[name] ??= ++joints;
      if (id >= 500) throw Error('Guest joint limit');
      for (let k=start+6;k<B.v.length;k+=7) B.v[k] += id/1024;
    };
  }
  function update(out, base, t, sight) {
    if (last>t) since = -1;
    last = t;
    if (sight) {
      if (since<0) since=t;
      side = Math.sign(sight.x);
    } else if (since>=0 && t-since>8) since=-1;
    for (let i=0;i<guests.length;i++) {
      const {joints:J,hip,neck,arms,a,role,boat,helm,hold} = guests[i];
      const put = (name,M) => { if (J[name]) out.set(M,base+(J[name]-1)*12); };
      const x=Math.cos(a), z=Math.sin(a), pitch=(m,p,r)=>pivot(m,p,x,0,z,r);
      const phase = i*2.41 + .14*Math.sin(.8*t+i);
      const nod = Math.sin(t*1.45+phase), glance = Math.sin(t*1.13+phase);
      const later = (role===1 ? .22 : .63+(i%4)*.31);
      const u = t-since-later;
      const wake = boat && since>=0 && Math.sign(hip[0])===side ? ease(u/.78)*(1-ease((u-6.4)/1.8)) : 0;
      const q = .5+.5*Math.sin(1.27*t+phase);
      let turn = .12*glance, tilt=.042*nod, gaze=.42*Math.sin(t*1.56+phase);
      if (boat && wake && sight) {
        const theta=Math.atan2(sight.x-hip[0],hip[2]-sight.z)-a;
        const delta=Math.atan2(Math.sin(theta),Math.cos(theta));
        turn += wake*(Math.min(.61,Math.max(-.61,delta*.60))-turn);
        gaze += wake*(Math.min(.76,Math.max(-.76,delta-turn))-gaze);
      }
      // The driver stays at the wheel. Other guests turn from companions
      // toward the rail, with their weight and gaze arriving separately.
      if (helm) { turn*=.16; tilt*=.16; gaze*=.49; }
      // A bench rider turns to speak, then shifts forward over the knees.
      // Break up the row of identical seated silhouettes without moving hips.
      const listen = !boat && !helm && !hold && !role ? ease((glance+.1)*1.7) : 0;
      if (!boat && !helm) {
        turn = turn*2 + (i%2 ? -.35 : .32)*listen;
        tilt -= .14*q + .26*listen;
        gaze *= 1.37;
      }
      const hello = ease((Math.sin((t-12.12)*1.86)+.32)*1.8);
      if (role===5) { turn=-.42*hello; gaze=-.87*hello; tilt=.04*nod; }
      const body = pitch(pivot(I,hip,0,1,0,-turn), hip, tilt-wake*.14);
      put('body',body);
      put('head',pitch(pivot(body,neck,0,1,0,-gaze),neck,.109*Math.sin(1.93*t+phase)-wake*.11));
      for (let k=0;k<arms.length;k++) {
        const [shoulder,elbow]=arms[k];
        let lift=0, bend=0, wave=0;
        if (boat) {
          const signal = wake*ease((u-.26)/.71)*(1-ease((u-4.35)/1.34));
          if (role===1 && k===1) { lift=1.12*signal; bend=-.85*signal; }
          if (role===2 && k===0) { lift=1.87*signal; bend=-.34*signal; wave=.33*signal*Math.sin(6*u); }
          if (role===3) { lift=-.68*(1-wake); bend=.16*(1-wake); }
          if (role===4 && k===1) {lift=.22*signal; bend=1.63*signal;}
        } else if (hold) {
          const raise=ease((Math.sin((t-11.83)*1.46)+.49)*1.27);
          lift=.64*raise; bend=.21*raise;
        } else if (role===5 && k===0) {
          lift=1.81*hello; bend=.15*hello; wave=.39*hello*Math.sin(8*t);
        } else if (role===1 && k===0) {
          const hello=ease((Math.sin((t-4.67)*1.72)+.48)*1.22);
          lift=1.53*hello; bend=-.15*hello; wave=.46*hello*Math.sin(7.7*t);
        } else if (!helm) {
          const talk = k===i%2 ? listen : 0;
          lift = .14*Math.sin(1.88*t+phase+k) + .53*talk;
          bend = .20*Math.cos(1.88*t+phase+k) + .67*talk;
        }
        const arm = pitch(body,shoulder,lift);
        const hand = pivot(pitch(arm,elbow,bend),elbow,z,0,-x,wave);
        put('arm'+k,arm);
        put('hand'+k,hand);
        if (!k && hold) put('phone',hand);
      }
    }
  }
  return {guest, update, get length(){return joints*12;}};
}

export function guestShader(buffer, offset) {
  return `
  let joint = u32(round(fract(slot)*1024.));
  if (joint>0u) {
    let j = ${offset}u + (joint-1u)*3u;
    let a = ${buffer}[j]; let b = ${buffer}[j+1u]; let c = ${buffer}[j+2u];
    let pt = vec4f(p,1.);
    q = vec3f(dot(a,pt),dot(b,pt),dot(c,pt));
    m = vec3f(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
  }`;
}
