// A boat's contact with the lake, drawn over the surface after the water (premultiplied): the dark line where her hull meets the
// water and the skylight her flare takes off it beside her (at least two pixels wide, so a hull at 200-450 m sits in the water, never
// on it); at rest a soft broken foam ring that comes and goes with the ripples; under way the bow wave's white arms off her stem and
// the quarter wash off her transom, by her speed (the vessels' wake map draws the near craft's waves; this draws every craft's contact,
// near or far, at the cost of one quad each). Shared by the power craft (render/smallCraft.js), the paddle-wheelers
// (render/paddleWheeler.js) and the player's sloop (render/boat.js), each its own instance and one instanced draw; the moored fleet keeps its own (render/mooredCraft.js
// fsContact: her topsides mirrored in the surface).
//   const BC = createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat, name, max, stern })
//     stern: her plan's half beam at the transom as a share of her widest (1: full beam aft, the power craft's and the paddle-wheelers';
//     a sloop's waterline draws in aft, and a full-beam plan drew the line out past her transom's corner)
//     hero: the player's sloop's look ({ line, ao, aoM, sunSide }: the line's darkening, the shade's darkening and fall-off m, and how
//     much more shade on her side away from the sun (less on the sun's side) at a low sun; her line wavers with her live waterline,
//     render/boat/meniscus.js); null: the fleet's BOAT_CONTACT
//   BC.set(i, { x, y, z, heading, halfL, halfB, v })   a hull's record (her waterline's centre on the drawn water, rad, m, m/s)
//   BC.commit(n)   once a frame, after the records;   BC.draw(pass, c)   after the water
import { COMMON } from './kayaks.js';
import { BOAT_LOOK_WGSL } from './boatLook.js';
import { MENISCUS_WGSL } from './boat/meniscus.js';
import { HERO_PLAN, HULL_RIM, planHalfBeam } from './boat/hullRim.js';

// reach: m round her plan; line: the contact line's darkness and px its floor (pixels); ao and aoM: the flare's shade and its fall-off
// (m); ring: the rest ring's foam (alpha) and its band (m off her side); bow: the bow wave's foam, its arms' spread (tan 19.5°, the
// Kelvin angle) and length (s of travel); wash: the quarter wash's foam and its length (m + s of travel); full: m/s by which the wave
// and the wash are full (a planing runabout, 5 m/s, and up); lift: m the quad rides over her waterline (each pixel is laid back onto
// it along the eye's ray); sunFloor: the foam's share of the sun when it is low (a volume, not a
// sheet)
export const BOAT_CONTACT = Object.freeze({ reach: 3.0, line: 0.62, px: 2.0, ao: 0.42, aoM: 0.7, ring: 0.26, ringM: Object.freeze([0.18, 0.6]),
  bow: 0.95, spread: 0.354, bowS: 1.6, wash: 0.6, washM: 3.0, washS: 1.4, full: 5.0, lift: 0.1, sunFloor: 0.35 });
// STERN_FROM: the share of her length from the stem where a tapered plan (stern < 1) starts drawing in; planHalfBeam: her plan's
// half beam as a share of her widest at t (0 the stem, 1 the transom), the shader's own plan (render/boat/hullRim.js, its twin)
export const STERN_FROM = HERO_PLAN.fromT;
export { planHalfBeam };
// vec4 per hull: (x, y, z, heading), (half length, half beam, speed m/s, 0); the hero two more: her rings'
// events (age s, strength) × 4 (render/heroContact.js RINGS)
const recOf = (hero) => (hero ? 4 : 2);
const f = (x) => x.toFixed(3);

const CONTACT_WGSL = (fs, stern = 1, hero = null, REC = recOf(hero)) => `${COMMON(fs)}
${BOAT_LOOK_WGSL}${hero ? MENISCUS_WGSL : ''}
@group(2) @binding(0) var<storage, read> BR: array<vec4f>;
struct TV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) @interpolate(flat) ii: u32 }
// her frame: the bow ahead (f), starboard (r); a point's (across, aft) from her centre
fn axes(h: f32) -> mat2x2f { return mat2x2f(vec2f(cos(h), sin(h)), vec2f(sin(h), -cos(h))); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> TV {
  var o: TV; o.ii = ii;
  let a = BR[ii * ${REC}u]; let b = BR[ii * ${REC}u + 1u];
  let k = clamp(b.z / ${f(BOAT_CONTACT.full)}, 0.0, 1.0);
  let side = b.y + ${f(BOAT_CONTACT.reach)} + ${f(BOAT_CONTACT.spread)} * b.z * ${f(BOAT_CONTACT.bowS)} * k;
  let aft = b.x + ${f(BOAT_CONTACT.reach)} + (${f(BOAT_CONTACT.washM)} + b.z * ${f(BOAT_CONTACT.washS)}) * k;
  var cs = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let c = cs[vi];
  let l = vec2f(c.x * side, select(-(b.x + ${f(BOAT_CONTACT.reach)}), aft, c.y > 0.0));   // (across, aft)
  let A = axes(a.w); let r = A[0]; let fw = A[1];
  let wp = vec3f(a.x + r.x * l.x - fw.x * l.y, a.y + ${f(BOAT_CONTACT.lift)}, a.z + r.y * l.x - fw.y * l.y);
  o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; return o;
}
@fragment fn fs(v: TV) -> @location(0) vec4f {
  let a = BR[v.ii * ${REC}u]; let b = BR[v.ii * ${REC}u + 1u];
  // the eye's ray onto the plane of her waterline (the quad rides lift m over it, over the drawn chop's crests, which hid most of a
  // quad laid at the mean surface: the bow wave read faint and patchy)
  let D = normalize(v.world - F.cam.xyz); if (D.y > -1e-3) { discard; }
  let P = F.cam.xyz + D * ((a.y${hero ? ` + ${f(HULL_RIM.lift)}` : ''} - F.cam.y) / D.y);   // the hero: the water's rim against her side (render/boat/hullRim.js)
  let A = axes(a.w); let d = P.xz - a.xz;
  let x = dot(d, A[0]); let z = -dot(d, A[1]);   // across, aft (the bow at z = -half length)
  let hl = b.x; let hb = b.y; let sp = b.z; let k = smoothstep(0.4, ${f(BOAT_CONTACT.full)}, sp);
  // her plan: full beam aft, drawn in to a point at the stem (the moored fleet's bed shade's plan)
  let t = clamp((z / hl + 1.0) * 0.5, 0.0, 1.0); let w = hb * mix(0.12, 1.0, sqrt(smoothstep(0.0, 0.6, t)))${stern < 1 ? ` * mix(1.0, ${f(stern)}, smoothstep(${f(STERN_FROM)}, 1.0, t))` : ''};
  let dz = abs(z) - hl; var dist = abs(x) - w; if (dz > 0.0) { dist = length(vec2f(max(abs(x) - w, 0.0), dz)); }
  if (dist < 0.0) { discard; }   // under her (her hull is drawn there)
  let fw = max(fwidth(dist), 1e-4); let tt = F.cam.w;
  // the dark line where she meets the water (never under ${BOAT_CONTACT.px} pixels), the flare's shade beside her
${hero ? `  // her live waterline (render/boat/meniscus.js): the line widens where the lap climbs her, narrows where it falls; her shade is
  // deeper on her side away from a low sun, lighter on the sun's side
  let la = heroLapAmp(F.wind.x); let lw = 0.7 + 0.6 * clamp((heroLap(P.xz, tt, la) / la - ${f(0.25)}) * 0.5 + 0.5, 0.0, 1.0);
  let sdh = F.sun.xz; let sl = length(sdh); let away = -sign(x) * dot(A[0], sdh / max(sl, 1e-4)) * smoothstep(0.1, 0.6, sl / max(length(F.sun.xyz), 1e-4));
  let line = (1.0 - smoothstep(0.0, max(0.1 * lw, ${f(BOAT_CONTACT.px)} * fw), dist)) * ${f(hero.line)};
  let ao = ${f(hero.ao)} * (1.0 + ${f(hero.sunSide)} * away) * exp(-dist / ${f(hero.aoM)});` : `  let line = (1.0 - smoothstep(0.0, max(0.1, ${f(BOAT_CONTACT.px)} * fw), dist)) * ${f(BOAT_CONTACT.line)};
  let ao = ${f(BOAT_CONTACT.ao)} * exp(-dist / ${f(BOAT_CONTACT.aoM)});`}
  let aD = line + ao * (1.0 - line);
  // foam: at rest a ring that breathes with the ripples, broken (never a solid band); under way the bow wave along her forward sides
  // and out in two arms at the Kelvin angle, the quarter wash churned off her transom
  let n = blN3(vec3f(P.x * 2.6, tt * 0.5, P.z * 2.6));
${hero ? `  // the hero: no soft rest ring (its 0.4 m blobs read as pale-grey smudges 0.2-0.6 m off her side); the water's own crisp lace is
  // hers (render/boat/hullRim.js heroLace), her rings her motion's
  let ring = 0.0;` : `  let ring = smoothstep(0.0, ${f(BOAT_CONTACT.ringM[0])}, dist) * (1.0 - smoothstep(${f(BOAT_CONTACT.ringM[0])}, ${f(BOAT_CONTACT.ringM[1])}, dist))
    * smoothstep(0.4, 0.8, n) * (0.55 + 0.45 * sin(tt * 1.1 + n * 6.2832)) * ${f(BOAT_CONTACT.ring)} * (1.0 - k);`}
  let s = z + hl; let sf = max(s, 0.0);   // m aft of her stem
  // two grains: the wave's long folds, and the crest's broken white (so foam reads as torn lace on the lake, never one pale sheet)
  let n2 = blN3(vec3f(s * 1.7 - tt * sp * 0.35, dist * 5.0, x * 0.3 + tt * 0.2));
  let n3 = blN3(vec3f(s * 5.3 - tt * sp * 0.9, dist * 9.0, x * 0.7 + tt * 1.3));
  let grain = 0.6 * n2 + 0.5 * n3;
  // the foam ends inside her quad (the vertex stage's reach), never on its straight edge: a long arm cut there read as a slab's hard,
  // stepped far side
  let kq = clamp(sp / ${f(BOAT_CONTACT.full)}, 0.0, 1.0);
  let sideQ = hb + ${f(BOAT_CONTACT.reach)} + ${f(BOAT_CONTACT.spread)} * sp * ${f(BOAT_CONTACT.bowS)} * kq; let aftQ = hl + ${f(BOAT_CONTACT.reach)} + (${f(BOAT_CONTACT.washM)} + sp * ${f(BOAT_CONTACT.washS)}) * kq;
  let edge = (1.0 - smoothstep(0.6 * sideQ, 0.95 * sideQ, abs(x))) * (1.0 - smoothstep(0.6 * aftQ, 0.95 * aftQ, z));
  // the bow wave: a white roll hugging her forward sections (a hand ahead of the stem at most, the cushion), and its two arms out at
  // the Kelvin angle, thin crests that thin and fade aft
  let bowAlong = 1.3 * exp(-dist / (0.2 + 0.05 * sp)) * exp(min(s, 0.0) / 0.25) * (1.0 - smoothstep(0.2 * hl, 0.4 * hl + 0.3 * sp, sf));
  let arm = exp(-abs(dist - ${f(BOAT_CONTACT.spread)} * sf) / (0.12 + 0.03 * sf)) * exp(-sf / (2.0 + ${f(BOAT_CONTACT.bowS)} * sp)) * step(0.0, s);
  let bow = max(bowAlong * smoothstep(0.15, 0.6, grain), arm * 0.7 * smoothstep(0.3, 0.8, grain)) * ${f(BOAT_CONTACT.bow)} * k * edge;
  let za = z - hl;   // m aft of her transom
  let washL = ${f(BOAT_CONTACT.washM)} + ${f(BOAT_CONTACT.washS)} * sp;
  let wash = step(0.0, za) * (1.0 - smoothstep(0.2 * washL, washL, za)) * (1.0 - smoothstep(0.55 * hb, hb * 1.3 + 0.12 * za, abs(x)))
    * smoothstep(0.3, 0.75, grain) * ${f(BOAT_CONTACT.wash)} * k * edge;
  // sub-pixel foam fades to its mean, not to sparkle
  let foam = clamp(ring + bow + wash, 0.0, 0.85) * mix(1.0, 0.45, smoothstep(0.05, 0.4, fw));
  // foam is a bubbly volume, not a flat sheet: it scatters a low sun from the wave's own standing faces too, so its sun term keeps a
  // floor (sunFoor) over the flat surface's cosine while the sun is up; at dusk the arms still read white on the darkening lake
  let up = vec3f(0.0, 1.0, 0.0); let sd = normalize(F.sun.xyz);
  let col = (sunPerp() * (${f(BOAT_CONTACT.sunFloor)} + (1.0 - ${f(BOAT_CONTACT.sunFloor)}) * max(sd.y, 0.0)) * smoothstep(-0.02, 0.05, sd.y) * 0.85 + ambientAt(up)) / PI * 0.8;
${hero ? `  // her rings (render/heroContact.js RINGS): each event a front leaving her side, dark on its crest and a faint sky light just
  // outside it (a ripple's two faces), broken by the noise, fading as it spreads; on calm water her only motion cue past the line
  let e0 = BR[v.ii * ${REC}u + 2u]; let e1 = BR[v.ii * ${REC}u + 3u];
  let ev = array<vec2f, 4>(e0.xy, e0.zw, e1.xy, e1.zw);
  var rD = 0.0; var rL = 0.0;
  for (var i = 0u; i < 4u; i++) {
    let ag = ev[i].x; let st = ev[i].y;
    if (st <= 0.0 || ag >= ${f(hero.rings.life)}) { continue; }
    let fr = ${f(hero.rings.speed)} * ag; let wr = ${f(hero.rings.width[0])} + ${f(hero.rings.width[1])} * ag;
    let fd = st * (1.0 - smoothstep(${f(0.4 * hero.rings.life)}, ${f(hero.rings.life)}, ag)) * smoothstep(0.0, 0.3, ag) * exp(-fr / ${f(hero.rings.fallM)});
    let q0 = (dist - fr) / wr; let q1 = (dist - fr - 1.6 * wr) / wr;
    rD += fd * exp(-q0 * q0); rL += fd * exp(-q1 * q1);
  }
  let rb = 0.55 + 0.45 * smoothstep(0.25, 0.75, n);
  let ringD = clamp(rD * rb * ${f(hero.rings.dark)}, 0.0, 0.5); let ringL = clamp(rL * rb * ${f(hero.rings.light)}, 0.0, 0.3);
  let aR = aD + ringD * (1.0 - aD);
  return vec4f(col * foam + ambientAt(up) / PI * ringL * (1.0 - foam), foam + aR * (1.0 - foam));
}` : `  return vec4f(col * foam, foam + aD * (1.0 - foam));
}`}`;

export function createBoatContact({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', name, max = 24, stern = 1, hero = null }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const REC = recOf(hero), data = new Float32Array(REC * 4 * max);
  const buf = device.createBuffer({ label: `${name}-contact`, size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: `${name}-contact`, entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: buf } }] });
  const mod = reg.shader(`${name}-contact`, CONTACT_WGSL(frameStruct, stern, hero));
  const pipe = `${name}-contact`;
  reg.add(pipe, { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: mod, entryPoint: 'vs' },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format: hdrTarget.format, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } } }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { shown: 0, calls: 0 };
  let n = 0;
  return {
    stats, max,
    set(i, r) {
      if (i >= max) return;
      const o = i * REC * 4;
      data[o] = r.x; data[o + 1] = r.y; data[o + 2] = r.z; data[o + 3] = r.heading;
      data[o + 4] = r.halfL; data[o + 5] = r.halfB; data[o + 6] = Math.max(0, r.v ?? 0); data[o + 7] = 0;
      if (REC > 2) for (let k = 0; k < 8; k++) data[o + 8 + k] = r.rings?.[k] ?? 0;   // the hero's ring events (age, strength) × 4
    },
    commit(count) { n = Math.min(count, max); if (n) device.queue.writeBuffer(buf, 0, data, 0, n * REC * 4); stats.shown = n; },
    draw(pass, c) {
      stats.calls = 0;
      if (!n) return;
      pass.setPipeline(reg.get(pipe)); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.draw(6, n, 0, 0); c.calls++; c.triangles += 2 * n; stats.calls = 1;
    },
  };
}
