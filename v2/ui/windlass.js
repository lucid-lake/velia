// The anchor's windlass buttons ▲ ▼ (the cockpit's ANCHOR: two push-buttons on the switch panel, built as a helm windlass control;
// render/cockpit/rig.js dips a pressed cap and lights the rings). Pure: it reads the seamanship (v2/sim/seamanship.js) and calls
// its actions, so the buttons, J and the phone's rows all run today's rules. No MOOR switch: a real boat has none, the crew puts
// the lines on. ▼ by a free mooring ball or a pier means "make fast" there (J's own rule by a ball); ▲ lets go.
//   windlassState(sea)        { held, hauling, mode }: held: the anchor out (not coming in), on a ball, alongside or in the slip, or
//                             the crew stopping her for the anchor (the lower ring amber); hauling: the anchor coming in (the upper ring)
//   const w = createWindlass({ sea, now })   w.press('up' | 'down') → what it did · w.state() (what the rig draws) · w.pressed
// ▼ (down): free → by a free ball within BALL_USE_M J's pick-up (or "Bow to the ball"), by a pier within PIER_M the lines (or "Within a
//     metre of the pier"), else the anchor (the crew stops her first when she is fast; too deep: the nearest anchorage); held: nothing.
// ▲ (up): the anchor out → weigh; while the crew stops her → let it be; on a ball or alongside → let go (in the slip: cast off); free: nothing.
// A press shows PRESS_S on the cap (momentary, as a windlass switch is); the rings say the state, the skipper's lines say why.
import { BALL_USE_M } from '../sim/moorings.js';

export const PRESS_S = 0.35;   // s a pressed cap stays down on screen (a tap; a real switch springs back)
export const PIER_M = 15;      // m: a pier this near (sea.linesUp()'s own rule) makes ▼ the lines
const COMING_IN = new Set(['weighing', 'up', 'stowed']);

export function windlassState(sea) {
  const tk = sea?.tackle; if (!tk) return { held: false, hauling: false, mode: 'free' };
  const ph = tk.state?.anchor?.phase ?? 'stowed';
  const fast = tk.mode === 'moored' || tk.mode === 'docked' || !!sea.berthed;
  const out = tk.mode === 'anchor' && !COMING_IN.has(ph);
  return { held: fast || out || !!sea.stopping, hauling: tk.mode === 'anchor' && (ph === 'weighing' || ph === 'up'), mode: fast ? 'moor' : out || sea.stopping ? 'anchor' : 'up' };
}

export function createWindlass({ sea, now = () => (globalThis.performance?.now?.() ?? 0) / 1000 } = {}) {
  const until = { up: -1, down: -1 };
  const st = () => windlassState(sea);
  function press(h) {
    if (h !== 'up' && h !== 'down') return 'none';
    until[h] = now() + PRESS_S;
    const s = st(), tk = sea.tackle;
    if (h === 'up') {
      if (sea.berthed || tk.mode === 'moored' || tk.mode === 'docked') { sea.actions.lines(); return 'letgo'; }   // the ball, the lines, the slip
      if (tk.mode === 'anchor' || sea.stopping) { sea.actions.anchor(); return 'weigh'; }                         // weigh (or let the crew be)
      return 'none';
    }
    if (s.held) return 'none';   // already fast: ▼ does nothing (▲ first)
    if ((sea.ballNear?.() ?? Infinity) < BALL_USE_M) { sea.actions.anchor(); return 'ball'; }   // J's own rule by a ball: pick it up or "Bow to the ball"
    if ((tk.state?.pierGap ?? Infinity) < PIER_M) { sea.actions.lines(); return 'pier'; }   // alongside: the lines, or "Within a metre of the pier"
    sea.actions.anchor(); return 'anchor';
  }
  return {
    press,
    state: () => { const s = st(), t = now(); return { up: t < until.up, down: t < until.down, on: s.held, hauling: s.hauling }; },
    get pressed() { const t = now(); return t < until.up ? 'up' : t < until.down ? 'down' : null; },
    get mode() { return st().mode; },
  };
}
