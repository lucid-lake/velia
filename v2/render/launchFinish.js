// Material detail in the launch's frame. Use projected silhouettes on the
// receiving deck plane so the dawn shadows stay attached as she turns.
export const LAUNCH_FINISH = `
fn launchShadow(p:vec2f,sun:vec3f,h:f32,base:vec2f,r:f32) -> f32 {
  let ray = -sun.xz*h/max(sun.y,0.05);
  let u = clamp(dot(p-base,ray)/max(0.0001,dot(ray,ray)),0.0,1.0);
  let d = length(p-base-ray*u);
  return 1.0-smoothstep(r*0.72,r*1.15+u*0.08,d);
}
fn launchDeck(p:vec2f,s:vec3f,gap:f32,pad:bool,px:f32) -> vec2f {
  let centres = array<vec2f,7>(vec2f(1.48,2.18),vec2f(-1.49,2.28),vec2f(-2.17,10.13),
    vec2f(-1.36,10.42),vec2f(1.28,8.93),vec2f(2.18,8.45),vec2f(2.01,-8.44));
  var cover = 0.0;
  var foot = 0.0;
  for(var i=0;i<7;i++){
    let b=centres[i];
    let d=p-b;
    let o=select(vec2f(0.165,0.075),vec2f(0.085,0.165),i<2);
    let soles=min(length(d-o),length(d+o));
    foot=max(foot,0.56*(1.0-smoothstep(0.04,0.20,soles))+0.34*(1.0-smoothstep(0.1,0.55,length(d))));
    let body=launchShadow(p,s,0.72,b-s.xz*0.82/max(s.y,0.05),0.23);
    let head=launchShadow(p,s,0.21,b-s.xz*1.54/max(s.y,0.05),0.122);
    let legs=max(launchShadow(p,s,0.87,b+o,0.092),launchShadow(p,s,0.87,b-o,0.092));
    cover=max(cover,max(head,max(body,legs)));
  }
  let b=p-vec2f(0.0,2.2);
  let slope=s.xz/max(0.05,s.y);
  let along=clamp(-dot(b,slope)/max(dot(slope,slope),0.0001),gap,gap+1.15);
  let r=abs(b+slope*along)-vec2f(0.97,0.69);
  cover=max(cover,1.0-smoothstep(-0.025,0.13+0.035*gap,max(r.x,r.y)));
  let edge=abs(b)-vec2f(0.95,0.67);
  foot=max(foot,(1.0-smoothstep(-0.12,0.25,max(edge.x,edge.y)))*exp(-3.5*gap));
  // Guide-pole shadows repeat at the four metre spacing of the hinges.
  let signX=sign(s.x);
  let end=vec2f(signX*4.1,0.0)-slope*3.2;
  let u=clamp((p.x-signX*3.16)/min(-0.01,signX*end.x)*signX,0.0,1.0);
  let rod=abs(fract((p.y-u*end.y+1.0)*0.25)-0.5)*4.0*abs(end.x)/max(length(end),0.1);
  cover=max(cover,0.58*(1.0-smoothstep(0.012,0.049+0.12*u+px,rod)));
  let fine=1.0-smoothstep(0.01,0.065,px);
  let grit=hn3(vec3f(p*87.0,3.6));
  let worn=hn3(vec3f(p*vec2f(6.6,1.6),0.71));
  let seams=abs(fract(p*vec2f(1.63,0.41))-0.5);
  let cut=1.0-smoothstep(0.003,0.015+px,min(seams.x,seams.y));
  let groove=1.0-smoothstep(0.18,0.44,abs(fract(p.y*65.0)-0.5));
  let bolts=length((abs(fract(p*vec2f(1.63,2.46))-0.5)-vec2f(0.07,0.075))*vec2f(0.61,0.406));
  let fastener=1.0-smoothstep(0.006,0.013+px*0.4,bolts);
  let fleck=0.88+0.22*worn+fine*(grit-0.5)*0.48;
  let surface=select(fleck*(1.0-fine*(0.37*cut+0.57*fastener)),fleck*(1.0-0.22*groove*fine),pad);
  // Darkening at the hinges, a sun-bleached path to the pad and twin
  // skid marks. Keep the wear broad enough to survive a wide establishing shot.
  let blotch=hn3(vec3f(p*vec2f(1.14,0.65),worn));
  let flank=abs(p.x);
  let hingeD=length(vec2f(flank-3.14,fract((p.y+1.0)*0.25)*4.0-2.0));
  let hinge=1.0-smoothstep(0.06,0.36+0.29*worn,hingeD);
  let skid=(1.0-smoothstep(0.045,0.19+0.13*blotch,abs(flank-0.63+0.064*worn)))*(1.0-smoothstep(0.31,1.43,abs(b.y)));
  let chalk=1.0-smoothstep(0.0,0.82,abs(flank-1.48));
  let stain=0.81+0.35*blotch+0.09*chalk-0.47*hinge-0.14*smoothstep(2.55,3.2,flank);
  let abrasion=select(stain,0.77+0.51*blotch+0.22*chalk-skid*(0.32+0.22*worn),pad);
  return vec2f((1.0-0.59*cover)*(1.0-0.78*foot)*surface*abrasion,1.0-0.94*cover);
}
fn launchHull(p:vec3f, n:vec3f, V:vec3f, s:vec3f, albedo:vec3f, fill:vec3f, sun:vec3f, px:f32, gap:f32) -> vec3f {
  let roof=p.xz+s.xz*max(3.48-p.y,0.0)/max(s.y,0.04);
  let edge=abs(roof-vec2f(0.0,0.5))-vec2f(3.35,17.75);
  let shade=(1.0-smoothstep(-0.12,0.12,max(edge.x,edge.y)))*(1.0-step(3.48,p.y));
  let wet=1.0-smoothstep(0.0,0.42,p.y);
  let wear=hn3(p*vec3f(7.0,1.4,7.0));
  let pit=hn3(p*vec3f(43.0,14.0,47.0));
  let drip=hn3(p*vec3f(12.0,0.68,17.0));
  let streak=smoothstep(0.64,0.93,drip)*(0.15+0.85*wet);
  let patina=albedo*(0.85+0.23*(wear-0.5)+0.13*(pit-0.5)-0.28*wet);
  let broad=hn3(p*vec3f(1.9,0.69,0.76));
  let runoff=smoothstep(0.43,0.86,drip*0.69+wear*0.31);
  let waterline=1.0-smoothstep(0.065,0.39,p.y-0.13*(broad-0.45)-0.09*wear);
  let tide=1.0-smoothstep(0.02,0.19,abs(p.y-0.24-0.08*wear));
  let splash=1.0-smoothstep(0.38,1.18,p.y);
  let green=step(albedo.r*1.49,albedo.g)*step(albedo.b,albedo.g*1.25);
  let enamelBase=mix(patina,vec3f(0.165,0.588,0.423),green*smoothstep(0.035,0.1,albedo.g)*(0.07+0.21*broad));
  let wornPaint=enamelBase*(0.84+0.35*broad+0.14*wear-0.23*waterline);
  let stain=saturate(0.37*streak+runoff*(0.10+0.32*splash)+0.51*waterline+0.23*tide);

   // Walk paths on the launch deck, water tracks from fasteners and faded enamel.
   let age = hn3(p*vec3f(.85,.51,.25));
   let grit = hn3(p*vec3f(2.1,1.6,3.6));
   let topside = smoothstep(3.29,3.57,p.y);
   let lane = 1.-smoothstep(.12,.69,abs(abs(p.x+.27*age)-2.09));
   let boot = topside*lane*smoothstep(.17,.78,grit);
   let faded = mix(wornPaint,vec3f(dot(wornPaint,vec3f(.25,.56,.19))),.24*green);
   let scour = smoothstep(.50,.82,.49*age+.27*wear+.24*grit);
   let filth = .30*scour+.28*boot+.16*runoff;
   let enamel=mix(faded*(.72+.32*age),vec3f(.078,.066,.051),min(.86,stain+filth));

  let under=step(1.18,p.y)*(1.0-step(3.49,p.y));
  let ao=1.0-under*(0.52-0.36*smoothstep(1.7,3.19,abs(p.x)));
  let skyUp=ambientAt(vec3f(0.0,1.0,0.0));
  let facing=clamp(dot(n,V),0.0,1.0);
  let glint=pow(1.0-facing,4.0);
  let bounce=skyUp*vec3f(0.38,0.44,0.49)*(1.0-0.85*max(0.0,n.y));
  // Evenly spaced rail posts and trusses break the stripes of light on
  // the passenger deck. Deck fittings receive a narrow contact shadow.
  let rib=abs(fract((p.z-17.0)*0.333333+0.5)-0.5)*3.0;
  let base=1.0-smoothstep(0.0,0.16,abs(p.y-1.11));
  let corner=(1.0-smoothstep(0.03,0.33,rib))*smoothstep(2.53,3.16,abs(p.x));
  let truss=1.0-0.47*under*corner-0.13*base;
  var col=truss*enamel*((fill+bounce)*ao+sun*(1.0-0.89*shade))/PI;
  if (p.y>2.12 && p.y<3.3 && p.z< -1.26 && albedo.r<0.03 && albedo.b>albedo.r*2.0) {
    let R=reflect(-V,n);
    let band=smoothstep(-0.08,0.06,R.y+0.22*(p.y-2.6));
    let refl=mix(skyUp*vec3f(0.10,0.28,0.38),skyUp*vec3f(0.56,0.68,0.79),band);
    let frame=smoothstep(2.16,2.26,p.y)*(1.0-smoothstep(3.08,3.28,p.y));
    col=col*0.32+frame*(refl*(0.11+0.4*glint)+envAt(R)*0.065)*(0.78+0.36*drip);
  } else if(p.y>=3.796 && p.y<=3.854 && n.y>0.95){
    let deck=launchDeck(p.xz,s,gap,p.y>3.83,px);
    let hatch = 1.0-smoothstep(0.41,0.84,min(length(p.xz-vec2f(-2.12,-8.5)),length(p.xz-vec2f(2.59,-7.54))));
    let castShadow = max(launchShadow(p.xz,s,0.76,vec2f(-2.12,-8.5),0.50),launchShadow(p.xz,s,0.81,vec2f(2.59,-7.54),0.37));
    col=col*deck.x*(1.0-0.52*hatch)*(1.0-0.62*castShadow)+skyUp*(0.003+0.023*glint*(.36+.88*age))*deck.y;
  } else {
    if(p.y>1.66 && p.y<2.38 && abs(p.x)>2.06 && abs(p.x)<2.91 && albedo.r>albedo.b*2.0) {
      let slat=abs(fract(p.y*9.0)-0.5);
      let wood=hn3(p*vec3f(7.0,49.0,2.0));
      col*=0.64+0.47*wood+0.22*smoothstep(0.02,0.06,slat);
    }
    col+=skyUp*(0.004+glint*.018*(.34+.91*age))*(1.0-shade*0.84)*ao;
  }
  return col;
}
`;

// Contact band and two short prop washes. Leave the long wake to farWakes.
export const LAUNCH_CONTACT = `
struct ContactPoint { @builtin(position) pos:vec4f, @location(0) p:vec2f, @location(1) world:vec3f, @location(2) speed:f32 }
@vertex fn vsContact(@builtin(vertex_index) i:u32, @builtin(instance_index) ii:u32) -> ContactPoint {
  let corners=array<vec2f,6>(vec2f(-9,-20),vec2f(9,-20),vec2f(9,36),vec2f(9,36),vec2f(-9,36),vec2f(-9,-20));
  let p=corners[i];
  let q=vec4f(p.x,0.047,p.y,1.0);
  let k=ii*4u;
  let world=vec3f(dot(HI[k],q),dot(HI[k+1u],q),dot(HI[k+2u],q));
  var o:ContactPoint;
  o.world=world; o.pos=F.viewProj*vec4f(world,1.0); o.p=p; o.speed=HI[k+3u].w;
  return o;
}
@fragment fn fsContact(v:ContactPoint) -> @location(0) vec4f {
  let wash=smoothstep(0.02,2.05,v.speed);
  let behind=v.p.y-18.2;
  let aft=v.p.y+17.4;
  let x=abs(v.p.x)-2.48;
  let beam=0.05+0.68*smoothstep(0.0,3.58,aft);
  let d=abs(x)-beam;
  let flow=vec3f(v.p.x,v.p.y-F.cam.w*1.36,F.cam.w*0.6);
  let curl=hn3(flow*vec3f(2.1,1.28,0.65));
  let fine=hn3(flow*vec3f(13.3,6.6,2.8));
  let water=0.62*curl+0.38*fine;
  let wet=smoothstep(-0.31,0.04,aft)*(1.0-smoothstep(-0.05,0.86,behind));
  let edge=d-0.115*water;
  let bandK=wet*(1.0-smoothstep(0.0,0.82,edge));
  let bow=(1.0-smoothstep(0.0,11.8,aft))*wet*(1.0-smoothstep(0.015,0.42,abs(edge-0.058*aft)));
  let bowRay=abs(x-0.29*aft-0.08-0.2*curl);
  let ripple=smoothstep(1.4,5.5,aft)*(1.0-smoothstep(6.0,24.0,aft))*(1.0-smoothstep(0.04,0.3, bowRay));
  let stern=smoothstep(-0.35,0.48,behind)*(1.0-smoothstep(0.1,15.0,behind));
  let churn=stern*(1.0-smoothstep(0.02,0.6+behind*0.154+curl*0.68,abs(x-0.08*behind)));
  let white=clamp(wash*(bow*0.82+ripple*0.32+churn*0.87+bandK*0.26)*smoothstep(0.23,0.77,water),0.0,0.84);
  let tint=vec3f(0.07,0.28,0.32)*churn;
  let a=white+max(bandK*0.48,churn*0.34)*(1.0-white);
  if (a < 0.002) { discard; }
  let lit=(ambientAt(vec3f(0,1,0))+sunPerp()*max(0.0,F.sun.y))/PI;
  let col=lit*mix(tint+vec3f(0.005,0.013,0.022),vec3f(0.89,0.95,0.91),white/max(0.01,a));
  return finishClear(col*a,a,v.pos.xy,v.world);
}`;
