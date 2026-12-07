// Lake life: every timetabled craft's home, timetable and story, and the one scheduler that says where each is in its day. The rows
// are the regions' `cast` (src/waters/<id>.json, read through v2/sim/regions.js castOf); a row names the traffic row it drives by id
// (the paddle-wheelers and the power craft) or 'glass' (Velia Travel, v2/sim/tourBoat.js). The craft's own driver moves it: this
// module only says when (cheat on where and when, never on motion). The game has one day (src/sim/day.js), so a timetable is that
// day's; a run that would end after midnight is not allowed (castProblems).
// Pure: no DOM, no GPU, no clock of its own (the hour is the caller's: the page's day clock, unwrapped across midnight).
//
// A row:
//   id      the craft (its traffic row's id, or 'glass')
//   home    { kind: 'pier' | 'berth' | 'slip' | 'ball' | 'dock', at: [x, z], name }: where she lies between runs and at night
//   runs    [{ dep: 'HH:MM', lap? }]: departures from home, each one lap of her route (lap: a named lap of her traffic row's `laps`,
//           else her `route`), the lap's length from her driver's timetable (lapS); board: minutes at the pier before each departure
//   out     [['HH:MM', 'HH:MM'], ...]: a power craft's hours out on her loop (she leaves and comes home out of the player's sight)
//   night   what she shows at home after dark: 'pier-lit' (deck lights dimmed), 'dark' (no lights at all)
//   story   one line: the behaviour her timetable makes (a design note; the binoculars and Tessie's guide read the timetable)
//
//   lifeOf(row, { lapS })        → the compiled day: { id, home, board (h), runs: [{ dep, end, board, lap }], out, night, story }
//   lifeAt(life, hour)           → { state: 'run' | 'boarding' | 'home' | 'out', run?, lap?, tIn? (s since her departure), due? (h) }
//   nextDep(life, hour)          → { dep (h, same unwrapped frame as hour, ≥ hour), run, lap } (tomorrow's first when none is left)
//   outAt(life, hour)            → true while a power craft is in one of her hours out
//   castProblems(rows, { lapS, traffic }) → the table's faults as strings (none: [])
//   clockText(h)                 → 'HH:MM'
//   castFacts(waters)            → the cast rows with their traffic row's kind ('glass': Velia Travel) and region's name (`place`)
import { castOf, trafficOf } from './regions.js';

export const LIFE = Object.freeze({
  boardMin: 15,        // min at home before a departure when a row names none (the line on the pier)
  homeApartM: 8,       // m: no two craft share a home (berths, slips and balls are this far apart or more)
  dayEndH: 23.5,       // h: every run is home by this hour (the night at the berth)
});

export const hoursOf = (s) => { if (typeof s === 'number') return s; const m = /^(\d{1,2}):(\d{2})$/.exec(String(s)); if (!m) throw new Error(`lakeLife: bad time ${s}`); return +m[1] + +m[2] / 60; };
export const clockText = (h) => { const m = Math.round((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function lifeOf(row, { lapS = () => 0 } = {}) {
  const board = (row.board ?? LIFE.boardMin) / 60;
  const runs = (row.runs ?? []).map((r) => { const dep = hoursOf(r.dep), lap = r.lap ?? 'main'; return Object.freeze({ dep, end: dep + lapS(lap) / 3600, board, lap }); }).sort((a, b) => a.dep - b.dep);
  const out = (row.out ?? []).map(([a, b]) => Object.freeze([hoursOf(a), hoursOf(b)])).sort((a, b) => a[0] - b[0]);
  return Object.freeze({ id: row.id, home: row.home ?? null, board, runs: Object.freeze(runs), out: Object.freeze(out), night: row.night ?? 'dark', story: row.story ?? '' });
}

const day = (h) => ((h % 24) + 24) % 24;
export function nextDep(life, hour) {
  const h = day(hour), base = hour - h;
  const i = life.runs.findIndex((r) => r.dep > h);
  if (i >= 0) return { dep: base + life.runs[i].dep, run: i, lap: life.runs[i].lap };
  return life.runs.length ? { dep: base + 24 + life.runs[0].dep, run: 0, lap: life.runs[0].lap } : { dep: Infinity, run: -1, lap: 'main' };
}
export function lifeAt(life, hour) {
  const h = day(hour);
  if (life.out.length) return { state: life.out.some(([a, b]) => h >= a && h < b) ? 'out' : 'home' };
  for (let i = 0; i < life.runs.length; i++) { const r = life.runs[i]; if (h >= r.dep && h < r.end) return { state: 'run', run: i, lap: r.lap, tIn: (h - r.dep) * 3600 }; }
  const n = nextDep(life, hour), r = life.runs[n.run];
  return { state: r && n.dep - hour <= r.board ? 'boarding' : 'home', run: n.run, lap: n.lap, due: n.dep };
}
export const outAt = (life, hour) => lifeAt(life, hour).state === 'out';

export function castProblems(rows, { lapS = () => () => 0, traffic = [] } = {}) {
  const bad = [], homes = [];
  for (const row of rows) {
    const at = row.home?.at;
    if (!row.home || !Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) { bad.push(`${row.id}: no home`); continue; }
    for (const o of homes) if (Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < LIFE.homeApartM) bad.push(`${row.id}: shares ${o.id}'s home`);
    homes.push({ id: row.id, at });
    if (!row.story) bad.push(`${row.id}: no story`);
    if (!(row.runs?.length) === !(row.out?.length)) bad.push(`${row.id}: runs or hours out, one of them`);
    if (row.id !== 'glass' && !traffic.some((t) => t.id === row.id)) bad.push(`${row.id}: no traffic row`);
    const L = lifeOf(row, { lapS: lapS(row) });
    for (let i = 0; i < L.runs.length; i++) {
      const r = L.runs[i], nx = L.runs[i + 1];
      if (!(r.end > r.dep)) bad.push(`${row.id}: run ${clockText(r.dep)} has no lap`);
      if (nx && r.end > nx.dep - nx.board) bad.push(`${row.id}: run ${clockText(r.dep)} is not home before ${clockText(nx.dep)}'s boarding`);
      if (r.end > LIFE.dayEndH) bad.push(`${row.id}: run ${clockText(r.dep)} ends after ${clockText(LIFE.dayEndH)}`);
    }
    for (let i = 0; i + 1 < L.out.length; i++) if (L.out[i][1] > L.out[i + 1][0]) bad.push(`${row.id}: hours out overlap`);
  }
  return bad;
}

export const castFacts = (waters) => {
  const kinds = Object.fromEntries(trafficOf(waters).map((t) => [t.id, t.kind])), names = Object.fromEntries((waters?.regions ?? []).map((r) => [r.id, r.name]));
  return Object.freeze(castOf(waters).map((c) => Object.freeze({ ...c, kind: c.id === 'glass' ? 'glass' : kinds[c.id] ?? null, place: names[c.region] ?? c.region })));
};
