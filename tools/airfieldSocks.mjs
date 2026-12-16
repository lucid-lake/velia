// The airfield's windsocks for the landmarks' bake (tools/v2-landmarks-bake.mjs): one by each threshold of Lake Tahoe Airport's
// runway on the open east side (v2/sim/glider/airfield.js AIRFIELD.socks), each a flag site in the bake's flag rows and its pole,
// flown by the one wind like the shore's flags. A tall mast and a long orange pennant; its foot sunk sinkM, so the pole meets the
// ground the page's finer level draws.
//   airfieldSockFlags(heightAt) → [{ name, x, y, z, h, shape, col, L, H }]   the bake's flag sites
import { AIRFIELD, onRunway } from '../v2/sim/glider/airfield.js';

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
export const FIELD_SOCK = Object.freeze({ h: 6.4, shape: 'pennant', col: 0xe0712c, L: 3.4, H: 0.9, sinkM: 0.4 });

export function airfieldSockFlags(heightAt) {
  const ground = (x, z) => Math.max(0, heightAt(x, z)), { sinkM, ...sock } = FIELD_SOCK;
  return AIRFIELD.socks.map(([along, across], k) => {
    const [x, z] = onRunway(along, across);
    return { name: `windsock-airfield-${k ? 'north' : 'south'}`, x: r3(x), z: r3(z), y: r3(ground(x, z) - sinkM), ...sock };
  });
}
