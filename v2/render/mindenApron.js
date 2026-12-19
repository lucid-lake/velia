// Scenic west ramp. Dimensions in metres. The tie-downs and tenants are
// illustrative, with the long clear lane on the runway side.
export function mindenApron({ box, slab }) {
  const E = Math.PI / 2, concrete = 0xa09d94, paint = 0xe6b854;
  const zinc = [0xaaa9a2, 0x476055, 0xbcb8ae, 0x5d7567, 0x9da2a1];
  // A pair of overlapping footprints keeps a contact edge under the
  // eaves even when the light is coming straight down.
  function hangar(x, z, span, depth, high, i) {
    const a = high ? 0 : E, h = high ? 9 : 5.2;
    const front = (forward, along) => [
      x + Math.cos(a) * forward + Math.sin(a) * along,
      z + Math.sin(a) * forward - Math.cos(a) * along,
    ];
    const part = (f, y, length, width, height, colour, along = 0) => {
      const [px, pz] = front(f, along);
      box(px, pz, y, a, length, width, height, colour);
    };
    const [sx, sz] = front(depth * 0.5 + 8, 0);
    slab(sx, sz, 0.19, a, span + 3, 17, concrete);
    slab(x, z, 0.22, a, span + 5, depth + 5, 0x76736e);
    slab(x, z, 0.25, a, span + 2, depth + 2, 0x585756);
    part(0, 0.16, span, depth, h, i % 2 ? 0x989387 : 0x858583);
    part(0, h, span + 1, depth + 1, 0.55, zinc[i % zinc.length]);
    slab(x, z, h + 0.61, a, span, 1.3, 0xd0cdc6);
    const bays = high ? 2 : 5;
    for (let b = 0; b < bays; b++) {
      const pitch = span / bays, along = (b - (bays - 1) / 2) * pitch;
      part(depth / 2, 0.28, pitch - 1.7, 0.48, h - 1.2, high && b === i % 2 ? 0x343637 : 0x6d7070, along);
      for (const sign of [-1, 1]) {
        const [px, pz] = front(sign * depth * 0.26, along);
        slab(px, pz, h + 0.65, a, 1.9, depth * 0.32, 0xcdd3d1);
      }
      const [px, pz] = front(depth * 0.5 + 9, along);
      slab(px, pz, 0.23, a, 0.32, 12, paint);
    }
    if (high) {
      part(depth / 2, h - 1.1, span, 0.6, 0.8, 0x405870);
      part(0, 0.16, 9, depth * 0.73, 3.8, 0xbab4a5, span / 2 + 4);
      part(0, 3.9, 10, depth * 0.75, 0.45, 0x687582, span / 2 + 4);
    }
  }
  for (let i = 0; i < 3; i++) {
    hangar(29779, -6407 + i * 72, 89, 28, false, i);
    hangar(29894, -6407 + i * 72, 87, 28, false, 5 - i);
  }
  for (let i = 0; i < 4; i++) hangar(29765, -6157 + i * 109, 73, 58, true, i + 3);
  hangar(29872, -6156, 64, 55, true, 1);
  hangar(29872, -5824, 72, 58, true, 4);

  // Glass ships have long tapered panels and a narrow boom. Shorter
  // high wings have a cabin, a broader chord and a painted fin.
  function parked(x, z, heading, sail, accent) {
    const f = Math.sin(heading), g = -Math.cos(heading);
    const pos = (u, v = 0) => [x + u * f - v * g, z + u * g + v * f];
    const span = sail ? 18 : 11, chord = sail ? 0.93 : 1.65;
    const body = sail ? 0.84 : 1.2, wing = sail ? 1 : 1.95, white = 0xf4f2ea;
    slab(x, z, 0.23, heading, chord + 0.55, span, 0x706f6b);
    slab(...pos(-1.1), 0.25, heading, 7.2, body + 0.64, 0x605f5c);
    box(x, z, 0.56, heading, 4.35, body, body * 0.73, white);
    box(...pos(-3.3), 0.72, heading, 3.2, body * 0.43, 0.42, white);
    box(...pos(0.85), 0.53 + body * 0.73, heading, 1.57, body * 0.9, 0.43, 0x344754);
    box(...pos(-4.6), 0.8, heading, 0.88, 0.23, 1.48, accent);
    slab(...pos(-4.6), 2.3, heading, 0.73, 3.1, white);
    box(x, z, wing, heading, chord, span * 0.55, 0.16, white);
    for (const sign of [-1, 1]) {
      slab(...pos(-0.1, sign * span * 0.38), wing + 0.12, heading, chord * 0.7, span * 0.24, white);
      slab(...pos(-0.1, sign * (span / 2 - 0.33)), wing + 0.15, heading, chord * 0.71, 0.66, accent);
    }
  }
  // Glider staging area off the southeast end of runway 30.
  const angle = -Math.PI / 4;
  slab(30804, -4757, 0.155, angle, 148, 53, 0x716d66);
  for (let i = -2; i <= 2; i++) {
    parked(30809 + i * 18, -4762 + i * 18, angle - E, true, 0xb3301f);
  }
  // Service lanes and the small industrial lots west of the field.
  for (let i = 0; i < 6; i++) {
    const x = 29670 - 106 * i;
    slab(x, -6110, 0.14, 0, 735, 9, 0x5c5851);
    for (let j = 0; j < 9; j++) {
      const z = -6420 + j * 77;
      if ((i * 5 + j * 3) % 8 < 2) continue;
      const len = 24 + (i * 23 + j * 19) % 36, wide = 26 + (i * 11 + j * 37) % 45;
      slab(x - 49, z, 0.17, 0, len + 11, 85, 0x817b72);
      box(x - 54, z, 0.18, 0, len, wide, 6, 0x847d71);
      slab(x - 54, z, 6.22, 0, len + 1, wide + 1, zinc[(i + j) % 5]);
      slab(x - 54, z, 6.27, 0, len, 1.1, 0xbeb6aa);
    }
  }
  slab(29400, -6490, 0.15, E, 1240, 12, 0x534f47);
  slab(29400, -5758, 0.15, E, 720, 10, 0x534f47);
  const trims = [0xa23625, 0x2d5686, 0xf3f0e7, 0xc98132];
  for (let i = 0; i < 8; i++) parked(29976, -6412 + i * 26, E + 0.18, true, trims[i % 4]);
  for (let i = 0; i < 7; i++) {
    const z = -6080 + 23 * i;
    for (const x of [29863, 29925]) {
      slab(x, z, 0.2, E, 23, 0.34, 0xc3bfb2);
      slab(x - 11, z, 0.21, 0, 13, 0.36, 0xc3bfb2);
    }
    if (i !== 2) parked(29863, z, E, false, trims[i % 4]);
    if (i !== 0 && i !== 4) parked(29925, z, -E, false, trims[(i + 1) % 4]);
  }
  // Painted taxilanes, open to the parallel taxiway.
  slab(30024, -6065, 0.2, 0, 690, 0.43, paint);
  for (const z of [-6186, -5900, -5740]) slab(29976, z, 0.22, E, 148, 0.43, paint);
  for (let i = 0; i < 9; i++) {
    const x = 29750 + i * 6, z = -5745;
    slab(x, z, 0.2, 0, 5.7, 2.7, 0x65635f);
    box(x, z, 0.41, 0, 4.9, 2, 1.1, trims[i % 4]);
    box(x, z, 1.5, 0, 2.5, 1.9, 0.6, i % 3 ? 0x464b50 : 0xbac0bf);
  }
}
