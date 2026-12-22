// The two haul ropes in the lake set follow one straight alignment in plan.
// Travel in metres along the sloping rope, keeping the cabins vertical.
import { KIND, MODE, PART_ID, INST_FLOATS } from '../towns/buildings.js';
import { boxInFrustum } from '../terrain/quadtree.js';

const SPEED = 5.1, PER_SIDE = 35, STRIDE = 8, CARS = 2*PER_SIDE;
export function liftLine(D, packed) {
  const spans = [], towers = [], cars = new Set();
  for (let i = 0; i < D.count; i++) {
    const r = D.rec(i);
    if (r.kind !== KIND.part) continue;
    if (r.mode === MODE.foot && r.tint === 0 && r.len === 2 && r.wid === 2) {
      if (packed) packed[i*INST_FLOATS+4] = packed[i*INST_FLOATS+5] = 1.17;
    }
    if (r.mode !== MODE.abs) continue;
    if (r.len === 1 && r.wid === 8 && r.tint === 0) {
      towers.push(r);
      if (packed) {
        packed[i*INST_FLOATS+1] -= .56;
        packed[i*INST_FLOATS+5] = 4.42;
        packed[i*INST_FLOATS+6] = .46;
      }
    }
    if (r.tint === PART_ID.cable * 17 && r.len > 10) spans.push({ ...r, i });
    if ((r.tint >> 4) === PART_ID.canvas && r.len === 2.4 && r.h === 2.6) cars.add(i);
  }
  if (!cars.size || spans.length < 4 || spans.length % 2 || towers.length > 32 || towers.length+1 !== spans.length/2) return null;
  spans.sort((a,b) => a.x - b.x);
  const a = spans[0], b = spans[spans.length - 2];
  const yaw = Math.atan2(a.z - b.z, b.x - a.x), dx = Math.cos(yaw), dz = -Math.sin(yaw);
  // The packed yaw is quantised to 1/256 of a turn. Recover it from
  // the survey centres so adjacent spans and the grip agree to centimetres.
  const spans3D = [];
  let total = 0;
  for (let i = 0; i < spans.length; i += 2) {
    const l = spans[i], r = spans[i+1];
    const length = Math.hypot(l.len,l.shear);
    spans3D.push({ l,r,length,start:total });
    total += length;
  }
  if (packed) for (const span of spans) packed[span.i*INST_FLOATS+3] = yaw;
  const heads = towers.sort((a,b)=>a.x-b.x).map((r,i)=>{
    const a=spans3D[i].l, b=spans3D[i+1].l;
    return [r.x,r.y+.6,r.z,(a.shear/a.len+b.shear/b.len)*.5,dx,dz,1,0];
  });
  function sample(f, t, out, o=0) {
    const phase = f + t*SPEED/(2*total);
    const cycle = phase - Math.floor(phase);
    const up = cycle < 0.5, distance = (up ? cycle : 1-cycle)*2*total;
    let k = 0;
    while (k+1 < spans3D.length && spans3D[k+1].start <= distance) k++;
    const s = spans3D[k], r = up ? s.l : s.r, u = (distance-s.start)/s.length - 0.5;
    out[o] = r.x + dx*r.len*u;
    out[o+1] = r.y + 0.5*r.h + r.shear*u;
    out[o+2] = r.z + dz*r.len*u;
    out[o+3] = r.shear/r.len;
    out[o+4] = dx; out[o+5] = dz; out[o+6] = up ? 1 : -1; out[o+7] = f;
    // Bring both tracks through a common turnaround at each station.
    // The last few metres are off the haul rope, inside the terminal area.
    const end = Math.min(distance, total-distance);
    if (end < 5) {
      const angle = end*Math.PI/10;
      const across = (up ? 1 : -1)*3*(Math.sin(angle)-1);
      const along = (distance<5 ? 1 : -1)*(5-(10/Math.PI)*Math.cos(angle)-end);
      out[o] += dx*along - dz*across;
      out[o+2] += dz*along + dx*across;
    }
  }
  return { sample, cars, total, heads };
}

export function liftMesh() {
  const v = [];
  // Material 0 enamel, 1 cast metal, 2 upholstery, 3 glazing, 4 hanger, 5 skin and hair.
  const metal=0x888a84, trim=0x222932, rubber=0x111821, dark=0x34404a;
  const vertex=(p,n,c,m)=>v.push(...p,c,...n,m);
  function face(a,b,c,d,n,col,m=0,nb=n,nc=nb,nd=n) {
    vertex(a,n,col,m); vertex(b,nb,col,m); vertex(c,nc,col,m);
    vertex(a,n,col,m); vertex(c,nc,col,m); vertex(d,nd,col,m);
  }
  const box=(x,y,z,w,h,l,c,m=0,tilt=0)=>{
    const p=(a,b,d)=>[x+a*w/2,y+b*h/2+a*w/2*tilt,z+d*l/2];
    for(const s of [-1,1]){
      face(p(s,-1,-1),p(s,1,-1),p(s,1,1),p(s,-1,1),[s,0,0],c,m);
      face(p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),[-s*tilt,s,0],c,m);
      face(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),[0,0,s],c,m);
    }
  };
  // Bowed windows and radiused aluminium posts share the same profile.
  const radius=y=>1.195-0.145*(y-1.24)**2;
  const curve=(y,i,n,power)=>{
    const t=2*Math.PI*i/n;
    const a=Math.cos(t), b=Math.sin(t);
    const u=Math.sign(a)*Math.abs(a)**power, w=Math.sign(b)*Math.abs(b)**power;
    return [[u,w],[Math.sign(u)*Math.abs(u)**(2/power-1),.29*(y-1.24),Math.sign(w)*Math.abs(w)**(2/power-1)]];
  };
  function shell(low,high,extra,c,m=0,n=32) {
    const point=(y,i)=>{
      const [[x,z],normal]=curve(y,i,n,.43);
      return [[x*(radius(y)+extra),y,z*(radius(y)+extra)],normal];
    };
    for(let i=0;i<n;i++){
      const [a,na]=point(low,i),[b,nb]=point(high,i),[d,nd]=point(low,i+1),[e,ne]=point(high,i+1);
      face(a,b,e,d,na,c,m,nb,ne,nd);
    }
  }
  function rider(x,z,h,c,hair,skin) {
    function oval(y,w,r,d,color,ox=0) {
      const point=(i,j)=>{
        const a=i*Math.PI/5,b=j*Math.PI/4;
        const n=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];
        return [[x+ox+w*n[0],y+r*n[1],z+d*n[2]],n];
      };
      for(let i=0;i<5;i++)for(let j=0;j<8;j++){
        const [a,na]=point(i,j),[b,nb]=point(i+1,j),[e,ne]=point(i+1,j+1),[d,nd]=point(i,j+1);
        face(a,b,e,d,na,color,color===c?2:5,nb,ne,nd);
      }
    }
    const s=Math.sign(x);
    oval(h-.42,.208,.351,.266,c);
    oval(h-.15,.084,.146,.083,skin,-s*.038);
    oval(h,.126,.164,.114,skin,-s*.07);
    oval(h+.073,.136,.118,.124,hair,-s*.047);
    oval(h-.017,.06,.055,.086,skin,-s*.165);
    oval(h-.44,.088,.228,.086,c,-s*.149);
  }
  function car(detail) {
    const n=detail?40:12;
    shell(0,.15,.015,rubber,0,n); shell(.15,.72,0,trim,0,n);
    shell(2.21,2.37,.01,trim,0,n); shell(2.37,2.46,.01,metal,1,n);
    box(0,2.429,0,1.78,.075,1.78,metal,1);
    box(0,.08,0,1.81,.13,1.81,rubber);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const steps=detail?10:3;
      for(let i=0;i<steps;i++){
        const y=i*2.37/steps, b=(i+1)*2.37/steps;
        const a=.897*radius(y), d=.897*radius(b);
        const p=(u,h,t)=>[sx*(u+t),h,sz*(u-t)];
        face(p(a,y,-.108),p(a,y,.108),p(d,b,.108),p(d,b,-.108),[sx,.28*(y-1.2),sz],metal,1);
      }
      if(detail)box(sx*1.036,.693,sz*1.036,.157,.406,.157,trim);
    }
    // Bent suspension arm, kingpin and the detachable grip at rope height.
    box(0,2.51,0,1.69,.092,.32,dark,1);
    for(const s of [-1,1])box(s*.29,2.7,0,.61,.135,.195,metal,1,-s*.565);
    // The curved arm returns inboard from beside the rope.
    const bend=detail?12:5;
    for(let j=0;j<bend;j++){
      const section=(i,s,w)=>{
        const t=i/bend, a=1.5708*t;
        return [.072*w,2.903+1.9*t+.058*s*Math.cos(a),.544*Math.sin(Math.PI*t)**.7-.061*s*Math.sin(a)];
      };
      for(const m of [-1,1]){
        face(section(j,m,1),section(j,m,-1),section(j+1,m,-1),section(j+1,m,1),[0,.36*m,-m],0x777c7b,1);
        face(section(j,1,m),section(j,-1,m),section(j+1,-1,m),section(j+1,1,m),[m,0,0],0x92978e,1);
      }
    }
    box(0,2.919,0,.21,.184,.232,dark,1);
    box(0,4.8,0,.72,.154,.19,dark,4);
    if(detail){
      shell(.14,.182,.017,metal,1);
      shell(.26,.276,.008,0x9ea3a3,1);
      shell(.592,.62,.012,0x984426); shell(.65,.724,.009,rubber);
      shell(2.16,2.205,.016,metal,1);
      for(const s of [-1,1]){
        box(s*.7,.62,0,.444,.113,1.91,dark,2);
        box(s*.94,.83,0,.086,.462,1.9,trim,2);
        box(s*.917,2.5,0,.04,.054,1.59,trim);
        box(s*1.107,.47,0,.036,.031,1.7,metal,1);
        box(s*.56,2.532,.075,.126,.103,.283,metal,1);
        box(0,4.767,s*.108,.42,.053,.065,0x717065,4);
        box(s*.43,4.8,0,.16,.094,.11,0x636969,4);
        box(s*.254,4.8,0,.092,.229,.264,metal,4);
        for(let i=0;i<7;i++){
          const y=.1+.325*i;
          box(0,y+.162,s*radius(y+.162),.049,.353,.057,rubber);
        }

      }
      for(let j=-3;j<=3;j++)box(.192*j,2.496,0,.081,.058,.81,dark,1);
      rider(.676,-.455,1.415,0x9d513a,0x473227,0xbb876a);
      rider(.646,.442,1.474,0x3c6079,0x362f29,0xc79372);
      rider(-.65,-.33,1.49,0xd8a349,0x332722,0xbc7853);
      rider(-.631,.34,1.34,0x668a83,0x805336,0xca926c);
    }
    const steps=detail?8:3;
    for(let i=0;i<steps;i++)shell(.71+1.5*i/steps,.71+1.5*(i+1)/steps,0,0x3a6382,3,n);
  }
  car(true);
  const near=v.length/8;
  car(false);
  const far=v.length/8-near;
  // Pylon heads. Fixed access rails surround the two inclined roller trains.
  const steel=0x737a7c;
  box(0,4.18,0,1.36,.23,4.25,steel,1);
  box(0,4.66,0,.8,.77,1.16,dark,1);
  for(let i=0;i<12;i++)box(-.64,4.13-i*.31,0,.069,.046,.55,steel,1);
  for(const s of [-1,1]){
    box(-.64,2.44,s*.26,.065,3.7,.067,steel,1);
    box(0,4.28,s*2.41,4.96,.205,.71,dark,4);
    box(0,4.39,s*2.03,5.08,.103,.76,steel,4);
    box(0,5.27,s*1.76,5.08,.062,.062,steel,4);
    box(0,4.82,s*1.76,5.08,.055,.055,steel,4);
    for(let i=-3;i<=3;i++)box(.795*i,4.84,s*1.76,.066,.928,.067,steel,4);
    for(let i=-3.5;i<=3.5;i++){
      const x=.58*i;
      box(x,4.545,s*2.74,.154,.143,.59,steel,4);
      for(let j=0;j<10;j++){
        const angle=2*Math.PI*j/10;
        box(x+.204*Math.sin(angle),4.554+.204*Math.cos(angle),s*3,.154,.133,.18,dark,4);
      }
    }
    for(const j of [-1,1])box(j*.47,4.12,s*1.66,.143,.293,1.83,steel,1);
  }
  return {data:new Float32Array(v),near,far,head:v.length/8-near-far};
}

export const LIFT_SHADER = `
struct LiftV {
  @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) normal: vec3f,
  @location(2) color: vec3f, @location(3) local: vec3f, @location(4) @interpolate(flat) material: f32
}
@vertex fn liftVs(@location(0) pos:vec4f,@location(1) norm:vec4f,@location(2) grip:vec4f,@location(3) route:vec4f)->LiftV {
  let xAxis=vec3f(route.x,0.,route.y); let zAxis=vec3f(-route.y,0.,route.x);
  let h=pos.y-4.8+select(0.,pos.x*grip.w,norm.w==4.);
  let interior=norm.w==2. || norm.w==5.;
  let off=select(0.,.14*pos.z,interior && route.z<0.);
  let p=grip.xyz+xAxis*pos.x+zAxis*pos.z*route.z+vec3f(0.,h+off,0.);
  var o:LiftV;
  o.pos=F.viewProj*vec4f(p,1.);o.world=p;o.local=pos.xyz;
  o.normal=xAxis*norm.x+zAxis*norm.z*route.z+vec3f(0.,norm.y,0.);
  o.color=unpackRGB(u32(pos.w));
  if(norm.w==2. && route.z<0.0) {o.color=o.color.zxy;}
  if(norm.w==0. && pos.y>.18 && pos.y<.73 && route.z<0.){o.color=vec3f(.031,.032,.033);}o.material=select(norm.w,2.,interior);
  return o;
}
@fragment fn liftFs(v:LiftV)->@location(0) vec4f {
  let eye=normalize(F.cam.xyz-v.world);
  let n=normalize(v.normal);
  let s=normalize(F.sun.xyz);
  let nl=saturate(dot(n,s));
  let sun=sunLand(v.world,s)*nl*shadowAt(v.world,nl);
  let sky=skyIrr(n)+nightLand();
  let ao=select(1.08,.79,v.material==2.);
  let weather=.97+.03*sin(v.local.y*41.+v.local.x*12.)*sin(v.local.z*19.+v.local.y*77.);
  let metal=select(.0,.53,v.material==1.||v.material==4.);
  let R=reflect(-eye,n);
  var c=v.color*(sky+.63*sun)*ao*weather/PI+shoreSpec(n,eye,s,v.color,.56,metal,sun)*ao*.24;
  var alpha=1.;
  var lakeR=vec3f(0.);
  // The inside of the window frame is black rubber. Rear posts seen
  // through the near pane should not carry the outside metal highlight.
  if(v.material==1. && v.local.y<2.37 && dot(n,eye)<0.) { c *= .085; }
  if(v.material==3.) {
    if(dot(n,eye)<0.){discard;}
    let rim=pow(1.-saturate(dot(n,eye)),3.);
    lakeR=envAt(R);
    let spec=lakeR*(.148+.41*rim)*smoothstep(-.55,.18,R.y);
    c=vec3f(.022,.022,.021)*sky/PI+spec+sun*.008;
    alpha=.65+.29*rim;
  }
  // Smoked glass and brushed metal reflect the fading sky. Temper the
  // blue cast of night adaptation on these neutral, unlit surfaces.
  let dusk=1.-smoothstep(-.055,.05,s.y);
  let luminance=dot(c,vec3f(.2126,.7152,.0722));

  c=mix(c,mix(c,vec3f(luminance),.91)*.51,dusk);
  // The opposite ridge interrupts the level reflection. No emissive
  // terms or extra light inside the cabin.
  let westFacing=max(0.,dot(n,normalize(vec3f(-.87,.25,-.43))));
  let nearHorizon=1.-smoothstep(.014,.137,abs(R.y-.047));
  let ridge=smoothstep(-.008,.036,R.y+.014*sin(R.x*18.)+.005*sin(R.z*47.));
  let warm=vec3f(1.,.69,.43);
  let glass=v.material==3.;
  let frame=v.material==1.||v.material==4.;
  if (glass) {
    let light=dot(lakeR,vec3f(.2126,.7152,.0722));
    c+=warm*(dusk*.061*light*nearHorizon*ridge);
  } else if (frame && dot(n,eye)>0.) {
    c*=mix(vec3f(1.),vec3f(1.35,1.05,.81),dusk*(.34+.66*westFacing));
    c+=warm*dusk*max(0.,dot(n,normalize(vec3f(-.8,.45,-.4))))*.00067*ao;
  }
  return vec4f(aerial(c,v.pos.xy,v.world)*alpha,alpha);
}`;

export function createLift({device,reg,mod,layout,hdrTarget,msaa,depthFormat,lite}) {
  const blend={color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
  const buffers=[0,2].map(i=>({arrayStride:32,stepMode:i?'instance':'vertex',attributes:[0,1].map(j=>({shaderLocation:i+j,offset:j*16,format:'float32x4'}))}));
  reg.add('heavenly',{layout,vertex:{module:mod,entryPoint:'liftVs',buffers},
    fragment:{module:mod,entryPoint:'liftFs',targets:[{...hdrTarget,blend}]},
    primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:depthFormat,depthWriteEnabled:true,depthCompare:'greater'},multisample:{count:msaa}});
  let line, mesh, vb, ib, near=0, far=0, heads=0;
  const poses=new Float32Array((CARS+32)*STRIDE), tmp=new Float64Array(STRIDE);
  function init(){
    mesh=liftMesh();
    const buffer=(name,size)=>device.createBuffer({label:name,size,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    vb=buffer('lift-cabin',mesh.data.byteLength);ib=buffer('lift-poses',poses.byteLength);
    device.queue.writeBuffer(vb,0,mesh.data);
    mesh.data=null;
  }
  return {
    load(D,packed){line=liftLine(D,packed);return line?.cars;},
    update(eye,planes,t){
      near=far=heads=0;
      if(!line||eye[0]<9500||eye[0]>20600||eye[2]<-4400||eye[2]>6400)return;
      for(let i=0;i<CARS;i++){
        line.sample(i/CARS,t,tmp);
        const x=tmp[0],y=tmp[1],z=tmp[2];
        const d2=(x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2;
        if(d2>4000**2||!boxInFrustum(planes,x-2,y-5,z-2,x+2,y+1,z+2))continue;
        const j=d2<(lite?64:165)**2?near++:CARS-1-far++;
        poses.set(tmp,j*STRIDE);
      }
      for(const head of line.heads){
        const [x,y,z]=head;
        if((x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2>520**2)continue;
        if(!boxInFrustum(planes,x-5,y-5,z-5,x+5,y+4,z+5))continue;
        poses.set(head,(CARS+heads++)*STRIDE);
      }
      if(!near&&!far&&!heads)return;
      if(!mesh)init();
      device.queue.writeBuffer(ib,0,poses);
    },
    draw(pass,c){
      if(!near&&!far&&!heads)return;
      pass.setPipeline(reg.get('heavenly'));pass.setVertexBuffer(0,vb);pass.setVertexBuffer(1,ib);
      if(heads){pass.draw(mesh.head,heads,mesh.near+mesh.far,CARS);c.calls++;c.triangles+=mesh.head*heads/3;}
      if(far){pass.draw(mesh.far,far,mesh.near,CARS-far);c.calls++;c.triangles+=mesh.far*far/3;}
      if(near){pass.draw(mesh.near,near);c.calls++;c.triangles+=mesh.near*near/3;}
    }
  };
}
