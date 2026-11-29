// The sailboats' level of detail (BACKLOG-v2 #12 R4; the race fixes, 2026-11-18; by size on screen, 2026-11-28). Pure: no GPU, no
// allocation per call once every boat has her record (the caller's out array and state are filled in place). Each boat gets a band
// by how tall she stands on the screen (BOAT_H_M, the waterline to the masthead, over her distance from the eye, times the view's
// focal length in CSS px: the binoculars and the zoom change the focal length, so they change the size, and so the band):
//   'near'  full detail (v2's boat: v1's models without the cabin, the cloth sails with their flutter; render/boat.js setRivals, each
//           boat on her own slot)
//   'mid'   the middle boat (render/boat/midSloop.js on render/raceProps.js 'sloop': the same hull lines, spars and sail shapes as the
//           near boat at her own trim, about 1,100 triangles; no cloth, no flutter, no lines, no shadow)
//   'far'   the silhouette (raceProps 'far': 11 triangles), only when she is a few pixels tall
//   'none'  past bands.drawM (the lake's draw distance; a race has none)
// A boat changes band only past a threshold with hysteresis (near from nearIn px, back to mid under nearOut; far under farIn, mid
// again over farOut), one band at a time, and never with a cut: both models are drawn for fadeS while a screen-door dither moves the
// pixels from one to the other (rec.k: the new band's share, 0 → 1; rec.from: the band she leaves, null when steady). A fade that is
// asked to go back reverses where it is. maxNear: the full-detail budget (src/core/features.js 'fleetDetail': every rival on a
// desktop, one on a phone, a tablet by its level); a boat fading in or out of near holds her slot. A boat that wants near with every
// slot taken stays mid until one frees. The first frame, a restart (state.reset) or a camera cut (the eye jumped over LOD_CUT_M, or
// the focal length changed by more than LOD_CUT_ZOOM in one frame) bands afresh with no fade: the cut hides the change. So does a boat
// new to the list or one that jumped over LOD_CUT_M in a frame (a respawn), alone.
//   const st = lodState();  fleetLod({ eye, focalPx }, boats, bands, out, st, dt) → out[i]: { band, from, k, px } for boats[i]
//   ({ x, z, key? }: key keeps a boat's record when the list's order or length changes; the index otherwise). Without a state every
//   call is a fresh banding. A bare eye array for the view takes a 1280 × 720 desktop's focal length (DEFAULT_FOCAL_PX).
export const BOAT_H_M = 12.6;   // m: the waterline to the masthead (src/sim/boat/dims.js: the mast step 1.46 m + the mast's 11.18 m)
export const LOD_PX = Object.freeze({ nearIn: 72, nearOut: 60, farIn: 6, farOut: 8, fadeS: 0.5 });
export const LOD_BANDS = Object.freeze({
  mac: Object.freeze({ ...LOD_PX, maxNear: 5, drawM: Infinity }),
  lite: Object.freeze({ ...LOD_PX, maxNear: 1, drawM: Infinity }),
});
export const LOD_CUT_M = 40;
export const LOD_CUT_ZOOM = 1.25;
export const DEFAULT_FOCAL_PX = 0.5 * 720 / Math.tan(25 * Math.PI / 180);   // a 50° lens on a 720 px tall view
const BAND_IDX = Object.freeze({ near: 0, mid: 1, far: 2, none: 3 });

// how tall a boat at (x, z) stands on the screen, in the focal length's pixels
export function lodPx(eye, b, focalPx = DEFAULT_FOCAL_PX) {
  return BOAT_H_M * focalPx / Math.max(1, Math.hypot(b.x - eye[0], BOAT_H_M / 2 - (eye[1] ?? 0), b.z - eye[2]));
}
// the view's focal length in CSS px from a column-major view-projection (a rigid view times a perspective: its second row's length
// is the projection's y scale) and the view's CSS height
export function focalOf(vp, cssH) { return 0.5 * cssH * Math.hypot(vp[1], vp[5], vp[9]); }

export function lodState() {
  return { eye: [0, 0, 0], focal: 0, has: false, frame: 0, recs: new Map(), reset() { this.has = false; } };
}
const newRec = () => ({ band: 'mid', from: null, k: 1, px: 0, d: 0, seen: 0, x: 0, z: 0 });
let PX = new Float64Array(16), DD = new Float64Array(16), FRESH = [];   // scratch (grown once if a list is longer)

// the band a boat wants next, one step from where she is
function want(band, px, d, B) {
  if (band === 'near') return px < B.nearOut || d > B.drawM ? 'mid' : 'near';
  if (band === 'mid') return px < B.farIn || d > B.drawM ? 'far' : px >= B.nearIn && d <= B.drawM ? 'near' : 'mid';
  if (band === 'far') return d > B.drawM ? 'none' : px > B.farOut ? 'mid' : 'far';
  return d < B.drawM * 0.96 ? 'far' : 'none';
}
// a fresh band (no fade): near is decided by the caller (the budget)
const freshBand = (px, d, B) => (d > B.drawM ? 'none' : px < B.farIn ? 'far' : 'mid');
const begin = (r, to) => { r.from = r.band; r.band = to; r.k = 0; };

export function fleetLod(view, boats, bands = LOD_BANDS.mac, out = [], st = null, dt = 0) {
  const eye = Array.isArray(view) ? view : view.eye, focal = (Array.isArray(view) ? null : view.focalPx) || DEFAULT_FOCAL_PX;
  const n = boats.length;
  if (PX.length < n) { PX = new Float64Array(n * 2); DD = new Float64Array(n * 2); }
  const S = st ?? lodState();
  const zoomed = S.focal > 0 && Math.max(focal / S.focal, S.focal / focal) > LOD_CUT_ZOOM;
  const fresh = !S.has || zoomed || Math.hypot(eye[0] - S.eye[0], eye[2] - S.eye[2]) > LOD_CUT_M;
  const fr = ++S.frame;
  out.length = n;
  let held = 0;
  FRESH.length = 0;
  for (let i = 0; i < n; i++) {
    const b = boats[i], key = b.key ?? i;
    PX[i] = lodPx(eye, b, focal); DD[i] = Math.hypot(b.x - eye[0], b.z - eye[2]);
    let r = S.recs.get(key);
    if (!r) { r = newRec(); S.recs.set(key, r); r.x = b.x + 2 * LOD_CUT_M; }
    const isNew = Math.hypot(b.x - r.x, b.z - r.z) > LOD_CUT_M;   // new to the list, or she jumped (a restart's box, a respawn): banded afresh
    r.px = PX[i]; r.d = DD[i]; r.seen = fr; r.x = b.x; r.z = b.z; out[i] = r;
    if (fresh || isNew) { r.band = freshBand(PX[i], DD[i], bands); r.from = null; r.k = 1; FRESH.push(i); continue; }
    if (r.from) { r.k += Math.max(0, dt) / bands.fadeS; if (r.k >= 1) { r.k = 1; r.from = null; } }
    if (r.band === 'near' || r.from === 'near') held++;
  }
  if (!fresh) {
    // the steady boats step a band (near waits for a slot, below); a fade asked to go back reverses where it is
    for (let i = 0; i < n; i++) {
      const r = out[i];
      if (r.seen !== fr || (FRESH.length && FRESH.includes(i))) continue;
      const w = want(r.band, PX[i], DD[i], bands);
      if (r.from) { if (w === r.from) { const b0 = r.band; r.band = r.from; r.from = b0; r.k = 1 - r.k; } continue; }
      if (w !== r.band && w !== 'near') { if (r.band === 'near') { /* her slot stays held through the fade out */ } begin(r, w); }
    }
  }
  // near by the budget, the largest on the screen first: a fresh banding (or a boat new to the list) takes it at once, a steady mid
  // boat that grew over nearIn fades in
  for (let s = held; s < bands.maxNear; s++) {
    let best = -1, bp = bands.nearIn;
    for (let i = 0; i < n; i++) {
      const r = out[i];
      if (r.band === 'near' || r.from || DD[i] > bands.drawM || PX[i] < bp) continue;
      if (r.band !== 'mid' && !(fresh || FRESH.includes(i))) continue;
      bp = PX[i]; best = i;
    }
    if (best < 0) break;
    const r = out[best];
    if (fresh || FRESH.includes(best)) { r.band = 'near'; r.from = null; r.k = 1; } else begin(r, 'near');
  }
  // records of boats gone from the list
  if (S.recs.size > n) for (const [key, r] of S.recs) if (r.seen !== fr) S.recs.delete(key);
  S.has = true; S.focal = focal; S.eye[0] = eye[0]; S.eye[1] = eye[1] ?? 0; S.eye[2] = eye[2];
  return out;
}

// the screen-door code for one model of a boat this frame (render/boat.js Model n[3].x, render/raceProps.js the instance's b.w):
// 0 drawn whole; the leaving model keeps the pixels whose noise is ≥ k (code k), the arriving one those under k (code 2 + k), so the
// two together cover every pixel once
export function lodDither(r, band) {
  if (!r.from) return r.band === band ? 0 : -1;
  if (band === r.band) return 2 + r.k;
  if (band === r.from) return r.k;
  return -1;
}
// the bands a boat draws this frame: her band and, while she fades, the one she leaves
export function lodDraws(r, band) { return r.band === band || r.from === band; }
export { BAND_IDX };
