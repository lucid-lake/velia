// The trees' seeded random numbers: a multiply-with-carry generator in 32-bit integer maths, so a seed gives the same
// tree on every load and in every engine. Plain JS, no DOM.
// Ported from ez-tree, https://github.com/dgreenheck/ez-tree, commit dcf309bd, src/lib/rng.js (a class there, a closure
// here). MIT License, Copyright (c) 2024 Daniel Greenheck; the full notice: LICENSES/ez-tree-MIT.txt.

// rng(seed) → r(max = 1, min = 0): a number in [min, max)
export function rng(seed) {
  let w = (123456789 + seed) & 0xffffffff, z = (987654321 - seed) & 0xffffffff;
  return (max = 1, min = 0) => {
    z = (36969 * (z & 65535) + (z >> 16)) & 0xffffffff;
    w = (18000 * (w & 65535) + (w >> 16)) & 0xffffffff;
    return (max - min) * ((((z << 16) + (w & 65535)) >>> 0) / 4294967296) + min;
  };
}
