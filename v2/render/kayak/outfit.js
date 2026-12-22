// Detail for the close rental shell. Append to its existing indexed draw
// at load time so the mirror and distant core keep their original cost.
import { headwear } from './headwear.js';
import { builder, VF } from '../tourBoatMesh.js';
import { CLASSES as C } from './asset.js';

function hardware() {
  const b = builder();
  // Recessed fore hatch with a rubber surround and transverse lift tab.
  const ring = (r, y) => Array.from({ length: 21 }, (_, i) => {
    const a = i * Math.PI / 10, dz = Math.sin(a) * r;
    return [Math.cos(a) * r, y - 0.14 * dz, -1.287 + dz];
  });
  b.loft([ring(0.132, 0.389).slice(1), ring(0.127, 0.441).slice(1)], C.kayak_nylon, { capEnd: true });
  b.tube(ring(0.117, 0.443), 0.007, 4, C.kayak_seat_frame);
  b.box(-0.034, 0.44, -1.303, 0.034, 0.456, -1.271, C.kayak_seat_frame);
  // Foam seat edging and the adjustable straps behind the paddler.
  for (const side of [-1, 1]) {
    const x = side * 0.179;
    b.tube([[x, 0.164, 0.025], [x, 0.158, 0.29], [x, 0.212, 0.37],
      [x, 0.468, 0.445], [x * 0.8, 0.495, 0.451]], 0.012, 5, C.kayak_seat_frame);
    b.tube([[x, 0.434, 0.444], [side * 0.25, 0.364, 0.535], [side * 0.3, 0.316, 0.63]], 0.011, 4, C.kayak_nylon);
    // Low-profile slide tracks on the forward rails with inset end stops.
    const a = side * 0.256;
    b.tube([[a, 0.338, -0.61], [a, 0.328, -0.45], [a, 0.315, -0.26]], 0.014, 5, C.kayak_seat_frame);
    for (const [z, y] of [[-0.61, 0.338], [-0.26, 0.315]])
      b.cyl([a, y - 0.027, z], [a, y + 0.017, z], 0.022, 6, C.kayak_nylon, { cap: true });
  }
  return b.v;
}

// KYB1 indices are local to each part. Append close geometry in one pass.
// Keep the original draw range on figures shared with pilots and paddlers.
// Sailors can draw through dressedCount without a second draw or extra rig.
export function outfitKayak({ json, vertexBytes, indices }, wardrobe = false) {
  const { vertexStride: stride, posRange, identitySlot } = json;
  const extra = { kayakNear: hardware() };
  if (wardrobe) for (const sex of ['male', 'female']) extra[sex] = headwear(sex);
  const count = Object.values(extra).reduce((sum, m) => sum + m.length / VF, 0);
  const bytes = new Uint8Array(vertexBytes.byteLength + count * stride);
  const view = new DataView(bytes.buffer);
  const ids = new Uint16Array(indices.length + count);
  let added = 0;
  const parts = json.parts.map(p => {
    const firstVertex = p.firstVertex + added, firstIndex = p.firstIndex + added;
    bytes.set(new Uint8Array(vertexBytes, p.firstVertex * stride, p.vertexCount * stride), firstVertex * stride);
    ids.set(indices.subarray(p.firstIndex, p.firstIndex + p.indexCount), firstIndex);
    const out = { ...p, firstVertex, firstIndex };
    const mesh = extra[p.name];
    if (!mesh) return out;
    const n = mesh.length / VF, shell = p.name === 'kayakNear';
    const slot = shell ? identitySlot : json.bones.indexOf('Head');
    if (stride !== 24 || p.vertexCount + n > 65536 || slot < 0) throw new Error('Unsupported kayak detail layout');
    for (let i = 0; i < n; i++) {
      const o = (firstVertex + p.vertexCount + i) * stride, j = i * VF;
      for (let k = 0; k < 3; k++) {
        view.setInt16(o + 2 * k, Math.round(mesh[j + k] * 32767 / posRange), true);
        view.setInt8(o + 8 + k, Math.round(mesh[j + 3 + k] * 127));
      }
      view.setUint8(o + 12, slot);
      view.setUint8(o + 16, 255);
      view.setUint8(o + 20, mesh[j + 6]);
      ids[firstIndex + p.indexCount + i] = p.vertexCount + i;
    }
    added += n;
    out.vertexCount += n;
    if (shell) out.indexCount += n;
    else out.dressedCount = p.indexCount + n;
    return out;
  });
  return { vertexBytes: bytes.buffer, indices: ids, parts };
}
