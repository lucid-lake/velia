// The glider's Launch: the best sunlit, lake-facing slope near the boat, and the first aloft pose beside its thermal. Pure.
//   findLaunch({ from, hour, tReal, height, sunAt, cover, towns, sites, thermals, windAt, side }) → LaunchResult
//     from { x, z } the boat; hour the day clock; height(x, z) m above the lake; sunAt(h) → { x, y, z, elevDeg };
//     cover: createCover(table); towns: [{ x, z, place }] (the region names; 'town' and 'village' are kept clear);
//     sites: { launches: [{ id, name, slope: [x, z], facingDeg }] } or null; thermals (optional): pins the launch thermal;
//     windAt (optional) (x, z) → { vx, vz }: the surface wind there (the lee, and the core's lean as the air leans it: by the
//     wind at its source).
//   → { ok: true, site: { id, name, slope: { x, z }, facingDeg, source }, thermalId, at: { p, heading, speedMs },
//       eagle: { x, y, z }, hourTo: null | 17.5 }
// The search: authored launches first (sunlit enough now), then rings every 150 m out to 2.5 km on 24 bearings (3.5 km
// if none passes), each candidate a real slope (10°–38°, 60 m or more up), lake-facing (water within 2 km down the fall
// line), sunlit, inside the cover table, low enough to climb 250 m before the lift fades under the ceiling, never within 500 m
// of town cover or 600 m of a town or village name. Score: the
// sun on the slope, height, rock, nearness, water nearness, the start's detailed level, and the lee: a slope whose ground
// falls away downwind would send the drifting thermal into sinking air, as pilots know, so the wind marks it down. It never
// fails: with no slope, the thermal goes 300 m inland of the nearest shore and the wing 400 m above it, on its circle.
// Before the sun is 3° up the hour glides to 17:30 first.
// The pose: a third of the lift's top above the thermal's source or the slope, whichever is higher, within 300–450 m (Allen's
// mean updraft is near its peak from a quarter to a third of the top and wider there; that high, her chase view over a shore
// slope looks out past the beach to the lake), heading along the contour
// with the low sun behind or beside the camera, at trim speed, already on the circle a pilot flies in that core: 32 m from it on
// the side she turns (side 1: clockwise from above, the eagle's way), 25 m ahead of abeam, so a bank keeps her climbing from the
// first frame; raised in 50 m steps until 600 m ahead clears the ground by 150 m.
import { THERMALS, dayCurve } from '../thermals.js';
import { POLARS, steadyGlide } from './polars.js';
import { rho } from './flight.js';

export const LAUNCH = Object.freeze({
  reach: [2500, 3500], ring0: 300, ringStep: 150, bearings: 24,
  minH: 60, roomM: 250, slopeDeg: [10, 38], waterM: 2000, waterStep: 50, townCoverM: 500, townUrban: 0.1, townNameM: 600,
  authoredIns: 0.4, darkElevDeg: 3, darkHour: 17.5,
  height: [300, 450], clearM: 150, aheadM: 600, probes: 8, raiseM: 50, maxM: 550, circleM: 32, rollInM: 25,
  eagleUpM: 10,   // the eagle's start over the launch height on the column: inside the chase view (its top edge 15° over the eye, 6 m up)
  lake: { up: 400, offM: 300, findM: 5000 },   // the thermal 300 m inland of the nearest shore
  w: { ins: 1.0, h: 0.6, rock: 0.3, dist: 0.3, water: 0.3, level: 0.3, lee: 4 },
  lee: { upM: 250, downM: 500, cap: 0.5, fullMs: 6 },
});
const DEG = Math.PI / 180, L = LAUNCH;

export function findLaunch({ from, hour, tReal = 0, height, sunAt, cover, towns = [], sites = null, thermals = null, windAt = null, side = 1, polar = POLARS.hang }) {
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
  const facingOf = (n) => ((Math.atan2(-n.gx, n.gz) / DEG) + 360) % 360;   // downslope: −∇h, as a compass bearing (0 north)

  function candidate(x, z, R) {
    const hh = height(x, z);
    if (hh < L.minH) return null;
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
    const n = normal(a.slope[0], a.slope[1]);
    if (ins(n) >= L.authoredIns) { site = { id: a.id, name: a.name, slope: { x: a.slope[0], z: a.slope[1] }, facingDeg: a.facingDeg, source: 'authored' }; break; }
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
  return place(site);

  function place(st, over = null) {
    const D = dayCurve(h), zi = Math.max(THERMALS.pin.zi, THERMALS.ziLo + (THERMALS.ziHi - THERMALS.ziLo) * D);
    const up = over ?? Math.min(L.height[1], Math.max(L.height[0], 0.32 * zi));
    const thermalId = thermals ? thermals.pin({ x: st.slope.x, z: st.slope.z, tReal }) : null;
    const src = thermals?.cell(Math.floor(st.slope.x / THERMALS.cellM), Math.floor(st.slope.z / THERMALS.cellM)) ?? null;
    const sx = src?.sx ?? st.slope.x, sz = src?.sz ?? st.slope.z, sy = src?.sy ?? Math.max(0, height(sx, sz));
    // along the contour, the way that keeps the sun behind or beside
    const f = st.facingDeg * DEG, az = Math.atan2(sun.x, -sun.z);
    const opts = [f + Math.PI / 2, f - Math.PI / 2];
    const away = (hd) => Math.abs(Math.atan2(Math.sin(hd - az), Math.cos(hd - az)));
    const heading = (away(opts[0]) >= away(opts[1]) ? opts[0] : opts[1] + 2 * Math.PI) % (2 * Math.PI);
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    const y0 = Math.max(0, height(st.slope.x, st.slope.z), sy);   // Allen's heights count from the thermal's source
    let y = y0 + up;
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
    return {
      ok: true, site: st, thermalId, hourTo,
      at: { p: { x: px, y, z: pz }, heading, speedMs },
      eagle: { x: cx, y: y + L.eagleUpM, z: cz },
    };
  }

  // no slope passed: the thermal on the nearest land, the wing 400 m over the lake beside it, the core ahead
  function lakeLaunch() {
    let shore = null;
    for (let d = 100; d <= L.lake.findM && !shore; d += 100) for (let k = 0; k < L.bearings; k++) {
      const b = (k * 360 * DEG) / L.bearings, x = from.x + d * Math.sin(b), z = from.z - d * Math.cos(b);
      if (height(x, z) > 0) { shore = { x, z, b }; break; }
    }
    const b = shore ? shore.b : 0, sx = shore ? shore.x : from.x, sz = shore ? shore.z : from.z;
    const st = { id: 'lake', name: null, slope: { x: sx + L.lake.offM * Math.sin(b), z: sz - L.lake.offM * Math.cos(b) }, facingDeg: ((b / DEG) + 180) % 360, source: 'lake' };
    return place(st, L.lake.up);
  }
}
