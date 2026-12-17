// The specular highlight every glossy solid shares (the boats, the cockpit, the kayaks, Tessie, the race props, the gliders, the tour
// boat): one GGX lobe whose width is widened by what the pixel cannot resolve, so a curved or finely bent face shows a steady
// highlight instead of a speck that jumps pixel to pixel as the face turns.
//   a2 = max(rough⁴, a2Sun) + min(½ (|∂n/∂x|² + |∂n/∂y|²), aaCap)
// The first term is the material's own lobe, floored at the sun's disc (0.53°: a2 2e-5) so a polished face keeps a compact glint. The
// second is the normal's spread over the pixel (Tokuyoshi and Kaplanyan 2019, "Improved geometric specular antialiasing"): the
// screen derivatives of the normal stand in for the facets' variance, capped low (the meshes' packed normals step across a face).
// The sky's mirror on the same face takes the same widened roughness (specRough) in its gloss loss, so the reflection and the
// highlight dim together where the face bends faster than a pixel.
//   SPEC_AA            the numbers
//   specA2(rough, dx, dy)   the JS twin of the WGSL's: dx, dy the normal's change across a pixel (vec3 arrays)
//   specRough(rough, dx, dy)   the JS twin of the mirror's widened roughness
//   SPEC_AA_WGSL       specAAVar(n), specA2(rough, n), specRough(rough, n), ggxA2(n, v, l, a2, f0), ggxSpec(n, v, l, rough, f0)
export const SPEC_AA = Object.freeze({ a2Sun: 2e-5, aaCap: 0.002 });

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const aaVar = (dx, dy) => Math.min(0.5 * (dot3(dx, dx) + dot3(dy, dy)), SPEC_AA.aaCap);
export const specA2 = (rough, dx, dy) => Math.max(rough ** 4, SPEC_AA.a2Sun) + aaVar(dx, dy);
export const specRough = (rough, dx, dy) => (rough ** 4 + aaVar(dx, dy)) ** 0.25;

// every module that includes it opens with diagnostic(off, derivative_uniformity): a caller in a branch reads its quad's neighbours as
// any derivative does (a function-level attribute is newer than some browsers' WGSL)
export const SPEC_AA_WGSL = `
const SPEC_A2_SUN = ${SPEC_AA.a2Sun}; const SPEC_A2_AA = ${SPEC_AA.aaCap};
// the normal's spread over the pixel (the second term)
fn specAAVar(n: vec3f) -> f32 {
  let dx = dpdx(n); let dy = dpdy(n);
  return min(0.5 * (dot(dx, dx) + dot(dy, dy)), SPEC_A2_AA);
}
fn specA2(rough: f32, n: vec3f) -> f32 { return max(rough * rough * rough * rough, SPEC_A2_SUN) + specAAVar(n); }
// the roughness the mirror's gloss loss reads: the material's, widened by the same spread (no sun-disc floor: a polished face's
// mirror stays whole where the face is flat)
fn specRough(rough: f32, n: vec3f) -> f32 { return sqrt(sqrt(rough * rough * rough * rough + specAAVar(n))); }
fn ggxA2(n: vec3f, v: vec3f, l: vec3f, a2: f32, f0: vec3f) -> vec3f {
  let h = normalize(v + l);
  let nh = max(dot(n, h), 0.0); let nv = max(dot(n, v), 1e-3); let nl = max(dot(n, l), 0.0); let vh = max(dot(v, h), 0.0);
  let d = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  let f = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  let vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  return d * f * vis * nl;
}
fn ggxSpec(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f { return ggxA2(n, v, l, specA2(rough, n), f0); }
`;
