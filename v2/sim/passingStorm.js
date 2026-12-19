// One opportunity per visit. Count visible play time for discovery, then let the
// normal scene clock drive the entire cell, including its retreat and rainbow.
import { dirOf, fromDegOf, hash } from '../../src/sim/weather/stormArc.js';

const SEEN = 'velia.stormSeen.v1';
const winds = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

export function createPassingStorm({ storm, sky, flags, seed, storage }) {
  if (sky.chosen || flags.storms != null || flags.headless != null || flags.filmui ||
      flags.testclock || flags.golden || flags.airscene || flags.wlook) return null;
  let seen = false;
  try { seen = storage?.getItem(SEEN) === '1'; } catch { /* private browsing */ }
  if (seen && hash(seed, 1, 7) >= 0.4) return null;
  let remaining = seen ? 100 + 80 * hash(seed, 2, 7) : 38 + 17 * hash(seed, 2, 7);
  let owned = null, warned = false, done = false;
  return function step(dt, hour, visible, reserved, announce) {
    if (done) return;
    if (sky.chosen || (owned && storm.state !== owned)) { done = true; return; }
    if (reserved || sky.menu.held) {
      if (owned) { storm.stop(); done = true; }
      return;
    }
    if (!visible) return;
    if (!owned) {
      if (storm.running || hour < 12 || hour >= 19.75) return;
      remaining -= dt;
      if (remaining <= 0) owned = storm.start({ s0: 22, easeS: 6 });
      return;
    }
    const { s, rain } = storm.info;
    if (!warned && s >= 80 && s < 105) {
      warned = true;
      const from = winds[Math.round(fromDegOf(dirOf(owned)) / 45) % 8];
      announce(`Thunderheads building to the ${from}.`);
    }
    if (!seen && rain > 0.25 && s < 210) {
      seen = true;
      try { storage?.setItem(SEEN, '1'); } catch { /* session only */ }
    }
  };
}
