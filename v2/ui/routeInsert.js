// Where a new stop goes in a route (the live chart's Add stop): the place before the destination that adds the fewest metres.
// The route is [w0, w1, ..., dest]; the boat sails from `boat` to w[lo] (lo: the active leg while sailing, 0 while planned), then on.
// Inserting at index i puts the stop before w[i]: its cost is |a→p| + |p→w[i]| − |a→w[i]|, where a is the boat for i = lo, else w[i−1].
//   cheapestInsert({ x, z }, [{ x, z }, ...], { x, z }, lo) → index (lo .. route.length − 1), or −1 for an empty route
export function cheapestInsert(boat, route, p, lo = 0) {
  const d = (u, v) => Math.hypot(u.x - v.x, u.z - v.z);
  let best = Infinity, at = -1;
  for (let i = Math.max(0, lo); i < route.length; i++) {
    const a = (i === lo || i === 0 ? boat : route[i - 1]) ?? p, c = d(a, p) + d(p, route[i]) - d(a, route[i]);
    if (c < best) { best = c; at = i; }
  }
  return at;
}
