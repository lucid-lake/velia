// The player's sloop's crew, the plug-in for v2/main.js (living/lakePlugins.js CREW; src/core/features.js crew): the helmsman and
// the crew (v2/render/boat/crew.js: the choreography; v2/render/boatCrew.js: the draw) on the kayaks' figure and skin pipeline,
// in every mode the player's boat sails (Sail, Cruise, Regatta). The figure's asset is the kayaks' own (living/kayaks.js loadAsset):
// a live page asks for it after the first frame; a capture primes it before.
//   const W = createCrewPlugin({ device, reg, sky, shadow, kayaks, tier, errors })
//   W.step(dt)   the living clock (main.js sim.living: the wall clock live, the sim's in a capture): people move in real time, as the
//                kayakers paddle (not at Sail's 2 x), while the boom, the heel and the wheel they answer are the boat's own
//   W.fill({ frame, eye, focal, helmK, world })   once a frame, after the boat's update (frame: render/boat.js crewFrame; world: what the
//                crew can see, sensed 4 times a second on the living clock: { B, windField, boats() → [{ x, z, heading, u }], tackle })
//                and what the game says of the job in hand: world.call() the manoeuvre the helm has called ('tack' | 'gybe' | null)
//   senseCrew(world, out) → { gust, boat, dock, jibHand, hoist, moor, engine }: the jib sheet in the player's hand; the engine running; the gennaker's hoist { deploy,
//                want, inS (s until the crew hoists it, or null) }; the ball the crew brings her to { on, x, z, made };
//                a gust on the water upwind (the wind field's own speed there over the boat's: the darker
//                water the lake draws), the nearest boat that matters (closest approach), the marina's state; WORLD frame
//   W.draw(pass, c)   W.prime()   W.stats()
//   her crossings are keyed on the rig, the least turn (render/boat/crew.js TURN)
import { createLaunchCrew } from '../render/launchCrew.js';
import { createBoatCrewRender } from '../render/boatCrew.js';
import { GK_CREW } from '../sim/gennakerCrew.js';

// the crew's lookout: upwind from 25 m to 150 m on three lines 30 m apart (the wind field's speed there over the boat's own true
// wind: a gust ahead is darker water on the lake, render/water's own wind), the boats within 200 m by their closest approach
export const SENSE = Object.freeze({ hz: 4, d: Object.freeze([25, 50, 75, 100, 125, 150]), off: Object.freeze([-30, 0, 30]), boatM: 200 });
export function senseCrew(world, out = { gust: null, boat: null, dock: null, jibHand: false, hoist: null, moor: null, engine: false }, K = SENSE) {
  out.gust = null; out.boat = null; out.dock = null; out.jibHand = false; out.hoist = null; out.moor = null; out.engine = false;
  const B = world?.B, s = B?.state;
  if (!s) return out;
  const wf = world.windField, tws = s.trueWind?.speed ?? 0, t = B.t ?? 0;
  if (wf?.sample && tws > 1) {
    const from = s.heading + (s.trueWind?.angle ?? 0), ux = Math.sin(from), uz = -Math.cos(from), px = -uz, pz = ux;
    // Estimate closing speed along the wind. Running downwind delays arrival.
    const v = tws + (s.u ?? 0) * Math.cos(s.trueWind?.angle ?? 0);
    let best = 1, bx = 0, bz = 0, bd = 0;
    for (const d of K.d) for (const o of K.off) {
      const x = s.x + ux * d + px * o, z = s.z + uz * d + pz * o, w = wf.sample(x, z, t), r = Math.hypot(w.vx ?? 0, w.vz ?? 0) / tws;
      if (r > best) { best = r; bx = x; bz = z; bd = d; }
    }
    if (best > 1.02 && v > 0) out.gust = { x: bx, z: bz, ratio: best, inS: bd / v };
  }
  const list = world.boats?.() ?? [];
  if (list.length) {
    const mvx = Math.sin(s.heading) * (s.u ?? 0), mvz = -Math.cos(s.heading) * (s.u ?? 0);
    let best = null, score = Infinity;
    for (const b of list) {
      const rx = b.x - s.x, rz = b.z - s.z, dist = Math.hypot(rx, rz);
      if (dist > K.boatM || dist < 1) continue;
      const vx = Math.sin(b.heading ?? 0) * (b.u ?? 0) - mvx, vz = -Math.cos(b.heading ?? 0) * (b.u ?? 0) - mvz, vv = vx * vx + vz * vz;
      const tcpa = vv > 1e-4 ? -(rx * vx + rz * vz) / vv : 0, cpa = tcpa > 0 ? Math.hypot(rx + vx * tcpa, rz + vz * tcpa) : dist;
      const sc = Math.min(dist, cpa + Math.max(0, tcpa) * 2);   // the one that will come nearest soonest
      if (sc < score) { score = sc; best = { x: b.x, z: b.z, dist, cpa, tcpa }; }
    }
    out.boat = best;
  }
  const tk = world.tackle;
  // the jib sheet in the player's hand (a trim of theirs is a job for her winch); the gennaker: how far up, wanted, and how long until
  // the crew's own rule hoists it (sim/gennakerCrew.js's clock runs on the hands' real time, as people do); the ball the crew brings her to (sim/moorAssist.js)
  const own = B.owned; out.jibHand = !!(own?.jib || own?.head); out.engine = !!s.engineOn;
  const gk = s.gk, gc = B.gennakerCrew;
  if (gk || gc) {
    const up = !!B.gennakerUp;
    out.hoist = { deploy: gk?.deploy ?? 0, want: up, inS: !up && gc && gc.mode !== 'off' && gc.abaft > 0 && !gc.holdDown ? Math.max(0, GK_CREW.hoistS - gc.abaft) : null };
  }
  const MA = B.sea?.moorAssist;
  if (MA?.ball && (MA.running || tk?.mode === 'moored')) out.moor = { on: !!MA.running, x: MA.ball.x, z: MA.ball.z, made: tk?.mode === 'moored' };
  if (tk) out.dock = { docked: tk.mode === 'docked' && (tk.lines?.length ?? 0) > 0, side: tk.lines?.length ? (Math.sign(tk.lines[0].py) || -1) : 0, motoring: !!s.engineOn && (s.furl ?? 0) > 0.5 };
  return out;
}

export function createCrewPlugin({ device, reg, sky, shadow, kayaks, tier = 'full', errors = [], headless = false }) {
  if (!kayaks?.render || !kayaks.loadAsset) return null;   // ?kayaks=0: no figure to draw them with
  const R = createBoatCrewRender({ device, reg, sky, shadow, kayakRender: kayaks.render, tier });
  let asking = null, due = 0, senseDue = 0;
  const aware = { gust: null, boat: null, dock: null, jibHand: false, hoist: null, moor: null, engine: false, call: null };
  const ask = () => (asking ??= kayaks.loadAsset().catch((e) => { errors.push(`crew: ${e?.message ?? e}`); return null; }));
  const self = {
    on: true, render: R,
    launch: tier === 'full' ? createLaunchCrew({device,reg,sky,shadow,kayakRender:kayaks.render}) : null,
    rate: 1,   // the living clock's share (a film at the game's 2 x pace sets 0.5 so the people keep real time, as live)
    step(dt) { due += dt * self.rate; },
    fill({ frame, eye, focal, helmK = 0, action = 0, world = null }) {
      if (!headless) ask();
      const dt = Math.min(0.1, due); due = 0;
      senseDue -= dt;
      if (senseDue <= 0 && world) { senseDue = 1 / SENSE.hz; senseCrew(world, aware); }   // the lookout, 4 times a second (the living clock)
      if (world) aware.call = world.call?.() ?? null;   // the helm's call, every frame (her answer starts on it)
      R.update(self.on ? frame : null, { dt, eye, focal, helmK, action, aware: world ? aware : null });
    },
    get tail() { return self.on ? R.tail : null; },
    draw(pass, c) { if (self.on) R.draw(pass, c); },
    prime: () => ask(),
    stats: () => ({ ...R.stats }),
  };
  return self;
}
