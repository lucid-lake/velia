// The lake's boats' shared fill (the boats at anchor and the busy lake's cruising boats; living/plugins/anchored.js, busy.js).
import { bumpAt } from '../busyLake.js';
import { packTint, MAX_NEAR_RIVALS } from '../../render/boat.js';
import { fleetLod, LOD_BANDS, lodState } from '../../regatta/lod.js';
import { lodDither, lodDraws } from '../../render/lodCut.js';

// --- the lake's boats: the boats at anchor and the busy lake's cruising boats in one level of detail (regatta/lod.js: by their size on
// the screen, each band change a crossfade), sharing the boat's rival slots for near (fillLake: run by the first of them that is on, once
// a frame); its records are the page's (LAKE: one set per ctx) ---
const LAKE = new WeakMap();
export const lakeOf = (c) => {
  let k = LAKE.get(c);
  if (!k) LAKE.set(c, k = { anchoredPoses: Array.from({ length: MAX_NEAR_RIVALS }, () => ({ x: 0, z: 0, heave: 0, heading: 0, heel: 0, pitch: 0, tint: 0, bare: 1, key: null, dither: 0 })), anchoredShown: 0,
    nearPoses: Array.from({ length: MAX_NEAR_RIVALS }, () => ({})), lakePoses: [], items: [], lodOut: [], lodPts: [], lodSt: lodState(), n: { near: 0, mid: 0, far: 0, fading: 0, anchored: 0 }, floatT: null, floats: null, art: new Map(), view: { eye: null, focalPx: 0 }, mp: { key: null } });
  return k;
};
const BUSY_DRAW_M = 2600;   // the lake's draw distance (the bay's length: a boat this far is a few pixels); a boat fades out past it
const LAKE_BANDS = Object.freeze({ full: Object.freeze({ ...LOD_BANDS.mac, drawM: BUSY_DRAW_M }), lite: Object.freeze({ ...LOD_BANDS.lite, drawM: BUSY_DRAW_M }) });
const rgbaOf = (hex) => { const h = parseInt(String(hex).replace('#', ''), 16); return (0xff000000 | ((h & 255) << 16) | (h & 0xff00) | ((h >> 16) & 255)) >>> 0; };   // render/raceProps.js rgbaOf (its chunk loads later)
// the lake's boats on the slots and the props, once a frame (no race on). f: the frame's fill record (main.js F: dt)
export function fillLake(c, f = null) {
  const { boatR, eye, water } = c, anchored = c.plugins.get('anchored'), busy = c.plugins.get('busy'), k = lakeOf(c), busyN = k.n;
  if (!boatR || (!anchored && !busy)) return;
  const race = !!c.regatta?.on, raceProps = c.raceProps;
  if (anchored) anchored.active = !race;
  if (race) { k.anchoredShown = 0; busyN.near = busyN.mid = busyN.far = busyN.fading = busyN.anchored = 0; if (raceProps?.stats.lake) { raceProps.lakeBegin(); raceProps.lakeEnd(); } return; }   // the race's rivals hold the slots (regatta/index.js setRivals)
  const wy = (x, z) => water.heightAt(x, z);
  // one list: the boats at anchor (bare poles), then the cruising boats; each keeps her record by key
  const items = k.items, pts = k.lodPts;
  items.length = 0; pts.length = 0;
  if (anchored?.active) for (const b of anchored.boats) { const p = b.lodPt ??= { x: 0, z: 0, key: `anchored:${b.id}` }; p.x = b.x + b.ox; p.z = b.z + b.oz; items.push(b); pts.push(p); }
  const nA = items.length;
  const live = busy?.active ? busy.liveBoats : [];
  for (const b of live) { const q = b.phys.state, p = b.lodPt ??= { x: 0, z: 0, key: b.id }; p.x = q.x; p.z = q.z; items.push(b); pts.push(p); }
  busyN.near = busyN.mid = busyN.far = busyN.fading = busyN.anchored = 0; k.anchoredShown = 0;
  if (raceProps) raceProps.lakeBegin();
  const lakePoses = k.lakePoses; lakePoses.length = 0;
  if (items.length) {
    const cssH = f?.cssHeight || c.canvas?.clientHeight || c.canvas?.height || 720;
    k.view.eye = eye; k.view.focalPx = 0.5 * cssH / Math.tan(0.5 * (c.fovDeg ?? 50) * Math.PI / 180);
    fleetLod(k.view, pts, c.feature('fleetDetail').tier === 'full' ? LAKE_BANDS.full : LAKE_BANDS.lite, k.lodOut, k.lodSt, f?.dt ?? 1 / 60);   // src/core/features.js fleetDetail: every near boat on a desktop, one on a phone
    const bt = c.B.t, fdt = k.floatT == null ? 0 : bt - k.floatT; k.floatT = bt;
    let nA0 = 0;
    for (let i = 0; i < items.length; i++) {
      const b = items[i], L = k.lodOut[i], isA = i < nA;
      let P;
      if (isA) {   // at anchor: her pose from the water under her (bow, stern and both sides), swung to her rode
        if (L.band === 'none' && !L.from) continue;
        const x = pts[i].x, z = pts[i].z, fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
        const yb = wy(x + fx * 3, z + fz * 3), ys = wy(x - fx * 3, z - fz * 3), yp = wy(x - fz * 1.4, z + fx * 1.4), yst = wy(x + fz * 1.4, z - fx * 1.4);
        P = lodDraws(L, 'near') && nA0 < k.anchoredPoses.length ? k.anchoredPoses[nA0++] : k.mp;
        P.x = x; P.z = z; P.heading = b.heading; P.heave = (yb + ys + yp + yst) / 4; P.pitch = Math.atan2(yb - ys, 6) * 0.6; P.heel = Math.atan2(yp - yst, 2.8) * 0.5 + (b.kheel || 0);
        P.tint = b.tintP ??= packTint(b.tint); P.key = b.id; P.bare = 1; P.boomAngle = 0; P.jibAngle = 0; P.art = 0;
        busyN.anchored++;
      } else {   // cruising: her float on the boat's sim clock
        const q = b.phys.state, f0 = k.floats.step(b.id, q, bt, fdt), bk = bumpAt(b, bt);
        const fl = bk ? { ...f0, heave: f0.heave + bk.heave, roll: f0.roll + bk.roll, pitch: f0.pitch + bk.pitch } : f0;   // play as Tessie: the jolt where her jaw meets it
        b.float = fl;
        if (L.band === 'none' && !L.from) continue;
        P = lodDraws(L, 'near') ? k.nearPoses[lakePoses.length] ?? k.mp : k.mp;
        P.x = q.x; P.z = q.z; P.heave = fl.heave; P.heading = q.heading; P.heel = (q.heel ?? 0) + fl.roll; P.pitch = fl.pitch; P.boomAngle = q.boomAngle ?? 0; P.jibAngle = q.jibAngle ?? 0;
        P.mainFill = q.mainFill ?? 1; P.jibFill = q.jibFill ?? 1; P.mainDraft = q.mainDraft ?? 1; P.jibDraft = q.jibDraft ?? 1; P.jibBacked = q.jibBacked; P.rudderAngle = q.rudderAngle ?? 0;
        P.tint = b.tintP ??= packTint(b.tint); P.key = b.id; P.bare = b.bare ? 1 : 0; P.art = k.art.get(b.id)?.i ?? 0;
      }
      busyN[L.band === 'none' ? 'far' : L.band]++; if (L.from) busyN.fading++;
      if (lodDraws(L, 'near') && lakePoses.length < MAX_NEAR_RIVALS && P !== k.mp) { P.dither = lodDither(L, 'near'); lakePoses.push(P); if (isA) k.anchoredShown++; }
      if (!raceProps) continue;
      const rgba = isA ? 0xffffffff : (b.rgba ??= rgbaOf(b.tint)), art = isA ? null : k.art.get(b.id)?.packed ?? null;
      if (lodDraws(L, 'mid')) raceProps.lakePutBoat('sloop', P, rgba, art, lodDither(L, 'mid'), P.tint);
      if (lodDraws(L, 'far')) raceProps.lakePutBoat('far', P, rgba, art, lodDither(L, 'far'), P.tint);
    }
  }
  if (raceProps) raceProps.lakeEnd();
  if (busy && !raceProps && live.length) c.raceKit();   // the middle and far boats' pipeline: Regatta's props (their chunk after the first frame)
  if (anchored && !raceProps && nA) c.raceKit();
  boatR.setRivals(lakePoses.length, lakePoses);
}
