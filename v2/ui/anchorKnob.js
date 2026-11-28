// The anchor's rotary UP · ANCHOR · MOOR (the cockpit's ANCHOR switch and MOOR's button made one knob, built as the reef selector:
// render/cockpit/rig.js turns it, its lamp amber past UP). Pure: it reads the seamanship (v2/sim/seamanship.js) and calls its actions,
// so the knob, J and the phone's rows all run today's rules.
//   anchorStop(sea)            'up' | 'anchor' | 'moor': where the knob stands for the boat's state
//                              (moor: on a ball, alongside or in the slip; anchor: the crew stopping her for it, or the anchor out;
//                              up: free, or the anchor coming in)
//   anchorLever(stop)          the rig's place, 0 … 1 over its three stops: UP 0, ANCHOR ½, MOOR 1
//   nextAnchor(stop, reach)    a click: UP → MOOR when a ball or a pier is near (sea.linesUp(), the old MOOR button's rule), else
//                              ANCHOR; ANCHOR → UP; MOOR → UP
//   const k = createAnchorKnob({ sea, now })   k.step() (a click) · k.turn(stop) · k.lever() (what the rig draws) · k.stop · k.spring
// MOOR takes only when the lines can go on (sea.actions.lines(): a ball in reach, a pier alongside, today's rules and lines); when
// they cannot, the knob shows MOOR for SPRING_S and springs back to UP (the skipper's own line says why, as before).
export const ANCHOR_STOPS = Object.freeze(['up', 'anchor', 'moor']);
export const SPRING_S = 0.45;   // s the knob rests on MOOR before it springs back (the rig turns it at 8 stops' worth a second)
const AWAY = new Set(['weighing', 'up', 'stowed']);   // the anchor coming in: the knob already stands on UP

export function anchorStop(sea) {
  const tk = sea?.tackle; if (!tk) return 'up';
  if (tk.mode === 'moored' || tk.mode === 'docked' || sea.berthed) return 'moor';
  if (sea.stopping) return 'anchor';
  if (tk.mode === 'anchor' && !AWAY.has(tk.state?.anchor?.phase)) return 'anchor';
  return 'up';
}
export const anchorLever = (stop) => Math.max(0, ANCHOR_STOPS.indexOf(stop)) / 2;
export const nextAnchor = (stop, reach = false) => (stop === 'up' ? (reach ? 'moor' : 'anchor') : 'up');

export function createAnchorKnob({ sea, now = () => (globalThis.performance?.now?.() ?? 0) / 1000 } = {}) {
  let springUntil = -1;
  const stop = () => anchorStop(sea);
  // turn the knob to a stop: the seamanship's own action for that move (the knob never moves ANCHOR ⇄ MOOR in one turn: UP first)
  function turn(to) {
    const from = stop();
    if (!ANCHOR_STOPS.includes(to) || to === from) return from;
    if (from === 'anchor') { sea.actions.anchor(); return stop(); }   // weigh (or, while the crew stops her, let it be)
    if (from === 'moor') { sea.actions.lines(); return stop(); }      // let go the ball or the lines (in the slip: cast off)
    if (to === 'anchor') { sea.actions.anchor(); return stop(); }     // J's own drop (by a free ball J picks it up: MOOR)
    sea.actions.lines();
    if (stop() !== 'moor') springUntil = now() + SPRING_S;            // nothing in reach: back to UP, the skipper says why
    return stop();
  }
  return {
    step: () => turn(nextAnchor(stop(), !!sea.linesUp?.())),
    turn,
    lever: () => (now() < springUntil && stop() === 'up' ? 1 : anchorLever(stop())),
    get stop() { return stop(); },
    get spring() { return now() < springUntil; },
  };
}
