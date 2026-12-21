// Local coordinates in metres. A short stretch of talus on the east face of
// Fannette Island. The pine and fish are staged, not a survey of individual objects.
import { mulberry32 } from '../../src/sim/core/rng.js';

const tau = Math.PI * 2;
export function habitat(height) {
  const random = mulberry32(35924);
  const between = (a,b) => a + (b-a)*random();
  // Per instance: origin + scale, rotation/shape, material. Per vertex:
  // model point and parameters (longitudinal UV, across, height and phase).
  const groups = [];
  let model, instances;
  const begin = kind => {
    model = []; instances = [];
    groups.push({kind,model,instances});
  };
  const quad = (a,b,c,d) => model.push(...a,...b,...c,...c,...b,...d);
  const ground = (x,z) => {
    const y = height(x,z);
    return y < -2.1 && y > -22 ? y : null;
  };
  // Fracture faces and glacial abrasion. Adjacent stones have different
  // orientations and erosion. Bury the lower ring even on the steeper slopes.
  const talus = [
    [56.4,-8,1.1],[56.3,-4.3,.53],[55.3,.5,1.3],[58,1.8,1.0],[57.3,6.8,1.55],
    [59.8,9.9,1.4],[56.8,13.3,1.65],[61,14.8,1.9],[62,-14,2.3],[59,-20,2.6],
    [61.3,-23.5,3.1],[57.2,-25,2.1],[58,-29,2.4],[59.2,-9.2,1.2]
  ];
  for (let variant=0; variant<3; variant++) {
    begin('granite');
    const rings = [[-1.35,.62],[.12,1],[.68,.83],[.92,.45],[1,0]];
    const n = 7+variant;
    const edges = Array.from({length:n},()=>between(.72,1.18));
    const ring = (j,k) => {
      const [h,w] = rings[j], a = (k%n)*tau/n+.14*j;
      const r = w*edges[k%n];
      return [r*Math.cos(a),h+r*(.23*Math.sin(a+variant)+.11*Math.cos(a*4+variant)),r*Math.sin(a),0,r*Math.cos(a),r*Math.sin(a),h,0];
    };
    for(let j=0;j<4;j++) for(let k=0;k<n;k++)
      quad(ring(j,k),ring(j,k+1),ring(j+1,k),ring(j+1,k+1));
    for (const [cx,cz,r] of talus) {
      for (let j=0;j<44;j++) {
        const a=between(0,tau), spread=j===0 ? .32 : .8+random()*1.9;
        const x=cx+Math.cos(a)*r*spread, z=cz+Math.sin(a)*r*spread;
        const y=ground(x,z);
        if(y===null || Math.hypot(x-59,z+2.5)<1.55) continue;
        const s=r*(j===0 ? between(.57,1) : j<6 ? between(.17,.5) : between(.035,.16));
        const rise=Math.min(-y-1.25,s*between(.58,1.22));
        instances.push(x,y-.05*s,z,s, between(0,tau),rise,between(.6,1.26),between(-.22,.22),
          0,between(.44,1.23),between(0,12),0);
      }
    }
  }

  // Waterlogged pine snag with broken branch whorls, partly bedded in rock.
  begin('pine');
  const branch = (a,b,r,tip) => {
    const length=Math.hypot(...a.map((v,j)=>b[j]-v));
    if(!length) return;
    instances.push(...a,r,...b,tip,1,between(.65,1.16),random()*tau,length);
  };
  const trunk = (t) => [55.2+5.6*t, -3.45-1.75*t+.49*Math.sin(t*3.6), 7.5-7.1*t];
  if(ground(55.2,7.5)!==null && ground(60.8,.4)!==null) {
    for(let j=0;j<12;j++) {
      const f=j/12;
      branch(trunk(f),trunk(f+1/12),.32-.22*f,.32-.22*(f+1/12));
      for(let k=0;k<4;k++) {
        const base=trunk(f+.04), a=between(0,tau), len=between(.24,1.28);
        const dir=[.68*Math.cos(a)+.24,Math.sin(a),.63*Math.cos(a)-.37];
        const end=base.map((v,i)=>v+dir[i]*len);
        const radius=between(.023,.062);
        const elbow=base.map((v,i)=>v+dir[i]*len*.54+.058*Math.sin(j*75+k*5+i*3));
        branch(base,elbow,radius,radius*.54);
        branch(elbow,end,radius*.54,radius*.13);
        if (len>1) {
          const joint=elbow;
          branch(joint,[end[0]-.25,end[1]+.25,end[2]-.12],radius*.44,.009);
        }
      }
    }
  }
  const tube=(j,k)=> {
    const a=k*tau/9;
    return [Math.cos(a),j,Math.sin(a),0,j,k/9,0,0];
  };
  for(let k=0;k<9;k++) {
    quad(tube(0,k),tube(0,k+1),tube(1,k),tube(1,k+1));
    for(const end of [0,1]) model.push(...tube(end,k),...tube(end,k+1),0,end,0,0,end,.5,0,0);
  }

  // Staggered, clasping leaves along a stem. Short stands with open gravel
  // between them rather than a continuous band at a fixed depth.
  begin('pondweed');
  for(let j=0;j<19;j++) {
    const h=j/20, a=j*2.4, dx=Math.cos(a), dz=Math.sin(a);
    const r=.12*(1-.54*h), q=.019*(1-.32*h);
    const leaf=(t,k)=>{
      const w=k*q*Math.sin(Math.PI*t)*(1.-.36*t);
      const y=h+(.135+.04*Math.sin(a))*t+.041*Math.sin(t*3.53);
      return [dx*r*t-dz*w+.13*y*y,y,dz*r*t+dx*w,0,t,k,y,a];
    };
    for(let k=0;k<4;k++) quad(leaf(k/4,-1),leaf(k/4,1),leaf((k+1)/4,-1),leaf((k+1)/4,1));
    const stem=(u,k)=>[.13*u*u+.006*k,u,.004*k,0,u,k,u,0];
    quad(stem(h,-1),stem(h,1),stem(h+.05,-1),stem(h+.05,1));
  }
  for(const [cx,cz,size] of [[56,-5,1],[56.88,-2.88,1.59],[59.42,-2.42,1.63],[56.1,3,.97],[58.7,5.1,1.4],[57.4,11,1],[60.7,-7.5,1.34],[57,-14,1.38],[59.9,-16,1.1],[56.77,-3.91,1.33],[59.67,-3.42,1.44]]) {
    for(let j=0;j<42;j++){
      const a=between(0,tau), r=Math.sqrt(random());
      const x=cx+1.03*r*Math.sin(a),z=cz+1.38*r*Math.cos(a);
      const y=ground(x,z);
      if(y===null || y < -9 || Math.hypot(x-59,z+2.5)<1.25) continue;
      const s=between(.45,1.27)*size*(1.15-.55*r);
      instances.push(x,y-.1,z,s,between(0,tau),0,0,0,2,between(.47,1.15),random()*tau,0);
    }
  }
  // A small shiner model shared across loose schools. Keep real minnow
  // proportions and give the larger fish their own swimming paths.
  begin('shiners');
  const shape=[[0,.008],[.16,.075],[.36,.092],[.57,.078],[.81,.021]];
  const ring=(j,k)=>[shape[j][0],shape[j][1]*Math.cos(tau*k/6),.58*shape[j][1]*Math.sin(tau*k/6),0,0,0,0,0];
  for(let j=0;j<4;j++)for(let k=0;k<6;k++)quad(ring(j,k),ring(j,k+1),ring(j+1,k),ring(j+1,k+1));
  for(const sign of [-1,1])quad([.76,0,0,1,0,0,0,0],[.8,.023*sign,0,1,0,0,0,0],[.93,0,0,1,0,0,0,0],[1,.108*sign,0,1,0,0,0,0]);
  for(const [x,y,z,angle,num] of [[58.55,-3.31,-.05,1.1,56],[61,-2.88,7.7,4,49],[62,-3.6,-8,2,65],[64.8,-2.34,-11.6,4.3,61],[66.2,-2.91,-5.6,1.6,63],[59,-2.05,-1.8,2.7,34]]){
    for(let j=0;j<num;j++){
      const a=between(0,tau),r=Math.sqrt(random());
      const px=x+Math.cos(a)*1.43*r, pz=z+Math.sin(a)*1.35*r;
      const py=y+between(-.62,.62)*(1-.34*r);
      if(height(px-1,pz)>py-.42 || height(px,pz)>py-.6) continue;
      instances.push(px,py,pz,between(.078,.125),angle+between(-.25,.25),between(.78,1.1),random()*tau,0,3,between(.7,1.2),0,0);
    }
  }
  return groups.filter(g=>g.instances.length).map(({kind,model,instances})=>({
    kind, model:new Float32Array(model), instances:new Float32Array(instances)
  }));
}

// Uses the same water optics and clock as the rest of the shelf.
export const HABITAT_WGSL = `
@vertex fn detail(@location(0) point: vec4f, @location(1) uv: vec4f,
  @location(2) root: vec4f, @location(3) shape: vec4f, @location(4) attr: vec4f) -> Out {
  var o: Out;
  let t=F.cam.w; let s=root.w;
  var p=root.xyz;
  let a=shape.x;
  let axis=vec3f(cos(a),0.0,sin(a)); let crossAxis=vec3f(-axis.z,0.0,axis.x);
  o.q=uv; o.param=attr;
  if (attr.x>3.5) { p=point.xyz; o.param.w=point.w; } else if (attr.x < 0.5) {
    p+=s*(axis*(point.x+point.y*shape.w)+crossAxis*point.z*shape.z);
    p.y+=point.y*shape.y;
    o.q=vec4f(axis*uv.x+crossAxis*uv.y+vec3f(0,uv.z,0),uv.z);
  } else if(attr.x<1.5) {
    let dir=normalize(shape.xyz-root.xyz);
    let u=normalize(cross(dir,vec3f(0,1,0))); let v=cross(u,dir);
    let bark=1.+.066*sin(uv.y*37.7);
    p=mix(root.xyz,shape.xyz,point.y)+(u*point.x+v*point.z)*mix(s,shape.w,point.y)*bark;
    o.q=vec4f(uv.xy,point.xz);
  } else if (attr.x<2.5) {
    let drift=sin(t*.81+p.z*.69+p.x*.92)+.38*sin(1.4*t+attr.z+uv.w);
    p+=s*(axis*(point.x+.21*uv.z*uv.z*sin(attr.z))+crossAxis*point.z+vec3f(.092*drift*uv.z*uv.z,point.y,.08*drift*uv.z));
  } else {
    let time=t*.48+a;
    let dir=normalize(vec3f(cos(time)*1.05,.07*sin(time*3.+shape.z),-.46*sin(time)));
    p+=vec3f(1.05*sin(time),.14*sin(2.0*time+shape.z),.46*cos(time))*shape.y;
    let flick=.16*sin(shape.z+t*22.-point.x*6.)*point.x*point.x;
    p+=s*(dir*(.4-point.x)+vec3f(0.,point.y,0.)+vec3f(-dir.z,0.,dir.x)*(point.z+flick));
    o.q=point;
  }
  o.p=p; o.pos=F.viewProj*vec4f(p,1.);
  return o;
}
fn fleck(p: vec3f) -> f32 {
  var q=fract(p*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
fn stoneNoise(p:vec3f) -> f32 {
  let a=floor(p); let f=fract(p); let u=f*f*(3.-2.*f);
  let x=vec3f(1,0,0); let y=vec3f(0,1,0); let z=vec3f(0,0,1);
  return mix(mix(mix(fleck(a),fleck(a+x),u.x),mix(fleck(a+y),fleck(a+y+x),u.x),u.y),
    mix(mix(fleck(a+z),fleck(a+x+z),u.x),mix(fleck(a+y+z),fleck(a+y+x+z),u.x),u.y),u.z);
}
@fragment fn habitatFS(i: Out) -> @location(0) vec4f {
  let p=i.p; let v=normalize(F.cam.xyz-p); let f=normalize(cross(dpdx(p),dpdy(p)));
  let n=select(-f,f,dot(f,v)>0.); let d=max(0.,-p.y); let t=F.cam.w;
  let u=p.xz+umSunU().xz*d;
  let line=sin(7.*u.x+1.7*t+sin(u.y*6.4-t))+sin(6.5*u.y-t*1.1+sin(5.*u.x+t));
  let lens=stoneNoise(vec3f(u*2.29,t*.63));
  let sun=.68+1.98*exp(-abs(line+1.9*(lens-.5))*4.);
  let q=i.q; let attr=i.param;
  var albedo:vec3f; var glow=vec3f(0.);
  var normal=n;
  if(attr.x>3.5) {
    let kind=attr.w;
    let coord=select(select(q.xyz,q.zyx,kind>.5),q.yzx,kind>1.5 && kind<2.5);
    let knot=stoneNoise(coord.xyz*vec3f(.9,3.,2.));
    let grainPos=coord*vec3f(1.4,38.,37.)+knot*1.62;
    let fibres=stoneNoise(grainPos);
    let pits=stoneNoise(q.xyz*82.);
    let stain=stoneNoise(q.xyz*3.3);
    let split=1.-smoothstep(.08,.22,abs(sin(81.*(coord.y+.77*coord.z)+knot*5.+fibres*1.6)));
    let board=select(floor(coord.z*6.25),floor(q.x/.347+.17),kind>2.5);
    let age=clamp(.46*stain+.34*knot+.23*fibres+.12*sin(17.*board),0.,1.);
    let wood=mix(vec3f(.055,.026,.012),vec3f(.48,.295,.151),smoothstep(.2,.81,age));
    let moss=mix(vec3f(.075,.09,.028),vec3f(.24,.246,.096),stain);
    albedo=mix(wood,moss,smoothstep(.46,.75,knot)*.77)*(.64+.56*pits+.24*fibres-.33*split);
    let silt=clamp(.26+.42*stain+.33*knot,0.,1.)*smoothstep(.47,.96,n.y);
    albedo=mix(albedo,vec3f(.31,.25,.151)*(.5+pits),silt*.61);
    if(kind>3.5){ albedo=mix(vec3f(.033,.019,.01),vec3f(.31,.095,.025),stain*pits); }
    let open=smoothstep(.12,1.79,q.y);
    let shade=.19+.81*open;
    let channel=abs(fract(q.z/1.6+.5)-.5);
    let crevice=smoothstep(.0,.13,channel+.07*open);
    albedo*=shade*mix(.44,1.,max(crevice,open));
    normal=normalize(n+.21*vec3f(fibres-.5,stain-.5,pits-.5));
    glow=albedo*.036*(.42+sun);
  } else if(attr.x<.5) {
    let fractures=stoneNoise(p*3.);
    let patches=stoneNoise(p*1.5+fractures*.63);
    let mineral=stoneNoise(p*48.+patches*4.);
    let grain=mix(stoneNoise(p*132.),.5,smoothstep(.002,.015,length(fwidth(p))));
    let weather=mix(vec3f(.096,.101,.063),vec3f(.48,.425,.348),smoothstep(.21,.76,patches));
    let quartz=smoothstep(.65,.79,grain)*.17;
    let stain=stoneNoise(p*9.);
    let broken=stoneNoise(p*17.);
    let layer=abs(sin(dot(p,vec3f(3.2,19.2,5.))+patches*3.+.6*stain));
    let ao=.37+.63*smoothstep(-.41,.55,q.w);
    albedo=(weather*(.04+.63*mineral+.97*grain+.32*broken)+quartz+.07*(1.-smoothstep(0.,.25,layer)))*ao;
    normal=normalize(mix(n,normalize(q.xyz),.56)+.65*vec3f(grain-.5,broken-.5,mineral-.5));
    glow=albedo*.053*(.35+max(normal.y,0.));
  } else if(attr.x<1.5) {
    let fibre=stoneNoise(vec3f(q.x*attr.w*3.,q.y*110.,attr.z));
    let grain=stoneNoise(vec3f(q.x*attr.w*9.,q.y*250.,attr.z));
    let knot=stoneNoise(p*6.);
    let wood=mix(vec3f(.041,.025,.011),vec3f(.36,.236,.114),smoothstep(.17,.83,fibre+.34*(knot-.5)));
    albedo=wood*(.27+grain+.35*knot);
    if (dot(q.zw,q.zw)<.84) { albedo=vec3f(.19,.116,.061)*(.89+.11*cos(length(q.zw)*71.)); }
  } else if(attr.x<2.5) {
    let vein=1.-smoothstep(.015,.16,abs(q.y));
    let edge=smoothstep(.78,1.,abs(q.y));
    albedo=mix(vec3f(.024,.043,.008),vec3f(.34,.46,.038),smoothstep(.05,1.,q.z))*(.84+.31*vein+.19*edge+.12*sin(q.w));
    glow=albedo*(.095+.15*max(dot(-n,umSunU()),0.))*sun;
    normal=normalize(n+vec3f(q.y*.28,.31,.17*sin(q.w+q.x*3.)));
  } else {
    albedo=mix(vec3f(.73,.76,.66),vec3f(.059,.081,.047),smoothstep(-.023,.044,q.y));
    albedo=mix(albedo,vec3f(.16,.13,.079),q.w);
    let flash=pow(max(dot(reflect(-v,n),umSunU()),0.),12.);
    glow=vec3f(.22*exp(-abs(q.y)*50.)+.39*flash)*(1.-q.w);
  }
  let col=umLit(albedo*attr.y,normal,d,sun)+glow*umEd(d)*umKeep();
  return vec4f(umFog(col,p),1.);
}`;
