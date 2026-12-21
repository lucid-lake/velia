// At close range share the sailors' actual rig, kit and materials. The
// baked group remains the fallback where the crew chunk isn't requested.
import { SLOTS, IREC, KIT } from './kayaks.js';
import { poseRows } from '../sim/kayak-clip.js';
import { createFigureRig } from './figureRig.js';
import { CREW_EYE_Y } from './boat/crewMaterial.js';
import { pickLook } from '../../src/sim/props/paddler/look.js';

// Local metres. The pilot faces the burner controls, the guests look over
// opposite sides of the basket. The two haulers keep the pad clear.
const riders = [
  ['pilot','male',-.18,-.22,-.09,'A23A23','1B3545','29313B','DFC095'],
  ['guest','female',.44,.24,-2.54,'CC942E','D5BD87','36454F','274058'],
  ['watch','male',-.43,.27,2.62,'27556C','385972','2A3037','A9442A'],
];
const handlers = [
  ['catch','female',1.48,2.18,1.57,'C95426','25405A','283545','B74823'],
  ['signal','male',-1.49,2.28,-1.57,'C95122','21394C','B09464','1D3342'],
  ['watch','male',-2.17,10.13,-.78,'C39548','44494F','655541','916B52'],
  ['guest','female',-1.36,10.42,.31,'347372','D6C8AC','324460','942B26'],
  ['watch','male',1.28,8.93,-.08,'284656','A55A2A','303F4A','E0D6B9'],
  ['guest','female',2.18,8.45,.69,'9E3A29','9A4C35','283647','2C3241'],
  ['line','male',2.01,-8.44,2.81,'B85124','213E57','2B3943','AA482E'],
];
const ease = (a,b,v) => {
  const u = Math.max(0,Math.min(1,(v-a)/(b-a)));
  return u*u*(3-2*u);
};
const mix = (a,b,t) => a.map((x,i)=>x+(b[i]-x)*t);
const cast = [...riders,...handlers].map(([role,sex,x,z,yaw,pfd,top,pants,hat],i)=>({
  role,x,z,yaw, look:{ ...pickLook(847+i,{sex,hat:'cap',hatColour:'#'+hat,pfd:'#'+pfd}),
    top:'#'+top, shorts:'#'+pants, shoes:i%3===0?'#453C32':'#ACA99B' },
}));
export function launchPose(i,s) {
  const {role,look} = cast[i];
  const t = s.elapsed ?? 0, male = look.sex==='male';
  const gap = s.basket.y-s.boat.y-3.85;
  const lift = ease(0,1.4,gap);
  const sway = Math.sin(t*1.31+i*2.5), breathe = Math.cos(t*1.72+i);
  const ankle = male?.085:.068;
  let twist=.07*sway;
  let lean = .064, bend = 0, pitch = .07, yaw=.32*Math.sin(.56*t+2.6*i);
  let hands = [[-.24,1.14,-.29],[.26,1.11,-.26]];
  if(role==='pilot') {
    pitch = .42*s.heat-.04+.1*breathe;
    twist=-.12+.15*sway;
    yaw = -.35+.39*ease(.05,.6,s.heat)+.18*sway;
    hands = [[-.048,1.918,.055],mix([.24,1.03,-.41],[.34,1.28,-.28],ease(1.3,3.5,gap))];
    lean=.012;
  } else if(role==='signal' || role==='catch') {
    const lead=role==='signal';
    const release=ease(lead?.34:.13,lead?.89:.68,gap);
    bend = ((lead?.072:.047)+.012*sway)*(1-release);
    lean = .234-.29*release;
    // As the basket clears, each handler rocks back through the legs
    // then turns to check the deck. The hand targets remain on the basket.
    const loaded = 4*release*(1-release);
    const check = ease(lead ? 4 : 2,lead ? 6 : 4,gap)*(1-ease(7,10,gap));
    bend += .048 * loaded;
    lean += .09*loaded;
    twist = twist*.5 + (lead ? -.25 : .25)*check;
    pitch = -.12+.7*lift;
    yaw = (.1+.11*sway+.42*check)*(lead?-1:1);
    pitch -= .55*check;
    const reach = Math.min(.52,Math.max(0,gap));
    const low = [lead?-.16:-.23,1.15+reach,-.43];
    const high = [.22,1.15+reach*.92,-.43];
    const wave = [.26+.2*Math.sin(4*t),1.87+.05*sway,-.21];
    hands = [mix(low,[-.25,.95,-.18],release),
      mix(high,lead?mix(wave,[.22,1.01,-.25],ease(3.5,7,gap)):[.26,1.21,-.29],release)];
  } else if(i<3) {
    const glance=ease(.3,2.3,gap);
    yaw += (i===1?-.6:.54)*(1-glance);
    pitch = -.17+.19*sway-.1*glance;
    lean=.08+.05*breathe;
    hands=[[-.19,1.06,-.35],[.22,1.06,-.31]];
    if(i===1)hands[0]=mix(hands[0],[-.29+.13*breathe,1.76,-.3],ease(.4,2,gap)*(1-ease(7,10,gap)));
  } else {
    pitch=.03+.5*ease(0,13,gap)+.04*breathe;
    const track = ease(1 + .36*(i-5), 4 + .36*(i-5), gap);
    yaw = .53*yaw + Math.sign(cast[i].x)*.32*track;
    pitch -= .03*(i-5)*(1-track);
    lean = i===5?.12:.04+.04*sway;
    twist= .18*Math.sin(i+.76*t);
    yaw += i===5?-.45:i===8?.34:0;
    hands=[[-.28,.91,-.18],[.29,1.03,-.17]];
    if(i===5) {
      const wave=ease(0.07,0.9,gap)*(1-ease(5,8,gap));
      hands=[[-.23,1.07,-.06],mix([.24,1.08,-.26],[.28+.19*Math.sin(4.8*t),1.89,-.24],wave)];
    }
    if(i===6){
      const shield=ease(0.01,2,gap);
      hands=[mix([-.03,1.19,-.18],[-.11,1.66,-.22],shield),[.04,1.2,-.23]];
    }
    if(i===7)hands[1]=mix(hands[1],[.16,1.69,-.27],ease(.5,3,gap));
    if(i===8)hands[0]=mix(hands[0],[-.27+.17*breathe,1.74,-.27],ease(1,4,gap));

    if(role==='line'){
      hands[0]=[-.12,1.39,-.19];
      hands[1]=mix([.19,1.08,-.16],[.58,1.55,-.32],ease(.2,2,gap));
    }
  }
  return { hip:[.017*sway,(male?.914:.858)-bend,.04*bend],up:[.021*breathe,1,-lean],pelvisUp:[0,1,0],
    across:[1,0,twist],headLevel:.76,headPitch:pitch,headYaw:yaw,armReach:1.04,hands,
    feet:[[-.165,ankle,-.093],[.16,ankle,.113]] };
}

export function createLaunchCrew({device,reg,sky,shadow,kayakRender}) {
  let rig, share, bg, pal, ins, insU, palBuf, insBuf;
  const figs=[],rows=new Float32Array(12);
  function ensure() {
    if(!kayakRender?.share || !kayakRender.clips)return false;
    if(share===kayakRender.share)return true;
    share=kayakRender.share;
    rig=createFigureRig(kayakRender.json,kayakRender.clips);
    if(!pal){
      pal=new Float32Array(cast.length*SLOTS*12);
      ins=new Float32Array(cast.length*IREC*4);
      insU=new Uint32Array(ins.buffer);
      const alloc=(a,label)=>device.createBuffer({label,size:a.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
      palBuf=alloc(pal,'launch bones'); insBuf=alloc(ins,'launch kit');
    }
    bg=device.createBindGroup({layout:share.skinBGL,entries:[{buffer:palBuf},{buffer:insBuf},shadow.view,
      shadow.sampler,{buffer:shadow.buffer},{buffer:share.afloat}].map((resource,binding)=>({binding,resource}))});
    return true;
  }
  function add(s,airborne,d) {
    if(d>116 || !ensure())return false;
    const p=airborne?s.basket:s.boat, c=Math.cos(p.heading),sn=Math.sin(p.heading);
    for(let i=airborne?0:riders.length;i<(airborne?riders.length:cast.length);i++){
      const {x,z,yaw,look}=cast[i],male=look.sex==='male',k=figs.length;
      const y=airborne?.14:i<5?3.85:3.8;
      poseRows({x:p.x+c*x-sn*z,y:p.y+y,z:p.z+sn*x+c*z,yaw:yaw-p.heading},rows);
      rig.pose(look.sex,launchPose(i,s),pal,k*SLOTS*12);
      share.writeInst(k,rows,k*SLOTS,-1,share.colours({colour:'yellow',look}),null,ins,insU);
      const o=k*IREC*4;
      ins[o+19]=KIT.launch;ins[o+48]=s.heat;ins[o+49]=airborne?1:0;ins[o+51]=CREW_EYE_Y[look.sex];
      ins[o+23]=male?1.02:1.06;ins[o+27]=male?.686:.625;
      ins[o+31]=.118;ins[o+35]=male?.548:.524;ins[o+39]=male?.463:.39;ins[o+43]=0;
      figs.push({part:look.sex,detail:d<39});
    }
    return true;
  }
  function draw(pass,c){
    if(!figs.length)return;
    device.queue.writeBuffer(palBuf,0,pal,0,figs.length*SLOTS*12);
    device.queue.writeBuffer(insBuf,0,ins,0,figs.length*IREC*4);
    pass.setPipeline(reg.get('kayak-skin'));pass.setBindGroup(1,sky.skyBG);pass.setBindGroup(2,bg);
    pass.setVertexBuffer(0,share.vb);pass.setIndexBuffer(share.ib,'uint16');
    for(let k=0;k<figs.length;k++){
      const q=share.parts[figs[k].part],n=figs[k].detail?q.indexCount:q.coreIndexCount??q.indexCount;
      pass.drawIndexed(n,1,q.firstIndex,q.firstVertex,k);
      c.calls++;c.triangles+=n/3;
    }
  }
  return { begin(){figs.length=0;},add,draw,get count(){return figs.length;} };
}
