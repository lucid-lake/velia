import { LAUNCH_FINISH, LAUNCH_CONTACT } from './launchFinish.js';
import { SURFACE, createTraffic, SKY_LAYOUT, SKY_FLOATS, SKY_START, STRIDE } from './skyTraffic.js';
// The sightseeing helicopters' drawing (v2/sim/helicopter.js, v2/render/helicopterMesh.js): two pipelines,
//   'heli-solid'  lit, opaque: the body (one draw a helicopter: the LOD for its distance). Weathered enamel under a satin coat (the sky's
//                 mirror at a grazing view, the sun's sharp highlight), the livery's swept stripe (deep red and navy; the second
//                 helicopter the reverse), the doors' seams and handles, the cowl's louvres, the engine bay's open underside, the tail
//                 cone's rivet rows, the belly's grime and the exhaust's soot, the recesses' occlusion. Near: the hull open at the
//                 windows (its far side's lining seen through them) and the cabin's inside lit through the bubble (seats, console,
//                 the pilot and a passenger); mid and far: the glass painted on the skin (Fresnel over the cabin's average). The skids'
//                 dull aluminium in the cabin's shadow; the rotor head turned with the blades; the lamps' lenses (the position lights
//                 at night, the beacon flashing day and night, the landing lights in flight)
//   'heli-rotor'  premultiplied blend, depth-tested, no depth written: the near glass (a clear pane: the sky and the sun by Fresnel,
//                 a light tint), then the main and the tail rotor's discs, each cut into two blades
//                 as a 60 fps camera sees them (fsRotor: shutter fans on a faint disc, the tail a blurred striped disc, the sky's
//                 sheen and a thicker look edge on); far off they average into a faint disc
// Lit as the kayaks and the boats (render/kayaks.js COMMON: the sun, the sky light, the sky in the paint); aerial perspective as
// every far thing (finish), so a helicopter 5 km off sits in the haze.
//   const HR = createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier })
//   HR.update(helis, { eye, sunElevDeg })   once a frame (helis: the sim's; poses with on = false are not drawn)
//   HR.draw(pass, c)       the bodies (opaque)            HR.drawRotors(pass, c)   the glass and the discs (blended, after the sky)
//   HR.ready               the model's load (HR.stats.ready once it is drawn; fetchFn: the tests' file reader)
import { COMMON } from './kayaks.js';
import { buildHeliMeshes, HELI_FILE, VF, SLOT, DRAW_M, lodFor, HUB, TAIL_HUB, PROFILE, prof } from './helicopterMesh.js';
import { poseRows } from '../sim/kayak-clip.js';
import { navLevel } from '../sim/night.js';

export const BEACON_DAY = 0.6;   // the beacon's flash by day, a share of its night strength (its lens far brighter than the paint)
const { vec4s: REC, tours: MAX } = SKY_LAYOUT;   // vec4 per record (three pose rows; rotor angle, tail angle, night, livery + 2 × the beacon's flash); records
const f = (x) => x.toFixed(4);

// the cabin's profile as a table for the shader (helicopterMesh.js prof): top, bottom, half-width, the widest line's height
const PZ0 = -2.43, PZ1 = 3.1, PN = 48;
const PROF_WGSL = `const PROF = array<vec4f, ${PN}>(${Array.from({ length: PN }, (_, i) => { const z = PZ0 + (PZ1 - PZ0) * i / (PN - 1); return `vec4f(${f(prof.top(z))}, ${f(prof.bot(z))}, ${f(prof.hw(z))}, ${f(prof.sh(z))})`; }).join(', ')});
fn profAt(z: f32) -> vec4f { let u = clamp((z - ${f(PZ0)}) / ${f(PZ1 - PZ0)}, 0.0, 1.0) * ${PN - 1}.0; let i = min(u32(u), ${PN - 2}u); return mix(PROF[i], PROF[i + 1u], u - f32(i)); }`;

const HELI_WGSL = (fs) => `${COMMON(fs)}
@group(2) @binding(0) var<storage, read> HI: array<vec4f>;
${PROF_WGSL}
struct HV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) @interpolate(flat) inst: u32 }
@vertex fn vs(@location(0) pIn: vec3f, @location(1) nIn: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> HV {
  let r0 = HI[ii * ${REC}u]; let r1 = HI[ii * ${REC}u + 1u]; let r2 = HI[ii * ${REC}u + 2u];
  let sl = u32(slot + 0.5);
  var p = pIn; var n = nIn;
  if (sl == ${SLOT.head}u) {   // the rotor head turns with the blades (the disc's angle: a blade at th = -rotor)
    let a = -HI[ii * ${REC}u + 3u].x; let c = cos(a); let s = sin(a);
    p = vec3f(pIn.x * c - pIn.z * s, pIn.y, pIn.x * s + pIn.z * c); n = vec3f(nIn.x * c - nIn.z * s, nIn.y, nIn.x * s + nIn.z * c);
  }
  let actor = HI[ii * ${REC}u + 3u];
  if (sl >= 256u && actor.z >= ${f(SURFACE.handlers)}) {
    // Feet stay planted as the handlers lean into the catch and signal release.
    let crew = actor.z == ${f(SURFACE.handlers)};
    let height = p.y - select(0.13,3.85,crew);
    let side = sign(p.x);
    let phase = F.cam.w*1.48 + side*1.8 + select(0.0,1.7,p.z>8.0);
    let signal = crew && p.z<5.0 && side<0.0;
    let lean = select(0.0,0.115*(1.0-smoothstep(3.85,5.6,actor.x)), crew && p.z<5.0);
    p.x += (0.039*sin(phase)-side*lean)*smoothstep(0.09,1.65,height);
    p.z += 0.044*cos(phase*0.67)*smoothstep(0.38,1.59,height);
    if (crew && p.z<5.0) {
      let look = smoothstep(0.0,2.0,actor.x-3.85);
      p.x += side*0.08*look*smoothstep(1.47,1.8,height);
    }
    if (signal) {
      p.z += 0.145*sin(F.cam.w*4.2)*smoothstep(1.57,1.86,height)*smoothstep(0.16,0.28,abs(pIn.z-2.42));
    }
  }
  // The blue pilot jets build into a rippling flame inside the skirt.
  if (sl >= 256u && actor.z == ${f(SURFACE.balloon)} && p.y>2.665 && p.y<3.55 && abs(p.z)<0.2) {
    let t = (p.y - 2.67)/0.85;
    let pulse = sin(F.cam.w*28.0 + p.x*9.1);
    p.y = 2.67 + t * actor.x * (0.78+0.09*pulse);
    p.x += t * actor.x * pulse*0.043;
  }
  if (sl >= 256u && p.y > 3.55) {
    let inflate = HI[ii * ${REC}u + 3u].y;
    p = vec3f(p.x * sqrt(inflate), 3.55 + (p.y - 3.55) * inflate, p.z * sqrt(inflate));
  }
  let p4 = vec4f(p, 1.0); let n4 = vec4f(n, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: HV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = p; o.slot = sl; o.inst = ii;
  if (sl >= 256u) {
    // Keep the local metre offsets separate at distant launch sites.
    let delta = vec3f(dot(r0.xyz,p),dot(r1.xyz,p),dot(r2.xyz,p));
    let clip = F.viewProj * vec4f((vec3f(r0.w,r1.w,r2.w)-F.cam.xyz)+delta,0.0);
    o.pos = vec4f(clip.xy,o.pos.z,clip.w);
  }
  if (sl >= 128u && sl < 160u) {
    // Project the tangent at this endpoint, then extrude in pixels.
    // A small footprint gives fractional coverage even with MSAA off.
    let t = F.viewProj * vec4f(wn, 0.0);
    let d = (t.xy * o.pos.w - o.pos.xy * t.w) * F.res.xy;
    let perp = vec2f(-d.y, d.x) / max(length(d), 0.00001);
    let offset = select(-1.1, 1.1, (sl & 1u) == 1u);
    o.pos = vec4f(o.pos.xy + perp * offset * 2.0 * o.pos.w / F.res.xy, o.pos.zw);
    o.lp = vec3f(offset, f32((sl >> 1u) & 3u), f32((sl - 128u) >> 3u));
    return o;
  }
  if (sl >= 256u) {
    let rgb = vec3f((vec3u(sl - 256u) >> vec3u(0,7,14)) & vec3u(127)) / 127.0;
    o.lp = rgb * rgb;
  }
  return o;
}
fn hh3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Printed lupines sit in the fabric coordinates, shared by direct light and reflection.
fn leafFan(p:vec2f, aa:f32)->f32 {
  let angle=atan2(p.x,p.y);
  let arc=angle-round(angle*7./(2.*PI))*(2.*PI/7.);
  let d=length(p);
  let along=d*cos(arc);
  let edge=abs(d*sin(arc))-.191*sin(PI*pow(clamp(along,0.,1.),1.16));
  return 1.-smoothstep(-aa,aa,max(edge,max(-along,along-1.)));
}
// A paired row of pointed petals. The stalk and the gold ground remain
// visible between rows, including on the shaded side of the envelope.
fn lupinePetal(p:vec2f,w:f32,aa:f32)->f32 {
  let u=abs(p.x)/w;
  let y=p.y-.49*(u-.5);
  let edge=abs(y)-.349*sin(PI*pow(clamp(u,0.,1.),1.15));
  return 1.-smoothstep(-aa,aa,max(edge,max(-u,u-1.)*w));
}
fn balloonDye(p:vec3f,base:vec3f,px:f32)->vec3f {
  let h=p.y;
  let aa=clamp(.011+.58*px,.013,.22);
  let cloth=.65+.35*base.r;
  var dye=mix(vec3f(.54,.26,.065),vec3f(1.,.622,.0001),smoothstep(5.44-aa,5.44+aa,h));
  if (h<5.44 || h>13.32) { return dye*cloth; }
  let tile=atan2(p.x,-p.z)*(5./PI)+.05;
  let x=(fract(tile+.5)-.5)*5.25;
  let green=vec3f(.019,.113,.011);
  let stem=1.-smoothstep(.117-aa,.117+aa,abs(x));
  dye=mix(dye,green,stem*(1.-smoothstep(12.31,12.68,h)));
  if(h<8.55) {
    let side=select(-1.,1.,x>0.);
    let y=h-.17*side;
    let branch=1.-smoothstep(.076-aa,.076+aa,abs(y-6.2-.68*abs(x))+.86*max(0.,abs(x)-1.23));
    let foliage=leafFan(vec2f(abs(x)-1.22,y-7.03)/.95,aa);
    dye=mix(dye,green,max(branch,foliage));
  }
  if (h>7.92) {
    let row=clamp(round((h-8.57)/.715),0.,5.);
    let width=1.34-.086*row-.015*row*row;
    let pair=lupinePetal(vec2f(x,h-8.57-row*.715),width,aa);
    let bud=1.-smoothstep(-aa,aa,abs(x)-.267*sin(PI*clamp((h-12.32)/.68,0.,1.)));
    let purple=mix(vec3f(.083,.009,.086),vec3f(.159,.025,.157),smoothstep(8.,13.,h));
    dye=mix(dye,purple,max(pair,bud*smoothstep(12.31,12.48,h)*(1.-smoothstep(12.92,13.02,h))));
  }
  return dye*cloth;
}
// Project the launch boat and envelope through the lake. Clamp the
// depth at the water, so crests and hulls occlude the reflected image.
@vertex fn vsLake(@location(0) pIn: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) i: u32) -> HV {
  let ib = i * ${REC}u;
  let r0 = HI[ib]; let r1 = HI[ib+1u]; let r2 = HI[ib+2u];
  let f = HI[ib+3u].y;
  let p = vec4f(select(pIn,vec3f(pIn.x*sqrt(f),3.55+(pIn.y-3.55)*f,pIn.z*sqrt(f)),pIn.y>3.55),1.0);
  let q = vec3f(dot(r0,p),-dot(r1,p),dot(r2,p));
  let ray = q-F.cam.xyz;
  let S = F.cam.xz+ray.xz*F.cam.y/max(0.001,-ray.y);
  let phase = dot(S,vec2f(1.37,2.22)) - F.cam.w*2.2;
  let slope = 0.014*sin(phase)+0.007*sin(dot(S,vec2f(-3.12,0.78))+F.cam.w*2.57);
  let axis = normalize(vec2f(-ray.z,ray.x)+vec2f(0.00001));
  let shift = -q.y*slope*1.6*axis;
  var o: HV;
  o.world = q+vec3f(shift.x,0.0,shift.y);
  o.n = vec3f(dot(r0.xyz,n),-dot(r1.xyz,n),dot(r2.xyz,n));
  o.pos = F.viewProj*vec4f(o.world,1.0);
  let rgb = vec3f((vec3u(u32(slot+0.5)-256u)>>vec3u(0,7,14)) & vec3u(127))/127.0;
  o.lp = rgb*rgb; o.inst = i; o.slot = u32(slot);
  return o;
}
struct SkyLake { @location(0) col: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fsLake(v: HV) -> SkyLake {
  let ray = v.world-F.cam.xyz;
  let D = normalize(ray);
  if (v.world.y > -0.01 || dot(v.n,D)>0.0) { discard; }
  let S = F.cam.xyz+ray*((F.cam.y-0.10)/max(-ray.y,0.001));
  let cp = F.viewProj * vec4f(S,1.0);
  let n = normalize(v.n*vec3f(1.0,-1.0,1.0));
  let u = dot(n,normalize(F.sun.xyz));
  let fabric = HI[v.inst*${REC}u+3u].z == ${f(SURFACE.balloon)};
  sunVis = crestLit(v.world,normalize(F.sun.xyz))*cloudSunAt(v.world,normalize(F.sun.xyz));
  let light = ambientAt(n)+sunPerp()*(max(0.0,u)+select(0.0,0.07+0.32*max(-u,0.0),fabric));
  var pigment = v.lp;
  let ib = v.inst*${REC}u;
  if (fabric && HI[ib+3u].w<0.5) {
    let q = v.world*vec3f(1,-1,1)-vec3f(HI[ib].w,HI[ib+1u].w,HI[ib+2u].w);
    let lp = q.x*HI[ib].xyz+q.y*HI[ib+1u].xyz+q.z*HI[ib+2u].xyz;
    if(lp.y>3.55) {pigment=balloonDye(lp,pigment,0.08);}
  }
  let col = finish(pigment*light*0.68/PI,v.pos.xy,v.world).rgb;
  let phase = dot(S.xz,vec2f(4.9,3.5))-3.4*F.cam.w;
  let wave = sin(phase)+0.76*sin(dot(S.xz,vec2f(1.6,-7.1))+4.1*F.cam.w);
  let fres = 0.021+0.979*pow(1.0-abs(D.y),5.0);
  let calm = 1.0-smoothstep(1.0,6.0,F.wind.x);
  let a = fres*mix(0.19,0.91,calm)*(0.34+0.66*smoothstep(-0.8,0.27,wave))*exp(v.world.y*0.008);
  var o: SkyLake; o.col=vec4f(col*a,a); o.depth=cp.z/cp.w; return o;
}
fn hn3(p: vec3f) -> f32 {
  let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(mix(hh3(i), hh3(i + vec3f(1, 0, 0)), u.x), mix(hh3(i + vec3f(0, 1, 0)), hh3(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(hh3(i + vec3f(0, 0, 1)), hh3(i + vec3f(1, 0, 1)), u.x), mix(hh3(i + vec3f(0, 1, 1)), hh3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
// a band [a, b] in t, antialiased by w
fn band(t: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, t) * (1.0 - smoothstep(b - w, b + w, t)); }
// a thin dark line at distance d (m) of width wd, kept to its energy when under a pixel (aa: the pixel's size in m)
fn line(d: f32, wd: f32, aa: f32) -> f32 { let w = max(wd, aa); return (1.0 - smoothstep(0.0, w, abs(d))) * min(1.0, wd / aa); }
// a rounded rectangle's depth inside (m; < 0 outside) in a plane: centre c, half-size h, corner radius r
fn rrIn(p: vec2f, c: vec2f, h: vec2f, r: f32) -> f32 { let q = abs(p - c) - h + vec2f(r); return -(length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r); }
// the environment a mirror sees: the sky above, the lit ground and lake below (the photographed glass's horizon line)
const GLASS_TINT = vec3f(0.70, 0.77, 0.75);   // the canopy's light grey-green tint
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.015), R.z)));
  let gnd = ambientAt(vec3f(0.0, 1.0, 0.0)) * vec3f(0.055, 0.07, 0.065) / PI + sunPerp() * max(normalize(F.sun.xyz).y, 0.0) * vec3f(0.05, 0.06, 0.055) / PI;
  return mix(gnd, sky, smoothstep(-0.06, 0.02, R.y));
}
// the panes (m inside the glass; < 0 on the paint): the windscreen in two halves (a centre post), the chin windows under it, the four
// doors' windows (rounded corners); P the profile at lp.z
fn zPost(y: f32) -> f32 { return -0.98 - 0.30 * smoothstep(1.55, 2.26, y); }   // the door's front edge, curving forward over the windscreen
fn yScreen(z: f32) -> f32 { return 1.13 - 0.06 * (1.0 - smoothstep(-2.3, -1.2, z)); }   // the windscreen's foot
fn paneIn(lp: vec3f, P: vec4f) -> f32 {
  let ax = abs(lp.x); let tip = length(lp.yz - vec2f(${f(PROFILE[0][4])}, ${f(PROFILE[0][0])}));
  var d = min(min(zPost(lp.y) - lp.z, lp.y - yScreen(lp.z)), min(ax - 0.018, tip - 0.10));
  d = max(d, min(min(-1.62 - lp.z, yScreen(lp.z) - 0.085 - lp.y), min(min(lp.y - (P.y + 0.11), ax - 0.085), tip - 0.13)));
  let side = smoothstep(0.42, 0.5, ax / max(P.z, 0.05));
  let yz = vec2f(lp.z, lp.y); let topW = P.x - 0.12;
  let fd = min(rrIn(yz, vec2f(-0.5, (0.98 + topW) * 0.5), vec2f(0.42, (topW - 0.98) * 0.5), 0.07), lp.z - (zPost(lp.y) + 0.07));
  let rd = rrIn(yz, vec2f(0.45, (1.0 + topW - 0.01) * 0.5), vec2f(0.39, (topW - 0.01 - 1.0) * 0.5), 0.14);
  d = max(d, mix(-1.0, max(fd, rd), side));
  return d;
}
// the cabin's inside lit through the bubble: the sky's light through the glass, the sun through it (the roof shades a high sun: sUp
// the sun's height in the helicopter's frame); n and sW in the world
fn cabinLit(alb: vec3f, n: vec3f, sW: vec3f, sUp: f32) -> vec3f {
  let eSky = ambientAt(vec3f(0.0, 1.0, 0.0)); let eSun = sunPerp() * (1.0 - 0.75 * smoothstep(0.55, 0.85, sUp));
  return alb / PI * (eSky * (0.22 + 0.14 * n.y) * GLASS_TINT + eSun * max(dot(n, sW), 0.0) * 0.55 * GLASS_TINT);
}
// Retain the twilight horizon across the curved glazing, including its
// reflection off the lake just below the horizon line.
fn canopyReflection(R: vec3f, s: vec3f) -> vec3f {
  let dusk = (1.0 - smoothstep(-0.02, 0.12, s.y)) * smoothstep(-0.25, -0.10, s.y);
  let sky = skyRadiance(normalize(vec3f(R.x, max(abs(R.y), 0.013), R.z)));
  return mix(envAt(R), sky, dusk * smoothstep(-0.24, 0.02, R.y));
}
// the paint: a matte base with a clear coat over it (the sky's mirror at a grazing view, the sun's sharp highlight); ao the recesses'
// sky light, sh the sun's share (self-shadow)
fn paint(world: vec3f, n: vec3f, alb: vec3f, rough: f32, cc: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay()) * ao;
  // At twilight the clear horizon stays bright even as the ground loses
  // direct light. The belly sees the valley, the roof sees the sky.
  let twilight = (1.0 - smoothstep(-0.02, 0.12, s.y)) * smoothstep(-0.25, -0.10, s.y);
  let horizon = skyRadiance(normalize(vec3f(s.x, 0.017, s.z)));
  let side = max(0.0, 0.60 + 0.40 * dot(n.xz, s.xz));
  let bounce = eSky * (0.48 + 0.55 * smoothstep(-0.65, 0.56, n.y)) + horizon * (2.25 * side * ao * (0.20 + 0.80 * smoothstep(-1.15, 0.12, n.y)));
  let diff = alb / PI * (eSun * nl + mix(eSky, bounce, twilight));
  let nv = max(dot(n, V), 0.0); let fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let R = reflect(-V, n);
  let base = ggxSpec(n, V, s, rough, vec3f(0.04)) * eSun * (1.0 - cc);
  let coat = (envAt(R) * fc * mix(0.35, 1.0, ao) + ggxSpec(n, V, s, 0.23, vec3f(0.04)) * eSun) * cc;
  return diff * (1.0 - fc * cc) + base + coat;
}
// metal: the skids' dull aluminium, the head's steel
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = ambientAt(n) * ao;
  let R = reflect(-V, n); let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(R) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
// the cabin's shadow on the skids and the tubes (an ellipsoid round the cabin, the sun's ray from the point)
fn cabinShadow(lp: vec3f, sL: vec3f) -> f32 {
  let ec = vec3f(0.0, 1.42, -0.5); let er = vec3f(0.64, 0.86, 1.95);
  let o = (lp - ec) / er; let d = sL / er; let a = dot(d, d); let b = dot(o, d); let c = dot(o, o) - 1.0; let q = b * b - a * c;
  if (q < 0.0) { return 1.0; }
  let t = (-b + sqrt(q)) / a; return select(1.0, 1.0 - smoothstep(-0.2, 0.25, q / a) * 0.92, t > 0.0);
}
${LAUNCH_FINISH}
${LAUNCH_CONTACT}
@fragment fn fsSolid(v: HV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let lp = v.lp; let ib = v.inst * ${REC}u; let p3 = HI[ib + 3u];
  let r0 = HI[ib].xyz; let r1 = HI[ib + 1u].xyz; let r2 = HI[ib + 2u].xyz;
  let liv = (p3.w % 2.0) > 0.5; let beacon = p3.w > 1.5;
  let V = normalize(F.cam.xyz - v.world); let dist = length(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  let sW = normalize(F.sun.xyz); let sL = normalize(sW.x * r0 + sW.y * r1 + sW.z * r2);
  let pixelM = length(fwidth(v.world));
  let aa = max(length(fwidth(lp)), 1e-4);   // a pixel's size on the skin (m)
  sunVis = shadowAt(v.world, abs(dot(n,sW))) * crestLit(v.world,sW) * cloudSunAt(v.world,sW);
  if (v.slot >= 256u) {
    // Reconstruct object metres so seams and weathering travel with the model.
    let q = v.world - vec3f(HI[ib].w, HI[ib+1u].w, HI[ib+2u].w);
    let local = q.x*r0 + q.y*r1 + q.z*r2;
    let direct = sunPerp();
    let diffuse = max(dot(sW,n),0.0);
    var radiance = lp * (ambientAt(n) + direct * diffuse) / PI;
    if (p3.z == ${f(SURFACE.wing)}) {
      // Backlit ripstop and sailcloth transmit sunlight. The solid
      // sailplane instead catches the sky in its curved gelcoat.
      if (p3.x > 0.0) {
        radiance += lp * direct * (max(-dot(n,sW),0.0) * p3.x / PI);
      } else {
        radiance = paint(v.world, n, lp, 0.33, 0.42, 1.0, 1.0);
      }
    } else if (p3.z == ${f(SURFACE.balloon)}) {
      if (local.y > 3.55) {
        // 16 sewn gores. Tapes interrupt transmission, tangential folds
        // vary the density, and burner light falls off above the throat.
        let az = atan2(local.z,local.x);
        let fold = abs(sin(8.0 * az));
        let seam = 1.0 - smoothstep(0.015,0.12,fold);
        let weave = hn3(local * vec3f(1.4,4.0,1.4));
        // Weathering follows individual gores and sewn cross panels. The
        // skirt gets exhaust deposits while the exposed crown loses pigment.
        let strip = (az + PI) * (8.0/PI);
        let row = (local.y + 0.115 * fold) * 0.79;
        let panel = fract(row);
        let tape = line(min(panel,1.0-panel),0.024,pixelM*0.72);
        let id = vec3f(floor(strip),floor(row),2.7);
        let batch = hh3(vec3f(id.x,3.0,0.0));
        let panelDye = hh3(id);
        let scuff = hn3(local*0.68 + vec3f(0.9,0.36,0.2)*weave);
        let bleach = (0.003+0.027*batch+0.032*panelDye+0.025*scuff)*(0.61+0.39*smoothstep(6.0,21.0,local.y));
        let raw = select(balloonDye(local,lp,pixelM),lp,p3.w>0.5);
        let dye = mix(raw,vec3f(0.75,0.79,0.033)*max(raw.r,raw.b),bleach);
        let soot = (1.0-smoothstep(3.65,5.18,local.y+0.26*scuff+0.12*weave))*(0.68+0.30*batch);
        let crease = sin(az*160.0+weave*5.0+local.y*2.0);
        let puckers = (1.0-smoothstep(0.0,0.43,fold))*sin(row*22.0+5.0*weave);
        let micro = (1.0-smoothstep(0.05,0.21,pixelM))*(0.012*crease+0.035*puckers);
        let fabric = dye * (0.477+0.057*fold+0.046*weave+0.054*scuff+0.064*panelDye-0.077*seam-0.064*tape+micro)*(1.0-0.54*soot);
        // Forward transmission saturates the ribs facing away from the sun.

        let muB = dot(sW,n);
        let skyWrap = 0.125*(1.-abs(muB)) + 0.057;
        let back = (max(-muB,0.)*.39+skyWrap)*(1.-.53*seam-.21*tape);
        let transmitted = vec3f(1.0,.82,.55)*back;

        let fire = p3.x * exp(-0.35 * abs(local.y - 5.4));
        radiance = fabric * ((ambientAt(n) + direct*(vec3f(.90*diffuse+.027)+transmitted))/PI + fire*vec3f(7.5,2.31,0.38));
      } else {
        if (local.y>2.665 && local.y<3.55 && abs(local.z)<0.2 && abs(local.x)<0.46) {
          let jet = smoothstep(2.68,2.89,local.y);
          return finish(mix(vec3f(1.9,5.7,12.8),vec3f(38.0,11.6,1.4),jet)*p3.x,v.pos.xy,v.world);
        }
        let wrap = local.x+local.z;
        let reed = sin(161.0*wrap + 2.1*sin(local.y*63.0));
        let fibre = sin(350.0*local.y + reed);
        let fleck = hn3(local*vec3f(48.0,42.0,48.0));
        let grain = hn3(local*vec3f(19.0,79.0,17.0));
        let wicker = local.y<1.047 && lp.r>0.2;
        let roughness = 1.0-smoothstep(0.009,0.045,pixelM);
        let weave = select(0.0, roughness*(0.088*reed+0.09*fibre)+0.23*(grain-0.5),wicker);
        let rim = 1.0-0.5*smoothstep(0.978,1.05,local.y)*(1.0-step(1.05,local.y));
        radiance += lp*ambientAt(vec3f(0.0,1.0,0.0))*vec3f(0.25,0.22,0.17);
        // Wicker at the skid line darkens with handling and damp.
        let damp = 1.0-smoothstep(0.0,0.53,local.y+0.09*grain);
        let burnish = hn3(local*vec3f(5.0,2.0,5.0));
        radiance *= (0.75+0.42*burnish-0.41*damp)*rim*(0.45+weave+0.12*(fleck-0.5)+0.19*smoothstep(0.0,1.2,local.y));
        if (local.y > 2.16 || lp.b>0.14) {
          radiance += envAt(reflect(-V,n))*(0.12+0.20*pow(1.0-abs(dot(n,V)),3.0));
        }
      }
    } else if (p3.z == ${f(SURFACE.tender)}) {
      radiance = launchHull(local,n,V,sL,lp,ambientAt(n),direct*diffuse,pixelM,max(0.0,p3.x-3.85));
    } else if (p3.z >= ${f(SURFACE.handlers)}) {
      radiance = radiance*0.56 + lp*ambientAt(vec3f(0.0,1.0,0.0))*0.072;
      if (p3.z == ${f(SURFACE.riders)}) {
        radiance *= 0.35 + 0.65*smoothstep(0.95,1.49,local.y);
        radiance += lp * p3.x * vec3f(1.7,0.49,0.095)*max(0.0,n.y);
      }
    }
    return finish(radiance, v.pos.xy, v.world);
  }
  let kD = 1.0 - smoothstep(60.0, 180.0, dist);   // the fine detail (rivets, handles) up close only
  let lo = hn3(lp * 2.1); let hi = hn3(lp * 23.0);
  let trim = select(vec3f(0.235, 0.034, 0.026), vec3f(0.022, 0.05, 0.15), liv);   // the main stripe: deep red (the second: navy)
  let trim2 = select(vec3f(0.022, 0.05, 0.15), vec3f(0.235, 0.034, 0.026), liv);  // the pinstripe: navy (red)
  let white = vec3f(0.406, 0.397, 0.364);
  var col = vec3f(0.0);
  // the near hull: seen from inside (through the far window), its lining; from outside, the windows open (the glass is drawn over)
  if (v.slot == ${SLOT.hull}u) {
    if (lp.z < 0.95 && paneIn(lp, profAt(lp.z)) > 0.0) { discard; }
    if (!ff) { return finish(cabinLit(vec3f(0.07, 0.07, 0.075), n, sW, sL.y), v.pos.xy, v.world); }
  }
  switch (v.slot) {
    case ${SLOT.body}u, ${SLOT.red}u, ${SLOT.hull}u: {
      var alb = white * (0.94 + 0.04 * lo + 0.02 * hi); var ao = 1.0;
      let P = profAt(lp.z); let ax = abs(lp.x);
      let onBoom = lp.z > 2.95; let boomY = mix(1.83, 1.985, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0));
      if (v.slot == ${SLOT.red}u) {
        // the fins: white, the livery's colour on their tips and their leading edges' roots
        alb = mix(alb, trim, max(smoothstep(2.50, 2.53, lp.y), 1.0 - smoothstep(1.40, 1.43, lp.y)));
      } else {
        // the livery: a broad stripe low along the cabin that sweeps up the engine bay onto the tail cone and runs along it, a
        // pinstripe over it; its nose end cut on a slant behind the chin windows
        let rise = smoothstep(0.7, 2.95, lp.z);
        let yc = mix(0.86, select(1.83, boomY, onBoom), rise); let w = mix(0.24, 0.085, smoothstep(0.7, 3.4, lp.z));
        let hwz = select(P.z, mix(0.195, 0.072, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0)), onBoom);
        let sideK = smoothstep(0.5, 0.7, ax / max(hwz, 0.03));
        let front = smoothstep(-1.55, -1.45, lp.z + (lp.y - 0.74) * 0.6) * (1.0 - smoothstep(5.0, 5.15, lp.z));
        let stripe = band(lp.y, yc - w * 0.5, yc + w * 0.5, aa) * sideK * front;
        let pin = band(lp.y, yc + w * 0.5 + 0.02, yc + w * 0.5 + 0.045, aa) * sideK * front * (1.0 - smoothstep(3.6, 3.8, lp.z));
        alb = mix(alb, trim * (0.97 + 0.03 * hi), stripe); alb = mix(alb, trim2, pin);
        if (!onBoom) {
          let side = smoothstep(0.42, 0.5, ax / max(P.z, 0.05));
          // the doors' outlines (the front door's edge on the post), the aft bulkhead's seam, the engine cowl's door, the belly's seam
          let top = P.x - 0.045;
          var seam = 0.0;
          let inDoorY = band(lp.y, 0.68, top, aa);
          seam = max(seam, line(lp.z - (zPost(lp.y) - 0.01), 0.005, aa) * inDoorY * step(1.12, lp.y));
          seam = max(seam, line(lp.z + 0.02, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.z - 0.02, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.z - 0.93, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.y - 0.68, 0.005, aa) * band(lp.z, -0.98, 0.93, aa));
          seam = max(seam, line(lp.y - top, 0.005, aa) * band(lp.z, -0.98, 0.93, aa));
          let cowl = rrIn(vec2f(lp.z, lp.y), vec2f(1.75, 1.74), vec2f(0.6, 0.2), 0.06);
          seam = max(seam, line(cowl, 0.005, aa) * step(1.0, lp.z));
          seam *= side;
          seam = max(seam, line(lp.x, 0.005, aa) * step(lp.y, P.y + 0.05) * step(-1.6, lp.z));   // the belly's keel seam
          alb *= 1.0 - 0.55 * seam; ao *= 1.0 - 0.35 * seam;
          // the door handles: a dark recess with a chrome bar, aft on each door under the window
          let hd = max(rrIn(vec2f(lp.z, lp.y), vec2f(-0.17, 0.98), vec2f(0.065, 0.018), 0.012), rrIn(vec2f(lp.z, lp.y), vec2f(0.78, 0.99), vec2f(0.065, 0.018), 0.012));
          let hk = smoothstep(-aa, aa, hd) * side * kD;
          alb = mix(alb, mix(vec3f(0.03), vec3f(0.45), smoothstep(0.004, 0.009, hd)), hk);
          // the engine bay's louvres: dark slats in the cowl's door
          let lv = rrIn(vec2f(lp.z, lp.y), vec2f(1.78, 1.74), vec2f(0.3, 0.1), 0.03);
          if (lv > 0.0 && lp.z > 1.0) { let sl = 0.5 + 0.5 * sin(lp.y * 140.0); alb = mix(alb, vec3f(0.035) * (0.6 + 0.8 * sl * kD + 0.4 * (1.0 - kD)), smoothstep(0.0, 0.01, lv)); ao *= 0.8; }
          // the engine bay's open underside (the frame's steel tubes, the engine's sump in the shade): dark below the cowl's line
          let bayTop = mix(1.08, 1.40, smoothstep(1.2, 2.45, lp.z));
          let bay = rrIn(vec2f(lp.z, lp.y), vec2f(1.82, 0.9), vec2f(0.62, 1.0), 0.25) * smoothstep(bayTop + aa, bayTop - aa, lp.y) * side;
          let bayK = smoothstep(0.0, aa * 2.0, bay);
          if (bayK > 0.0) {
            let tube = max(line(lp.y - (bayTop - 0.07) + (lp.z - 1.2) * 0.1, 0.014, aa), line((lp.z - 1.4) - (bayTop - lp.y) * 0.8, 0.014, aa));
            let eng = 0.5 + 0.5 * sin(lp.z * 38.0) * smoothstep(bayTop - 0.1, bayTop - 0.25, lp.y);   // the engine's cooling fins in the shade
            alb = mix(alb, mix(vec3f(0.075, 0.075, 0.08) * (0.75 + 0.25 * eng * kD + 0.3 * lo), vec3f(0.34, 0.34, 0.35), tube * 0.7 * kD), bayK); ao *= 1.0 - 0.45 * bayK;
          }
          // the recess where the mast fairing meets the roof
          ao *= 1.0 - 0.35 * exp(-((lp.y - P.x + 0.01) / 0.03) * ((lp.y - P.x + 0.01) / 0.03)) * step(ax, 0.42) * band(lp.z, -0.75, 2.7, 0.05);
          // the belly's grime
          alb *= 1.0 - 0.18 * smoothstep(P.y + 0.16, P.y + 0.02, lp.y) * (0.6 + 0.4 * lo);
          ao *= 1.0 - 0.25 * smoothstep(P.y + 0.25, P.y, lp.y);
        } else {
          // the tail cone's rivet rows (ring frames every 0.55 m) and its seam underneath; the exhaust's soot on the right
          let fz = fract((lp.z - 3.0) / 0.55 + 0.5) - 0.5; let dz = fz * 0.55;
          let arc = atan2(lp.y - boomY, lp.x) * 0.14;
          let riv = (1.0 - smoothstep(0.004, 0.0075, length(vec2f(dz, (fract(arc / 0.03 + 0.5) - 0.5) * 0.03)))) * kD;
          alb *= 1.0 - 0.25 * max(line(dz, 0.003, aa), riv * 0.8);
          alb *= 1.0 - 0.25 * line(lp.y - (boomY - mix(0.195, 0.072, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0))), 0.004, aa);
          ao *= 1.0 - 0.3 * (1.0 - smoothstep(2.95, 3.3, lp.z)) * (1.0 - smoothstep(boomY - 0.2, boomY - 0.05, lp.y));
        }
        // the exhaust's soot, from the tailpipe aft along the right side
        let soot = smoothstep(2.1, 2.5, lp.z) * (1.0 - smoothstep(2.6, 4.2, lp.z)) * smoothstep(0.1, 0.3, lp.x) * (1.0 - smoothstep(1.35, 1.85, lp.y));
        alb = mix(alb, vec3f(0.10, 0.09, 0.08), soot * (0.45 + 0.35 * lo));
        // the fin roots' recesses
        ao *= 1.0 - 0.3 * smoothstep(5.3, 5.5, lp.z) * exp(-(ax / 0.1) * (ax / 0.1)) * (1.0 - smoothstep(0.0, 0.24, abs(lp.y - boomY) - 0.04));
      }
      // the glass: the windscreen, the chin windows, the doors' windows; their black seals
      var pane = -1.0;
      if (v.slot != ${SLOT.red}u && !onBoom && lp.z < 0.95) { pane = paneIn(lp, P); }
      let pw = max(fwidth(pane), 1e-4);
      let gK = select(smoothstep(-pw, pw, pane), 0.0, v.slot == ${SLOT.hull}u);
      let sealK = smoothstep(-0.03 - pw, -0.03 + pw, pane) * (1.0 - gK);
      alb = mix(alb, vec3f(0.025, 0.025, 0.027), sealK);
      // Broad wash marks follow the airflow. Dust builds up below the
      // door sill and in the cowl recesses, leaving the glass clear.
      let wash = hn3(lp * vec3f(3.0, 6.0, 0.88));
      let lower = select(P.y + 0.32, boomY - 0.04, onBoom);
      let grime = (1.0 - smoothstep(lower - 0.21, lower + 0.09, lp.y + 0.08 * (wash - 0.5))) *
                  (1.0 - smoothstep(0.75, 2.6, lp.z));
      let dust = clamp(0.62 * grime + 0.60 * (1.0 - ao) + 0.22 * wash, 0.0, 1.0);
      alb *= (0.84 + 0.16 * lo) * (vec3f(1.0) - vec3f(0.38, 0.42, 0.46) * dust);
      let satin = mix(0.62 + 0.09 * wash, 0.81, max(dust, sealK));
      col = paint(v.world, n, alb, satin, mix(0.078, 0.018, max(dust, sealK)), ao, 1.0);
      if (gK > 0.0) {
        let nv = max(dot(n, V), 0.0); let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
        let inside = vec3f(0.02, 0.022, 0.024) * (ambientAt(vec3f(0.0, 1.0, 0.0)) / PI) * 2.0;   // the cabin's average (the mid and far LODs)
        let gl = canopyReflection(reflect(-V, n), sW) * fr + inside * GLASS_TINT * (1.0 - fr) + ggxSpec(n, V, sW, 0.12, vec3f(0.04)) * sunPerp();
        col = mix(col, gl, gK);
      }
    }
    case ${SLOT.interior}u, ${SLOT.seat}u, ${SLOT.skin}u, ${SLOT.shirt}u, ${SLOT.jacket}u, ${SLOT.headset}u, ${SLOT.pants}u: {
      var alb = vec3f(0.05, 0.05, 0.055);
      switch (v.slot) {
        case ${SLOT.seat}u: { alb = vec3f(0.30, 0.22, 0.15) * (0.92 + 0.08 * hi); }
        case ${SLOT.skin}u: { alb = select(vec3f(0.48, 0.32, 0.24), vec3f(0.05, 0.04, 0.035), lp.y > 1.68 && n.y > 0.2); }   // the face, the hair on top
        case ${SLOT.shirt}u: { alb = vec3f(0.04, 0.06, 0.12); }
        case ${SLOT.jacket}u: { alb = vec3f(0.40, 0.06, 0.05); }
        case ${SLOT.headset}u: { alb = vec3f(0.05, 0.08, 0.06); }
        case ${SLOT.pants}u: { alb = vec3f(0.10, 0.10, 0.11); }
        default: {}
      }
      col = cabinLit(alb, n, sW, sL.y);
    }
    case ${SLOT.dark}u: {   // the gearbox, the mast, the tail rotor's hub, the antenna
      col = metalShade(v.world, n, vec3f(0.06, 0.062, 0.065), 0.5, 0.8, 1.0);
    }
    case ${SLOT.head}u: {   // the rotor head: steel and black paint
      let a = select(vec3f(0.07, 0.07, 0.075), vec3f(0.42, 0.42, 0.43), lp.y > ${f(HUB.y + 0.03)} || lp.y < 2.8);
      col = metalShade(v.world, n, a, 0.38, 0.85, 1.0);
    }
    case ${SLOT.metal}u, ${SLOT.shoe}u: {   // the skids and tubes: dull aluminium (a polished strip on top); the wear shoes darker
      let sh = cabinShadow(lp + n * 0.01, sL);
      let a = select(vec3f(0.32, 0.33, 0.34) * (0.85 + 0.15 * lo), vec3f(0.18, 0.18, 0.19), v.slot == ${SLOT.shoe}u);
      col = metalShade(v.world, n, a, select(0.59, 0.72, v.slot == ${SLOT.shoe}u), mix(0.75, 1.0, smoothstep(0.2, 0.5, lp.y)), sh);
    }
    case ${SLOT.lamp}u: {   // the lamps' lenses: red, green, white; lit at night, the beacon flashing
      let red = (lp.z > 3.0 && lp.z < 4.0) || (lp.x < -0.2 && lp.z > -1.0 && lp.z < 1.0);
      let green = lp.x > 0.2 && lp.z > -1.0 && lp.z < 1.0;
      let c = select(select(vec3f(1.0, 0.95, 0.85), vec3f(0.2, 1.0, 0.45), green), vec3f(1.0, 0.12, 0.08), red);
      // the position lights at night; the red anti-collision beacon whenever the engine runs (day too: a red strobe's flash)
      let isBeacon = lp.z > 3.0 && lp.z < 4.0;
      // the twin landing lights in the nose: on in flight, day and night (a tour helicopter's recognition lights)
      let landing = lp.z < -2.0;
      let on = select(select(p3.z, max(p3.z, ${f(BEACON_DAY)}), landing), select(0.0, 1.0, beacon) * max(p3.z, ${f(BEACON_DAY)}), isBeacon);
      col = paint(v.world, n, c * 0.35, 0.1, 1.0, 1.0, 1.0) + c * on * 40.0;
    }
    default: {}
  }
  return finish(col, v.pos.xy, v.world);
}
fn finishClear(rgb: vec3f, a: f32, px: vec2f, world: vec3f) -> vec4f { var Tair = vec3f(1.0); let inS = aerialParts(px, world, &Tair); return vec4f(rgb * Tair + inS * a, a); }
// the rotors as a camera at 60 frames a second sees them (the shutter open SHUTTER rad of the main rotor's turn, a 1/60 s
// exposure): each blade sweeps a fan behind it, its opacity the share of the exposure it covered (dark at the root where the
// chord is wide for its radius, faint at the tip), on a faint disc (the blades' time-average); the frame's fans step 41° a frame,
// so the disc flickers with blade like real footage. The tail rotor turns 2.4 times its own half-turn in an exposure: a smooth disc,
// its blades' stripes blurred into rings. Seen edge on, a translucent disc thickens (the light's path through it, Beer's law) and
// the blades' semi-gloss tops mirror the sky (a muted, broad reflection): the disc reads over dark ground and as a bright line
// edge on, never vanishes
const MAIN_SHUTTER: f32 = ${f(408 / 60 * 2 * Math.PI / 60)};
// the share of an exposure (sweep S rad) during which a blade of angular width w covered a point d rad behind its leading edge
fn fanCover(d: f32, w: f32, S: f32) -> f32 { return clamp((min(d, S) - max(d - w, 0.0)) / S, 0.0, 1.0); }
fn rotorCover(th: f32, ang: f32, r: f32, chord: f32, S: f32, px: f32) -> f32 {
  let d = fract((th - ang) / ${f(Math.PI)}) * ${f(Math.PI)};
  let w = chord / max(r, 0.05);
  // a fan, softened by a pixel's angle (a far disc averages smoothly); the other blade's fan wraps round the half-turn
  let fan = max(fanCover(d, w, S), fanCover(d + ${f(Math.PI)}, w, S));
  let avg = w / ${f(Math.PI)};
  return mix(fan, avg, smoothstep(0.02, 0.2, px));
}
@fragment fn fsRotor(v: HV) -> @location(0) vec4f {
  let lp = v.lp; let p3 = HI[v.inst * ${REC}u + 3u];
  let V = normalize(F.cam.xyz - v.world); let s = normalize(F.sun.xyz);
  if (v.slot >= 128u && v.slot < 160u) {
    let weight = select(select(0.11, 0.065, lp.z > 1.5), 0.22, lp.z < 0.5);
    let cover = weight * max(0.0, 1.0 - abs(lp.x));
    let line = select(vec3f(0.07,0.11,0.16), vec3f(0.47,0.41,0.30), abs(lp.y - 2.0) < 0.5);
    let lit = line * (ambientAt(vec3f(0,1,0)) + sunPerp() * 0.4) / PI;
    return finishClear(lit * cover, cover, v.pos.xy, v.world);
  }
  if (v.slot == ${SLOT.glass}u) {
    // the windows (near): a clear pane over the cabin's inside (drawn before it, opaque), the sky and the sun mirrored by Fresnel, a
    // light tint; only where the paint is open (paneIn)
    if (lp.z > 0.95 || paneIn(lp, profAt(lp.z)) <= 0.0) { discard; }
    var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
    let nv = max(dot(n, V), 0.0); let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
    let refl = canopyReflection(reflect(-V, n), s) * fr + ggxSpec(n, V, s, 0.12, vec3f(0.04)) * sunPerp();
    let ga = fr + (1.0 - fr) * 0.22;
    return finishClear(refl, ga, v.pos.xy, v.world);
  }
  var a = 0.0; var alb = vec3f(0.07, 0.07, 0.075); var nW = vec3f(0.0, 1.0, 0.0);
  let ib = v.inst * ${REC}u; let r0 = HI[ib].xyz; let r1 = HI[ib + 1u].xyz; let r2 = HI[ib + 2u].xyz;
  let fwXZ = length(fwidth(lp.xz));   // (out of the branch: the derivative in uniform control flow)
  if (v.slot == ${SLOT.rotor}u) {
    let r = length(lp.xz);
    let th = atan2(lp.x, -lp.z);
    let px = max(fwXZ / max(r, 0.05), 1e-4);
    let c = rotorCover(th, -p3.x, r, 0.254, MAIN_SHUTTER, px);
    // Two blades sweep a decreasing fraction of each circumference toward the tips.
    let disc = 0.254 / (PI * max(0.76, r));
    a = max(c, disc) * smoothstep(0.32, 0.5, r) * (1.0 - smoothstep(5.0, 5.03, r));
    nW = normalize(vec3f(r0.y, r1.y, r2.y));   // the disc's up in the world
  } else {
    let q = lp.yz - vec2f(${f(TAIL_HUB[1])}, ${f(TAIL_HUB[2])});
    let r = length(q);
    // fully blurred: the blades' share of the disc, their bands (white and red over the black) as rings
    let w = 0.13 / max(r, 0.03);
    a = clamp(w / ${f(Math.PI)} * 1.3 + 0.04, 0.0, 0.4) * smoothstep(0.05, 0.08, r) * (1.0 - smoothstep(0.71, 0.735, r));
    let band = fract(r / 0.09);
    let stripe = select(vec3f(0.03), select(vec3f(0.7, 0.7, 0.68), vec3f(0.42, 0.03, 0.03), band > 0.5), r > 0.42);
    alb = mix(vec3f(0.03), stripe, 0.6);
    nW = normalize(vec3f(r0.x, r1.x, r2.x));   // the tail disc's axis (the frame's x) in the world
  }
  if (a < 0.002) { discard; }
  // Beer's law through a thin translucent disc: the slant path at a grazing view
  let nv = abs(dot(nW, V));
  a = 1.0 - pow(1.0 - min(a, 0.95), 1.0 / max(nv, 0.12));
  let n = select(-nW, nW, dot(nW, V) > 0.0);
  let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let col = alb / PI * (ambientAt(n) + sunPerp() * max(dot(n, s), 0.0))
    + envAt(reflect(-V, n)) * (0.025 + 0.14 * fr) + ggxSpec(n, V, s, 0.55, vec3f(0.04)) * sunPerp() * 0.28;
  return finishClear(col * a, a, v.pos.xy, v.world);
}`;

export function createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full', fetchFn = globalThis.fetch }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  // the model (v2/assets/helicopter/r44.glb) fetched once; nothing is drawn until it is in (a helicopter is kilometres off then)
  let mesh = null, vb = null;
  const ready = Promise.resolve().then(() => fetchFn(HELI_FILE)).then((r) => { if (!r.ok) throw new Error(`helicopter model: ${r.status}`); return r.arrayBuffer(); })
    .then(buildHeliMeshes)
    .catch(async (e) => {
      stats.error = String(e?.message ?? e);
      const fallback = await import('./heliFallback.js');
      return fallback.buildHeliMeshes();
    })
    .then((model) => {
      mesh = model; stats.bytes = mesh.data.byteLength;
      vb = device.createBuffer({ label: 'heli-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(vb, 0, mesh.data); stats.ready = true;
    }).catch((e) => { stats.error = String(e?.message ?? e); });
  const inst = new Float32Array(SKY_FLOATS);
  const ibuf = device.createBuffer({ label: 'heli-instance', size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'heli', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const lite = tier !== 'full', drawM = lite ? DRAW_M.lite : DRAW_M.full;
  const traffic = createTraffic(device, fetchFn, lite);
  const mod = reg.shader('heli', HELI_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('heli-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  if (!lite) reg.add('heli-lake', { layout, vertex: { module: mod, entryPoint: 'vsLake', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsLake', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  if (!lite) reg.add('launch-contact', { layout, vertex: { module: mod, entryPoint: 'vsContact', buffers: [] }, fragment: { module: mod, entryPoint: 'fsContact', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('heli-rotor', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsRotor', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { shown: 0, lods: [], dists: [], calls: 0, triangles: 0, tier, bytes: 0, ready: false, error: null };
  const shown = [], lodOf = new Map(), rows = new Float32Array(12);
  function update(helis, { eye, sunElevDeg = 90, activity, launch } = {}) {
    traffic.update(helis ? eye : null, inst, activity, launch);
    if (traffic.stats.calls) device.queue.writeBuffer(ibuf, SKY_START * inst.BYTES_PER_ELEMENT, inst, SKY_START, traffic.stats.calls * STRIDE);
    shown.length = 0; stats.lods = []; stats.dists = [];
    if (!helis) { stats.shown = 0; return; }
    const night = navLevel(sunElevDeg);
    for (const H of helis) {
      const p = H.pose;
      if (!p?.on || shown.length >= MAX) continue;
      const d = Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]);
      stats.dists.push(Math.round(d));
      if (d > drawM) { lodOf.delete(H.id); continue; }
      const lod = lodFor(d, lodOf.get(H.id) ?? null, { lite }); lodOf.set(H.id, lod);
      // the pose: yaw by the heading, pitch nose-down negative (the bow at −z rises with + pitch), bank right wing down
      poseRows({ x: p.x, y: p.y, z: p.z, yaw: -p.heading, pitch: p.pitch, roll: -p.bank }, rows);
      const k = shown.length * STRIDE;
      inst.set(rows, k);
      inst[k + 12] = p.rotor; inst[k + 13] = p.tail; inst[k + 14] = night; inst[k + 15] = (H.def?.livery ?? 0) + (p.beacon ? 2 : 0);   // the livery, the beacon's flash
      shown.push(lod); stats.lods.push(lod);
    }
    stats.shown = shown.length;
    if (shown.length) device.queue.writeBuffer(ibuf, 0, inst, 0, shown.length * STRIDE);
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    if (traffic.stats.calls) {
      pass.setPipeline(reg.get('heli-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      traffic.draw(pass,c);
    }
    if (!shown.length || !mesh) return;
    pass.setPipeline(reg.get('heli-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (let i = 0; i < shown.length; i++) { const r = mesh.runs[shown[i]]; pass.draw(r.count, 1, r.first, i); c.calls++; c.triangles += r.count / 3; stats.calls++; stats.triangles += r.count / 3; }
  }
  function drawRotors(pass, c) {
    if (traffic.stats.lines) {
      pass.setPipeline(reg.get('heli-rotor')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      traffic.drawLines(pass, c);
    }
    if (!shown.length || !mesh) return;
    pass.setPipeline(reg.get('heli-rotor')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (let i = 0; i < shown.length; i++) { const r = mesh.discRuns[shown[i]]; pass.draw(r.count, 1, r.first, i); c.calls++; c.triangles += r.count / 3; stats.calls++; stats.triangles += r.count / 3; }
  }
  function drawMirror(pass, c) {
    if (!traffic.mirrors && traffic.contact < 0) return;
    pass.setPipeline(reg.get('heli-lake')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
    traffic.drawMirror(pass, c);
    if (traffic.contact >= 0) {
      pass.setPipeline(reg.get('launch-contact'));
      pass.draw(6, 1, 0, traffic.contact);
      c.calls++; c.triangles+=2;
    }
  }
  return { traffic, update, draw, drawMirror, drawRotors, stats, ready, get mesh() { return mesh; }, HUB };
}
