// The crew on a press of ANCHOR or MOOR: look round, plan, act, and the skipper says what they do or why not. Both controls are always
// pressable, at any speed: the speed is the crew's job, never a condition. Nothing here runs while she simply sails: the page loads this
// module on the first press (v2/sim/seamanship.js loadCrew), and from then on its tick returns at once unless the crew is bringing her
// in, when it looks round SENSE.hz times a second.
//   MOOR  the free balls in sight round the bow (the world's ball registry, v2/sim/ballRegistry.js: only the cells near her; a ball
//         behind a hull or the land is not in sight). One within bringM, or a pier within reach: the crew drops the sails, slows her
//         and brings her in (v2/sim/moorAssist.js). Farther, within sightM: the skipper names its distance and bearing. None: "No free
//         ball in sight". On the way the crew keeps looking: her ball taken (another goes for it, or she goes for the next), a nearer one
//         clear, or drifted off her way: she plans again from where she is.
//   ANCHOR the bottom under the bow and round her swing: the depth (the crew's scope by the depth and the wind, 3 to 5 : 1 on the
//         rode's 45 m), the shore, a steep drop, other hulls and balls in her swing. A good spot: the crew rounds her up, stops her and
//         lets go (or lets go at once, slow); too deep or shallow: the nearest good depth found round her, by bearing and distance; no
//         room: the reason. No charted anchorage enters the decision (the chart draws them only as hints).
// Pure: no DOM, no GPU (v2/tests/sea-crew.test.mjs drives it in node).
//   const C = createCrew({ B, sea, depthAt, balls, hulls, race, busy, say })   balls: createBallRegistry(); hulls(x, z, r) → [{ x, z, r }]
//   One owner of the helm: ANCHOR (a good spot) stops the moor assist first; MOOR is refused while the crew stops her for the anchor (v2/sim/seamanship.js lines)
//   C.moor() → 'assist' | 'far' | 'none' | 'blocked' | 'race' | 'mode' | 'held'   C.anchor() → 'stopping' | 'drop' | a refusal's why
//   C.tick(dt) each frame (sea.pre)   C.refuse(why, depth): a refusal from the seamanship's own stop (she ran off the depth)
//   C.assist: the moor assist   C.lastLook → the last press's look ({ balls, nearest, pier } or { bottom }: the tests)
import { createMoorAssist, MOOR_ASSIST } from './moorAssist.js';

export const SENSE = Object.freeze({
  hz: 4,                 // the crew's look while it brings her in
  bringM: 60,            // m from the bow: a free ball in sight this near, the crew brings her in
  sightM: 800,           // m: farther, up to this (in sight: no land between), the skipper names the nearest
  stepM: 4,              // m: the sight line sampled for land
  ballR: 0.4,            // m: a ball as an obstacle
  closerK: 0.6, closerFromM: 15,   // a free ball under closerK of her ball's distance (hers still over closerFromM off): she goes for it
  offM: 12,              // m off her planned way: she plans again from there
  // the anchor: the crew's scope by the wind (kn at or over → scope), never under the seamanship's minScope (sea.deepest); the keel's water; a drop-off (dropM deeper)
  // looked for within dropDeg of downwind; the nearest good depth searched round her on rays every rayDeg, stepM apart, out to searchM, goodDepth at the spot
  scopeByKn: Object.freeze([[15, 5], [10, 4], [0, 3]]), keelM: 2.1, dropM: 8, dropDeg: 60,
  rayDeg: 15, rayStepM: 20, searchM: 1500, goodDepth: Object.freeze([4, 12]), spotRingM: 30,
});
const KN = 0.5144;
const DEG = Math.PI / 180;

// the distance a skipper says: tens of metres under a kilometre, tenths of a kilometre past it
export const sayDistance = (d) => (d < 950 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1)} km`);
// the bearing from the bow (heading clockwise from north; x east, z south)
export function relBearing(boat, x, z) {
  const b = Math.atan2(x - boat.x, -(z - boat.z)), a = ((b - (boat.heading ?? 0)) * 180 / Math.PI % 360 + 540) % 360 - 180, m = Math.abs(a), side = a > 0 ? 'starboard' : 'port';
  return m < 22.5 ? 'ahead' : m < 67.5 ? `off the ${side} bow` : m < 112.5 ? `to ${side}` : m < 157.5 ? `off the ${side} quarter` : 'astern';
}
const where = (boat, x, z) => `${sayDistance(Math.hypot(x - boat.x, z - boat.z))} ${relBearing(boat, x, z)}`;
const metres = (d) => (d < 9.95 ? d.toFixed(1) : Math.round(d).toString());

export function createCrew({ B, sea, depthAt = () => 10, balls, hulls = () => [], race = () => false, busy = () => false, say = (id, d = '') => sea.hooks?.say?.(id, '', d), K = SENSE } = {}) {
  const HULL = B.dims?.HULL ?? { loa: 8.64, beam: 3.15 };
  const st = () => B.phys.state;
  const scratch = [];
  // the hulls and balls round a point (the assist's obstacles)
  const others = (x, z, r) => { const out = hulls(x, z, r).slice(); for (const b of balls.near(x, z, r, scratch)) out.push({ x: b.x, z: b.z, r: K.ballR }); return out; };
  const A = createMoorAssist({ B, sea, depthAt, others, race, busy, say: (id) => say(id) });
  const windKn = (s) => (s.trueWind?.speed ?? 0) / KN;
  let look = null, lookT = 0;

  // ---- the look round ----
  // a ball in sight from (x0, z0): no land on the line to it (sampled every stepM) and, if hullList is given, no hull across it
  function inSight(x0, z0, b, hullList) {
    const dx = b.x - x0, dz = b.z - z0, L = Math.hypot(dx, dz);
    for (let d = K.stepM; d < L - 1; d += K.stepM) if (depthAt(x0 + dx * d / L, z0 + dz * d / L) <= 0) return false;
    if (!hullList) return true;
    for (const o of hullList) {
      if (Math.hypot(o.x - b.x, o.z - b.z) < o.r + 1) continue;   // a hull lying at the ball itself does not hide it
      const t = ((o.x - x0) * dx + (o.z - z0) * dz) / (L * L);
      if (t <= 0 || t >= 1) continue;
      if (Math.hypot(x0 + dx * t - o.x, z0 + dz * t - o.z) < o.r) return false;
    }
    return true;
  }
  // the free balls in sight round the bow, nearest first: [{ ball, d }]; near ones (bringM) checked against the hulls too
  function senseBalls(s, upTo = K.sightM) {
    const [bx, bz] = sea.tackle.bow(s), hullList = hulls(s.x, s.z, K.bringM + 10), out = [];
    for (const b of balls.near(bx, bz, upTo, scratch)) {
      if (b.boat) continue;
      const d = Math.hypot(b.x - bx, b.z - bz);
      if (inSight(s.x, s.z, b, d <= K.bringM ? hullList : null)) out.push({ ball: b, d });
    }
    return out.sort((p, q) => p.d - q.d);
  }

  // ---- the moor ----
  function goLine(s, b, d) {
    const w = windKn(s), fast = (s.sog ?? 0) > MOOR_ASSIST.slowToMs, at = where(s, b.x, b.z);
    if (fast) return `Sails down, rounding up to slow her. Then the ball ${at}`;
    if (w >= 15) return `Fresh breeze: sails down, motoring up to the ball ${at}, bow to the wind`;
    if (w < 4) return `Hardly a breath: motoring over to the ball ${at}`;
    return d < 15 ? `Bow to the ball ${at}, nice and easy` : `Picking up the ball ${at}`;
  }
  function moor() {
    if (A.running) return 'busy';
    if (race()) { say('moorRace'); return 'race'; }
    if (busy() || B.driven) { say('moorMode'); return 'mode'; }
    const T = sea.tackle;
    if (T.mode !== 'free' || sea.berthed) { say('moorHeld'); return 'held'; }
    const s = st(), seen = senseBalls(s), pier = T.state.pierGap ?? Infinity;
    look = { balls: seen.length, nearest: seen[0]?.d ?? null, pier };
    const inReach = seen.filter((q) => q.d <= K.bringM);
    if (inReach.length && (pier > MOOR_ASSIST.pierM || inReach[0].d <= pier + 5)) {   // a ball beside a pier: the ball
      for (const q of inReach) if (A.start({ kind: 'ball', ball: q.ball }).ok) { lookT = 0; say('moorGo', goLine(s, q.ball, q.d)); return 'assist'; }
      say('moorBlocked'); return 'blocked';
    }
    if (pier <= MOOR_ASSIST.pierM) {
      if (A.start({ kind: 'pier' }).ok) { lookT = 0; say('moorPier', (s.sog ?? 0) > MOOR_ASSIST.slowToMs ? 'Sails down, slowing her, then alongside' : 'Bringing her alongside'); return 'assist'; }
      say('moorBlocked'); return 'blocked';
    }
    if (seen.length) {
      const b = seen[0].ball, w = windKn(s);
      const how = w < 4 ? 'motor over to it' : (s.sog ?? 0) > 2.5 ? 'steer for it and I’ll take her way off there' : w >= 15 ? 'steer for it, she’ll want slowing early' : 'steer for it';
      say('moorFar', `Nearest free ball ${where(s, b.x, b.z)}: ${how}, then Moor again`);
      return 'far';
    }
    say('moorNone', 'No free ball in sight');
    return 'none';
  }
  // the look while she comes in: her ball taken or out of sight, a nearer free one, drifted off her way
  function lookRound() {
    A.sense();
    if (A.kind !== 'ball' || !A.running) return;
    const s = st(), [bx, bz] = sea.tackle.bow(s), mine = A.ball, dMine = Math.hypot(mine.x - bx, mine.z - bz);
    const seen = senseBalls(s, K.bringM);
    const still = !mine.boat && inSight(s.x, s.z, mine, null);   // hers: not taken and no land between (she may carry past bringM while her way comes off)
    if (!still) {
      for (const q of seen) if (A.retarget(q.ball)) { say('moorTaken', `That ball’s gone. Going for the next, ${where(s, q.ball.x, q.ball.z)}`); return; }
      A.give('taken'); say('moorTaken', 'That ball’s gone and no other is in reach. She’s yours'); return;
    }
    const near = seen[0];
    if (near && near.ball !== mine && dMine > K.closerFromM && near.d < dMine * K.closerK && A.retarget(near.ball)) { say('moorGo', `A nearer ball, ${where(s, near.ball.x, near.ball.z)}`); return; }
    if (A.state === 'in' && offRoute(s) > K.offM) A.retarget(mine);   // drifted off her way: the way in again from here
  }
  function offRoute(s) {
    const R = A.route; if (!R) return 0;
    let m = Infinity;
    for (let i = 0; i < R.length - 1; i++) {
      const [ax, az] = R[i], [cx, cz] = R[i + 1], dx = cx - ax, dz = cz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.z - az) * dz) / L2));
      m = Math.min(m, Math.hypot(ax + dx * t - s.x, az + dz * t - s.z));
    }
    return m;
  }

  // ---- the anchor ----
  const AN = sea.A;
  const { minScope, deepest } = sea;   // the deepest water she anchors in: the rode at minScope (v2/sim/seamanship.js; its stop checks the same)
  // the nearest good depth round (x, z): on rays every rayDeg, stopped at the land, the first point goodDepth deep with water fit to
  // anchor in spotRingM round it → { x, z, depth } | null
  function goodSpot(x, z) {
    let best = null, bd = Infinity;
    for (let a = 0; a < 360; a += K.rayDeg) {
      const fx = Math.sin(a * DEG), fz = -Math.cos(a * DEG);
      for (let r = K.rayStepM; r <= Math.min(K.searchM, bd); r += K.rayStepM) {
        const px = x + fx * r, pz = z + fz * r, d = depthAt(px, pz);
        if (d <= 0.5) break;
        if (d < K.goodDepth[0] || d > K.goodDepth[1]) continue;
        let ok = true;
        for (let k = 0; k < 8 && ok; k++) { const q = depthAt(px + Math.sin(k * Math.PI / 4) * K.spotRingM, pz - Math.cos(k * Math.PI / 4) * K.spotRingM); if (q < K.keelM || q > deepest) ok = false; }
        if (ok) { best = { x: px, z: pz, depth: d }; bd = r; break; }
      }
    }
    return best;
  }
  const spotWords = (s, sp, lead) => (sp ? `${lead}: ${metres(sp.depth)} m ${where(s, sp.x, sp.z)}` : lead);
  // the bottom under the bow and round her swing → { ok, why, id, line, depth, scope, rodeM, spot (the good depth named) }
  function senseBottom(s) {
    const [bx, bz] = sea.tackle.bow(s), d = depthAt(bx, bz), w = windKn(s);
    if (!(d >= AN.dropDepth[0])) { const spot = goodSpot(bx, bz); return { ok: false, why: 'shallow', id: 'anchorShallow', spot, depth: d, line: spotWords(s, spot, `Too shallow to anchor here (${metres(Math.max(0, d))} m). Deeper water`) }; }
    if (d > deepest) { const spot = goodSpot(bx, bz); return { ok: false, why: 'deep', id: 'anchorDeep', spot, depth: d, line: spotWords(s, spot, `Too deep to anchor here (${metres(d)} m). Try nearer shore`) }; }
    const want = K.scopeByKn.find(([kn]) => w >= kn)[1], scope = Math.max(minScope, Math.min(want, AN.rodeM / (d + AN.bowY)));
    const rode = Math.min(AN.rodeM, scope * (d + AN.bowY)), h = d + AN.bowY, R = Math.sqrt(Math.max(0, rode * rode - h * h)) + HULL.loa;
    // her swing: the shore on 16 bearings at half and all of it (the wind may swing her any way); a drop-off where she lies, downwind
    // (within dropDeg of it): dropM deeper than at the bow and deeper than the chain holds at minScope, so a drag takes her off into the deep
    const down = (s.trueWind?.speed ?? 0) > 1 ? s.heading + (s.trueWind?.angle ?? 0) + Math.PI : null;
    let shoreAt = Infinity, steep = false;
    for (let k = 0; k < 16; k++) for (const f of [0.5, 1]) {
      const a = k * Math.PI / 8, px = bx + Math.sin(a) * R * f, pz = bz - Math.cos(a) * R * f, q = depthAt(px, pz);
      if (q < K.keelM) { let e = 0; while (e < R * f && depthAt(bx + Math.sin(a) * e, bz - Math.cos(a) * e) >= K.keelM) e += 2; shoreAt = Math.min(shoreAt, e); }   // the edge along that bearing
      else if (q > Math.max(deepest, d + K.dropM) && (down == null || Math.abs(Math.atan2(Math.sin(a - down), Math.cos(a - down))) <= K.dropDeg * DEG)) steep = true;
    }
    const chain = `${Math.round(rode)} m of chain`;
    if (shoreAt < Infinity) return { ok: false, why: 'shore', id: 'anchorRoom', line: `Too close to shore to swing on ${chain}. Move ${Math.ceil((R - shoreAt + 5) / 10) * 10} m out and try again` };
    if (steep) { const spot = goodSpot(bx, bz); return { ok: false, why: 'steep', id: 'anchorSteep', spot, depth: d, line: spotWords(s, spot, 'The bottom drops away here: she would drag off into the deep. Try') }; }
    const hullsIn = hulls(bx, bz, R + 20).filter((o) => Math.hypot(o.x - bx, o.z - bz) < R + o.r + 2);
    if (hullsIn.length) return { ok: false, why: 'boats', id: 'anchorRoom', line: `No room to swing clear of the boats here on ${chain}. Find a clear patch` };
    const ballsIn = balls.near(bx, bz, R, scratch);
    if (ballsIn.length) {
      const free = ballsIn.filter((b) => !b.boat).sort((p, q) => Math.hypot(p.x - bx, p.z - bz) - Math.hypot(q.x - bx, q.z - bz))[0];
      return { ok: false, why: 'balls', id: 'anchorRoom', line: free ? `A mooring field: no room to swing. Moor picks up the free ball ${where(s, free.x, free.z)}` : 'A mooring field: no room to swing here' };
    }
    const breeze = w >= 15 ? `, ${scope.toFixed(0)} to 1 for the breeze` : '';
    const fast = (s.sog ?? 0) > AN.dropMs;
    return { ok: true, scope, rodeM: rode, depth: d, line: fast ? `Rounding up to anchor in ${metres(d)} m: ${chain}${breeze}` : `Letting go in ${metres(d)} m: ${chain}${breeze}` };
  }
  function anchor() {
    if (sea.tackle.mode === 'docked') { say('tied'); return 'tied'; }
    const s = st(), b = senseBottom(s);
    look = { bottom: b };
    if (!b.ok) { say(b.id, b.line); return b.why; }
    if (A.stop('anchor')) sea.engine.setLever(0);   // one hand on the helm: the moor assist gives her back, lever to N, before the anchoring (or its stop) takes it
    const r = sea.letGo({ scope: b.scope, line: b.line });
    if (r === 'drop') say('anchorGo', b.line);
    return r;
  }
  // the seamanship's stop ran her off a good depth, or past its time
  function refuse(why, depth) {
    const s = st(), [bx, bz] = sea.tackle.bow(s);
    if (why === 'fast') { say('anchorMiss'); return; }
    if (why === 'shallow') say('anchorShallow', spotWords(s, goodSpot(bx, bz), `Too shallow to anchor here (${metres(Math.max(0, depth))} m). Deeper water`));
    else say('anchorDeep', spotWords(s, goodSpot(bx, bz), `Too deep to anchor here (${metres(depth)} m). Try nearer shore`));
  }

  return {
    moor, anchor, refuse,
    tick(dt) {
      if (!A.running) return;
      A.tick(dt);
      lookT -= dt;
      if (lookT <= 0 && A.running) { lookT = 1 / K.hz; lookRound(); }
    },
    get assist() { return A; }, get lastLook() { return look; },
  };
}
