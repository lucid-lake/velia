// Where Tessie rises for the menu's and the chart's entries: abeam of the boat in deep water (12 m, 8 m along her first
// 50 m), swimming the boat's way. A start over a shallow flat (Sand Harbor's) has no deep water abeam: then the nearest 12 m
// water on any bearing out to 500 m (her dives keep their depth; the start no longer has to), before the 60 m fallback.
export function spotBy(s, depthAt, offM) {
  for (const R of [offM, 120, 180, 100, 220]) for (const sg of [1, -1]) {
    const a = s.heading + sg * Math.PI / 2, x = s.x + Math.sin(a) * R, z = s.z - Math.cos(a) * R;
    if (depthAt(x, z) < 12) continue;
    let ok = true; for (let k = 10; k <= 50 && ok; k += 10) ok = depthAt(x + Math.sin(s.heading) * k, z - Math.cos(s.heading) * k) >= 8;
    if (ok) return { x, z, heading: s.heading };
  }
  for (const R of [260, 320, 400, 500]) for (let b = 0; b < 360; b += 30) {
    const a = s.heading + b * Math.PI / 180, x = s.x + Math.sin(a) * R, z = s.z - Math.cos(a) * R;
    if (depthAt(x, z) >= 12 && depthAt(x + Math.sin(s.heading) * 30, z - Math.cos(s.heading) * 30) >= 8) return { x, z, heading: s.heading };
  }
  return { x: s.x + Math.sin(s.heading + Math.PI / 2) * 60, z: s.z - Math.cos(s.heading + Math.PI / 2) * 60, heading: s.heading };
}
