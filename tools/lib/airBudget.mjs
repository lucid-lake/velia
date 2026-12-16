// The air budget's numbers (tools/air-budget.mjs, v2/tests/pages/airFrames.page.mjs): a run's frame intervals as the contract reads
// them, and the scene draws the measurement switch can drop (main.js ?layers= and __velia.setLayers: the names it keeps).
//   frameReport(ms[]) → { n, median, p95, over33, over100, max }   (ms, two decimals; nulls for no frames)
export const LAYERS = Object.freeze(['terrain', 'rocks', 'forest', 'boat', 'kayaks', 'birds', 'water', 'sky', 'night', 'storm', 'fireworks', 'cockpit', 'towns', 'glider', 'smoke', 'canopymap', 'airfloor', 'airdensity', 'nearclouds', 'airwater']);
const r2 = (v) => +v.toFixed(2);
export function frameReport(ms) {
  const a = ms.filter(Number.isFinite).slice().sort((x, y) => x - y), n = a.length;
  if (!n) return { n: 0, median: null, p95: null, over33: 0, over100: 0, max: null };
  const at = (p) => a[Math.min(n - 1, Math.floor(p * n))];
  return { n, median: r2(at(0.5)), p95: r2(at(0.95)), over33: a.filter((v) => v > 33).length, over100: a.filter((v) => v > 100).length, max: r2(a[n - 1]) };
}
