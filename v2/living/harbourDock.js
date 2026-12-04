// The berth seen and the docked rule, wired for the page (docking phase 2): the berth's dashed outline on the water at the nearest
// free berth (the plan's slips and alongside berths less the neighbours' slips); its dashes ride the drawn water, never thinner than
// 2 px at the eye. The docked rule (sim/berthMark.js createDockRule): stopped in a free berth, the crew ties up, the engine stops,
// "Docked." and the logbook's line. main.js makes one and calls frame() each boat tick and harbourFrame() each drawn frame.
import { freeBerths, createBerthMark, dashSegments, insideBasin, BERTH_MARK, createDockRule, rateDocking, DOCKED } from '../sim/berthMark.js';
import { hullOutline } from '../../src/sim/boat/tackle.js';
import { DOCK_LOOK } from '../sim/camTilt.js';
import { hullToWorld } from '../sim/seamanship.js';
import { ANCHORED_BOATS } from '../sim/anchoredBoats.js';
import { feature } from '../../src/core/features.js';

// B: the boat sim; sea: the seamanship (null: no marks); played(): Tessie is played; pilotHome(): the harbour pilot is bringing her in;
// heightAt: the water's height; logbook(): m4.logbook or null; errors: the page's error list.
export function createHarbourDock({ B, sea, played, pilotHome, heightAt, logbook, errors }) {
  const berthMark = sea ? createBerthMark([]) : null;
  const dockRule = sea ? createDockRule({ outline: hullOutline(15) }) : null;
  let dockBasin = null;   // the plan's enclosure (the dock look only inside it)
  if (berthMark) import('../assets/towns/harbour.json').then((m) => { dockBasin = (m.default ?? m).enclosure ?? null; const fb = freeBerths(m.default ?? m, { occupied: feature('anchoredBoats').on ? ANCHORED_BOATS.filter((r) => r.slip).map((r) => r.slip.id) : [] }); berthMark.setBerths(fb); dockRule.setBerths(fb); }).catch((e) => errors.push(`berths: ${e?.message ?? e}`));
  let dockBt = null, dockMode = 'docked', lastDocking = null;
  // each frame: a new approach at each cast-off; docked once the rule holds (the crew's tieUp, the engine stopped, the line, the log)
  const frame = () => {
    if (!dockRule || !B || played()) return;
    const tk = sea.tackle, dt = dockBt == null ? 0 : Math.max(0, B.t - dockBt); dockBt = B.t;
    if (tk.mode !== dockMode) { if (dockMode === 'docked' && tk.mode === 'free') dockRule.reset(); dockMode = tk.mode; }
    const at = dockRule.update(B.state, dt, { tk, free: tk.mode === 'free' && !sea.berthed, stillS: pilotHome() ? DOCKED.pilotStillS : DOCKED.stillS });   // the pilot's crew has a line ready
    if (!at || !tk.tieUp(B.state).ok) return;
    dockMode = 'docked';
    if (sea.engine.on) { sea.engine.setLever(0); sea.engine.stop(); }
    const rating = rateDocking(dockRule.speeds);
    lastDocking = { berth: `${at.kind} ${at.id}`, rating, t: B.t, pilot: pilotHome() };
    sea.hooks.say?.('docked', '', '');
    const lb = logbook();
    lb?.api?.challenges?.docked?.(rating, B.t);
    if (lb?.logbook?.isOpen) lb.logbook.refreshSeamanship();
    dockRule.reset();
  };
  // the harbour's frame inputs (render/harbour.js update): the sim's time, her own lines
  const hbWind = { t: 0, dyn: null }, hbDyn = { pose: null, lines: null, toWorld: hullToWorld, mark: null };
  const markY = (x, z) => { const v = heightAt(x, z); return (Number.isFinite(v) ? v : 0) + BERTH_MARK.lift; };
  const hbMark = { segs: [], width: BERTH_MARK.widthM, y: markY, berth: null };
  const harbourFrame = (eye, focal) => {
    hbWind.t = B?.t ?? 0;
    const tk = sea?.tackle?.state;
    let mark = null;
    if (berthMark && B && tk && !played()) {
      const b = berthMark.update(B.state, { docked: tk.mode === 'docked' || !!sea.berthed });
      if (b) {
        if (hbMark.berth !== b) { hbMark.segs = dashSegments(b.corners); hbMark.berth = b; }
        const d = eye ? Math.hypot(eye[0] - b.x, eye[1], eye[2] - b.z) : 0;
        const sinE = Math.max(BERTH_MARK.minSin, d > 0 ? Math.abs(eye[1]) / d : 1);   // the stroke lies flat: seen at a low angle it foreshortens
        hbMark.width = Math.max(BERTH_MARK.widthM, focal > 0 ? BERTH_MARK.minPx * d / (focal * sinE) : 0);   // the 2 px floor on screen
        mark = hbMark;
      }
    }
    if (berthMark && B) B.dockLook = !!mark && (B.state.sog ?? 0) < DOCK_LOOK.offMs && insideBasin(dockBasin, B.state.x, B.state.z);   // the dock look: up and back while the outline shows (sim/camTilt.js)
    if (B && tk && (tk.lines.length || mark) && !played()) {
      hbDyn.pose = B.pose; hbDyn.lines = tk.mode === 'docked' ? tk.lines : null;
      hbDyn.mark = mark; hbWind.dyn = hbDyn;
    } else hbWind.dyn = null;
    return hbWind;
  };
  return { berthMark, dockRule, frame, harbourFrame, get last() { return lastDocking; } };
}
