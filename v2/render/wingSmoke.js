// The wingtip smoke (G while you fly; on by itself during a course): from each wingtip of the flown craft (the paraglider's two canopy
// tips) a thin dark grey-brown trail, as an air show's smoke cartridges lay it. The trail lies in the air the wing flew through: each
// point drifts with the wind it was laid in (the air's mean wind and a share of its gust), sinks a little with the tip vortex, curls
// round the vortex in a small uneven corkscrew, wanders slowly as it ages, widens and thins, and fades out 22 to 38 s after it was laid.
// Lit by the sun (forward-scattering) and the sky, seen through the aerial perspective: dark against the sky, lighter over dark forest.
// ONE pipeline ('glider-smoke', in the glider's group) and one instanced draw of every segment of both tips' ribbons; the points live
// in a GPU ring (SMOKE.slots a tip), each written once as it is laid (one small writeBuffer), and every motion above is computed in
// the vertex shader from the point's age, so the CPU steps no particle. Nothing is recorded once the last trail has faded.
//   wingTips(pose, out) → out   pure: the two tips' world points [lx, ly, lz, rx, ry, rz] for a drawn pose (render/glider.js update's)
//   const S = createWingSmoke({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa, depthFormat })
//   S.update(now, lay)   each frame: now the flight's clock (s); lay { tips, s, dir, drift } while it smokes, else null: tips the
//                        wingTips points, s the distance flown through the air (m), dir the trail's axis [x, z] (unit, the way the
//                        wing flies through the air), drift the wind the new point drifts with [x, z] (m/s)
//   S.draw(pass, c)      scene.clear, frame bind group 0 already set     S.free()   air mode left: the ring given back      S.stats
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { poseRows } from '../sim/kayak-clip.js';
import { canopyRows, SAIL_FLEX, FLEX } from './glider.js';
import { HANG, leZ as hangLe, chordAt as hangChord } from './gliderMesh.js';
import { canopyTop } from './paraMesh.js';
import { wingAt } from './sailplaneMesh.js';

const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64, STORAGE: 128 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
// slots: points a tip in the ring; spacingM: a point each spacingM flown through the air, perFrame at most in one frame; breakM: a jump
// this far (a relaunch, a retry) starts a new trail; lifeS: its fade's end, varying along the trail over lifeM; w: the width
// (m) from w[0] to w[1] with time constant wS; alpha: the fresh trail's core, dense from the nozzle; curl: the corkscrew round the tip vortex (radius r (m) grown
// over rS, its turn lambda m long, spun at spin rad/s; an uneven kink of up to kinkR, its noise's cells kinkLambda m apart; a rougher one
// of up to roughR over cells roughLambda apart, grown as the smoke breaks up over roughS); wander: the slow meander (m, grown over s, along lambda m);
// sink: the vortex's descent (m/s, decaying over tauS); gust: the share of the air's gust a point keeps; albedo (linear) and g: the
// smoke's colour and its forward scattering; nearM: the trail fades in from the eye; minPx: its width's floor (its alpha falls under it)
export const SMOKE = Object.freeze({ slots: 3072, spacingM: 0.5, perFrame: 64, breakM: 30, lifeS: Object.freeze([22, 38]), lifeM: 70,
  w: Object.freeze([0.4, 1.6]), wS: 20, alpha: 0.9,
  curl: Object.freeze({ r: 0.35, rS: 1.5, lambda: 7, kinkR: 1.0, kinkLambda: 2.5, spin: 0.7, roughR: 2.2, roughLambda: 9, roughS: 6 }),
  wander: Object.freeze({ m: 3, s: 12, lambda: 48 }), sink: Object.freeze({ ms: 0.45, tauS: 9 }), gust: 0.3,
  albedo: Object.freeze([0.12, 0.1, 0.075]), g: 0.5, nearM: Object.freeze([1.5, 6]), minPx: 1.0 });
const REC = 4;   // vec4s a slot: (left point, t0), (left drift x z, s, dir angle + break), the same for the right
const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));

// each craft's right tip in its wing frame (x out, y up, z aft): the hang glider's tip at its mid chord, the paraglider's canopy tip on
// its top skin at 60 % of the chord, the sailplane's tip at its mid chord; the left tip is the mirror
const TIP = Object.freeze({
  hang: Object.freeze([HANG.spanM / 2, HANG.keelY - (HANG.spanM / 2) * Math.tan((HANG.anhedralDeg * Math.PI) / 180), hangLe(1) + 0.5 * hangChord(1)]),
  para: Object.freeze(canopyTop(1, 0.6)),
  sailplane: Object.freeze(wingAt(0.99, 0.5, true)),
});
const rows = new Float32Array(12), canopy = new Float32Array(12);
export function wingTips(pose, out = new Float64Array(6)) {
  const id = TIP[pose.craft] ? pose.craft : 'hang', t = TIP[id], load = (pose.n ?? 1) - 1;
  // the tips rise with the load as the drawn wing does (render/glider.js FLEX.rise, SAIL_FLEX); the canopy swings about its carabiners
  const rise = id === 'sailplane' ? SAIL_FLEX * load : id === 'hang' ? FLEX.rise * load : 0;
  poseRows({ x: pose.x, y: pose.y, z: pose.z, yaw: -pose.heading, pitch: pose.pitch, roll: -pose.bank }, rows);
  if (id === 'para') canopyRows(pose.swing, canopy);
  for (let k = 0; k < 2; k++) {
    let p = [k ? t[0] : -t[0], t[1] + rise, t[2]];
    if (id === 'para') p = [0, 1, 2].map((r) => canopy[r * 4] * p[0] + canopy[r * 4 + 1] * p[1] + canopy[r * 4 + 2] * p[2] + canopy[r * 4 + 3]);
    for (let r = 0; r < 3; r++) out[k * 3 + r] = rows[r * 4] * p[0] + rows[r * 4 + 1] * p[1] + rows[r * 4 + 2] * p[2] + rows[r * 4 + 3];
  }
  return out;
}

export const SMOKE_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
@group(2) @binding(0) var<storage, read> P: array<vec4f>;
// now, the newest slot, the slots a tip, 1 while it smokes; the two tips now (xyz)
struct SmokeU { now: vec4f, tipL: vec4f, tipR: vec4f }
@group(2) @binding(1) var<uniform> U: SmokeU;
struct SV { @builtin(position) pos: vec4f, @location(0) across: f32, @location(1) alpha: f32, @location(2) world: vec3f }
struct Pt { p: vec3f, w: f32, a: f32, t0: f32, cut: bool }
fn sunPerp() -> vec3f { let rC = Rg + F.sky.z; let s = normalize(F.sun.xyz); return F.sky.x * transAt(rC, s.y) * step(0.0, raySphere(vec3f(0.0, rC, 0.0), s, Rg) * -1.0) * F.storm.y; }
fn wave(x: f32) -> f32 { return sin(x) * 0.6 + sin(x * 2.17 + 1.3) * 0.4; }
// smooth value noise along the trail (−1 … 1): two octaves of hashed cells, eased between them, so the kinks never repeat
fn hash1(i: f32) -> f32 { return fract(sin(i * 127.1 + 311.7) * 43758.5453) * 2.0 - 1.0; }
fn cell(x: f32) -> f32 { let i = floor(x); let f = x - i; let e = f * f * (3.0 - 2.0 * f); return mix(hash1(i), hash1(i + 1.0), e); }
fn noise1(x: f32) -> f32 { return cell(x) * 0.7 + cell(x * 2.3 + 17.0) * 0.3; }
// a point of tip k (0 left, 1 right) in slot j as it hangs now
fn pointAt(k: u32, j: u32) -> Pt {
  var o: Pt;
  let A = P[${REC}u * j + 2u * k]; let B = P[${REC}u * j + 2u * k + 1u];
  o.t0 = A.w; o.cut = B.w > 5.0;
  let age = max(U.now.x - A.w, 0.0); let s = B.z; let ang = B.w - select(0.0, 10.0, o.cut);
  let side = select(-1.0, 1.0, k == 1u);
  let ax = vec3f(cos(ang), 0.0, sin(ang)); let e1 = vec3f(-ax.z, 0.0, ax.x); let e2 = vec3f(0.0, 1.0, 0.0);
  let tau = ${f(SMOKE.sink.tauS)};
  var p = A.xyz + vec3f(B.x, 0.0, B.y) * age - e2 * ${f(SMOKE.sink.ms)} * tau * (1.0 - exp(-age / tau));
  // the corkscrew: outboard up on each tip (the tip vortex's turn), a fine uneven kink and a rougher one as the smoke breaks up
  let r = ${f(SMOKE.curl.r)} * (1.0 - exp(-age / ${f(SMOKE.curl.rS)}));
  let th = side * (${f(2 * Math.PI / SMOKE.curl.lambda)} * s + ${f(SMOKE.curl.spin)} * age);
  let kink = ${f(SMOKE.curl.kinkR)} * (1.0 - exp(-age / ${f(SMOKE.curl.rS)})) * noise1(s / ${f(SMOKE.curl.kinkLambda)} + 53.0 * f32(k));
  let rough = ${f(SMOKE.curl.roughR)} * (1.0 - exp(-age / ${f(SMOKE.curl.roughS)})) * noise1(s / ${f(SMOKE.curl.roughLambda)} + 91.0 * f32(k) + 7.0);
  p += (e1 * side * cos(th) + e2 * sin(th)) * r + (e1 * 0.6 + e2 * 0.8) * kink + (e1 * 0.8 - e2 * 0.6) * rough;
  // the slow meander as it ages: the pair drift toward and away from each other and up and down
  let m = ${f(SMOKE.wander.m)} * (1.0 - exp(-age / ${f(SMOKE.wander.s)}));
  let q = ${f(2 * Math.PI / SMOKE.wander.lambda)} * s;
  p += (e1 * side * wave(q) * 0.8 + e2 * wave(q * 0.7 + 2.1) * 0.6) * m;
  o.p = p;
  o.w = ${f(SMOKE.w[0])} + ${f(SMOKE.w[1] - SMOKE.w[0])} * (1.0 - exp(-age / ${f(SMOKE.wS)}));
  // dense from the nozzle, fading out toward its life's end (varying along the trail), thinner as it widens
  let life = ${f(SMOKE.lifeS[0])} + ${f(SMOKE.lifeS[1] - SMOKE.lifeS[0])} * (0.5 + 0.5 * wave(s * ${f(2 * Math.PI / SMOKE.lifeM)} + f32(k)));
  o.a = ${f(SMOKE.alpha)} * sqrt(${f(SMOKE.w[0])} / o.w) * (1.0 - smoothstep(0.55 * life, life, age)) * step(1e-3, A.w);
  return o;
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SV {
  var o: SV;
  let n = u32(U.now.z); let k = ii / n; let j = ii % n; let head = u32(U.now.y);
  let a = pointAt(k, j);
  var b: Pt;
  if (j == head) {   // the newest point joins the tip itself while it smokes
    b.p = select(U.tipL.xyz, U.tipR.xyz, k == 1u); b.w = ${f(SMOKE.w[0])}; b.a = ${f(SMOKE.alpha)}; b.t0 = U.now.x; b.cut = U.now.w < 0.5;
  } else { b = pointAt(k, (j + 1u) % n); }
  if (b.cut || a.t0 <= 0.0 || b.t0 <= a.t0 || a.a + b.a <= 0.0) { o.pos = vec4f(0.0, 0.0, -2.0, 1.0); return o; }
  var A = F.viewProj * vec4f(a.p, 1.0); var B = F.viewProj * vec4f(b.p, 1.0);
  let eps = 0.05;   // the near clip in w (reversed z: w is the view depth)
  if (A.w < eps && B.w < eps) { o.pos = vec4f(0.0, 0.0, -2.0, 1.0); return o; }
  var pa = a.p; var pb = b.p;
  if (A.w < eps) { let t = (eps - A.w) / (B.w - A.w); A = mix(A, B, t); pa = mix(a.p, b.p, t); }
  if (B.w < eps) { let t = (eps - B.w) / (A.w - B.w); B = mix(B, A, t); pb = mix(b.p, a.p, t); }
  let half = F.res.xy * 0.5;
  var d = B.xy / B.w * half - A.xy / A.w * half; let dl = length(d); d = select(vec2f(1.0, 0.0), d / dl, dl > 1e-4);
  let nrm = vec2f(-d.y, d.x);
  var cs = array<vec2f, 6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = cs[vi]; let atB = c.x > 0.5;
  var P0 = select(A, B, atB); let w = select(a.w, b.w, atB); let wp = select(pa, pb, atB);
  // the width through the lens at this depth, at least minPx; under it the alpha falls with the share it covers
  let fy = length(vec3f(F.viewProj[0][1], F.viewProj[1][1], F.viewProj[2][1]));
  let px = 0.5 * w * half.y * fy / max(P0.w, 1e-3);
  let floorPx = ${f(SMOKE.minPx)} * max(1.0, F.res.y / 720.0);
  let core = max(px, floorPx); let wide = core + 1.0;
  let near = smoothstep(${f(SMOKE.nearM[0])}, ${f(SMOKE.nearM[1])}, distance(wp, F.cam.xyz));
  o.alpha = select(a.a, b.a, atB) * min(px / floorPx, 1.0) * near;
  let off = nrm * c.y * wide / half;   // the quad's half width; the segments meet end to end (an overlap would bead the joints)
  o.pos = vec4f(P0.xy + off * P0.w, P0.zw);
  o.across = c.y * wide / core; o.world = wp;
  return o;
}
@fragment fn fs(v: SV) -> @location(0) vec4f {
  let a = v.alpha * exp(-2.2 * v.across * v.across);
  if (a <= 1e-4) { discard; }
  let V = normalize(v.world - F.cam.xyz); let mu = dot(V, normalize(F.sun.xyz));
  let g = ${f(SMOKE.g)}; let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
  let alb = vec3f(${SMOKE.albedo.map(f).join(', ')});
  let lit = alb * (LIGHT.sky.rgb / PI + sunPerp() * (0.06 + 0.7 * hg));
  var T = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &T);
  return vec4f((lit * T + inS) * a, a);
}`;

export function createWingSmoke({ device, reg, frameBGL, frameStruct, sky, hdrTarget, msaa = 1, depthFormat = 'depth32float', slots = SMOKE.slots }) {
  const bytes = slots * REC * 16;
  const m = reg.shader('glider-smoke', SMOKE_WGSL(frameStruct));
  const bgl = device.createBindGroupLayout({ label: 'glider-smoke', entries: [{ binding: 0, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: STAGE.VERTEX, buffer: { type: 'uniform' } }] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('glider-smoke', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] }), vertex: { module: m, entryPoint: 'vs' },
    fragment: { module: m, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stage = new Float32Array(SMOKE.perFrame * REC * 4), u = new Float32Array(12);
  const stats = { on: false, points: 0, head: -1, alive: false, draws: 0, writes: 0, bytes: 0 };
  // prev: the last frame that smoked { t, s, tips }; lastT: when the newest point was laid; nextS: where along the air the next is laid
  let sbuf = null, ubuf = null, bg = null, head = -1, prev = null, lastT = null, nextS = 0;
  const bufs = () => {
    if (sbuf) return;
    sbuf = device.createBuffer({ label: 'glider-smoke', size: bytes, usage: BUF.STORAGE | BUF.COPY_DST });
    ubuf = device.createBuffer({ label: 'glider-smoke-u', size: u.byteLength, usage: BUF.UNIFORM | BUF.COPY_DST });
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: sbuf } }, { binding: 1, resource: { buffer: ubuf } }] });
    stats.bytes = bytes + u.byteLength;
  };
  // the frame's new points (staged from slot `from`, n of them) into the ring: one write, two where it wraps
  const flush = (from, n) => {
    const first = Math.min(n, slots - from), F = REC * 4;
    device.queue.writeBuffer(sbuf, from * REC * 16, stage, 0, first * F);
    if (n > first) device.queue.writeBuffer(sbuf, 0, stage, first * F, (n - first) * F);
    stats.writes++;
  };
  // the points of this frame: one each spacingM along the air since the last, its place and time between the last frame's and this
  // one's (a frame's step at speed lays several); a jump (a relaunch, a retry) starts a new trail at the tips
  function lay(t, L) {
    const cut = !prev || Math.abs(L.s - prev.s) > SMOKE.breakM || Math.hypot(L.tips[0] - prev.tips[0], L.tips[1] - prev.tips[1], L.tips[2] - prev.tips[2]) > SMOKE.breakM;
    if (cut) nextS = L.s;
    const from = (head + 1) % slots, ang = Math.atan2(L.dir[1], L.dir[0]);
    let n = 0;
    for (; nextS <= L.s && n < SMOKE.perFrame; nextS += SMOKE.spacingM, n++) {
      const k = cut || L.s <= prev.s ? 1 : (nextS - prev.s) / (L.s - prev.s), o = n * REC * 4;
      for (let side = 0; side < 2; side++) {
        const q = o + side * 8;
        for (let r = 0; r < 3; r++) stage[q + r] = cut ? L.tips[side * 3 + r] : prev.tips[side * 3 + r] + (L.tips[side * 3 + r] - prev.tips[side * 3 + r]) * k;
        stage[q + 3] = cut ? t : prev.t + (t - prev.t) * k;
        stage[q + 4] = L.drift[0]; stage[q + 5] = L.drift[1]; stage[q + 6] = nextS; stage[q + 7] = ang + (cut && n === 0 ? 10 : 0);
      }
    }
    if (n) { flush(from, n); head = (from + n - 1) % slots; lastT = t; stats.points = Math.min(slots, stats.points + n); }
    if (nextS <= L.s) nextS = L.s + SMOKE.spacingM;   // more than a frame's points: the rest of the step skipped
    prev = { t, s: L.s, tips: Array.from(L.tips) };
  }
  return {
    stats,
    update(now, L) {
      // the clock starts at 1 s, so a slot never written (t0 0) reads as empty
      const t = now + 1;
      stats.on = !!L;
      if (L) { bufs(); lay(t, L); } else prev = null;
      stats.alive = lastT != null && t - lastT < SMOKE.lifeS[1];
      stats.head = head;
      if (!stats.alive) return;
      u[0] = t; u[1] = head; u[2] = slots; u[3] = L ? 1 : 0;
      if (L) { u.set(L.tips.slice(0, 3), 4); u.set(L.tips.slice(3, 6), 8); }
      device.queue.writeBuffer(ubuf, 0, u);
    },
    draw(pass, c) {
      if (!stats.alive) return;   // no trail left: nothing recorded
      pass.setPipeline(reg.get('glider-smoke')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
      pass.draw(6, 2 * slots); c.calls++; c.triangles += 4 * slots; stats.draws++;
    },
    free() {
      sbuf?.destroy(); ubuf?.destroy();
      sbuf = null; ubuf = null; bg = null; head = -1; prev = null; lastT = null;
      Object.assign(stats, { on: false, points: 0, head: -1, alive: false, bytes: 0 });
    },
  };
}
