// Birthplaces (owner, 2026-11-18): the named places a sail starts from, a row each in the waters file's
// region table (each region row's `birthplaces`, v2/sim/regions.js; refactor round 3 C5) (`start` stays for v1 and ?start=). The wind sets the heading, never the file: a reach, BIRTH.offDeg (105°) off
// the live wind, on the tack that puts the row's hero feature (`look`) nearest the bow (a tie: starboard), with a BIRTH.probeM
// (400 m) land probe along it (toward the hero itself it stops 200 m short of it) (land inside it: the other tack; both blocked: the pick stands, flagged `blocked`, a data bug the
// check tool fails on). A 55° turn either way from 105° off is still sailing: never in irons on the first touch. The fireworks
// evening faces the show instead, turned out to BIRTH.showIronsDeg (50°) off the wind when the show lies closer to it.
// A row with a `berth` (Lakeside Marina, docking phase 1) starts tied up in its slip instead: the berth's
// own pose (x, z, headingDeg: bow in, port side to the finger), no way on, whatever the wind; the seamanship ties her up there
// (v2/sim/seamanship.js berth) and the first throttle touch casts off. Its pin carries the harbour symbol on the chart.
// Pure: no DOM, no GPU, no Math.random, no wall clock.
//   listBirthplaces(waters, { unlocked, all })  → [{ id, name, x, z, look: [x, z], region, unlock, why, mark, berth, locked }]   (mark: the flag that the pin carries Tessie's tiny logo, Off Fannette; camOffDeg: a row's own glance threshold; camHoldS: its own glance
//                                                hold, s: Sand Harbor's start looks across the sand flats at Sand Point while she reaches toward the beach; camShot
//                                                { at: [x, y, z], back, side, up }: during that hold the camera frames `at` with her to one side, `back` m
//                                                behind her on the line to it and `side` m left of it, `up` m over the water, `fov` degrees)
//   chooseBirthplace(rows, pick)              → a row: the id's, else the first
//   birthPose(row, { windDeg, depthAt, showDeg, speed, approach, approachOk }) → { id, x, z, headingDeg, speed, tack, offWindDeg, blocked, camYawDeg, rule, awayDeg, shore }
//                                                  (rule 'approach': a row's `approach` heads in toward its hero; awayDeg: the reach
//                                                  rule's clear heading, where the opening's guard turns her if nothing else has)
//                                                  (a berth row: rule 'berth', speed 0, the berth's heading, and `berth` itself)
//   resolveStart({ flags, settings, waters, seed }) → { id, pick, source: 'url' | 'flag' | 'saved' | 'first' } | null (null: the
//                                                  URL's ?start= / ?heading= pin today's pose, as before)
//   createBirthplaces({ … })                   the service the UI calls (below): list, current, pick, pose, moveTo, on('moved')

import { birthplaceRows } from './regions.js';

export const BIRTH = Object.freeze({
  offDeg: 105,        // the reach: degrees off the true wind
  probeM: 400,        // the land probe along the heading, m
  probeStepM: 20,     // its step, m
  lookConeDeg: 60,    // a heading this near the hero feature's bearing probes only up to lookShortM short of it
  lookShortM: 200,    // m
  lookMinM: 150,      // m: the shortest probe
  keelM: 2.6,         // water under this depth is land to the probe (the keel's 1.6 m and 1 m under it: planChart's LANE_DEPTH)
  camOffDeg: 35,      // the hero feature further off the bow than this: the follow camera starts turned toward it
  camMaxDeg: 90,      // at most this far
  camHoldS: 3,        // s of sim the camera holds on the hero before its chase brings it back behind her (followCamera.js FOLLOW.chaseRate)
  showIronsDeg: 50,   // the fireworks evening's heading never closer to the wind than this
  // a row with `approach: true` starts heading in toward its hero (the shore's own scene) on a sailing angle, as near its bearing
  // as the wind allows, with roomM of keel-safe water ahead; the shallow-water assist (or, with it off, the opening's own guard:
  // sim/birthApproach.js) bears her away before the shore. No such heading: the reach rule as before
  approach: Object.freeze({ minOffDeg: 60, maxOffDeg: 150, stepDeg: 10, maxTurnDeg: 40, roomM: 70 }),
  speed: 2.75,        // m/s: she has way on (today's start)
  first: 'fannette',  // the first visit's row (2026-12-02): open water Off Fannette, under way, the island and the tea house in view; Lakeside Marina stays a start to pick
  quietS: 15,         // the stage's quiet after a move (v2/stage/director.js quiet)
  // the move's veil: the time pick's (v2/ui/dayClock.js FADE; v2/tests/birthplace.test.mjs holds them equal), real s
  veil: Object.freeze({ outS: 0.35, holdS: 0.05, inS: 0.45 }),
});

const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const norm360 = (d) => ((d % 360) + 360) % 360;
const bearing = (x0, z0, x1, z1) => norm360(Math.atan2(x1 - x0, -(z1 - z0)) * 180 / Math.PI);   // compass, x east, z south

export function listBirthplaces(waters, { unlocked = ['always'], all = false } = {}) {
  const rows = birthplaceRows(waters);
  return rows.map((r) => {
    const unlock = r.unlock ?? 'always', locked = !unlocked.includes(unlock);
    return { id: r.id, name: r.name, x: r.x, z: r.z, look: r.look ? [r.look[0], r.look[1]] : null, region: r.region ?? null, unlock, why: r.why ?? '', ...(r.mark ? { mark: r.mark } : {}), ...(r.camOffDeg != null ? { camOffDeg: r.camOffDeg } : {}), ...(r.camHoldS != null ? { camHoldS: r.camHoldS } : {}), ...(r.minDepthM != null ? { minDepthM: r.minDepthM } : {}), ...(r.minClearM != null ? { minClearM: r.minClearM } : {}), ...(r.approach ? { approach: true } : {}), ...(r.camShot ? { camShot: { ...r.camShot, at: [...r.camShot.at] } } : {}), ...(r.berth ? { berth: berthOf(r.berth) } : {}), locked };
  }).filter((r) => all || !r.locked);
}

// a row's berth: { x, z, headingDeg, basin: [[x, z] …] | null } (basin: the harbour's enclosure inside its breakwaters, where the
// skipper asks for slow speed)
const berthOf = (b) => ({ x: b.x, z: b.z, headingDeg: b.headingDeg, basin: Array.isArray(b.basin) ? b.basin.map((p) => [p[0], p[1]]) : null });
// is this pose a berth start (the harbour's slip)? B.place and the seamanship read it
export const isBerth = (pose) => !!pose?.berth && Number.isFinite(pose.berth.x) && Number.isFinite(pose.berth.z);

// other names a URL or a saved pick may use for a row (?birth=lakeside: Lakeside Marina's row, id harbour; an old saved or flagged
// 'tessie', Tessie's water before it joined Off Fannette: Off Fannette, so that pick stays where it was; an old 'vikingsholm', a start
// until the whole lake came (two starts a region; Vikingsholm stays a name and an anchorage): Off Fannette, the nearest; an old 'lake',
// Rubicon Point's start until Sand Harbor took its place on the east shore (Rubicon keeps its scenery and its round): Sand Harbor; an old
// 'incline', Off Incline Village until Zephyr Cove took its place (Incline keeps its scenery and its round): Zephyr Cove; an old
// 'zephyr-deep', Off Zephyr Cove until the cove kept one pin (Tessie rises in the deep water off it from Zephyr Cove): Zephyr Cove)
export const BIRTH_ALIAS = Object.freeze({ lakeside: 'harbour', tessie: 'fannette', vikingsholm: 'fannette', lake: 'sand-harbor', incline: 'zephyr-cove', 'zephyr-deep': 'zephyr-cove' });

// pick: an id, or anything else (an old saved 'random' too: the first row)
export function chooseBirthplace(rows, pick) {
  if (!rows.length) return null;
  const id = BIRTH_ALIAS[pick] ?? pick;
  return rows.find((r) => r.id === id) ?? rows.find((r) => r.id === BIRTH.first) ?? rows[0];
}

// the land probe: true when water under keelM lies within probeM along headingDeg from (x, z)
export function landAhead(x, z, headingDeg, depthAt, { probeM = BIRTH.probeM, stepM = BIRTH.probeStepM, keelM = BIRTH.keelM } = {}) {
  if (!depthAt) return false;
  const h = headingDeg * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
  for (let d = stepM; d <= probeM + 1e-6; d += stepM) { const dep = depthAt(x + fx * d, z + fz * d); if (!(dep >= keelM)) return true; }
  return false;
}

// the approach (a row's `approach`): the heading nearest the hero's bearing that sails (minOffDeg to maxOffDeg off the wind) with
// roomM of water over the keel's 2.6 m ahead (and ok(h, W) true: the opening's vetting, birthApproach.js approachClear); then up
// to maxTurnDeg either side of it, nearest first. → degrees, or null
export function approachHeading(bp, W, toLook, depthAt, S = BIRTH, ok = null) {
  const A = S.approach, off0 = wrap180(toLook - W), sign = off0 < 0 ? -1 : 1;
  const sails = (h) => { const o = Math.abs(wrap180(h - W)); return o >= A.minOffDeg - 1e-6 && o <= A.maxOffDeg + 1e-6; };
  const base = norm360(W + sign * Math.max(A.minOffDeg, Math.min(A.maxOffDeg, Math.abs(off0))));
  for (let k = 0; k <= A.maxTurnDeg / A.stepDeg; k++) for (const sg of k ? [1, -1] : [1]) {
    const h = norm360(base + sg * k * A.stepDeg);
    if (sails(h) && !landAhead(bp.x, bp.z, h, depthAt, { probeM: A.roomM, stepM: S.probeStepM, keelM: S.keelM }) && (!ok || ok(h, W))) return h;
  }
  return null;
}

// windDeg: the true wind's FROM direction at the row, compass degrees (live: the WindField's sample there now); depthAt(x, z): m
// of water (positive), for the land probe; showDeg: the fireworks evening's facing (sim/fireworksSite.js facingShow) or null;
// approach: false keeps a shore row on the reach rule (the shallow-water assist off: nothing in play bears her away before the
// shore, so she is not born heading at it); approachOk(headingDeg, windFrom) → false rules a heading in out (main.js: the bear-away
// at its end must be clean, sim/birthApproach.js approachClear). A shore row's pose carries shore: true (the opening watches her course)
export function birthPose(bp, { windDeg, depthAt = null, showDeg = null, speed = BIRTH.speed, approach = true, approachOk = null, S = BIRTH } = {}) {
  const W = norm360(windDeg);
  const look = bp.look ?? null, toLook = look ? bearing(bp.x, bp.z, look[0], look[1]) : null;
  if (bp.berth) {   // tied up in the slip (docking phase 1): the berth's pose, no way on; the wind, the show and the probe do not move her
    const b = berthOf(bp.berth), headingDeg = norm360(b.headingDeg);
    let camYawDeg = 0;
    if (toLook != null) { const d = wrap180(toLook - headingDeg); if (Math.abs(d) > (bp.camOffDeg ?? S.camOffDeg)) camYawDeg = Math.max(-S.camMaxDeg, Math.min(S.camMaxDeg, d)); }
    return { id: bp.id, x: b.x, z: b.z, headingDeg, speed: 0, tack: wrap180(W - headingDeg) > 0 ? 'starboard' : 'port', offWindDeg: Math.abs(wrap180(headingDeg - W)), blocked: false, camYawDeg, rule: 'berth', berth: b };
  }
  let headingDeg, tack, blocked = false, rule = 'reach', awayDeg = null;
  if (showDeg != null && Number.isFinite(showDeg)) {
    // the show wins (owner, 2026-11-18), out of irons: at least showIronsDeg off the wind, on the show's side of it
    rule = 'show';
    const off = wrap180(showDeg - W);
    headingDeg = Math.abs(off) >= S.showIronsDeg ? norm360(showDeg) : norm360(W + (off < 0 ? -1 : 1) * S.showIronsDeg);
    tack = wrap180(W - headingDeg) > 0 ? 'starboard' : 'port';
  } else {
    // the two reaches: W − off has the wind over the starboard side (starboard tack), W + off over the port side
    const stbd = norm360(W - S.offDeg), port = norm360(W + S.offDeg);
    let first = 'starboard';
    if (toLook != null) {
      const ds = Math.abs(wrap180(toLook - stbd)), dp = Math.abs(wrap180(toLook - port));
      if (dp < ds - 1e-6) first = 'port';   // a tie: starboard
    }
    const order = first === 'starboard' ? [['starboard', stbd], ['port', port]] : [['port', port], ['starboard', stbd]];
    // toward the hero (within lookConeDeg of it) the probe stops lookShortM short of it: sailing at the island or the castle is
    // the point, a shore before it is still caught (the probe's floor: lookMinM)
    const dLook = look ? Math.hypot(look[0] - bp.x, look[1] - bp.z) : Infinity;
    const probeFor = (h) => (toLook != null && Math.abs(wrap180(toLook - h)) <= S.lookConeDeg ? Math.min(S.probeM, Math.max(S.lookMinM, dLook - S.lookShortM)) : S.probeM);
    const clear = order.find(([, h]) => !landAhead(bp.x, bp.z, h, depthAt, { ...S, probeM: probeFor(h) }));
    if (clear) [tack, headingDeg] = clear; else { [tack, headingDeg] = order[0]; blocked = true; }
    // a shore row (`approach`) vetted by the opening (approachOk): the reach whose bear-away is clean first, when the first is not
    if (bp.approach && approachOk && clear && !approachOk(headingDeg, W)) {
      const alt = order.find(([, h]) => h !== headingDeg && !landAhead(bp.x, bp.z, h, depthAt, { ...S, probeM: probeFor(h) }) && approachOk(h, W));
      if (alt) [tack, headingDeg] = alt;
    }
    if (bp.approach && approach && !blocked && toLook != null && S.approach) {
      const h = approachHeading(bp, W, toLook, depthAt, S, approachOk);
      if (h != null) { awayDeg = headingDeg; headingDeg = h; tack = wrap180(W - h) > 0 ? 'starboard' : 'port'; rule = 'approach'; }
    }
  }
  let camYawDeg = 0;
  if (toLook != null) { const d = wrap180(toLook - headingDeg); if (Math.abs(d) > (bp.camOffDeg ?? S.camOffDeg)) camYawDeg = Math.max(-S.camMaxDeg, Math.min(S.camMaxDeg, d)); }
  return { id: bp.id, x: bp.x, z: bp.z, headingDeg, speed, tack, offWindDeg: Math.abs(wrap180(headingDeg - W)), blocked, camYawDeg, rule, ...(awayDeg != null ? { awayDeg } : {}), ...(bp.approach ? { shore: true } : {}), ...(bp.camHoldS != null ? { camHoldS: bp.camHoldS } : {}), ...(bp.camShot ? { camShot: bp.camShot } : {}) };
}

// a first card's start on another detail level reloads the page (v2/main.js reloadForPick). The pick rides in session storage; where
// that store is the head script's stand-in in memory (site data blocked: v2/index.html), the reload empties it, so the pick rides
// in the address instead as ?birth=<pick> (it wins for that one load). Any ?birth= already there goes either way (it would win over
// the pick). → the href to load
export function pickReloadHref(href, pick, { carry = false } = {}) {
  const u = new URL(href);
  u.searchParams.delete('birth');
  if (carry && pick) u.searchParams.set('birth', String(pick));
  return u.href;
}
// the load that read a carried ?birth= drops it from the address (history.replaceState: no reload), so a later reload (a mode's,
// the browser's own) or a move in play never replays it. → the href without it, or null when it has none
export function carriedBirthDropped(href) {
  const u = new URL(href);
  if (!u.searchParams.has('birth')) return null;
  u.searchParams.delete('birth');
  return u.href;
}

// which row this page starts at. flags: ?birth=<id> wins for one load (never saved); ?start= or ?heading= alone pin today's
// fixed pose (null here: the captures, the goldens and the page tests that assume it); else the saved pick (settings 'birthplace');
// else the first visit's row
export function resolveStart({ flags = {}, settings = null, waters, seed = 1 } = {}) {
  const rows = listBirthplaces(waters);
  if (!rows.length) return null;
  const birth = flags.birth != null && flags.birth !== '' ? String(flags.birth) : null;
  if (!birth && (flags.start != null || flags.heading != null)) return null;
  let pick = birth, source = 'flag';
  if (!pick) { const saved = settings?.get?.('birthplace'); if (typeof saved === 'string' && saved) { pick = saved; source = 'saved'; } }
  if (!pick) { pick = BIRTH.first; source = 'first'; }
  const row = chooseBirthplace(rows, pick);
  return { id: row.id, pick, source };
}

// The service the UI calls (the card's mini chart, the chart's pins, "Sail from here"):
//   const bp = createBirthplaces({ waters, settings, seed, current, windAt, depthAt, showAt, place, veil, reduced, canMove, approachOn, approachOk });
//   bp.list()              the unlocked rows: { id, name, x, z, look, region, why, locked }
//   bp.current             the row id she started at or last moved to (null: a URL pose)
//   bp.chosen              the saved pick: an id (an old 'random' reads as the first row)
//   bp.pick(id)            remember it (settings 'birthplace'; the next load starts there): → the row, or null for an unknown id
//   bp.pose(id)            the pose from that row now (the live wind)
//   bp.moveTo(id, { instant, silent }) the move under the time pick's veil (0.35 s out, 0.05 s held, 0.45 s in; reduced motion or no veil:
//                          at once): → a promise of { ok, id, pose } or { ok: false, why } ('race', 'knockdown', 'moving', 'unknown')
//   bp.on('moved' | 'pick', fn) → off()   moved: { id, name, pose, from, silent }; pick: { id, pick } (silent: moveTo's { silent },
//                          the page's own re-place of the start, not the player's move: no logbook line)
//   bp.step(dt)            each real frame (the veil's timing), before the frame draws
//   bp.moving              a move's veil is under way
// windAt(x, z) → the true wind's FROM degrees there now; depthAt(x, z) → m; showAt(x, z) → the show's facing or null (outside its
// window); place(pose) does the move (main.js: B.place and the fan-out); veil(opacity, s) the page's veil (null, or hasVeil() false: no fade);
// canMove() → null or the reason a move is refused now; approachOn() → false keeps the shore rows on the reach rule (the assist off); approachOk(row) → birthPose's approachOk for that row, or null;
export function createBirthplaces({ waters, settings = null, seed = 1, current = null, windAt, depthAt = null, showAt = () => null,
  place, veil = null, hasVeil = () => !!veil, reduced = () => false, canMove = () => null, approachOn = () => true, approachOk = null } = {}) {
  const rows = () => listBirthplaces(waters);
  const listeners = { moved: new Set(), pick: new Set() };
  const emit = (type, e) => { for (const fn of [...listeners[type]]) { try { fn(e); } catch { /* a listener's fault stays its own */ } } };
  let cur = current, move = null;
  const poseOf = (row) => birthPose(row, { windDeg: windAt(row.x, row.z), depthAt, showDeg: showAt(row.x, row.z), approach: approachOn(), approachOk: approachOk?.(row) ?? null });
  const rowFor = (id) => rows().find((r) => r.id === id) ?? null;
  function land(m) {
    const pose = poseOf(m.row), from = cur;
    place(pose);
    cur = m.row.id;
    emit('moved', { id: m.row.id, name: m.row.name, pose, from, ...(m.silent ? { silent: true } : {}) });
    m.resolve({ ok: true, id: m.row.id, pose });
  }
  const self = {
    list: () => rows().map((r) => ({ ...r, look: r.look ? [...r.look] : null })),
    get current() { return cur; },
    get chosen() { const s0 = settings?.get?.('birthplace'), s = BIRTH_ALIAS[s0] ?? s0; return typeof s === 'string' && rows().some((r) => r.id === s) ? s : BIRTH.first; },   // an alias reads as its row; an unknown or old value ('random') as the first row
    get moving() { return !!move; },
    pick(id) {
      if (!rows().some((r) => r.id === id)) return null;
      settings?.set?.('birthplace', id);
      emit('pick', { id, pick: id });
      return rows().find((r) => r.id === id);
    },
    pose(id) { const r = rows().find((x) => x.id === id); return r ? poseOf(r) : null; },
    moveTo(id, { instant = false, silent = false } = {}) {   // instant: no veil (the first card: the world is under the loading shell, nobody sees the move)
      if (move) return Promise.resolve({ ok: false, why: 'moving' });
      const why = canMove();
      if (why) return Promise.resolve({ ok: false, why });
      const row = rowFor(id);
      if (!row) return Promise.resolve({ ok: false, why: 'unknown' });
      settings?.set?.('birthplace', id);   // the last pick is remembered
      return new Promise((resolve) => {
        const m = { row, resolve, phase: 'out', s: 0, silent };
        if (instant || !veil || !hasVeil() || reduced()) { land(m); return; }
        move = m; veil(1, BIRTH.veil.outS);
      });
    },
    on(type, fn) { listeners[type]?.add(fn); return () => listeners[type]?.delete(fn); },
    step(dt) {
      const m = move;
      if (!m || !(dt >= 0)) return;
      m.s += dt;
      if (m.phase === 'out') { if (m.s >= BIRTH.veil.outS + BIRTH.veil.holdS) { land(m); m.phase = 'dark'; m.s = 0; } return; }
      if (m.phase === 'dark') { m.phase = 'in'; m.s = 0; veil(0, BIRTH.veil.inS); return; }   // one frame drawn dark at the new place, then up
      if (m.s >= BIRTH.veil.inS) move = null;
    },
  };
  return self;
}
