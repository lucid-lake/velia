// The sailor layers' seat in the live chart (liveChart.js): the shared file's store, the zoom table's answer kept while its inputs
// stand, the ground layer's lines, the numerals stamped by the draw, the marks' boxes and the cost counters (stats().sailor*).
//   createSailorLayer({ layers, dirty, canvas2d, dpr, touch, ink, bake }) → { ask(), want(mpp), key(mpp), ground(g, v, w, h, glass), timeGround(fn),
//     boxes(v, W, H, mpp), stamp(g, v, W, H, mpp, { keep, lay, nById, closest }), stats() }
//   bake() → [[x, z, 'depth'], …]: the ground bake's soundings, stamped at the closest zoom on a chart with no rows or before the file is in
//   layers() → { depth, marks } | null (the layer switch's rows; null: none, the chart draws nothing of this)
import { titleBlock } from './titleBlock.js';
import { sharedSailor, SAILOR_URL, sailorWanted, wantKey, drawSailorGround, soundingsIn, soundingSprite, markBoxes, SAILOR } from './sailor.js';

export function createSailorLayer({ layers, dirty, canvas2d, dpr, touch, ink, bake = () => [] }) {
  const store = sharedSailor(SAILOR_URL);
  store.watch(dirty);
  let memo = { mpp: -1, touch: null, depth: null, marks: null, out: null };
  const BP = [0, 0], ms = { ground: [], lines: [], num: [] }, st = { work: null, stamps: 0, stampsMax: 0 };
  const push = (a, v, n = 60) => { a.push(v); if (a.length > n) a.shift(); };
  const want = (mpp) => {
    const L = layers();
    if (!L || !store.data) return null;
    if (memo.mpp !== mpp || memo.touch !== touch() || memo.depth !== L.depth || memo.marks !== L.marks) {
      const out = sailorWanted(mpp, L, touch());
      out.key = wantKey(out);
      memo = { mpp, touch: touch(), depth: L.depth, marks: L.marks, out };
    }
    return memo.out;
  };
  const sprites = new Map();
  const sprite = (dm) => {
    const key = `${dm}|${dpr()}|${touch() ? 1 : 0}`;
    let s = sprites.get(key);
    if (!s) { s = soundingSprite(dm, { dpr: dpr(), canvas2d, touch: touch(), alpha: ink.sounding, haloA: ink.soundingHalo }); sprites.set(key, s); if (sprites.size > 600) sprites.delete(sprites.keys().next().value); }
    return s;
  };
  const stat = (a) => { const s = [...a].sort((x, y) => x - y); return { max: +(s.at(-1) ?? 0).toFixed(2), last: +(a.at(-1) ?? 0).toFixed(2), mean: +(a.reduce((p, x) => p + x, 0) / Math.max(1, a.length)).toFixed(3) }; };
  return {
    ask() { if (layers()) store.ask(); },
    want,
    key: (mpp) => { const w = want(mpp); return w ? `${w.key}${store.version}` : ''; },
    // the lines and symbols into the ground layer g
    ground(g, v, w, h, glass, room = null) {
      // reserve: the datum, credit and lake-fact lines (screen css px; the cached layer's own margin on each side), kept clear of the 5 mph words
      const m = room ? (w - room.W) / 2 : 0, reserve = [];
      if (room) {
        const { ins, W, H } = room;
        for (const b of [...titleBlock(ins, W, H).boxes, [ins.left + 10, H - ins.bottom - 36, ins.left + 420, H - ins.bottom + 2]]) reserve.push(b.map((c) => c + m));
      }
      const sw = want(v.mpp), t = performance.now();
      if (!sw) return null;
      st.work = drawSailorGround(g, v, w, h, store.data, sw, { glass, touch: touch(), reserve }); push(ms.lines, performance.now() - t);
      return st.work;
    },
    timeGround(fn) { const t = performance.now(); fn(); push(ms.ground, performance.now() - t); },
    boxes: (v, W, H, mpp) => { const sw = want(mpp); return sw ? markBoxes(store.data, v, W, H, sw, (st.work?.labels ?? []).map((q) => { v.toPx(q.wx, q.wz, BP); return { x: BP[0], y: BP[1] }; })) : []; },
    // the numerals: with Depth on the file's (the forced one first, then the shallowest), else the ground bake's while there are no rows or
    // the file is not in; never under a name or a mark, never two touching
    stamp(g, v, W, H, mpp, { keep, lay, nById, closest, out = null }) {
      const t0 = performance.now(), sw = want(mpp), L = layers();
      st.stamps = 0;
      let cand = [];
      if (sw && L?.depth && !(sw.soundings === 'all' && !closest)) cand = soundingsIn(store.data, v, W, H, sw.soundings).sort((p, q) => (q.must - p.must) || p.dm - q.dm);
      else if ((!L || (L.depth && !store.data)) && closest) { const [x0, z0] = v.toWorld(-10, -10), [x1, z1] = v.toWorld(W + 10, H + 10); cand = bake().filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1).map(([x, z, d]) => ({ x, z, dm: d * 10 })); }
      if (cand.length) {
        const boxes = keep.slice(), P = [0, 0], placed = []; let deep = 0;
        for (const L2 of lay) {   // each shown name's box, turned with its angle
          if (!L2.shown || !Number.isFinite(L2.x)) continue;
          const n = nById.get(L2.id), al = L2.align ?? n?.align, x0 = al === 'left' ? 0 : al === 'right' ? -L2.w : -L2.w / 2, a = ((n?.angle ?? 0) * Math.PI) / 180;
          const cs = Math.cos(a), sn = Math.sin(a), pts = [[x0, -L2.h / 2], [x0 + L2.w, -L2.h / 2], [x0, L2.h / 2], [x0 + L2.w, L2.h / 2]].map(([px, py]) => [L2.x + px * cs - py * sn, L2.y + px * sn + py * cs]);
          boxes.push([Math.min(...pts.map((q) => q[0])) - 6, Math.min(...pts.map((q) => q[1])) - 4, Math.max(...pts.map((q) => q[0])) + 6, Math.max(...pts.map((q) => q[1])) + 4]);
        }
        for (const sd of cand) {
          if (st.stamps >= SAILOR.maxSoundings) break;
          if (sd.dm >= SAILOR.deepDm && !sd.must && deep >= SAILOR.maxDeep) continue;
          v.toPx(sd.x, sd.z, P);
          const sx = P[0], sy = P[1];
          if (!sd.must && boxes.some((b) => sx + 8 > b[0] && sx - 8 < b[2] && sy + 6 > b[1] && sy - 6 < b[3])) continue;
          if (placed.some((q) => Math.abs(q[0] - sx) < 26 && Math.abs(q[1] - sy) < 13)) continue;
          placed.push([sx, sy]); if (sd.dm >= SAILOR.deepDm) deep++;
          const s = sprite(sd.dm); g.drawImage(s.cv, sx - s.w / 2, sy - s.h / 2, s.w, s.h); st.stamps++; out?.push([sx - s.w / 2, sy - s.h / 2, sx + s.w / 2, sy + s.h / 2]);
        }
        st.stampsMax = Math.max(st.stampsMax, st.stamps);
      }
      push(ms.num, performance.now() - t0, 300);
    },
    stats: () => ({ asked: store.asked, loaded: !!store.data, bytes: store.bytes, layers: layers(), work: st.work, numerals: st.stamps, numeralsMax: st.stampsMax, groundMs: stat(ms.ground), linesMs: stat(ms.lines), numMs: stat(ms.num) }),
  };
}
