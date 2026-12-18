// Detail for the close rental shell. Append to its existing indexed draw
// at load time so the mirror and distant core keep their original cost.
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

// KYB1 uses local indices per part. Insert before the next part and shift
// its two offsets. The source bytes and the rig's part boundaries stay intact.
export function outfitKayak({ json, vertexBytes, indices }) {
  const { vertexStride: stride, posRange, identitySlot } = json;
  const shell = json.parts.find(p => p.name === 'kayakNear');
  const mesh = hardware(), count = mesh.length / VF;
  if (stride !== 24 || shell.vertexCount + count > 65536) throw new Error('Unsupported kayak detail layout');
  const vo = (shell.firstVertex + shell.vertexCount) * stride, io = shell.firstIndex + shell.indexCount;
  const bytes = new Uint8Array(vertexBytes.byteLength + count * stride);
  bytes.set(new Uint8Array(vertexBytes, 0, vo));
  bytes.set(new Uint8Array(vertexBytes, vo), vo + count * stride);
  const view = new DataView(bytes.buffer, vo, count * stride);
  const ids = new Uint16Array(indices.length + count);
  ids.set(indices.subarray(0, io));
  ids.set(indices.subarray(io), io + count);
  for (let i = 0; i < count; i++) {
    const o = i * stride, j = i * VF;
    for (let k = 0; k < 3; k++) {
      view.setInt16(o + 2 * k, Math.round(mesh[j + k] * 32767 / posRange), true);
      view.setInt8(o + 8 + k, Math.round(mesh[j + 3 + k] * 127));
    }
    view.setUint8(o + 12, identitySlot);
    view.setUint8(o + 16, 255);
    view.setUint8(o + 20, mesh[j + 6]);
    ids[io + i] = shell.vertexCount + i;
  }
  const parts = json.parts.map(p => p === shell
    ? { ...p, vertexCount: p.vertexCount + count, indexCount: p.indexCount + count }
    : { ...p, firstVertex: p.firstVertex + (p.firstVertex >= vo / stride ? count : 0),
      firstIndex: p.firstIndex + (p.firstIndex >= io ? count : 0) });
  return { vertexBytes: bytes.buffer, indices: ids, parts };
}
