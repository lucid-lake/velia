// The glider pilots' flying kit for Blender (tools/gliders/build_kit.py): the figure's body (the kayakers' male figure the pilots wear,
// v2/assets/kayak/kayak.kyb.gz: its bind-frame points, normals and triangles) and the kit's edges in that frame (render/gliderPilot.js:
// the jacket's cuffs where the sleeves end, the gloves' cuffs over them), and the packer that turns Blender's shells into the game's
// skinned vertices (each shell point weighted to the figure's bones as the body point under it is, so the kit rides the pose).
//   kitSpec() → Promise<{ consts, body: { p, n, skin, tri } }>   (p, n: flat [x, y, z] lists, bind frame, m; skin: 1 where the point is the
//     body's own skin, 0 its buoyancy aid, hair, eyes, shoes; tri: flat index triples)
//   packKit(spec body source, shells) → Uint8Array: the pilot-kit.bin file (render/gliderPilot.js KIT_FILE reads it)
//     shells (Blender's): { p, n, src, cls, tri }: each kit point, its normal, the body point under it, its kit code (KIT_CODE), the triangles
import { readFileSync } from 'node:fs';
import { parseKayakAsset, CLASSES } from '../../v2/render/kayak/asset.js';
import { PILOT_LOOK, GLOVE, KIT_FILE } from '../../v2/render/gliderPilot.js';

const ASSET = new URL('../../v2/assets/kayak/kayak.kyb.gz', import.meta.url);
const r5 = (x) => Math.round(x * 1e5) / 1e5;

async function body() {
  const a = await parseKayakAsset(readFileSync(ASSET)), part = a.json.parts.find((q) => q.name === PILOT_LOOK.o.sex);
  const p = [], n = [], skin = [], tri = [];
  for (let i = 0; i < part.vertexCount; i++) { const v = a.vertices.vertex(part.firstVertex + i); p.push(...v.p.map(r5)); n.push(...v.n.map(r5)); skin.push(v.cls === CLASSES.paddler_body ? 1 : 0); }
  for (let k = 0; k < part.indexCount; k++) tri.push(a.indices[part.firstIndex + k]);
  return { a, part, p, n, skin, tri };
}

export async function kitSpec() {
  const { p, n, skin, tri } = await body();
  return { consts: { cuff: PILOT_LOOK.cut.cuff, glove: { y: GLOVE.y, over: GLOVE.over }, hem: KIT_FILE.hem, neck: KIT_FILE.neck }, body: { p, n, skin, tri } };
}

// the shells as the game's skin vertices (render/kayak/asset.js's 24 B form): the position and the normal Blender made, the body point's
// bones and weights, the body's class with the kit's own colour bytes (the jacket: all top garment; a glove: the body point's own, so
// the shader's glove rule paints it), after a 12 B head: 'KIT1', the vertex count, the index count
export async function packKit(sh) {
  const { a, part } = await body(), R = a.json.posRange, stride = a.json.vertexStride, src = new Uint8Array(a.vertexBytes);
  const nv = sh.p.length / 3, ni = sh.tri.length, head = 12, vb = nv * stride, out = new Uint8Array(head + vb + ni * 2 + ((ni * 2) % 4));
  const dv = new DataView(out.buffer);
  out.set([75, 73, 84, 49], 0); dv.setUint32(4, nv, true); dv.setUint32(8, ni, true);
  const s16 = (x) => Math.max(-32767, Math.min(32767, Math.round(x / R * 32767))), s8 = (x) => Math.max(-127, Math.min(127, Math.round(x * 127)));
  for (let i = 0; i < nv; i++) {
    const o = head + i * stride, so = (part.firstVertex + sh.src[i]) * stride;
    for (let c = 0; c < 3; c++) { dv.setInt16(o + c * 2, s16(sh.p[i * 3 + c]), true); dv.setInt8(o + 8 + c, s8(sh.n[i * 3 + c])); }
    out.set(src.subarray(so + 12, so + 24), o + 12);   // the bones, the weights, the class bytes
    if (sh.cls[i] === KIT_FILE.code.jacket) out.set([255, 0, 0], o + 21);
  }
  for (let k = 0; k < ni; k++) dv.setUint16(head + vb + k * 2, sh.tri[k], true);
  return out;
}
