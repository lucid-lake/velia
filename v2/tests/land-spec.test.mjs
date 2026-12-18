// The ground's sun lobe under the cover's masking (v2/render/sky.js coverMask, the terrain's landSpec call): a ridgelet lit by a low sun
// ahead and seen near edge-on keeps a sheen near its diffuse, not a hairline glint ten times brighter; a face seen and lit from above
// keeps its lobe. Behaviour only: the mask is read at the geometries, the lobe is the WGSL's GGX in plain maths.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coverMask, LAND_LOOK } from '../render/sky.js';

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const DEG = Math.PI / 180;
// landSpec's sun lobe (sky.js WGSL) per unit of the sun's irradiance on the face (eSun = nl): Fresnel × Smith's visibility × GGX D × nl
function sunLobe(n, V, s, rough = LAND_LOOK.rough) {
  const nv = Math.max(dot(n, V), 1e-4), nl = Math.max(dot(n, s), 0), H = norm(V.map((x, i) => x + s[i])), nh = Math.max(dot(n, H), 0), vh = Math.max(dot(V, H), 0);
  const a2 = rough ** 4, dd = nh * nh * (a2 - 1) + 1, D = a2 / (Math.PI * dd * dd);
  const Vis = 0.5 / Math.max(nl * Math.sqrt(a2 + (1 - a2) * nv * nv) + nv * Math.sqrt(a2 + (1 - a2) * nl * nl), 1e-6);
  const F = 0.04 + 0.96 * 2 ** ((-5.55473 * vh - 6.98316) * vh);
  return F * Vis * D * nl;
}

test('a ridgelet toward a low sun, seen near edge-on: its sheen near the ground\'s diffuse, not a glint many times it', () => {
  // the cockpit's golden hour: the sun 4 deg up straight ahead, the eye looking toward it 3 deg down; a ridgelet's flank tilted 20 deg
  // across the line of sight, lit at a few degrees and seen at a few
  const s = norm([0, Math.sin(4 * DEG), -Math.cos(4 * DEG)]), V = norm([0, Math.sin(3 * DEG), Math.cos(3 * DEG)]);
  const n = norm([Math.sin(20 * DEG), Math.cos(20 * DEG), 0]);
  const nv = dot(n, V), nl = dot(n, s), albedo = 0.12, diffuse = albedo * nl / Math.PI;
  assert.ok(nv > 0 && nv < 0.1 && nl > 0 && nl < 0.1, `the geometry: seen at ${nv.toFixed(2)}, lit at ${nl.toFixed(2)}`);
  assert.ok(sunLobe(n, V, s) > 20 * diffuse, 'the bare lobe is the glint (the fault this guards)');
  const masked = sunLobe(n, V, s) * coverMask(nv, nl);
  assert.ok(masked < 2 * diffuse, `masked ${masked.toFixed(4)} vs diffuse ${diffuse.toFixed(4)}`);
});

test('a face seen and lit from high keeps its whole lobe; the mask falls only as the view or the sun grazes', () => {
  // the canopy straight down at noon, a slope from a wing at midday, a face lit from high seen at 30 deg: unmasked
  for (const [nv, nl] of [[1, 1], [1, 0.9], [0.8, 0.8], [0.5, 0.9], [0.9, 0.5]]) assert.equal(coverMask(nv, nl), 1, `seen at ${nv}, lit at ${nl}`);
  let last = 1;
  for (const c of [0.4, 0.3, 0.2, 0.1, 0.02]) { const m = coverMask(c, 0.8); assert.ok(m < last, `falls at ${c}`); last = m; }
  assert.equal(coverMask(0, 0.8), 0);
});
