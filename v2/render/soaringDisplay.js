// North up. A moving inset cut from the same height field as the simulation.
// Sample four rows per frame into staging. Publish only contiguous, complete
// grids, keeping the last grid while its replacement still covers the eye.
const W = 56, H = 48, CELL = 90, ROWS = 4;
export const CHART_FLOATS = W * H;
export function terrainInset() {
  const pixels = new Float32Array(CHART_FLOATS);
  let x0, z0, nextX, nextZ, y = 0;
  function clear() { x0 = z0 = undefined; y = 0; }
  function step(height, x, z, inst, offset) {
    const tx = Math.round(x / CELL), tz = Math.round(z / CELL);
    if (x0 != null && Math.max(Math.abs(tx - x0), Math.abs(tz - z0)) > 3) clear();
    let upload = null;
    if (height && (y || x0 == null || Math.max(Math.abs(tx - x0), Math.abs(tz - z0)) >= 2)) {
      if (!y || Math.max(Math.abs(tx - nextX), Math.abs(tz - nextZ)) > 3) {
        nextX = tx; nextZ = tz; y = 0;
      }
      const end = y + ROWS;
      for (; y < end; y++) {
        for (let i = 0; i < W; i++) {
          const h = height((nextX + i - W / 2) * CELL, (nextZ + y - H / 2) * CELL);
          pixels[y * W + i] = Number.isFinite(h) ? Math.max(-1, h) : -1;
        }
      }
      if (y === H) { x0 = nextX; z0 = nextZ; y = 0; upload = pixels; }
    }
    inst[offset] = x0 == null ? 0 : x / CELL - x0 + W / 2;
    inst[offset + 1] = z0 == null ? 0 : z / CELL - z0 + H / 2;
    inst[offset + 2] = x0 == null ? 0 : 1;
    return upload;
  }
  return { clear, step };
}

// Record distance, not frames, so a slow circling flight and a fast pass
// show the same length of history. The newest sample always comes first.
export const TRACE_POINTS = 20;
const STEP_M = 55;
export function soaringTrace() {
  const points = new Float32Array(TRACE_POINTS * 4);
  let count = 0, lastTime = -Infinity;
  function clear() { count = 0; lastTime = -Infinity; }
  function step(x, z, t, vario) {
    const d = Math.hypot(x - points[0], z - points[1]);
    if (t < lastTime || d > 4 * STEP_M || t - lastTime > 3) clear();
    lastTime = t;
    if (count && d < STEP_M) return null;
    points.copyWithin(4, 0, Math.min(count, TRACE_POINTS - 1) * 4);
    points[0] = x; points[1] = z; points[2] = vario;
    count = Math.min(count + 1, TRACE_POINTS);
    return points;
  }
  return { step, clear, get count() { return count; } };
}

export const chartShader = (row, gridRow) => `
fn insetSample(p: vec2i) -> f32 {
  let i = p.y * ${W} + p.x;
  return GI[${gridRow} + i / 4][i % 4];
}
fn insetColor(uv: vec2f, hdg: vec2f) -> vec3f {
  // Margin allows three cells of motion and one extra cell for interpolation.
  let s = GI[${row}].xy + uv * vec2f(23.0, -18.0);
  let ij = vec2i(floor(s));
  let f = fract(s);
  let a = insetSample(ij);
  let b = insetSample(ij + vec2i(1, 0));
  let c = insetSample(ij + vec2i(0, 1));
  let d = insetSample(ij + vec2i(1, 1));
  let h = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  let slope = clamp((a - d) / 160.0, -0.45, 0.45);
  let land = mix(vec3f(0.19, 0.34, 0.22), vec3f(0.77, 0.60, 0.38), smoothstep(80.0, 950.0, h));
  let contour = smoothstep(0.40, 0.5, abs(fract(h / 200.0) - 0.5));
  var rgb = mix(vec3f(0.035, 0.21, 0.39), land * (1.0 + slope - 0.23 * contour), smoothstep(0.0, 2.0, h));
  // Follow the last kilometre. Cool white marks the flown path.
  // Amber wider marks show lift measured there, never forecast lift.
  let ground = uv * vec2f(23.0, -18.0) * ${CELL}.0;
  let origin = vec2f(GI[0].w, GI[2].w);
  var tip = vec2f(0.0);
  let count = i32(GI[${row}].z);
  if (length(ground) < ${TRACE_POINTS * STEP_M + 120}.0) {
    for (var i = 0; i < count; i++) {
      let mark = GI[${gridRow + CHART_FLOATS / 4} + i];
      let end = mark.xy - origin;
      let segment = end - tip;
      let u = clamp(dot(ground - tip, segment) / max(1.0, dot(segment, segment)), 0.0, 1.0);
      let d = length(ground - tip - u * segment);
      let lift = smoothstep(0.25, 1.5, mark.z);
      let width = 22.0 + 29.0 * lift;
      let opacity = (1.0 - smoothstep(width, width + 38.0, d)) * (1.0 - f32(i) / ${TRACE_POINTS}.0);
      rgb = mix(rgb, mix(vec3f(0.78, 0.94, 1.0), vec3f(1.0, 0.44, 0.035), lift), opacity);
      tip = end;
    }
  }
  // Aircraft on a fixed-scale chart. White nose, dark outline and amber course line.
  let pos = uv * vec2f(1.27, 1.0);
  let along = dot(pos, hdg);
  let across = abs(dot(pos, vec2f(hdg.y, -hdg.x)));
  let arrow = max(across + 0.46 * along - 0.098, max(-along - 0.118, -along - across - 0.05));
  if (along > 0.18 && along < 0.86 && across < 0.019) { rgb = vec3f(1.0, 0.53, 0.09); }
  rgb = mix(rgb, vec3f(0.014), 1.0 - smoothstep(0.018, 0.055, arrow));
  return mix(rgb, vec3f(1.0), 1.0 - smoothstep(-0.025, 0.01, arrow));
}`;
