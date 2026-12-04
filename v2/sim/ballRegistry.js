// The world's mooring balls, by place: a boat finds the balls near her, as a crew does by eye, never from a list of them. Whatever lays
// a ball in the world (the Boat Camp's field, v2/sim/moorings.js; the moored fleet's empty
// buoys, v2/sim/mooredFleet.js rows; any later source) adds it here as it loads; nothing else keeps a list of balls or of places. A grid
// of cellM squares keyed by each ball's station (x0, z0 when its body swings on a rode, else x, z) answers what lies near a point by
// reading only the cells round it, so a question costs what is near, never how many balls the lake holds. A ball is free until a boat
// lies on it (ball.boat: the tackle never picks a taken one up, src/sim/boat/tackle.js; v2/sim/anchoredBoats.js takes one).
// Pure: no DOM, no GPU; no work of its own (no tick).
//   const R = createBallRegistry()
//   R.add(ball) → ball   ball: { x, z, x0?, z0?, id? } (a body's own object: its live x, z are read, never copied)
//   R.near(x, z, r, out) → out: the balls (free and taken) whose live centre is within r, into out (cleared; no allocation once warm)
//   R.nearest(x, z, r, free) → { ball, d } | null: the nearest within r (free only by default)   (the tackle's nearestBall)
//   R.take(ball) / R.free(ball)   R.size   R.cellsRead (the last query's cells: the scale test)
export const BALLS = Object.freeze({ cellM: 32, reachM: 60 });

export function createBallRegistry({ cellM = BALLS.cellM } = {}) {
  const cells = new Map();   // key → [ball …]
  const key = (i, j) => i * 73856093 ^ j * 19349663;   // a 32-bit hash of the cell (a collision only shares a bucket: every ball is distance-checked)
  let size = 0, cellsRead = 0;
  const hit = { ball: null, d: 0 };
  function add(ball) {
    const x = ball.x0 ?? ball.x, z = ball.z0 ?? ball.z, k = key(Math.floor(x / cellM), Math.floor(z / cellM));
    let c = cells.get(k);
    if (!c) { c = []; cells.set(k, c); }
    c.push(ball); size++;
    return ball;
  }
  // the cells a circle of r round (x, z) touches, a rode's swing (a cell's margin) wider: each ball in them once, through visit(ball)
  function each(x, z, r, visit) {
    const pad = r + 3, i0 = Math.floor((x - pad) / cellM), i1 = Math.floor((x + pad) / cellM), j0 = Math.floor((z - pad) / cellM), j1 = Math.floor((z + pad) / cellM);
    cellsRead = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      cellsRead++;
      const c = cells.get(key(i, j));
      if (c) for (let n = 0; n < c.length; n++) visit(c[n], i, j);
    }
  }
  // a bucket shared by two cells (a hash collision) holds balls of the other cell: only those whose station is in this cell count
  const inCell = (b, i, j) => Math.floor((b.x0 ?? b.x) / cellM) === i && Math.floor((b.z0 ?? b.z) / cellM) === j;
  let qx = 0, qz = 0, qr = 0, qOut = null, qFree = true;
  const pushNear = (b, i, j) => { if (inCell(b, i, j) && Math.hypot(b.x - qx, b.z - qz) <= qr) qOut.push(b); };
  const keepNearest = (b, i, j) => { if ((qFree && b.boat) || !inCell(b, i, j)) return; const d = Math.hypot(b.x - qx, b.z - qz); if (d <= qr && d < hit.d) { hit.d = d; hit.ball = b; } };
  return {
    add,
    near(x, z, r, out = []) { out.length = 0; qx = x; qz = z; qr = r; qOut = out; each(x, z, r, pushNear); qOut = null; return out; },
    nearest(x, z, r = BALLS.reachM, free = true) {
      qx = x; qz = z; qr = r; qFree = free; hit.ball = null; hit.d = Infinity;
      each(x, z, r, keepNearest);
      return hit.ball ? { ball: hit.ball, d: hit.d } : null;
    },
    take(ball) { ball.boat = true; },
    free(ball) { ball.boat = false; },
    get size() { return size; },
    get cellsRead() { return cellsRead; },
  };
}
