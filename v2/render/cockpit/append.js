// Appending geometry to a parsed cockpit asset (asset.js parseCockpit), pure: the planar vertex streams are re-laid for the new count
// (each stream contiguous, 4-aligned, as the bake lays them), the index buffer grows, and each part adds a draw or replaces an existing draw in place.
//   appendParts(a, parts) → the number of vertices added
//   parts: [{ node, mat, p: [x,y,z,…], n: [x,y,z,…] (unit), uv?: [u,v,…], sh?: [a,b,c,…], i: [local indices] }]
const SH0 = [0, 0.2, 0.35];   // the sh attribute where the geometry has none (asset.js note)

export function appendParts(a, parts) {
  const { json } = a;
  const n0 = json.layout.vertexCount, i0 = a.indices.length;
  const nv = parts.reduce((t, g) => t + g.p.length / 3, 0), ni = parts.reduce((t, g) => t + g.i.length, 0);
  const n1 = n0 + nv, streams = json.layout.streams, bytes = { float32x3: 12, float32x2: 8, snorm8x4: 4 };
  let off = 0; const lay = streams.map((st) => { const o = off; off += Math.ceil((bytes[st.format] * n1) / 4) * 4; return { ...st, offset: o, stride: bytes[st.format] }; });
  const vb = new ArrayBuffer(off), old = a.vertices;
  for (let k = 0; k < streams.length; k++) new Uint8Array(vb, lay[k].offset, bytes[streams[k].format] * n0).set(new Uint8Array(old, streams[k].offset, bytes[streams[k].format] * n0));
  const view = (st) => (st.format.startsWith('float32') ? new Float32Array(vb, st.offset, n1 * (st.format.endsWith('x3') ? 3 : 2)) : new Int8Array(vb, st.offset, n1 * 4));
  const S = Object.fromEntries(lay.map((st) => [st.name, view(st)]));
  const ix = new Uint32Array(i0 + ni); ix.set(a.indices);
  let v = n0, k = i0;
  for (const g of parts) {
    const vfirst = v, first = k;
    for (let j = 0; j < g.p.length / 3; j++, v++) {
      S.position.set(g.p.slice(3 * j, 3 * j + 3), 3 * v);
      S.normal.set([Math.round(127 * g.n[3 * j]), Math.round(127 * g.n[3 * j + 1]), Math.round(127 * g.n[3 * j + 2]), 0], 4 * v);
      if (S.uv) S.uv.set(g.uv?.length ? g.uv.slice(2 * j, 2 * j + 2) : [0, 0], 2 * v);
      if (S.sh) S.sh.set(g.sh?.length ? g.sh.slice(3 * j, 3 * j + 3) : SH0, 3 * v);
    }
    for (const q of g.i) ix[k++] = vfirst + q;
    const mesh = { node: g.node, mat: g.mat, first, count: g.i.length, renderOrder: 0, vfirst, vcount: g.p.length / 3 };
    if (g.replace) Object.assign(g.replace, mesh);
    else json.meshes.push(mesh);
  }
  json.layout = { ...json.layout, vertexCount: n1, streams: lay };
  a.vertices = vb; a.indices = ix; a.streams = S;
  return nv;
}
