// The glider's Launch: the best sunlit, lake-facing slope near the boat, and the first aloft pose beside its thermal. Pure.
//   findLaunch({ from, hour, tReal, height, sunAt, cover, towns, sites, thermals, windAt, side, wave }) → LaunchResult
//     from { x, z } the boat; hour the day clock; height(x, z) m above the lake; sunAt(h) → { x, y, z, elevDeg };
//     cover: createCover(table); towns: [{ x, z, place }] (the region names; 'town' and 'village' are kept clear);
//     sites: { launches: [{ id, name, slope: [x, z], facingDeg? }] } or null (the region rows' authored launches: regions.js
//     gliderSitesOf; one within 3.5 km of the boat and sunlit enough now is taken first); thermals (optional): pins the launch thermal;
//     windAt (optional) (x, z) → { vx, vz }: the surface wind there (the lee, and the core's lean as the air leans it: by the
//     wind at its source); polar: the craft's row (its trim speed, and its height band: LAUNCH.bands, else height);
//     others (optional) [{ x, z }]: the other starts, when from is a start picked to launch from (living/gliderPlayer.js): its launch is
//     then its own, never a neighbour's (below).
//   → { ok: true, site: { id, name, slope: { x, z }, facingDeg, source }, thermalId, at: { p, heading, speedMs },
//       eagle: { x, y, z }, hourTo: null | 17.5 }
// A start's own launch (others given): every launch, authored or searched, lies nearer to from than to any other start, and a searched
// one (or the lake launch's thermal) keeps apartM from the authored launches that are another start's; so two starts never fly from
// the same slope (Off Fannette keeps the north wall of Emerald Bay; the narrows, with no slope of its own clear of the houses, flies
// over its south headland).
// The search: authored launches first (sunlit enough now), then rings every 150 m out to 2.5 km on 24 bearings (3.5 km
// if none passes), each candidate a real slope (10°–38°, 60 m or more up), lake-facing (water within 2 km down the fall
// line), sunlit, inside the cover table, low enough to climb 250 m before the lift fades under the ceiling, never within 500 m
// of town cover or 600 m of a town or village name. Score: the
// sun on the slope, height, rock, nearness, water nearness, the start's detailed level, and the lee: a slope whose ground
// falls away downwind would send the drifting thermal into sinking air, as pilots know, so the wind marks it down. It never
// fails: with no slope, the thermal goes 300 m inland of the nearest shore and the wing 400 m above it, on its circle.
// Before the sun is 3° up the hour glides to 17:30 first.
// The pose: a third of the lift's top above the thermal's source or the slope, whichever is higher, within 300–450 m (Allen's
// mean updraft is near its peak from a quarter to a third of the top and wider there), heading where her chase view holds the
// most lake with a low sun out of the frame, at trim speed, already on the circle a pilot flies in that core: 32 m from it on
// the side she turns (side 1: clockwise from above, the eagle's way), 25 m ahead of abeam, so a bank keeps her climbing from the
// first frame; raised in 50 m steps until 600 m ahead clears the ground by 150 m.
// The sailplane does not foot-launch: the same search picks the slope, and the tow releases it over the lake (release: LAUNCH.tow).
// The ridge line (ridge: { fly, crownsAt }, sim/glider/ridgeLine.js): each foot launch is first looked for
// along the slope instead: on each of the 24 headings, the start whose straight glide passes the launch column on her turning side,
// meets its edge at 4–6 s and runs low over the crowns (ridgeTrack), best first by those seconds and the lake in the chase view; the
// first whose hands-off flight keeps RIDGE's rule for 20 s and clears the surface for 2 min, and from which the circling pilot climbs
// RIDGE.climbM in its column in 2 min (fly), is taken, else the pose above.
import { soaringRelease } from './soaring.js';
import { THERMALS, dayCurve } from '../thermals.js';
import { POLARS, steadyGlide } from './polars.js';
import { rho } from './flight.js';
import { RIDGE, ridgeTrack, ridgeOf, clearOf, climbOf, canopyOf } from './ridgeLine.js';

export const LAUNCH = Object.freeze({
  reach: [2500, 3500], ring0: 300, ringStep: 150, bearings: 24,
  minH: 60, roomM: 250, slopeDeg: [10, 38], waterM: 2000, waterStep: 50, townCoverM: 500, townUrban: 0.1, townNameM: 600,
  authoredIns: 0.4, apartM: 1200, darkElevDeg: -4, darkHour: 17.5,   // a launch flies the sunset and the first of the dusk; darker than that glides the hour
  height: [300, 450], clearM: 150, aheadM: 600, probes: 8, raiseM: 50, maxM: 550, circleM: 32, rollInM: 25,
  bands: { para: [200, 300] },
  // The sailplane's turn at trim needs about 100 m of radius. The tow
  // targets a broad source, twice the width of a normal launch thermal.
  // The alternative is a release over the lake, offM from shore
  // (or the boat's own place when nearer the shore), upM over the lake, heading along that shore with the most lake in the view
  // waveUpM: on a wave day the tow climbs over the ridge tops, into the wave's smooth air
  tow: { upM: 850, reserveM: 250, leadS: 12, width: 2, waveUpM: 1200, offM: 900, stepM: 50, findM: 6000 },
  eagleUpM: 10,   // the eagle's start over the launch height on the column: inside the chase view (its top edge 15° over the eye, 6 m up)
  lake: { up: 400, offM: 300, findM: 5000 },   // the thermal 300 m inland of the nearest shore
  w: { ins: 1.0, h: 0.6, rock: 0.3, dist: 0.3, water: 0.3, level: 0.3, lee: 4, view: 1.0, column: 2.0 },   // view, column: the ridge line's (the lake in its view, her height over the source)
  lee: { upM: 250, downM: 500, cap: 0.5, fullMs: 6 },
  columnM: 250,   // the ridge line's height over the column's source that scores in full
  view: { fromDeg: 3, toDeg: 34, rays: 16, sunHighDeg: 25, sunOffDeg: 45 },   // the launch heading: the chase view's lower band (its lens 50°, pitched 10° down)
});
const DEG = Math.PI / 180, L = LAUNCH;

export function findLaunch({ from, hour, tReal = 0, height, sunAt, cover, towns = [], sites = null, thermals = null, windAt = null, side = 1,
  polar = POLARS.hang, ridge = null, wave = false, others = null }) {
  let h = hour, hourTo = null;
  if (sunAt(h).elevDeg < L.darkElevDeg) { h = L.darkHour; hourTo = L.darkHour; }
  const s = sunAt(h), sun = { x: s.x, y: s.y, z: s.z };
  const cv = {};
  const normal = (x, z) => {
    const gx = (height(x + 40, z) - height(x - 40, z)) / 80, gz = (height(x, z + 40) - height(x, z - 40)) / 80;
    const l = Math.hypot(gx, 1, gz);
    return { nx: -gx / l, ny: 1 / l, nz: -gz / l, gx, gz, steep: Math.hypot(gx, gz) };
  };
  const ins = (n) => Math.max(0, n.nx * sun.x + n.ny * sun.y + n.nz * sun.z);
  const nearTown = (x, z) => {
    for (const t of towns) if ((t.place === 'town' || t.place === 'village') && Math.hypot(t.x - x, t.z - z) < L.townNameM) return true;
    // every cover cell that reaches within townCoverM of the point
    const C = cover.cellM, R = L.townCoverM;
    for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      const nx = Math.max(i * C, Math.min(x, (i + 1) * C)), nz = Math.max(j * C, Math.min(z, (j + 1) * C));
      if (Math.hypot(nx - x, nz - z) > R) continue;
      cover.coverOf((i + 0.5) * C, (j + 0.5) * C, cv);
      if (cv.known && cv.urban > L.townUrban) return true;
    }
    return false;
  };
  // the distance to water down the fall line, or Infinity past waterM
  const waterDown = (x, z) => {
    let px = x, pz = z;
    for (let d = 0; d <= L.waterM; d += L.waterStep) {
      if (height(px, pz) < 0) return d;
      const n = normal(px, pz), g = Math.hypot(n.gx, n.gz) || 1;
      px -= (n.gx / g) * L.waterStep; pz -= (n.gz / g) * L.waterStep;
    }
    return Infinity;
  };
  // the ground's rise along the wind across the launch (250 m upwind to 500 m downwind), scaled by the wind there: negative where
  // the thermal would drift down a lee slope into sinking air; 0 in calm
  const leeOf = (x, z) => {
    const wd = windAt?.(x, z), U0 = wd ? Math.hypot(wd.vx, wd.vz) : 0;
    if (!(U0 > 0)) return 0;
    const ux = wd.vx / U0, uz = wd.vz / U0;
    const rise = (Math.max(0, height(x + ux * L.lee.downM, z + uz * L.lee.downM)) - Math.max(0, height(x - ux * L.lee.upM, z - uz * L.lee.upM))) / (L.lee.upM + L.lee.downM);
    return Math.max(-L.lee.cap, Math.min(L.lee.cap, rise)) * Math.min(1, U0 / L.lee.fullMs);
  };
  // a point of this start's own (nearer to from than to every other start); the authored launches that are another start's
  const mine = (x, z) => { const d = Math.hypot(x - from.x, z - from.z); return !others || others.every((o) => Math.hypot(x - o.x, z - o.z) >= d); };
  const theirs = others ? (sites?.launches ?? []).filter((a) => !mine(a.slope[0], a.slope[1])) : [];
  const own = (x, z) => mine(x, z) && !theirs.some((a) => Math.hypot(a.slope[0] - x, a.slope[1] - z) < L.apartM);
  const facingOf = (n) => ((Math.atan2(-n.gx, n.gz) / DEG) + 360) % 360;   // downslope: −∇h, as a compass bearing (0 north)

  function candidate(x, z, R) {
    const hh = height(x, z);
    if (hh < L.minH || !own(x, z)) return null;
    // room to climb: the lowest launch height over the slope or its cell's source still roomM under the lift's fade at the ceiling
    const src = thermals?.cell(Math.floor(x / THERMALS.cellM), Math.floor(z / THERMALS.cellM)) ?? null;
    if (Math.max(hh, src?.sy ?? hh) + L.height[0] + L.roomM > THERMALS.ceilM - THERMALS.ceilFadeM) return null;
    const n = normal(x, z), ang = Math.atan(n.steep) / DEG;
    if (ang < L.slopeDeg[0] || ang > L.slopeDeg[1]) return null;
    cover.coverOf(x, z, cv);
    if (!cv.known) return null;
    const rock = cv.rock, i = ins(n);
    if (!(i > 0)) return null;
    if (nearTown(x, z)) return null;
    const wd = waterDown(x, z);
    if (wd === Infinity) return null;
    const W = L.w;
    const score = W.ins * i + (W.h * Math.min(hh, 500)) / 500 + W.rock * rock - (W.dist * Math.hypot(x - from.x, z - from.z)) / R -
      (W.water * wd) / L.waterM + (cover.inLevel(x, z) ? W.level : 0) + W.lee * leeOf(x, z);
    return { x, z, h: hh, n, score, ins: i };
  }

  let site = null;
  for (const a of sites?.launches ?? []) {
    if (Math.hypot(a.slope[0] - from.x, a.slope[1] - from.z) > L.reach[1] || !mine(a.slope[0], a.slope[1])) continue;
    const n = normal(a.slope[0], a.slope[1]);
    if (ins(n) >= L.authoredIns) { site = { id: a.id, name: a.name, slope: { x: a.slope[0], z: a.slope[1] }, facingDeg: a.facingDeg ?? facingOf(n), source: 'authored' }; break; }
  }
  for (const R of site ? [] : L.reach) {
    let best = null;
    for (let ring = L.ring0; ring <= R; ring += L.ringStep) for (let k = 0; k < L.bearings; k++) {
      const b = (k * 360 * DEG) / L.bearings, x = from.x + ring * Math.sin(b), z = from.z - ring * Math.cos(b);
      const c = candidate(x, z, R);
      if (c && (!best || c.score > best.score)) best = c;
    }
    if (best) { site = { id: 'search', name: null, slope: { x: best.x, z: best.z }, facingDeg: facingOf(best.n), source: 'search' }; break; }
  }
  if (!site) return lakeLaunch();
  return polar.id === 'sailplane' ? release(site) : place(site);

  function place(st, over = null) {
    const D = dayCurve(h), zi = Math.max(THERMALS.pin.zi, THERMALS.ziLo + (THERMALS.ziHi - THERMALS.ziLo) * D);
    const band = L.bands[polar.id] ?? L.height;
    const up = over ?? Math.min(band[1], Math.max(band[0], 0.32 * zi));
    const thermalId = thermals ? thermals.pin({ x: st.slope.x, z: st.slope.z, tReal }) : null;
    const src = thermals?.cell(Math.floor(st.slope.x / THERMALS.cellM), Math.floor(st.slope.z / THERMALS.cellM)) ?? null;
    const sx = src?.sx ?? st.slope.x, sz = src?.sz ?? st.slope.z, sy = src?.sy ?? Math.max(0, height(sx, sz));
    const y0 = Math.max(0, height(st.slope.x, st.slope.z), sy);   // Allen's heights count from the thermal's source
    let y = y0 + up;
    const heading = lakeHeading(sx, sz, y, st.facingDeg * DEG);
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    // the core at her height leans downwind by the wind at its source (sim/thermals.js leans each column by its own source's wind)
    const wd = windAt?.(sx, sz), U = wd ? Math.hypot(wd.vx, wd.vz) : 0, lean = THERMALS.lean.max * Math.min(1, U / THERMALS.lean.atMs);
    const zt = Math.max(0, y - sy);
    const cx = sx + (U > 0 ? (wd.vx / U) * lean * zt : 0), cz = sz + (U > 0 ? (wd.vz / U) * lean * zt : 0);
    // the core on her right (side 1) or left, and rollInM ahead of abeam: rolling into the bank carries her on about that far, so the
    // circle she settles on is centred on it
    const px = cx - side * Math.cos(heading) * L.circleM - fx * L.rollInM, pz = cz - side * Math.sin(heading) * L.circleM - fz * L.rollInM;
    for (let raise = 0; raise <= L.maxM - up; raise += L.raiseM) {
      let clear = true;
      for (let k = 1; k <= L.probes; k++) { const d = (L.aheadM * k) / L.probes; if (y - Math.max(0, height(px + fx * d, pz + fz * d)) < L.clearM) { clear = false; break; } }
      if (clear || y - y0 >= L.maxM) break;
      y += L.raiseM;
    }
    const speedMs = steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
    const col = (yy) => { const z2 = Math.max(0, yy - sy); return { x: sx + (U > 0 ? (wd.vx / U) * lean * z2 : 0), z: sz + (U > 0 ? (wd.vz / U) * lean * z2 : 0) }; };
    return alongRidge({
      ok: true, site: st, thermalId, hourTo,
      at: { p: { x: px, y, z: pz }, heading, speedMs },
      eagle: { x: cx, y: y + L.eagleUpM, z: cz },
    }, col, sy, wd);
  }

  // the ridge line in place of the pose: null ridge, no pinned thermal or no heading that keeps the rule leaves the pose as it is
  function alongRidge(pose, col, sy, wd) {
    if (!ridge || pose.thermalId == null) return pose;
    const canopy = canopyOf(ridge.crownsAt), surface = (x, z) => Math.max(0, height(x, z), canopy(x, z)), wood = (x, z) => canopy(x, z) > Math.max(0, height(x, z));
    const tries = [];
    for (let k = 0; k < L.bearings; k++) {
      const b = (k * 2 * Math.PI) / L.bearings;
      for (const passM of RIDGE.passes) for (const metAt of RIDGE.metAts) {
        let tr = null, y = pose.at.p.y;
        for (let it = 0; it < 2; it++) {   // the column leans with height: its place at the height the track asks for, found again
          const g = steadyGlide(polar, polar.clTrim, rho(y));
          tr = ridgeTrack({ core: col(y), heading: b, side, V: g.speedMs, sink: g.sinkMs, footM: polar.footM, wind: wd ?? undefined, surface, wood, passM, metAt });
          if (!tr) break;
          y = tr.p.y;
        }
        if (!tr || tr.p.y < sy + RIDGE.minM) continue;
        // the score: the low seconds, the lake in the view, and her height over the column's source (a low column is narrow and weak)
        tries.push({ b, tr, metAt, score: tr.lowS / RIDGE.lookS + L.w.view * viewShare(tr.p.x, tr.p.z, tr.p.y, b) + L.w.column * Math.min(1, (tr.p.y - sy) / L.columnM) });
      }
    }
    tries.sort((a, c) => c.score - a.score);
    let weak = 0;   // the starts from which the circling pilot did not climb: after RIDGE.weak of them the column is too young for this craft
    for (const { b, tr, metAt } of tries.slice(0, RIDGE.tries)) {
      if (weak >= RIDGE.weak) break;
      const at = { p: { ...tr.p }, heading: b, speedMs: steadyGlide(polar, polar.clTrim, rho(tr.p.y)).speedMs };
      // the straight glide is a guess (the air aloft, the ridge's lift and the edge's roll move her): flown, then moved along the
      // heading by the edge's lateness and up or down by the least height's miss, at most RIDGE.refine times
      let r = ridgeOf(ridge.fly(polar, at, RIDGE.lookS));
      for (let k = 0; k < RIDGE.refine && !r.ok && r.metS != null && Number.isFinite(r.minM); k++) {
        const ahead = (r.metS - metAt) * at.speedMs;
        at.p.x += Math.sin(b) * ahead; at.p.z -= Math.cos(b) * ahead; at.p.y += RIDGE.minM + RIDGE.padM - r.minM;
        r = ridgeOf(ridge.fly(polar, at, RIDGE.lookS));
      }
      if (!r.ok || at.p.y < sy + RIDGE.minM) continue;
      const clearance = clearOf(ridge.fly(polar, at, RIDGE.handsS));
      if (clearance < RIDGE.clearM + RIDGE.padM) continue;
      // A quarter-second wind sample can drift into the next row of trees
      // over two minutes. Recheck low passes with the actual flight tick.
      if (clearance < RIDGE.minM && clearOf(ridge.fly(polar, at, RIDGE.handsS, false, true)) < RIDGE.clearM + RIDGE.padM) continue;
      if (climbOf(ridge.fly(polar, at, RIDGE.handsS, true)) < RIDGE.climbM) { weak++; continue; }   // and the circling pilot still climbs in its column
      const c = col(at.p.y);
      return { ...pose, at, eagle: { x: c.x, y: at.p.y + L.eagleUpM, z: c.z }, ridge: true };
    }
    return pose;
  }

  // the share of water under the chase view's lower part on heading b from (x, y, z)
  function viewShare(x, z, y, b) {
    let w = 0;
    for (let j = 0; j < L.view.rays; j++) {
      const a = (L.view.fromDeg + ((L.view.toDeg - L.view.fromDeg) * j) / (L.view.rays - 1)) * DEG, d = y / Math.tan(a);
      if (height(x + Math.sin(b) * d, z - Math.cos(b) * d) < 0) w++;
    }
    return w / L.view.rays;
  }
  // the heading whose chase view holds the most lake: the share of water under the view's lower part (3° to 34° under the
  // horizon), looked for every 15°; a low sun (under 25°) stays out of the frame (45° or more off the heading); ties go to the
  // bearing nearest the slope's facing
  function lakeHeading(x, z, y, facing) {
    const az = Math.atan2(sun.x, -sun.z), low = s.elevDeg < L.view.sunHighDeg, off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    let best = facing, bestW = -1, bestOff = Infinity;
    for (let k = 0; k < L.bearings; k++) {
      const b = (k * 2 * Math.PI) / L.bearings;
      if (low && off(b, az) < L.view.sunOffDeg * DEG) continue;
      const w = viewShare(x, z, y, b);
      const o = off(b, facing);
      if (w > bestW || (w === bestW && o < bestOff)) { best = b; bestW = w; bestOff = o; }
    }
    return ((best % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  }

  // the sailplane's start: the tow releases it over the lake near the boat, offM off the shore below the chosen slope, upM over the lake
  // (under the lift's ceiling), heading along the shore (the slope's wall on one hand, its ridge lift and its pinned thermal a turn away)
  // with the most lake in the view; the eagle circles the slope's thermal as for every craft
  function release(st) {
    const T = L.tow, thermalId = thermals ? thermals.pin({ x: st.slope.x, z: st.slope.z, tReal, width: wave ? 1 : T.width }) : null;
    const dx = st.slope.x - from.x, dz = st.slope.z - from.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    // the last water on the way from the boat to the slope, then back offM from it (never behind the boat)
    let shore = 0;
    for (let k = 0; k <= Math.min(d, T.findM); k += T.stepM) { if (height(from.x + ux * k, from.z + uz * k) >= 0) break; shore = k; }
    const back = Math.max(0, shore - T.offM), px = from.x + ux * back, pz = from.z + uz * back;
    const y = Math.max(wave ? T.waveUpM : T.upM, Math.max(0, height(px, pz)) + L.clearM);
    const along = Math.atan2(ux, -uz) + Math.PI / 2;   // the shore's way: across the line to the slope
    const heading = lakeHeading(px, pz, y, along);
    const speedMs = steadyGlide(polar, polar.clTrim, rho(y)).speedMs;
    const src = thermals?.cell(Math.floor(st.slope.x / THERMALS.cellM), Math.floor(st.slope.z / THERMALS.cellM)) ?? null;
    const ey = wave ? Math.max(0, height(st.slope.x, st.slope.z), src?.sy ?? 0) + L.height[0] : y + L.eagleUpM;
    const sx = src?.sx ?? st.slope.x, sz = src?.sz ?? st.slope.z, sy = src?.sy ?? Math.max(0, height(sx, sz));
    const wd = windAt?.(sx, sz), U = wd ? Math.hypot(wd.vx, wd.vz) : 0, lean = THERMALS.lean.max * Math.min(1, U / THERMALS.lean.atMs);
    const col = (yy) => { const z2 = Math.max(0, yy - sy); return { x: sx + (U > 0 ? (wd.vx / U) * lean * z2 : 0), z: sz + (U > 0 ? (wd.vz / U) * lean * z2 : 0) }; };
    const pose = { ok: true, site: st, thermalId, hourTo, at: { p: { x: px, y, z: pz }, heading, speedMs }, eagle: { ...col(ey), y: ey } };
    return wave ? pose : soaringRelease({ pose, polar, ridge, col, side, height, viewShare, launch: L });
  }

  // no slope passed: the thermal on the nearest land, the wing 400 m over the lake beside it, the core ahead (a start's own: the
  // nearest land whose thermal is its own, else the nearest)
  function lakeLaunch() {
    let shore = null, first = null;
    for (let d = 100; d <= L.lake.findM && !shore; d += 100) for (let k = 0; k < L.bearings; k++) {
      const b = (k * 360 * DEG) / L.bearings, x = from.x + d * Math.sin(b), z = from.z - d * Math.cos(b);
      if (!(height(x, z) > 0)) continue;
      first ??= { x, z, b };
      if (own(x + L.lake.offM * Math.sin(b), z - L.lake.offM * Math.cos(b))) { shore = { x, z, b }; break; }
    }
    shore ??= first;
    const b = shore ? shore.b : 0, sx = shore ? shore.x : from.x, sz = shore ? shore.z : from.z;
    const st = { id: 'lake', name: null, slope: { x: sx + L.lake.offM * Math.sin(b), z: sz - L.lake.offM * Math.cos(b) }, facingDeg: ((b / DEG) + 180) % 360, source: 'lake' };
    return polar.id === 'sailplane' ? release(st) : place(st, L.lake.up);
  }
}
