// Use the game's existing skinned people. Author wrist and ankle targets in
// metres about each person's feet, then pose them in Blender's Z-up frame.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseKayakAsset } from '../../v2/render/kayak/asset.js';
import { createFigureRig } from '../../v2/render/figureRig.js';
import { createClips } from '../../v2/sim/kayak-clip.js';
const a=await parseKayakAsset(readFileSync('v2/assets/kayak/kayak.kyb.gz'));
const J=a.json, rig=createFigureRig(J,createClips(a));
const people=[];
function person(name,sex,base,yaw,head,lean,hands,vest,cap,shirt,skin) {
  const male=sex==='male', ankle=male?.085:.068;
  const part=J.parts.find(p=>p.name===sex);
  const T={hip:[0,male?.919:.86,0],up:[0,1,-lean],headYaw:head,headPitch:name==='Pilot'?.35:0,
    hands, feet:[[-.144,ankle,-.05],[.144,ankle,.08]],armReach:1.06};
  const pose=rig.pose(sex,T,new Float32Array(J.slots*12));
  const vertices=[], faces=[],colors=[],classes=[];
  const idx=new Map();
  function point(i) {
    if(idx.has(i))return idx.get(i);
    const {j,w,p,c,cls}=a.vertices.vertex(part.firstVertex+i);
    const [x,y,z]=[0,1,2].map(k=>j.reduce((v,b,h)=>{
      const o=b*12+4*k;
      return v+w[h]*(p[0]*pose[o]+p[1]*pose[o+1]+p[2]*pose[o+2]+pose[o+3]);
    },0));
    const co=[x*Math.cos(yaw)+z*Math.sin(yaw),x*Math.sin(yaw)-z*Math.cos(yaw),y];
    const tone={10:p[1]<.078?'223343':p[1]<1.016?'243649':(p[1]<1.21||c[0]>.48)?shirt:skin,11:c[2]>.77||c[1]<.045?'192332':vest,
      12:male?'392718':'563421',13:'3B2D24',14:'3B312D',15:cap,16:'21303C'}[cls];
    if(!tone)throw Error('Unknown material '+cls);
    idx.set(i,vertices.length);
    vertices.push(co.map(q=>+q.toFixed(5)));colors.push((cls===10||cls===12)&&p[1]>(male?1.733:1.68)?cap:tone);classes.push(cls);
    return vertices.length-1;
  }
  for(let i=part.firstIndex;i<part.firstIndex+part.indexCount;i+=3){
    if(a.vertices.vertex(part.firstVertex+a.indices[i]).cls<10)continue;
    faces.push([point(a.indices[i]),point(a.indices[i+1]),point(a.indices[i+2])]);
  }
  const sole=Math.min(...vertices.map(p=>p[2]));
  for(const v of vertices)v[2]-=sole;
  for(const c of [11,15,16]){
    const parts=vertices.filter((p,i)=>classes[i]===c);
    const center=[0,1,2].map(k=>parts.reduce((n,p)=>n+p[k],0)/parts.length);
    const factor=c===11?1.11:c===15?1.14:1.04;
    for(const part of parts)for(let i=0;i<3;i++)part[i]=center[i]+(part[i]-center[i])*factor;
  }
  people.push({name,base,vertices,faces,colors,classes});
}
// Basket is centred on the origin. Two guests face over the aft rim.
person('Pilot','male',[-.31,.20,.13],-.42,.1,0,[[-.18,1.13,-.29],[.30,1.925,-.16]],'B22D24','F1E4C4','192E4B','B97952');
person('Guest','female',[.4,-.225,.13],-2.7,-.52,.15,[[-.17,1.02,-.41],[.18,1.09,-.32]],'218C91','D9B57D','FFF2CD','DA996A');
person('Observer','male',[-.38,-.26,.13],2.78,.48,.06,[[-.2,1.14,-.30],[.21,1.11,-.4]],'CE7F26','293D55','E9E6DE','915337');
// Local positions on the recovery deck. Keep the centre approach clear.
person('Handler','female',[1.49,-2.22,3.85],1.57,.15,.16,[[-.20,1.21,-.47],[.21,1.16,-.47]],'EA5122','123D50','F6EDDA','CA8559');
person('Signal','male',[-1.47,-2.42,3.85],-1.37,-.3,.08,[[-.28,1.8,-.1],[.20,1.15,-.48]],'EB6024','EFE7CF','1B4762','BA7344');
person('Stern','male',[1.34,-15.44,3.8],.54,.24,.07,[[-.2,1.26,-.27],[.23,1.4,-.35]],'E7B254','DED8BA','345060','C38655');
person('Lookout','female',[-1.21,-14.77,3.8],-.35,-.39,.06,[[-.19,1.36,-.34],[.19,1.38,-.34]],'147273','D59948','EDDCC6','E3AF89');
writeFileSync('renders/sky/people.json',JSON.stringify(people));
