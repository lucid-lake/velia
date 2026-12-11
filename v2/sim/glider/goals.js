// The glider's light goals: places and feats the world answers, never a score, a timer or a count. Pure; the played glider owns one
// for the page's session (nothing is stored: a reload starts again).
//   const goals = createGoals({ island, ridges })   island { x, z, topM, name }: Fannette (its top m above the lake); ridges: the
//     region rows' walls (regions.js gliderSitesOf ridges: { id, name, path, side })
//   goals.begin()                                    a new flight: its own list of what it did
//   goals.step(dt, w) → [events]   w { x, z, feetM (the feet m above the lake), overM (the feet over the crowns or the ground) }; an
//     event { id: 'island' | 'ridge', name } the frame a goal is met: the island (a pass within GOALS.island.overM over its top and
//     GOALS.island.nearM of its centre; once a flight), a ridge's run (GOALS.ridge.runM of its wall covered within overM of the crowns
//     and nearM of its line, the run broken after breakS out of that band; once a flight); and the day's best height kept
//   goals.land(field)   a clean or run-out landing on an authored field: a place reached (the card already names the beach)
//   goals.line() → the end card's line: the island and the ridge this flight, in one sentence each (null: neither)
//   goals.best   the session's best height (m above the lake, null before a flight)   goals.reached   the places reached this session
//     [{ id, x, z }] (the chart's ticks)
export const GOALS = Object.freeze({
  island: Object.freeze({ overM: 30, nearM: 120 }),
  ridge: Object.freeze({ runM: 1500, overM: 60, nearM: 250, breakS: 5 }),
  max: 2,
});

// the nearest point of a path to (x, z): its distance along the path (m) and off it (m)
function onPath(path, x, z) {
  let best = { s: 0, d: Infinity }, s0 = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, l = Math.sqrt(l2);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), d = Math.hypot(x - ax - vx * t, z - az - vz * t);
    if (d < best.d) best = { s: s0 + t * l, d };
    s0 += l;
  }
  return best;
}

export function createGoals({ island, ridges = [], G = GOALS }) {
  let did = [], best = null;
  const reached = [], runs = ridges.map((r) => ({ r, lo: null, hi: null, out: 0, done: false }));
  const say = (e) => { did.push(e); return e; };
  const mark = (id, x, z) => { if (!reached.some((p) => p.id === id)) reached.push({ id, x, z }); };
  return {
    get best() { return best; },
    get reached() { return reached; },
    begin() { did = []; for (const q of runs) { q.lo = null; q.hi = null; q.out = 0; q.done = false; } },
    step(dt, w) {
      const out = [];
      if (island && !did.some((e) => e.id === 'island')) {
        const over = w.feetM - island.topM;
        if (over >= 0 && over <= G.island.overM && Math.hypot(w.x - island.x, w.z - island.z) <= G.island.nearM) { out.push(say({ id: 'island', name: island.name })); mark('island', island.x, island.z); }
      }
      for (const q of runs) {
        if (q.done) continue;
        const p = onPath(q.r.path, w.x, w.z), inBand = p.d <= G.ridge.nearM && w.overM <= G.ridge.overM;
        // the run: the stretch of the wall covered (from its least to its furthest point along the line), so circling in one place,
        // or back and forth over the same stretch, covers no more than that stretch
        if (inBand) { q.lo = Math.min(q.lo ?? p.s, p.s); q.hi = Math.max(q.hi ?? p.s, p.s); q.out = 0; }
        else if ((q.out += dt) > G.ridge.breakS) { q.lo = null; q.hi = null; }
        if (q.hi != null && q.hi - q.lo >= G.ridge.runM) { q.done = true; const [x, z] = q.r.path[Math.floor(q.r.path.length / 2)]; out.push(say({ id: 'ridge', ridge: q.r.id, name: q.r.name })); mark(q.r.id, x, z); }
      }
      best = Math.max(best ?? -Infinity, w.feetM);
      return out;
    },
    land(field) { if (field) mark(field.id, field.centre[0], field.centre[1]); },
    // the line: the island, then the ridge, at most G.max; the day's best is the dial's, the beach the card's own line
    line() {
      const words = { island: (e) => `Over ${e.name}.`, ridge: (e) => `Ran ${e.name}.` };
      const parts = ['island', 'ridge'].map((id) => did.find((e) => e.id === id)).filter(Boolean).slice(0, G.max).map((e) => words[e.id](e));
      return parts.length ? parts.join(' ') : null;
    },
  };
}
