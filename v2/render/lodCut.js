// The level-of-detail cross-fade's screen door, shared by every model that fades between two levels (the sailboats: render/boat.js,
// render/raceProps.js; the paddle-wheeler: render/paddleWheeler.js). While a model fades, both of its levels are drawn: the leaving
// one keeps the pixels whose noise is k or over (code k), the arriving one those under k (code 2 + k), so the two together cover
// every pixel once. The noise is interleaved gradient noise (Jimenez 2014) on the fragment's screen position.
//   lodDither(r, band)  the code for one level this frame (r: { band, from, k }: the level she takes, the one she leaves while she
//                       fades (null when steady), the new level's share 0 to 1); 0 drawn whole, -1 not drawn
//   lodDraws(r, band)   whether that level is drawn this frame
//   LOD_CUT_WGSL        fn lodCut(px, c) -> bool: true when the pixel at px is cut from the level with code c
//   lodFadeState()      { band: null, from: null, k: 1 }
//   lodFade(st, d, { dt, pick, lite, cut })   st this frame, filled in place: band the level taken, from the level left while it fades
//                       (null when steady), k the new level's share (0 to 1), growing over LOD_FADE_S s. pick(d, last, { lite }): the
//                       model's level for d (a distance, or a size on the screen) with its hysteresis about last; cut: take the level
//                       afresh with no fade. While a fade runs no new step starts (the sailboats' rule, regatta/lod.js fleetLod), so a
//                       level is never dropped part way; a fade asked to go back reverses where it is
export const LOD_FADE_S = 0.5;
export const lodFadeState = () => ({ band: null, from: null, k: 1 });
export function lodFade(st, d, { dt = 0, pick, lite = false, cut = false }) {
  if (cut || st.band == null) { st.band = pick(d, null, { lite }); st.from = null; st.k = 1; return st; }
  if (st.from) { st.k += Math.max(0, dt) / LOD_FADE_S; if (st.k >= 1) { st.k = 1; st.from = null; } }
  const w = pick(d, st.band, { lite });
  if (st.from) { if (w === st.from) { st.from = st.band; st.band = w; st.k = 1 - st.k; } return st; }
  if (w !== st.band) { st.from = st.band; st.band = w; st.k = 0; }
  return st;
}
export function lodDither(r, band) {
  if (!r.from) return r.band === band ? 0 : -1;
  if (band === r.band) return 2 + r.k;
  if (band === r.from) return r.k;
  return -1;
}
export function lodDraws(r, band) { return r.band === band || r.from === band; }

export const LOD_CUT_WGSL = /* wgsl */ `
fn lodCut(px: vec2f, c: f32) -> bool {
  if (c <= 0.0) { return false; }
  let g = fract(52.9829189 * fract(dot(px, vec2f(0.06711056, 0.00583715))));
  return select((g < c), (g >= c - 2.0), (c >= 2.0));
}
`;
