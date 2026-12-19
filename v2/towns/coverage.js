// The joined (air) mask carries a conservative bit per 128 m square. Prefer a false
// positive to missing even a faint edge. Outside the box and for larger pixel
// footprints the shader always consults the original rasters.
export const COVER = Object.freeze({ x: -32768, z: -49152, step: 128, side: 512, fp: 16 });
export const COVER_WORDS = COVER.side * COVER.side / 32;

// Every nonzero mip texel descends from at least one nonzero base texel (the
// pyramid averages 2x2 children). For footprint < fp the largest sampled mip
// has pitch <= max(cell, 2*fp). Two pitches cover both the bilinear footprint
// and the level-zero cubic. Use whole word groups for the empty-space scan.
export function markCoverage(bits, bytes, raster) {
  const { x, z, step, side, fp } = COVER;
  const { x0, z0, cell, w, h, ch, offs } = raster;
  const halo = 2 * Math.max(cell, 2 * fp) + 1;
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset + offs[0], Math.ceil(w * h * ch / 4));
  const stride = 4 / ch;
  for (let j = 0; j < h; j++) {
    const a = Math.max(0, Math.floor((z0 + j * cell - halo - z) / step));
    const b = Math.min(side - 1, Math.floor((z0 + (j + 1) * cell + halo - z) / step));
    const end = Math.ceil((j + 1) * w / stride);
    for (let i = Math.floor(j * w / stride); i < end; i += 8) {
      const stop = Math.min(i + 8, end);
      let k = i;
      while (k < stop && !words[k]) k++;
      if (k === stop) continue;
      const left = Math.max(0, Math.floor((x0 + (i * stride - j * w) * cell - halo - x) / step));
      const right = Math.min(side - 1, Math.floor((x0 + (stop * stride - j * w) * cell + halo - x) / step));
      for (let v = a; v <= b; v++) for (let u = left; u <= right; u++) bits[(v * side + u) >>> 5] |= 1 << (u & 31);
    }
  }
}
