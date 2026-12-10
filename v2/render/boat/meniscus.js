// Halcyon's live waterline (the meniscus): real water never meets a hull at a ruler-straight edge. Small ripples climb and fall a
// few cm on her boot top, the strip just above them stays wet (darker, glossy), and the pale boot top shows only clearly above it.
// One lap function in the water's own frame (world xz and the frame's time), read by the hull's livery (render/boatModels.js: the
// water's colour up to the live line, the wet strip over it) and by her contact quad on the water side (render/boatContact.js hero:
// its dark line wavers with the same lap), so the two sides of the line move together. Pure: v2/tests/hull-waterline.test.mjs.
//   lapAmp(windMs)          the lap's half height (m): a small idle lap at rest, more with the wind's chop
//   lapAt(x, z, t, amp)     the live line over the drawn water at world (x, z), time t s (m; the shader's twin)
//   MENISCUS_WGSL           fn heroLapAmp(windMs) -> f32 and fn heroLap(xz, t, amp) -> f32 (the twins)

// idle: the lap's half height on a glassy lake (m; a hull always stirs a little); wind: what the chop adds by windM m/s of true wind;
// bias: the share of amp the live line sits over the drawn water on average (the meniscus climbs the hull); waves: three ripples in
// the water's frame (wave vector 1/m, angular speed rad/s, share): 1.1 m, 0.7 m and 0.45 m long, 60-120° apart so her line breaks
// on every heading, at three quarters of the deep-water speed (a calm, unhurried lap); beat: the slow swell of their sum (rad/s, 1/m);
// wet: the wet strip over the live line (m at rest, plus a share of amp; ragged by rag along her), so the pale boot top shows only
// clearly above the water
export const MENISCUS = Object.freeze({
  idle: 0.03, wind: 0.05, windM: Object.freeze([1, 8]), bias: 0.35,
  waves: Object.freeze([Object.freeze([4.6, 3.3, 5.59, 0.5]), Object.freeze([-3.1, 8.4, 7.03, 0.32]), Object.freeze([11.5, -8.0, 8.79, 0.18])]),
  beat: Object.freeze([0.37, 0.4, -0.3]), wet: Object.freeze([0.05, 0.6]), rag: 0.6,
});
const ss = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
export const lapAmp = (windMs) => MENISCUS.idle + MENISCUS.wind * ss(MENISCUS.windM[0], MENISCUS.windM[1], Math.max(0, windMs || 0));
export function lapAt(x, z, t, amp) {
  let s = 0;
  for (const [kx, kz, w, a] of MENISCUS.waves) s += a * Math.sin(kx * x + kz * z - w * t);
  const [bw, bx, bz] = MENISCUS.beat;
  return amp * (MENISCUS.bias + s * (0.75 + 0.25 * Math.sin(bw * t + bx * x + bz * z)));
}
const f = (v) => v.toFixed(3);
export const MENISCUS_WGSL = `
// the lap's half height (m) by the true wind (render/boat/meniscus.js lapAmp)
fn heroLapAmp(w: f32) -> f32 { return ${f(MENISCUS.idle)} + ${f(MENISCUS.wind)} * smoothstep(${f(MENISCUS.windM[0])}, ${f(MENISCUS.windM[1])}, max(w, 0.0)); }
// the live line over the drawn water (m) at world xz, time t (render/boat/meniscus.js lapAt)
fn heroLap(xz: vec2f, t: f32, amp: f32) -> f32 {
  var s = 0.0;
${MENISCUS.waves.map(([kx, kz, w, a]) => `  s += ${f(a)} * sin(dot(xz, vec2f(${f(kx)}, ${f(kz)})) - ${f(w)} * t);`).join('\n')}
  return amp * (${f(MENISCUS.bias)} + s * (0.75 + 0.25 * sin(${f(MENISCUS.beat[0])} * t + dot(xz, vec2f(${f(MENISCUS.beat[1])}, ${f(MENISCUS.beat[2])})))));
}`;
