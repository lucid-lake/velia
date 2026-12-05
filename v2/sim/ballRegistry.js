// The world's mooring balls, by place: a boat finds the balls near her, as a crew does by eye, never from a list of them. Whatever lays
// a ball in the world (the Boat Camp's field, v2/sim/moorings.js; the moored fleet's empty buoys, v2/sim/mooredFleet.js rows; any later
// source) adds it here as it loads; nothing else keeps a list of balls or of places. A grid of cellM squares keyed by each ball's station
// (x0, z0 when its body swings on a rode, else x, z) answers what lies near a point by reading only the cells round it (a coarser grid of
// coarseM squares answers the wide look), so a question costs what is near, never how many balls the lake holds. A ball is free until a
// boat lies on it (ball.boat set: the tackle never picks a taken one up, src/sim/boat/tackle.js; v2/sim/anchoredBoats.js sets it).
// Pure: no DOM, no GPU; no work of its own (no tick).
//   const R = createBallRegistry()
//   R.add(ball) → ball   ball: { x, z, x0?, z0?, id? } (a body's own object: its live x, z are read, never copied)
//   R.lay(balls) → R     each of a source's balls added (the Boat Camp's bodies, v2/sim/channelMarks.js; the moored fleet's empty
//                        balls, v2/sim/mooredBodies.js balls)
//   R.near(x, z, r, out) → out: the balls (free and taken) whose live centre is within r, into out (cleared; no allocation once warm)
//   R.nearest(x, z, r, free) → { ball, d } | null: the nearest within r (free only by default)   (the tackle's nearestBall)
//   R.size   R.cellsRead (the last query's cells: the scale test)
export const BALLS = Object.freeze({ cellM: 32, coarseM: 256, reachM: 60 });   // a question wider than coarseM / 2 reads the coarse grid

// one grid of square cells of side m: buckets keyed by a 32-bit hash of the cell (a collision only shares a bucket: every ball is checked
// for its own cell and its distance)
function createGrid(m) {
  const cells = new Map();
  const key = (i, j) => i * 73856093 ^ j * 19349663;
  return {
    add(ball, x, z) { const k = key(Math.floor(x / m), Math.floor(z / m)); let c = cells.get(k); if (!c) { c = []; cells.set(k, c); } c.push(ball); },
    // each ball in the cells a circle of r round (x, z) touches, a rode's swing wider, through visit(ball) → the cells read
    each(x, z, r, visit) {
      const pad = r + 3, i0 = Math.floor((x - pad) / m), i1 = Math.floor((x + pad) / m), j0 = Math.floor((z - pad) / m), j1 = Math.floor((z + pad) / m);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const c = cells.get(key(i, j));
        if (c) for (let n = 0; n < c.length; n++) { const b = c[n]; if (Math.floor((b.x0 ?? b.x) / m) === i && Math.floor((b.z0 ?? b.z) / m) === j) visit(b); }
      }
      return (i1 - i0 + 1) * (j1 - j0 + 1);
    },
  };
}

export function createBallRegistry({ cellM = BALLS.cellM, coarseM = BALLS.coarseM } = {}) {
  const fine = createGrid(cellM), coarse = createGrid(coarseM);
  const gridFor = (r) => (r > coarseM / 2 ? coarse : fine);
  let size = 0, cellsRead = 0;
  const hit = { ball: null, d: 0 };
  let qx = 0, qz = 0, qr = 0, qOut = null, qFree = true;
  const pushNear = (b) => { if (Math.hypot(b.x - qx, b.z - qz) <= qr) qOut.push(b); };
  const keepNearest = (b) => { if (qFree && b.boat) return; const d = Math.hypot(b.x - qx, b.z - qz); if (d <= qr && d < hit.d) { hit.d = d; hit.ball = b; } };
  return {
    add(ball) { const x = ball.x0 ?? ball.x, z = ball.z0 ?? ball.z; fine.add(ball, x, z); coarse.add(ball, x, z); size++; return ball; },
    lay(balls) { for (const b of balls) this.add(b); return this; },
    near(x, z, r, out = []) { out.length = 0; qx = x; qz = z; qr = r; qOut = out; cellsRead = gridFor(r).each(x, z, r, pushNear); qOut = null; return out; },
    nearest(x, z, r = BALLS.reachM, free = true) {
      qx = x; qz = z; qr = r; qFree = free; hit.ball = null; hit.d = Infinity;
      cellsRead = gridFor(r).each(x, z, r, keepNearest);
      return hit.ball ? { ball: hit.ball, d: hit.d } : null;
    },
    get size() { return size; },
    get cellsRead() { return cellsRead; },
  };
}
