// The glider courses' world cues (sim/flightCourses.js, game.js), all calm: steady lines of the game's warm
// accent with a soft edge, a constant width in metres (render/raceLines.js LINE_METRIC: as wide as a real band at its distance, never
// wider up close; far off a thin floor, fainter with distance), no glow, no pulse, no flash. The ring run's next gate is one thin ring,
// the one after the same ring fainter, no other, and a few quiet chevrons in the air along the line between them; a passed gate fades
// out in GATES.fadeS. The proximity run's start and end banners (two posts and two bars, the next one bright); the landing's three
// rings laid on the ground they cross (a smooth line just over it, so on a sloping rock no ring hangs in the air or cuts the frame), as
// slim and as calm as a gate's ring. ONE pipeline ('glider-gates', in the glider's group) and one instanced draw of the race lines' ribbons
// (RACE_LINES_WGSL: depth-tested, no depth written, premultiplied); the segments are rewritten only when the next gate changes and
// while a passed gate fades. In free flight the courses' start rings (sim/flightCourses.js startRingOf: each the gate's own ring, a
// little larger, nothing else) hang where a course begins; a course's cues take their place while it is flown. With neither nothing is
// recorded and no buffer is held: the first set makes the segments' buffer, and the last one's end (setCourse(null) with no start
// rings, air mode left) gives it back.
//   gateSegments(course, next, groundAt, out, passed) → n   pure: the segments (render/raceLines.js SEG_FLOATS each) into out
//     (Float32Array); next: the game's next gate or banner (−1: the run over, nothing but the landing's rings); groundAt(x, z): the
//     ground (m); passed: { i, k } the gate just passed and its alpha share (1 … 0), or null
//   const G = createGates({ device, reg, frameBGL, frameStruct, hdrTarget, msaa, depthFormat, height });
//   startSegments(rings, out) → n   pure: the start rings' segments ([{ at, r, heading }])
//   G.setStarts(rings | null) (free flight's start rings: drawn while no course is set; the same array again writes nothing)
//   G.setCourse(course | null, next = 0) (next: the gate a course joined part way begins at)   G.setNext(i, dt) (each course frame: the next gate, the frame's step for the passed gate's fade)
//   G.draw(pass, c) (scene.clear, frame bind group 0 already set)   G.free() (air mode left: the buffer given back)   G.stats
import { RACE_LINES_WGSL, SEG_FLOATS, LINE_METRIC } from './raceLines.js';

const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64, STORAGE: 128 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const DEG = Math.PI / 180;
export const MAX_GATE_SEGMENTS = 256;
// linear RGB and alpha: the game's warm accent (the brand's amber) against the cool lake; the painted rings amber round a cream centre;
// w: the lines' widths in metres (the one after the next: the same width, only fainter; paint: the landing's rings, seen from a few
// metres at the touchdown, so a third of a gate's ring); layM: the painted rings' lift off the ground, layRun: the points each way their
// height is smoothed over; fadeS: a passed gate's fade
export const GATES = Object.freeze({
  ringSegs: 64, chevrons: 3, chevronM: 6, targetSegs: 48, layM: 0.05, layRun: 4, postM: 40, barsM: Object.freeze([18, 36]), fadeS: 0.35,
  ink: Object.freeze({ next: Object.freeze([1.0, 0.36, 0.02, 0.95]), after: Object.freeze([1.0, 0.36, 0.02, 0.4]), chevron: Object.freeze([1.0, 0.36, 0.02, 0.3]),
    paint: Object.freeze([1.0, 0.36, 0.02, 0.6]), centre: Object.freeze([0.95, 0.90, 0.76, 0.6]) }),
  w: Object.freeze({ ring: 0.3, chevron: 0.2, banner: 0.3, paint: 0.09 }),
});
const pack = (c) => ((Math.round(c[0] * 255) & 255) | ((Math.round(c[1] * 255) & 255) << 8) | ((Math.round(c[2] * 255) & 255) << 16) | ((Math.round(c[3] * 255) & 255) << 24)) >>> 0;

// the segments' writer into out: seg (one metric segment a → b, w metres wide, ink col), ring (a gate's upright circle: centre g.at,
// radius g.r, across its heading), circle (k segments: centre c, its plane's two unit axes e1, e2, radius r), n (the count so far)
function lines(out) {
  const u32 = new Uint32Array(out.buffer, out.byteOffset, out.length), max = Math.floor(out.length / SEG_FLOATS);
  const L = { n: 0 };
  L.seg = (a, b, w, col) => {
    if (L.n >= max) return;
    const o = L.n * SEG_FLOATS;
    out[o] = a[0]; out[o + 1] = a[1]; out[o + 2] = a[2]; out[o + 3] = w; out[o + 4] = b[0]; out[o + 5] = b[1]; out[o + 6] = b[2]; out[o + 7] = 0;
    u32[o + 8] = pack(col); out[o + 9] = 0; out[o + 10] = 0; out[o + 11] = LINE_METRIC;
    L.n++;
  };
  L.circle = (c, e1, e2, r, k, w, col) => {
    let p = null;
    for (let i = 0; i <= k; i++) {
      const a = (2 * Math.PI * i) / k, q = [c[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, c[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, c[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r];
      if (p) L.seg(p, q, w, col);
      p = q;
    }
  };
  L.ring = (g, col) => { const h = g.heading * DEG; L.circle(g.at, [Math.cos(h), 0, Math.sin(h)], [0, 1, 0], g.r, GATES.ringSegs, GATES.w.ring, col); };
  return L;
}

export function startSegments(rings, out) {
  const L = lines(out);
  for (const g of rings) L.ring(g, GATES.ink.next);
  return L.n;
}

export function gateSegments(course, next, groundAt, out, passed = null) {
  const L = lines(out), { seg } = L;
  const W = GATES.w, I = GATES.ink;
  if (course.type === 'ring') {
    const gs = course.gates;
    const rings = next >= 0 ? [[next, I.next], [next + 1, I.after]] : [];
    if (passed && passed.k > 0) rings.push([passed.i, [I.next[0], I.next[1], I.next[2], I.next[3] * Math.min(1, passed.k)]]);
    for (const [i, col] of rings) {
      if (gs[i]) L.ring(gs[i], col);
    }
    // the chevrons along the line from the next gate to the one after, pointing the way
    const a = gs[next], b = gs[next + 1];
    if (a && b) {
      const d = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]], l = Math.hypot(d[0], d[2]) || 1, f = [d[0] / l, 0, d[2] / l], s = [-f[2], 0, f[0]], m = GATES.chevronM;
      for (let k = 1; k <= GATES.chevrons; k++) {
        const t = k / (GATES.chevrons + 1), p = [a.at[0] + d[0] * t, a.at[1] + d[1] * t, a.at[2] + d[2] * t];
        const back = (side) => [p[0] - f[0] * m + s[0] * m * side, p[1], p[2] - f[2] * m + s[2] * m * side];
        seg(back(1), p, W.chevron, I.chevron); seg(back(-1), p, W.chevron, I.chevron);
      }
    }
  } else if (course.type === 'prox' && next >= 0) {
    course.banners.forEach((B, i) => {
      if (i < next) return;
      const h = B.heading * DEG, s = [Math.cos(h), Math.sin(h)], col = i === next ? I.next : I.after;
      const foot = (side) => { const x = B.at[0] + s[0] * B.halfM * side, z = B.at[1] + s[1] * B.halfM * side; return [x, Math.max(0, groundAt(x, z)), z]; };
      const l = foot(-1), r = foot(1);
      seg(l, [l[0], l[1] + GATES.postM, l[2]], W.banner, col); seg(r, [r[0], r[1] + GATES.postM, r[2]], W.banner, col);
      for (const up of GATES.barsM) seg([l[0], l[1] + up, l[2]], [r[0], r[1] + up, r[2]], W.banner, col);
    });
  }
  if (course.type === 'spot') {
    // each ring a true circle in plan, its height a smooth line just over the ground it crosses: the ground's height round the ring,
    // its highest within layRun points each way, then the mean of those over the same run (so it is never under the ground, and a
    // boulder lifts it in one calm arc)
    const [x, z] = course.target.at, k = GATES.targetSegs, m = GATES.layRun, g = new Float32Array(k), top = new Float32Array(k);
    course.target.rings.forEach((r, i) => {
      const at = (j) => { const a = (2 * Math.PI * j) / k; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };
      for (let j = 0; j < k; j++) { const q = at(j); g[j] = Math.max(0, groundAt(q[0], q[1])); }
      for (let j = 0; j < k; j++) { let t = -Infinity; for (let d = -m; d <= m; d++) t = Math.max(t, g[(j + d + k) % k]); top[j] = t; }
      let p = null;
      for (let j = 0; j <= k; j++) {
        let y = 0; for (let d = -m; d <= m; d++) y += top[(j + d + 2 * k) % k];
        const q = at(j), v = [q[0], y / (2 * m + 1) + GATES.layM, q[1]];
        if (p) seg(p, v, W.paint, i === 0 ? I.centre : I.paint);
        p = v;
      }
    });
  }
  return L.n;
}

export function createGates({ device, reg, frameBGL, frameStruct, hdrTarget, msaa = 1, depthFormat = 'depth32float', height }) {
  const f32 = new Float32Array(MAX_GATE_SEGMENTS * SEG_FLOATS), bytes = f32.byteLength;
  const bgl = device.createBindGroupLayout({ label: 'glider-gates', entries: [{ binding: 0, visibility: STAGE.VERTEX, buffer: { type: 'read-only-storage' } }] });
  // the segments' buffer: made on a course's or the start rings' set, given back with the last of them or by free() (air mode left)
  let sbuf = null, bg = null;
  const bufs = () => {
    if (sbuf) return;
    sbuf = device.createBuffer({ label: 'glider-gates', size: bytes, usage: BUF.STORAGE | BUF.COPY_DST });
    bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: sbuf } }] });
  };
  const m = reg.shader('glider-gates', RACE_LINES_WGSL(frameStruct));
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('glider-gates', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, bgl] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { course: null, next: null, count: 0, uploads: 0, draws: 0, passed: null, starts: 0 };
  let course = null, starts = null;
  const upload = (n) => {
    stats.count = n;
    bufs();
    if (n) device.queue.writeBuffer(sbuf, 0, f32.buffer, 0, n * SEG_FLOATS * 4);
    stats.uploads++;
  };
  const write = (next) => { stats.next = next; upload(gateSegments(course, next, height, f32, stats.passed)); };
  // no course: the start rings, or nothing (the buffer given back)
  const idle = () => {
    stats.count = 0; stats.starts = starts?.length ?? 0;
    if (starts) upload(startSegments(starts, f32)); else { sbuf?.destroy?.(); sbuf = null; bg = null; }
  };
  return {
    stats,
    setStarts(rings) {
      const next = rings?.length ? rings : null;
      if (next === starts) return;
      starts = next;
      if (!course) idle();
    },
    setCourse(c, next = 0) {
      course = c ?? null; stats.course = course?.id ?? null; stats.count = 0; stats.next = null; stats.passed = null;
      if (!course) { idle(); return; }
      stats.starts = 0;
      write(next);   // write() makes the buffer (bufs)
    },
    setNext(i, dt = 0) {
      if (!course) return;
      if (i === stats.next && !stats.passed) return;
      // a ring gate just passed (the next one on, or the last: the run over) fades out; a retry or a respawn cuts at once
      if (i !== stats.next) stats.passed = course.type === 'ring' && stats.next >= 0 && (i === stats.next + 1 || (i < 0 && stats.next === course.gates.length - 1)) ? { i: stats.next, k: 1 } : null;
      else stats.passed = (stats.passed.k -= dt / GATES.fadeS) > 0 ? stats.passed : null;
      write(i);
    },
    draw(pass, c) {
      if (!stats.count) return;   // no course and no start rings: nothing recorded
      pass.setPipeline(reg.get('glider-gates')); pass.setBindGroup(1, bg);
      pass.draw(6, stats.count); c.calls++; c.triangles += 2 * stats.count; stats.draws++;
    },
    free() {
      sbuf?.destroy?.(); sbuf = null; bg = null; course = null; starts = null;
      Object.assign(stats, { course: null, next: null, count: 0, passed: null, starts: 0 });
    },
  };
}
