// The level-of-detail cross-fade's screen door, shared by every model that fades between two levels (the sailboats: render/boat.js,
// render/raceProps.js; the paddle-wheeler: render/paddleWheeler.js). While a model fades, both of its levels are drawn: the leaving
// one keeps the pixels whose noise is k or over (code k), the arriving one those under k (code 2 + k), so the two together cover
// every pixel once. The noise is interleaved gradient noise (Jimenez 2014) on the fragment's screen position.
//   lodDither(r, band)  the code for one level this frame (r: { band, from, k }: the level she takes, the one she leaves while she
//                       fades (null when steady), the new level's share 0 to 1); 0 drawn whole, -1 not drawn
//   lodDraws(r, band)   whether that level is drawn this frame
//   LOD_CUT_WGSL        fn lodCut(px, c) -> bool: true when the pixel at px is cut from the level with code c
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
