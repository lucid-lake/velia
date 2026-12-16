// The paraglider's pilot as the game seats it (render/paraMesh.js seatedTargets(0) on the kayakers' figure the pilots wear, posed by
// render/figureRig.js as render/gliderPilot.js poses it, its trousers and sleeves standing off the skin as the kayakers' skin shader
// puffs them, render/kayaks.js kitPuffM and kitBridgeM), in the craft's frame: what the harness is fitted round (the leg loops hug
// each thigh's own section; the seat clears the thighs and the calves).
//   const F = await seatedFigure()
//   F.tris                       the posed triangles of its skin and shoes ([[x, y, z] × 3], m; the buoyancy aid, the hair and the
//                                cap the pilot's shader leaves out)
//   F.kit                        the flying kit's posed triangles over it (render/gliderPilot.js KIT_FILE: the jacket and the gloves)
//   F.section(z) → [[[x, y], [x, y]], …]   the figure's outline cut across at z (its segments)
//   F.ring(c, z, n) → [r, …]      how far out from c ([x, y], inside a limb) its outline lies along n rays (the first along +x, then
//                                 counter-clockwise toward +y): the nearest edge on c's side of the body's middle
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../../v2/render/kayak/asset.js';
import { createClips } from '../../v2/sim/kayak-clip.js';
import { createFigureRig } from '../../v2/render/figureRig.js';
import { PILOT_LOOK, parseKit } from '../../v2/render/gliderPilot.js';
import { kitPuffM, kitBridgeM, kitWeights } from '../../v2/render/kayaks.js';
import { seatedTargets } from '../../v2/render/paraMesh.js';

const ASSET = new URL('../../v2/assets/kayak/kayak.kyb.gz', import.meta.url), KIT = new URL('../../v2/assets/gliders/pilot-kit.bin', import.meta.url);
let F = null;

export async function seatedFigure() {
  if (F) return F;
  const a = await parseKayakAsset(readFileSync(ASSET)), sex = PILOT_LOOK.o.sex, part = a.json.parts.find((q) => q.name === sex);
  const rig = createFigureRig(a.json, createClips(a)), pal = new Float32Array(a.json.slots * 12);
  rig.pose(sex, seatedTargets(0), pal, 0);
  const skin = (p, j, w) => { const o = [0, 0, 0]; for (let q = 0; q < 4; q++) { if (!w[q]) continue; const b = j[q] * 12; for (let r = 0; r < 3; r++) o[r] += w[q] * (pal[b + r * 4] * p[0] + pal[b + r * 4 + 1] * p[1] + pal[b + r * 4 + 2] * p[2] + pal[b + r * 4 + 3]); } return o; };
  const P = [], drawn = [], { shirtHem, cuff, hem, knee } = PILOT_LOOK.cut, cut = [shirtHem, cuff, hem, knee];
  for (let i = 0; i < part.vertexCount; i++) {
    const { p, n, j, w, cls, c } = a.vertices.vertex(part.firstVertex + i), body = cls === CLASSES.paddler_body;
    const puff = body ? kitPuffM(p, c[2], kitWeights(j, w), cut) : 0, bz = body ? kitBridgeM(p) : 0, l = Math.hypot(...n) || 1;
    drawn.push(body || cls === CLASSES.paddler_shoe_l); P.push(skin([p[0] + n[0] / l * puff, p[1] + n[1] / l * puff, p[2] + n[2] / l * puff + bz], j, w));
  }
  const tris = [];
  for (let k = 0; k < part.indexCount; k += 3) { const t = [0, 1, 2].map((q) => a.indices[part.firstIndex + k + q]); if (t.every((i) => drawn[i])) tris.push(t.map((i) => P[i])); }
  const k = parseKit(readFileSync(KIT)), dv = new DataView(k.vertexBytes.buffer), R = a.json.posRange, K = [];
  for (let i = 0; i < k.vertexCount; i++) {
    const o = i * 24, c = (q) => dv.getInt16(o + q * 2, true) / 32767 * R;
    K.push(skin([c(0), c(1), c(2)], [0, 1, 2, 3].map((q) => dv.getUint8(o + 12 + q)), [0, 1, 2, 3].map((q) => dv.getUint8(o + 16 + q) / 255)));
  }
  const kit = []; for (let t = 0; t < k.indexCount; t += 3) kit.push([0, 1, 2].map((q) => K[k.indices[t + q]]));
  const section = (z) => {
    const out = [];
    for (const t of tris) {
      const s = [];
      for (let e = 0; e < 3; e++) { const A = t[e], B = t[(e + 1) % 3]; if ((A[2] - z) * (B[2] - z) < 0) { const f = (z - A[2]) / (B[2] - A[2]); s.push([A[0] + f * (B[0] - A[0]), A[1] + f * (B[1] - A[1])]); } }
      if (s.length === 2) out.push(s);
    }
    return out;
  };
  const ring = (c, z, n) => {
    const S = section(z).filter(([A, B]) => (A[0] + B[0]) * c[0] > 0);
    return Array.from({ length: n }, (_, i) => {
      const th = 2 * Math.PI * i / n, d = [Math.cos(th), Math.sin(th)]; let near = Infinity;
      for (const [A, B] of S) {
        const e = [B[0] - A[0], B[1] - A[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) continue;
        const q = [A[0] - c[0], A[1] - c[1]], t = (q[0] * e[1] - q[1] * e[0]) / den, u = (q[0] * d[1] - q[1] * d[0]) / den;
        if (t > 0 && u >= 0 && u <= 1) near = Math.min(near, t);
      }
      return near;
    });
  };
  return (F = { tris, kit, section, ring });
}
