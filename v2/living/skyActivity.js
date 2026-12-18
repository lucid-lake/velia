// The tour plug-in hosts the living clock. Keep its location private to this
// adapter so the launch, navigation and wake systems consume the same scene.
import { balloon, DAWN } from '../sim/balloon.js';

export const skyOf = plugins => plugins.get('heli')?.traffic ?? null;
export const tenderOf = plugins => skyOf(plugins)?.balloon ?? null;

const departures = [
  { startX: 12897, startZ: -553, x: 12690, z: -869, exitM: 52 },
  { startX: 11800, startZ: -875, x: 11942, z: -724, exitM: 0 },
];
const distance = (p, site) => Math.hypot(p.x - site.startX, p.z - site.startZ);

function lakeConditions(c, site) {
  let marks = [], last = -Infinity;
  function blocked(x, z, radius) {
    const now = c.B.t ?? c.clock.t;
    if (now - last > .5 || now < last) {
      marks = c.plugins.get('kayaks')?.fleet?.marks?.() ?? [];
      last = now;
    }
    const near = q => Math.hypot(q.x - x, q.z - z) < radius;
    if (near(c.B.state) || marks.some(near)) return true;
    for (const q of c.plugins.get('power')?.sim?.live ?? []) if (near(q)) return true;
    for (const q of c.plugins.get('busy')?.liveBoats ?? []) if (near(q.phys.state)) return true;
    return false;
  }
  return {
    x: site.x, z: site.z, blocked,
    depth: (x, z) => -c.terrain.field.height(x, z),
    waves: (x, z) => c.water.heightAt(x, z),
    rate: () => (c.clock.rate ?? 0) * (c.P.speed ?? 1),
    wet: (x, z) => c.storm?.air?.rainAt(x, z) > .04,
    wind(x, z, y = 0) {
      const w = c.windField.sample(x, z, c.B.t ?? 0), a = c.weatherWind?.aloft ?? w;
      const mix = Math.min(.22, y / 250);
      return { vx: w.vx + (a.vx - w.vx) * mix, vz: w.vz + (a.vz - w.vz) * mix };
    },
  };
}

export function createSkyActivity(lite) {
  let flight = null, site = null, sortie = null, enabled = true;
  return {
    lite,
    get enabled() { return enabled; },
    get flight() { return flight; },
    get balloon() { return sortie?.state ?? null; },
    setEnabled(on) {
      enabled = on;
      if (!on) flight = site = sortie = null;
    },
    wings(id, mesh, peers) {
      if (enabled) flight = { id, mesh, peers };
    },
    clear() { flight = null; },
    step(c, dt) {
      if (!enabled) return;
      const hour = c.clock.hour;
      // A time cut out of the operating window retires the sortie. A later
      // visit to dawn gets a fresh forecast and the current departure site.
      if (hour < DAWN.open || hour >= DAWN.close) {
        site = sortie = null;
        return;
      }
      const boat = c.B?.state;
      if (!boat || c.regatta?.on) return;
      if (!sortie) {
        if (hour > DAWN.lastLaunch) return;
        site ??= departures.find(d => distance(boat, d) < 360);
        if (!site) return;
        // The berth camera looks straight down until the pilot clears the dock.
        if (distance(boat, site) < site.exitM && !c.plugins.get('glider')?.play?.active) return;
        sortie = balloon(lakeConditions(c, site));
      }
      sortie.step(dt, hour);
    },
    snapshot() {
      const peers = flight?.peers.map(p => ({ ...p.pose, on: p.on, state: p.state })) ?? [];
      return { peers, balloon: sortie?.state.phase };
    },
  };
}
