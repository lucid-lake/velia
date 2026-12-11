// The spray blown off a storm's breaking crests (render/crestSpray.js draws it): in a strong wind a whitecap's top is torn
// into spray that lifts off the breaking crest, is carried a few metres downwind and falls back into the sea within a second
// or two (Beaufort 8: "edges of crests begin to break into spindrift"). Plain JS, no DOM, no GPU: the numbers the passes read
// and the JS twins of the source, the throw schedule and a puff's flight (the tests call them).
//   Bound to the caps the water draws: a storm's caps live in the foam map (render/web-ocean/foamMap.js; render/water.js draws
//   them from that memory alone), so each puff is thrown from a point of the map where a cap is breaking now (its freshness
//   high, its foam dense) and the chop is not damped by the bed. An emitter is a cell of a fixed world grid near the eye; its
//   slots are thrown in turn, each from its own random point of the cell, so the spray is where the caps are, in proportion
//   to them, and leaves the moving crest, never a fixed point on the water.
//   crestSprayWeight(U, storm)   capSource(foam, fresh, damp)   throwOf(t, j, phase)   puffAt(age, r, U, s)   emitterGrid()
//   slotCell(i, camX, camZ)   crestSprayLevel({ reduced, lite, flag })
export const CREST_SPRAY = Object.freeze({
  onset: [14, 19],      // m/s of the sea's wind with no storm: from Beaufort 7 to 8 (spindrift)
  stormU: [8, 12],      // m/s of the sea's wind under the storm's outflow: its share fades in over it
  cell: 3,              // m: an emitter's cell on the world grid
  range: 45,            // m from the eye: the farthest emitter
  far: 0.4,             // its spray fades out from this share of the range (far off a puff is a soft dot over a thin cap)
  near: [4, 9],         // m: fades in from the lens (no puff fills the frame)
  fresh: [0.55, 0.9],   // the map's freshness over which a point throws (a cap breaking now: 1 while its fold is held)
  foam: [0.4, 0.8],     // the map's foam over which it throws: a solid cap (the water draws a thin one from 0.17 up: render/water.js capMem)
  slots: 64,            // puffs an emitter, thrown in turn
  period: 1.6,          // s: a slot is thrown once a period (its flight is over by then)
  catchUp: 0.1,         // s: a slot first seen later than this into its flight throws nothing (an emitter just come into range)
  life: [0.9, 1.5],     // s: a puff's flight, off the crest and back into the sea
  top: [0.15, 0.55],    // m: its highest over the crest, from a cap at full strength (a weaker cap throws lower)
  peak: 0.6,            // its height follows sin(π u^peak) of its life's share u: a quick lift, a slower fall
  crestC: 1.2,          // m/s downwind at the throw (it leaves the crest no faster than the wave)
  carry: 0.2,           // the share of the wind it is carried at, reached at the drag's rate
  drag: 2.0,            // 1/s
  size: [0.2, 0.9],     // m: a puff's width at the throw and at the end (it opens as it thins)
  stretch: 1.6,         // a puff drawn out this much along the wind (the gusts tear it downwind)
  spread: 0.6,          // m: a puff thrown this far either way off its point (a puff is a cloud of drops, never a point)
  alpha: 0.5,           // its core's cover at full strength (densest as it leaves the cap: alphaYoung)
  alphaYoung: 1.5,      // × this at the throw, × 1 by the end of its lift (the lip of a breaking crest is dense with spray)
  white: 1.2,           // under a storm its light: this share of the overcast's grey (the caps are 0.75: spray in the air is whiter)
  fadeIn: 0.08,         // s: it grows in off the cap, never pops
  maxInstances: 1 << 17,
});

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the pass's weight (0..1) for the sea's wind U (m/s: render/water.js sea.speedMs, the wind its caps are built from) and the
// outflow's strength storm (0..1: weather.on × front[3])
export function crestSprayWeight(U, storm = 0, C = CREST_SPRAY) {
  return Math.min(1, Math.max(smooth(C.onset[0], C.onset[1], U), storm * smooth(C.stormU[0], C.stormU[1], U)));
}

// what a point throws (0..1) from the foam map there: foam (0..cap) and its freshness (0..1); damp the chop's damping by
// the bed there (render/water.js: the caps' density is scaled by it)
export function capSource(foam, fresh, damp = 1, C = CREST_SPRAY) {
  return smooth(C.fresh[0], C.fresh[1], fresh) * smooth(C.foam[0], C.foam[1], foam) * damp;
}

// slot j's throw at time t (s) for an emitter's phase (0..1, hashed): its period index k and the time it was thrown, t0 ≤ t
export function throwOf(t, j, phase, C = CREST_SPRAY) {
  const off = (j / C.slots + phase) * C.period;
  const k = Math.floor((t - off) / C.period);
  return { k, t0: k * C.period + off };
}

// a puff's place (m) and width age s after its throw: x downwind of its point, y over the water; null before its throw or
// once back in the sea; r: its own random 0..1; U: the wind (m/s); s: its cap's strength at the throw (capSource)
export function puffAt(age, r, U, s = 1, out = { x: 0, y: 0, size: 0 }, C = CREST_SPRAY) {
  const life = C.life[0] + (C.life[1] - C.life[0]) * r;
  if (age < 0 || age > life) return null;
  const u = age / life;
  out.x = C.crestC * age + C.carry * U * (age - (1 - Math.exp(-C.drag * age)) / C.drag);
  out.y = (C.top[0] + (C.top[1] - C.top[0]) * r) * s * Math.sin(Math.PI * u ** C.peak);
  out.size = C.size[0] + (C.size[1] - C.size[0]) * Math.sqrt(u);
  return out;
}

// the emitters near the eye: the grid's side and count (the draw's instances are count × slots)
export function emitterGrid(C = CREST_SPRAY) {
  const side = 2 * Math.ceil(C.range / C.cell);
  return { side, count: side * side };
}

// the cell (grid indices) that emitter i holds with the eye at (camX, camZ): the one in the grid round the eye congruent to
// i modulo the side (the pass's WGSL), so a cell keeps its slot, and its puffs in flight, while it stays in the grid
export function slotCell(i, camX, camZ, C = CREST_SPRAY) {
  const { side } = emitterGrid(C), half = side / 2;
  const bx = Math.floor(camX / C.cell) - half, bz = Math.floor(camZ / C.cell) - half;
  const m = (v) => v - side * Math.floor(v / side);
  return [bx + m((i % side) - bx), bz + m(Math.floor(i / side) - bz)];
}

// ?crestspray=0 off (the A/B), =1 on even under Reduced Motion; none while the water draws its lite path (no foam map: the
// caps the spray is thrown from are not drawn), none under Reduced Motion (it streams downwind)
export function crestSprayLevel({ reduced = false, lite = false, flag = null } = {}) {
  if (flag === '0' || flag === 0 || flag === false || lite) return 0;
  if (flag === '1' || flag === 1 || flag === true) return 1;
  return reduced ? 0 : 1;
}
