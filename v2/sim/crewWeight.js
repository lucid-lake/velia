// The crew's weight in the boat's roll (owner, 2026-12-01: the crew's weight is real physics). The two people aboard the player's
// sloop (the helmsman and the crew, drawn by render/boat/crew.js) move their mass across the deck; each adds a roll moment
// m · g · x · cos φ (x: their hips' offset from the centreline, m, + starboard; φ the heel), signed as the heel it adds (+ starboard
// down), as B.shove's outside moment is. Their places follow the choreography's own rules in a sim-side copy (the sim never reads
// render state; headless and deterministic). She sits on the windward side (the apparent wind's side between 12° and 110°, else away
// from the boom), her hips at hipX outboard, out by hikeX more as the windward heel grows (from hikeDeg[0] to [1]) and in by lullX
// when nearly flat; a change of side moves her across in crossS. Her jobs off the rail: a jib trim by hand at the leeward winch
// (WINCH_TRIP: the jib sheet coming in by the player's hand or a long way, nearly upright), the gennaker's halyard at the cabin top
// (HALYARD_X, while the hoist or the douse runs), the lookout forward in the footwell while the crew brings her to a ball (LOOKOUT_X,
// on her own side), the engine seat under engine with the jib furled (CREW_ENGINE_SEAT). The helmsman stands at the wheel, his hips
// dropping lowHipM to leeward as she heels; in a steady breeze he sits on the windward seat beside the wheel (createHelmSeat: one
// rule, which the choreography steps too, so he is drawn where his weight is counted). Only the lateral offset counts: the people's
// height and their fore-and-aft place are left out (the sim has no pitch-trim term).
//   const W = createCrewWeight(W = CREW_WEIGHT, { seat = true })
//   W.step(dt, state, ctx?) → the roll moment (N·m) this step; state: the boat's { heel, boomAngle, apparentWind: { angle, speed },
//     furl, rudderAngle, jibSheet }; ctx (what the sim knows of the hands): { real (people's seconds per sim second: they move on the
//     real clock, as the choreography does), moor (the crew brings her to a ball), hoist ({ deploy, want, inS (s until the crew
//     hoists it, or null) } the gennaker, or null),
//     jibHand (the jib sheet in the player's hand), engine (the engine running; else state.engineOn), call (the manoeuvre the helm
//     has called: 'tack' | 'gybe' | null; he stands for it as the drawing does) }
//   W.state → { side, x: { helm, crew } (m), M (N·m), seat (createHelmSeat's state), job ('rail' | 'winch' | 'halyard' | 'lookout' | 'engine'), room (stepRoom's: up on the coaming beside him) }      W.reset()
// her seat under engine with the jib furled (HULL frame, m): on the companionway's sill just off the centreline, facing aft; the
// choreography draws her there (render/boat/crew.js 'centre') and the roll counts her weight there: one place for both
export const CREW_ENGINE_SEAT = Object.freeze({ x: 0.3, y: 1.15, z: 1.36, feetDz: 0.44 });   // x: 0.3 m to starboard of the centreline, so she shows beside the helmsman from astern
// her other places off the rail (HULL frame x, m): the leeward winch's seat (render/boat/crew.js WINCHAT.hipX), the halyard winch
// to starboard on the cabin top (WATCH.x), the lookout on her own side (WATCH.lookX)
export const CREW_PLACES = Object.freeze({ winchX: 1.12, halyardX: 0.5, lookoutX: 0.6 });
// the helmsman's seat to windward (HULL frame, m): on the side seat beside the wheel (models/boat/cockpit.json seats |x| 1.10-1.24
// for z 1.99-3.31), aft of the primary winch, his inboard hand on the rim's windward side. He sits in a steady breeze: the windward
// heel (smoothed over lpS) past heelOn° for onS with the wind on the beam or forward of it (|awa| within awaDeg) and over awsOn m/s;
// he stands again for a tack or a gybe (the call, the helm hard over past rudder for rudderS, the wind's side changing), under
// engine or with the sails furled, coming up to a ball, the wind going aft or light (under awsOff), or the heel under heelOff° for
// offS; after he stands he sits again no sooner than againS. riseS: up off the seat and back to the wheel; sitS: across and down
export const HELM_SEAT = Object.freeze({ x: 1.0, y: 1.11, z: 2.80, heelOn: 10, heelOff: 6, onS: 8, offS: 4, lpS: 2, awaDeg: Object.freeze([20, 110]), awsOn: 4.2, awsOff: 3.6, rudder: 0.45, rudderS: 0.3, againS: 10, riseS: 1.5, sitS: 2.2, across: Object.freeze([0.12, 0.78]) });
// room for him on the high side: as he comes across to sit beside her she moves up onto the windward coaming's top (her hips at x
// out and y up, z along it, HULL frame m), turned turnDeg from facing inboard toward the bow, her legs down along the seat's wider
// forward part (cockpit.json seats |x| 0.805-1.263, z 1.46-1.91) to her feet on it (their middle at feetX out, feetZ; half apart):
// the hips that far from the feet bend her knees about as a chair does, where feet beside her on the seat put her knees above her
// hips. From astern both show, she outboard of him and above his shoulder. Back down onto her seat as he stands or before she goes
// anywhere. Her hips eased on a critically damped spring (w rad/s up, wOut down; lifting lift m as she moves). The order is a
// person's: going up she steps her feet up onto the seat first and lifts herself onto the coaming once they have had upS; going
// down she slides off the coaming and steps her feet down to the sole as her hips come under feetK of the way up; she goes
// nowhere (a job, a tack) until her hips are under clearK and both feet are down on the sole. The roll counts her hips there and,
// headless, gives her two steps down downS (roomClear) before it moves her (createCrewWeight); the choreography draws her there and
// holds her until its own drawn feet are planted on the sole (render/boat/crew.js roomDown; roomClear only while she is not drawn)
export const CREW_ROOM = Object.freeze({ x: 1.32, y: 1.30, z: 2.22, turnDeg: 45, feetDeg: 40, feetX: 0.95, feetZ: 1.67, half: 0.09, w: 4, wOut: 5, lift: 0.04, upS: 1.0, feetK: 0.9, clearK: 0.15, downS: 1.5 });
// one step of that move: r { k (her hips: 0 on her seat … 1 on the coaming), v, feet (1: her feet wanted on the seat), t (s since
// she was to go up), down (s since her feet were let down) }, want 0 | 1
export function stepRoom(r, want, dt, K = CREW_ROOM) {
  r.t = want ? (r.t ?? 0) + dt : 0;
  if (want) { r.feet = 1; r.down = 0; } else { if (r.k < K.feetK) r.feet = 0; if (!r.feet) r.down += dt; }
  const go = want && (r.t >= K.upS || r.k > 0.05) ? 1 : 0, w = go ? K.w : K.wOut, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) { r.v += (w * w * (go - r.k) - 2 * w * r.v) * h; r.k += r.v * h; }
  return r;
}
// down off the coaming, her feet given downS to step down to the sole: free to go (the roll's copy of her steps)
export const roomClear = (r, K = CREW_ROOM) => r.k <= K.clearK && !r.feet && r.down >= K.downS;
export const CREW_WEIGHT = Object.freeze({
  g: 9.81,
  helm: Object.freeze({ kg: 80, lowHipM: 0.07, lowDeg: Object.freeze([0, 15]) }),   // a standing adult at the wheel; his hips onto the low foot as the heel grows to 15°
  crew: Object.freeze({ kg: 60, hipX: 1.02, hikeX: 0.12, lullX: 0.1, hikeDeg: Object.freeze([3, 22]), lullDeg: Object.freeze([1, 5]), crossS: 3.3, hikeTau: 0.55, unhikeTau: 1.1, sideDeg: 4 }),
  // her winch trip for a jib trim (render/boat/crew.js trim: the sheet coming in faster than trimDegS for trimS, by the hand or over runDeg in one run; heel under heelDeg[0] and the roll quiet; back after lingerS without trimming, or at once past heelDeg[1]); walkS to and from a job forward
  trip: Object.freeze({ trimDegS: 3, trimS: 0.6, runDeg: 10, heelDeg: Object.freeze([12, 15]), rateDeg: 8, lingerS: 2.5, restS: 5, maxS: 12, walkS: 2.0, tailS: 2.3, readyS: 3.2, haulS: 0.8, haulHeelDeg: 16 }),   // tailS: in a tack she tails the new sheet at the old side's winch this long (the release and the tail) before she crosses; readyS: at the halyard this long before the hoist is due; haulS: there after it is up
});
const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// where the crew's hips sit across the deck at rest on side s (± 1) at heel φ (rad): m from the centreline, signed
export function crewRestX(s, heel, K = CREW_WEIGHT.crew) {
  const up = -s * heel / DEG;
  return s * (K.hipX + K.hikeX * smooth(K.hikeDeg[0], K.hikeDeg[1], up) - K.lullX * (1 - smooth(K.lullDeg[0], K.lullDeg[1], up)));
}
// where the helmsman's hips sit across the deck at heel φ: dropped onto the low (leeward) foot as she heels; the choreography draws
// him there (render/boat/crew.js helm) and the roll counts him there
export const helmHipX = (heel, H = CREW_WEIGHT.helm) => Math.sign(heel) * H.lowHipM * smooth(H.lowDeg[0] * DEG, H.lowDeg[1] * DEG, Math.abs(heel));
// his hips across the deck u of the way from the wheel (0) to the windward seat on side s (1): across in the middle of the move
// (HELM_SEAT.across: up off the seat first, down onto it last), the same path drawn and counted
export const helmSeatX = (heel, s, u, K = HELM_SEAT) => { const k = smooth(K.across[0], K.across[1], u); return helmHipX(heel) * (1 - k) + (s || 0) * K.x * k; };
// the roll moment of masses at offsets (N·m, + starboard down)
export const crewMoment = (heel, parts, g = CREW_WEIGHT.g) => parts.reduce((a, [kg, x]) => a + kg * g * x * Math.cos(heel), 0);

// the helmsman's seat: when he sits to windward and when he stands again (HELM_SEAT), and how far he is between the wheel and the
// seat. One rule for both: the sim steps it on what it knows (the helm's call among it: B.station's call), the choreography adds the
// crew's "ready about" by the helm alone (which the sim cannot see: there he stands when the helm goes hard over, a moment later).
//   const S = createHelmSeat(K = HELM_SEAT)
//   S.step(dt, { heel, awa, aws, furl, rudder, engine, moor, call (a manoeuvre called: stand), off (stand for any other reason) })
//   S.state → { want (0 | 1: seated wanted), u (0 at the wheel … 1 seated), side (the seat's side, ± 1, or 0), why (the last reason he stood) }
export function createHelmSeat(K = HELM_SEAT) {
  const st = { want: 0, u: 0, side: 0, up: null, onT: 0, offT: 0, hardT: 0, standT: -99, t: 0, why: '' };
  function step(dt, s) {
    st.t += dt;
    const aw = s.awa ?? 0, a = Math.abs(aw) / DEG, aws = s.aws ?? 0, ww = a > K.awaDeg[0] && a < K.awaDeg[1] ? Math.sign(aw) : 0;
    const heelDeg = (s.heel ?? 0) / DEG, side = ww || st.side, up = side ? -side * heelDeg : 0;
    st.up = st.up == null ? up : st.up + (up - st.up) * Math.min(1, dt / K.lpS);
    st.hardT = Math.abs(s.rudder ?? 0) > K.rudder ? st.hardT + dt : 0;
    // what stands him at once: a manoeuvre (the call, the helm hard over, the wind's side changing), the engine or the sails furled, a ball, the wind aft or light
    const why = s.call ? 'call' : st.hardT > K.rudderS ? 'helm' : st.want && ww && ww !== st.side ? 'tack' : (s.furl ?? 0) >= 0.5 || s.engine ? 'engine' : s.moor ? 'moor' : !ww ? 'aft' : aws < K.awsOff ? 'light' : s.off ? 'off' : '';
    if (why) { if (st.want) { st.standT = st.t; st.why = why; } st.want = 0; st.onT = 0; st.offT = 0; }
    else if (!st.want) {
      st.onT = st.up >= K.heelOn && aws >= K.awsOn && st.t - st.standT >= K.againS ? st.onT + dt : 0;
      if (st.onT >= K.onS) { st.want = 1; st.side = ww; st.offT = 0; }
    } else {
      st.offT = st.up < K.heelOff ? st.offT + dt : 0;
      if (st.offT >= K.offS) { st.want = 0; st.standT = st.t; st.why = 'eased'; st.onT = 0; }
    }
    if (!st.want && st.u <= 0) st.side = ww || st.side;
    st.u = st.want ? Math.min(1, st.u + dt / K.sitS) : Math.max(0, st.u - dt / K.riseS);
    return st;
  }
  return { step, get state() { return st; }, reset() { st.want = 0; st.u = 0; st.side = 0; st.up = null; st.onT = st.offT = st.hardT = 0; st.standT = -99; st.t = 0; st.why = ''; } };
}

export function createCrewWeight(W = CREW_WEIGHT, { seat = true } = {}) {
  const st = { side: 0, x: { helm: 0, crew: 0 }, M: 0, hike: null, from: 0, u: 1, tailT: 0, haulT: 99, job: 'rail', jobFrom: 0, jobU: 1, room: { k: 0, v: 0, feet: 0, t: 0, down: CREW_ROOM.downS }, sheet: null, sheetRate: 0, trimT: 0, trimRun: 0, trimOff: 0, lingerT: 0, tripT: 0, heelWas: null, rate: 0, restT: 99, seat: null };
  const HS = createHelmSeat(); st.seat = HS.state;
  function windward(s) {
    const aw = s.apparentWind?.angle, boom = s.boomAngle ?? 0;
    if (aw != null && Math.abs(aw) > 12 * DEG && Math.abs(aw) < 110 * DEG) return Math.sign(aw);
    return boom > W.crew.sideDeg * DEG ? -1 : boom < -W.crew.sideDeg * DEG ? 1 : st.side;
  }
  // her job off the rail this step (the choreography's rules, render/boat/crew.js: the lookout and the halyard win over a trim)
  function jobOf(dt, s, c, furled) {
    const T = W.trip, heel = s.heel ?? 0;
    if (st.heelWas != null && dt > 0) st.rate += ((heel - st.heelWas) / dt - st.rate) * Math.min(1, dt / 0.06);
    st.heelWas = heel;
    if (c.moor) return 'lookout';
    const H = c.hoist, running = !!H && ((H.want && H.deploy < 0.995) || (!H.want && H.deploy > 0.02 && H.deploy < 0.98) || (!H.want && H.inS != null && H.inS < T.readyS));
    st.haulT = running ? 0 : st.haulT + dt;
    if (H && !furled && st.u >= 1 && (running || (st.job === 'halyard' && st.haulT < T.haulS)) && (st.job === 'halyard' || Math.abs(heel) < T.haulHeelDeg * DEG)) return 'halyard';
    if (furled) return 'engine';
    // the jib sheet coming in (rad, − in): by the player's hand or a long way, with the boat nearly upright and quiet
    const js = s.jibSheet;
    if (js != null && dt > 0) { if (st.sheet == null) st.sheet = js; const r = (js - st.sheet) / dt; st.sheet = js; st.sheetRate += (r - st.sheetRate) * Math.min(1, dt / 0.15); }
    const trimming = st.sheetRate < -T.trimDegS * DEG;
    st.trimT = trimming ? st.trimT + dt : 0;
    if (trimming) { st.trimRun -= st.sheetRate * dt; st.trimOff = 0; } else if ((st.trimOff += dt) > 1) st.trimRun = 0;
    const quiet = Math.abs(heel) < T.heelDeg[0] * DEG && Math.abs(st.rate) < T.rateDeg * DEG, rough = Math.abs(heel) > T.heelDeg[1] * DEG || Math.abs(st.rate) > 10 * DEG;
    if (st.job === 'winch') {
      st.tripT += dt; st.lingerT = trimming ? 0 : st.lingerT + dt;
      if (rough || st.lingerT > T.lingerS || st.tripT > T.maxS) { st.restT = 0; return 'rail'; }
      return 'winch';
    }
    st.restT += dt;
    if (st.u >= 1 && st.restT > T.restS && st.trimT > T.trimS && (c.jibHand || st.trimRun > T.runDeg * DEG) && quiet) { st.tripT = 0; st.lingerT = 0; return 'winch'; }
    return 'rail';
  }
  function step(dt, s, c = {}) {
    const heel = s.heel ?? 0, K = W.crew, pdt = dt * (c.real ?? 1);   // (people move on the real clock)
    if (!st.side) { st.side = windward(s) || (heel > 0 ? -1 : 1); st.u = 1; }
    const furled = (s.furl ?? 0) >= 0.5, ww = windward(s);
    const job = jobOf(pdt, s, c, furled), tack = !furled && !c.moor && ww && ww !== st.side && st.u >= 1;
    // (up on the coaming beside him: down onto her seat and her feet on the sole before she goes anywhere, CREW_ROOM)
    const free = roomClear(st.room);
    // a tack or a gybe: she tails the new sheet at the old side's winch (now the leeward one) a moment, then crosses to the new high side
    if (tack && free) { st.from = st.x.crew; st.tailT = st.job === 'halyard' ? 0 : W.trip.tailS; st.side = ww; st.u = 0; if (st.job === 'winch') st.job = 'rail'; }
    if (st.u < 1 && st.tailT > 0) { st.tailT -= pdt; const w = -st.side * CREW_PLACES.winchX; st.x.crew += (w - st.x.crew) * Math.min(1, pdt / 0.4); if (st.tailT <= 0) st.from = st.x.crew; }
    const easy = (j) => j === 'engine' || j === 'rail';   // (to and from the engine seat: her hips eased there, as on the rail)
    if (job !== st.job && free) { st.jobFrom = st.x.crew; st.jobU = easy(job) && easy(st.job) ? 1 : 0; st.job = job; }
    const rest = st.job === 'engine' ? CREW_ENGINE_SEAT.x : crewRestX(st.side, heel, K);
    if (st.hike == null) st.hike = rest;
    st.hike += (rest - st.hike) * Math.min(1, pdt / (Math.abs(rest) > Math.abs(st.hike) ? K.hikeTau : K.unhikeTau));   // a body moving out or in
    // (on the rail with him seated beside her: up on the coaming, CREW_ROOM; his seat as last step's)
    const hs = HS.state; stepRoom(st.room, seat && hs.want && hs.side === st.side && hs.u > 0.05 && st.job === 'rail' && job === 'rail' && !tack && st.u >= 1 && st.jobU >= 1 ? 1 : 0, pdt);
    const rail = st.hike + (st.side * CREW_ROOM.x - st.hike) * st.room.k;
    const at = st.job === 'winch' ? -st.side * CREW_PLACES.winchX : st.job === 'halyard' ? CREW_PLACES.halyardX : st.job === 'lookout' ? st.side * CREW_PLACES.lookoutX : rail;
    if (st.u < 1 && st.tailT > 0) { /* at the old side's winch (above) */ }
    else if (st.u < 1) { st.u = Math.min(1, st.u + pdt / K.crossS); const e = smooth(0, 1, st.u); st.x.crew = st.from + (at - st.from) * e; }
    else if (st.jobU < 1) { st.jobU = Math.min(1, st.jobU + pdt / (st.job === 'winch' || (st.job === 'rail' && Math.sign(st.jobFrom) !== Math.sign(at)) ? K.crossS : W.trip.walkS)); const e = smooth(0, 1, st.jobU); st.x.crew = st.jobFrom + (at - st.jobFrom) * e; }
    else st.x.crew = at;
    // the helmsman: at the wheel, or on the windward seat in a steady breeze (createHelmSeat)
    if (seat) {
      HS.step(pdt, { heel, awa: s.apparentWind?.angle ?? 0, aws: s.apparentWind?.speed ?? 0, furl: s.furl ?? 0, rudder: s.rudderAngle ?? 0, engine: !!(c.engine ?? s.engineOn), moor: !!c.moor, call: !!c.call });
      st.x.helm = helmSeatX(heel, HS.state.side, HS.state.u);
    } else st.x.helm = helmHipX(heel, W.helm);
    st.M = crewMoment(heel, [[W.helm.kg, st.x.helm], [K.kg, st.x.crew]], W.g);
    return st.M;
  }
  return { step, get state() { return st; }, reset() { st.side = 0; st.hike = null; st.u = 1; st.M = 0; st.x.helm = 0; st.x.crew = 0; st.job = 'rail'; st.jobU = 1; st.room.k = 0; st.room.v = 0; st.room.feet = 0; st.room.t = 0; st.room.down = CREW_ROOM.downS; st.sheet = null; st.sheetRate = 0; st.trimT = 0; st.trimRun = 0; st.restT = 99; st.heelWas = null; st.rate = 0; st.tailT = 0; st.haulT = 99; HS.reset(); } };
}
