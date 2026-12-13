// The glider course's world cues (sim/glider/courses.js, game.js), drawn only during a course: the ring run's gates as thin rings of
// warm light (the next one bright and breathing, the one after faint, no other) and a few soft chevrons in the air along the line
// between them; the proximity run's start and end banners (two posts and two bars of light, the next one bright); the landing's three
// rings painted on the ground. ONE pipeline ('glider-gates', in the glider's group) and one instanced draw of the race lines' screen-space
// ribbons (render/raceLines.js RACE_LINES_WGSL: depth-tested, no depth written, premultiplied, the glow a falloff across a wider quad);
// the segments are rewritten only when the next gate changes. Outside a course nothing is recorded.
//   gateSegments(course, next, groundAt, out) → n   pure: the segments (render/raceLines.js SEG_FLOATS each) into out (Float32Array);
//     next: the game's next gate or banner (−1: the run over, nothing but the landing's rings); groundAt(x, z): the ground (m)
//   const G = createGates({ device, reg, frameBGL, frameStruct, hdrTarget, msaa, depthFormat, height });
//   G.setCourse(course | null)   G.setNext(i)   G.draw(pass, c) (scene.clear, frame bind group 0 already set)   G.stats
import { RACE_LINES_WGSL, SEG_FLOATS } from './raceLines.js';

const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64, STORAGE: 128 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const DEG = Math.PI / 180;
export const MAX_GATE_SEGMENTS = 256;
// linear RGB and alpha: the game's warm accent (the brand's amber) against the cool lake; the painted rings amber round a cream centre
export const GATES = Object.freeze({
  ringSegs: 32, chevrons: 3, chevronM: 6, targetSegs: 32, postM: 40, barsM: Object.freeze([18, 36]),
  ink: Object.freeze({ next: Object.freeze([1.0, 0.62, 0.12, 1]), after: Object.freeze([1.0, 0.62, 0.12, 0.35]), chevron: Object.freeze([1.0, 0.74, 0.4, 0.5]),
    paint: Object.freeze([1.0, 0.62, 0.12, 0.95]), centre: Object.freeze([0.95, 0.90, 0.76, 0.95]) }),
  w: Object.freeze({ ring: 3, ringGlow: 12, after: 2, afterGlow: 5, chevron: 2.5, chevronGlow: 6, banner: 3, bannerGlow: 12, paint: 4, paintGlow: 6 }),
});
const pack = (c) => ((Math.round(c[0] * 255) & 255) | ((Math.round(c[1] * 255) & 255) << 8) | ((Math.round(c[2] * 255) & 255) << 16) | ((Math.round(c[3] * 255) & 255) << 24)) >>> 0;

export function gateSegments(course, next, groundAt, out) {
  const u32 = new Uint32Array(out.buffer, out.byteOffset, out.length), max = Math.floor(out.length / SEG_FLOATS);
  let n = 0;
  const seg = (a, b, w, glow, col, pulse = 0) => {
    if (n >= max) return;
    const o = n * SEG_FLOATS;
    out[o] = a[0]; out[o + 1] = a[1]; out[o + 2] = a[2]; out[o + 3] = w; out[o + 4] = b[0]; out[o + 5] = b[1]; out[o + 6] = b[2]; out[o + 7] = glow;
    u32[o + 8] = pack(col); out[o + 9] = 0; out[o + 10] = 0; out[o + 11] = pulse;
    n++;
  };
  // a circle of k segments: centre c, its plane's two unit axes e1, e2, radius r
  const circle = (c, e1, e2, r, k, w, glow, col, pulse = 0) => {
    let p = null;
    for (let i = 0; i <= k; i++) {
      const a = (2 * Math.PI * i) / k, q = [c[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, c[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, c[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r];
      if (p) seg(p, q, w, glow, col, pulse);
      p = q;
    }
  };
  const W = GATES.w, I = GATES.ink;
  if (course.type === 'ring' && next >= 0) {
    const gs = course.gates, across = (g) => { const h = g.heading * DEG; return [Math.cos(h), 0, Math.sin(h)]; };
    for (const [i, bright] of [[next, true], [next + 1, false]]) {
      const g = gs[i];
      if (!g) continue;
      circle(g.at, across(g), [0, 1, 0], g.r, GATES.ringSegs, bright ? W.ring : W.after, bright ? W.ringGlow : W.afterGlow, bright ? I.next : I.after, bright ? 1 : 0);
    }
    // the chevrons along the line from the next gate to the one after, pointing the way
    const a = gs[next], b = gs[next + 1];
    if (a && b) {
      const d = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]], l = Math.hypot(d[0], d[2]) || 1, f = [d[0] / l, 0, d[2] / l], s = [-f[2], 0, f[0]], m = GATES.chevronM;
      for (let k = 1; k <= GATES.chevrons; k++) {
        const t = k / (GATES.chevrons + 1), p = [a.at[0] + d[0] * t, a.at[1] + d[1] * t, a.at[2] + d[2] * t];
        const back = (side) => [p[0] - f[0] * m + s[0] * m * side, p[1], p[2] - f[2] * m + s[2] * m * side];
        seg(back(1), p, W.chevron, W.chevronGlow, I.chevron); seg(back(-1), p, W.chevron, W.chevronGlow, I.chevron);
      }
    }
  } else if (course.type === 'prox' && next >= 0) {
    course.banners.forEach((B, i) => {
      if (i < next) return;
      const bright = i === next, h = B.heading * DEG, s = [Math.cos(h), Math.sin(h)], col = bright ? I.next : I.after, w = bright ? W.banner : W.after, glow = bright ? W.bannerGlow : W.afterGlow;
      const foot = (side) => { const x = B.at[0] + s[0] * B.halfM * side, z = B.at[1] + s[1] * B.halfM * side; return [x, Math.max(0, groundAt(x, z)), z]; };
      const l = foot(-1), r = foot(1);
      seg(l, [l[0], l[1] + GATES.postM, l[2]], w, glow, col, bright ? 1 : 0); seg(r, [r[0], r[1] + GATES.postM, r[2]], w, glow, col, bright ? 1 : 0);
      for (const up of GATES.barsM) seg([l[0], l[1] + up, l[2]], [r[0], r[1] + up, r[2]], w, glow, col, bright ? 1 : 0);
    });
  }
  if (course.type === 'spot') {
    const [x, z] = course.target.at, y = Math.max(0, groundAt(x, z));
    course.target.rings.forEach((r, i) => circle([x, y, z], [1, 0, 0], [0, 0, 1], r, GATES.targetSegs, W.paint, W.paintGlow, i === 0 ? I.centre : I.paint));
  }
  return n;
}

export function createGates({ device, reg, frameBGL, frameStruct, hdrTarget, msaa = 1, depthFormat = 'depth32float', height }) {
  const f32 = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS), bytes = f32.byteLength;
  const sbuf = device.createBuffer({ label: 'glider-gates', size: bytes, usage: BUF.STORAGE | BUF.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'glider-gates', entries: [{ binding: 0, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: sbuf } }] });
  const m = reg.shader('glider-gates', RACE_LINES_WGSL(frameStruct));
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('glider-gates', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, bgl] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { course: null, next: null, count: 0, uploads: 0, draws: 0 };
  let course = null;
  const write = (next) => {
    stats.next = next;
    stats.count = gateSegments(course, next, height, f32);
    if (stats.count) device.queue.writeBuffer(sbuf, 0, f32.buffer, 0, stats.count * SEG_FLOATS * 4);
    stats.uploads++;
  };
  return {
    stats,
    setCourse(c) { course = c ?? null; stats.course = course?.id ?? null; stats.count = 0; stats.next = null; if (course) write(0); },
    setNext(i) { if (course && i !== stats.next) write(i); },
    draw(pass, c) {
      if (!course || !stats.count) return;   // outside a course: nothing recorded
      pass.setPipeline(reg.get('glider-gates')); pass.setBindGroup(1, bg);
      pass.draw(6, stats.count); c.calls++; c.triangles += 2 * stats.count; stats.draws++;
    },
  };
}
