// The air drape's tiles hold straight colour and their alpha in its own lossless plane (tools/ground/build_drape.py save_tile); the
// GPU's copy is premultiplied, so a tier's bilinear reads and its mips never mix in an unlanded neighbour's black. The decode goes
// through a 2D canvas (terrain/ground-worker.js), which keeps colour premultiplied in 8 bits and hands it back divided: this multiplies
// it out again, so each texel is its colour times its alpha rounded once.
//   data: RGBA bytes, in place → data
export function premultiply(data) {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 255) continue;
    data[i] = Math.round(data[i] * a / 255); data[i + 1] = Math.round(data[i + 1] * a / 255); data[i + 2] = Math.round(data[i + 2] * a / 255);
  }
  return data;
}
