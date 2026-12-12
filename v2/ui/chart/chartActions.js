// The live chart's default service calls behind its actions (liveChart.js act; a caller's own actions override them), and her
// track's jumps (her line breaks there). liveChart.js re-exports them.
import { nearestStart } from './chartModel.js';

// the default service calls behind the four actions; mode() reads where the chart is open
// two track points further apart than she can sail between samples (a point every 1.5 s, thinned to one per 20 m): a jump, not a passage
export const TRACK_JUMP_M = 250;
export const trackJump = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) > TRACK_JUMP_M;

export function chartActions(services, mode = () => 'play') {
  const get = (n) => services?.get?.(n) ?? null;
  const spot = (row, aim) => (row.kind === 'water' || !aim ? { x: row.x, z: row.z } : { ...aim, name: row.name });   // a place: the water by it (its aim)
  return {
    async sail(row) {
      const s = get('birthplace');
      if (!s) return { ok: false, why: 'unknown' };
      if (mode() === 'entrance') return s.pick(row.ref) ? { ok: true, picked: row.ref } : { ok: false, why: 'unknown' };
      return (await s.moveTo(row.ref)) ?? { ok: false, why: 'unknown' };
    },
    // the entrance (no boat yet): the start nearest the spot, picked and started as Sail from here; the chart keeps the spot as its one
    // pending destination, and the map screen runs Sail here to it once she is in play (mapScreen.js takeDest)
    async startNear(row, aim) {
      const s = get('birthplace'), b = nearestStart(s?.list?.() ?? [], aim ?? row);
      if (!b) return { ok: false, why: 'unknown' };
      const r = await this.sail({ id: `bp-${b.id}`, ref: b.id, kind: 'birthplace' });
      return r?.ok ? { ...r, ok: true, picked: b.id } : (r ?? { ok: false, why: 'unknown' });
    },
    target(row, aim) { const t = get('chartTarget'); return t?.set ? (t.set({ ...aim, name: row.name }) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    anchor(row, aim) { const t = get('chartTarget'); return t?.anchor ? (t.anchor({ ...aim, name: row.name }) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    async raceHere(row) { const f = get('raceHere'); return f ? ((await f(row.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },   // a place race's pin: the page's raceHere(id) → R.racePlace(id)
    // Tessie's lens: "Dive in here" on a deep start (her way in from the chart, at that start)
    async swim(row) { const t = get('tessiePlay'); return t?.fromChart ? ((await t.fromChart(row?.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    // the glider's lens in flight: "Launch here" on a start (the played craft's own move: the boat to that start, a fresh Launch near it)
    launchHere(row) {
      const p = get('played'), t = p?.played ? p.get?.(p.as) : null;
      return t?.fromStart ? t.fromStart(row?.ref) : { ok: false, why: 'unknown' };
    },
    // the boat's card while another is played: Tessie's own way back (her glide), else the activity switch's (T's: the glider)
    backToBoat() {
      const t = get('tessiePlay');
      if (t?.active && t.back) { t.back(); return { ok: true }; }
      const a = get('activities');
      if (a?.leave && get('played')?.played) { a.leave(); return { ok: true }; }
      if (!t?.back) return { ok: false, why: 'unknown' };
      t.back(); return { ok: true };
    },
    async beTessie(row) { const t = get('tessiePlay'); return t?.fromChart ? ((await t.fromChart(row?.ref)) ?? { ok: true }) : { ok: false, why: 'unknown' }; },   // play as Tessie: the veil, the boat moved to the flagged pin's water, then you are her there
    race() { const c = get('chart')?.course; if (!c?.lay) return { ok: false, why: 'unknown' }; c.lay('windward-leeward'); return { ok: true }; },
    // the open water's card (sail.js's chartTarget: the checks and their plain refusals are its own)
    // Sail here (the chart's routing): the target and the pilot on it at once, the chart left open (sail.js chartTarget.sailHere)
    sailHere(row, aim) { const t = get('chartTarget'); const p = row.kind === 'water' ? { x: row.x, z: row.z } : { ...aim, name: row.name }; return t?.sailHere ? (t.sailHere(p) ?? { ok: true }) : { ok: false, why: 'unknown' }; },
    waterTarget(row) { const t = get('chartTarget'); return t?.setWater ? t.setWater({ x: row.x, z: row.z }) : { ok: false, why: 'unknown' }; },
    waypoint(row) { const t = get('chartTarget'); return t?.addWaypoint ? t.addWaypoint({ x: row.x, z: row.z }) : { ok: false, why: 'unknown' }; },
    setCourse() { const t = get('chartTarget'); return t?.setCourse ? t.setCourse() : { ok: false, why: 'unknown' }; },
    clearRoute() { const t = get('chartTarget'); return t?.clearRoute ? t.clearRoute() : { ok: false, why: 'unknown' }; },
    // the route, as a road map plans one: stops added, removed, skipped, sailed in turn
    planRoute(row, aim) { const t = get('chartTarget'); return t?.planRoute ? t.planRoute(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    addStop(row, aim) { const t = get('chartTarget'); return t?.addStop ? t.addStop(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    makeDest(row, aim) { const t = get('chartTarget'); return t?.addWaypoint ? t.addWaypoint(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    newDest(row, aim) { const t = get('chartTarget'); return t?.newDestination ? t.newDestination(spot(row, aim)) : { ok: false, why: 'unknown' }; },
    removeStop(row) { const t = get('chartTarget'); return t?.removeStop ? t.removeStop(row.index) : { ok: false, why: 'unknown' }; },
    endRoute() { const t = get('chartTarget'); return t?.endRoute ? t.endRoute() : { ok: false, why: 'unknown' }; },
    legStop(row) { const t = get('chartTarget'); return t?.addStop ? t.addStop({ x: row.x, z: row.z }, row.index) : { ok: false, why: 'unknown' }; },
    skipTo(row) { const t = get('chartTarget'); return t?.skipTo ? t.skipTo(row.index) : { ok: false, why: 'unknown' }; },
    sailRoute() { const t = get('chartTarget'); return t?.sailRoute ? t.sailRoute() : { ok: false, why: 'unknown' }; },
    clearTarget() { const t = get('chartTarget'); return t?.clearTarget ? t.clearTarget() : { ok: false, why: 'unknown' }; },
  };
}
