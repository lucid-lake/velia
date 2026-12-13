// A flying craft's two dials, in every activity's two spots (ui/activityDials.js): the moving map top-left (Sail's chart drawn round
// the craft, its heading up) and the flight instrument top-right (a tablet stacks it under the map). One module for any craft: a row
// of AIRCRAFT gives its face (the speed scale, the variometer's end, the map's rim; the hang glider and the paraglider, a helicopter is another row);
// its speeds (the arcs) come from its own flight model (sim/glider/polars.js speedsOf for the glider).
//   THE INSTRUMENT  one round face, as a light aircraft's airspeed indicator with a glider's variometer and an altimeter's window:
//     AIRSPEED  the outer scale, 0 at the lower left, clockwise through the top over 260°; the needle reads the indicated airspeed (what
//               a pitot reads: the stall stays at one mark at any height). The arcs inside the ticks, in the instrument's own order: the
//               normal range (from the stall to the top of the smooth-air range) a solid cream band, the caution range (to the never-
//               exceed speed) a dashed band, the never-exceed speed a heavy radial line. Amber lights only a range the needle is in
//               that needs care: the caution band, past Vne its line, and the first 7 % over the stall
//     CLIMB     a variometer's arc over the hub: zero at the top, climb clockwise, sink anticlockwise, ±5 m/s at its ends, a pointer
//               riding it and a band from zero to it; the rate in figures just under the hub, where the speed needle never sweeps
//               (its tip stays in the upper 260°, its tail is shorter than the gap). Climbing (lift: a thermal) the band, the pointer
//               and the figures are amber; sinking they are cream. The unit's word sits over the hub, as on a real dial
//     HEIGHT    the window at the foot: the height above the lake, large, and the height over the ground under it, small; at its left
//               a slim tape under it from the lake (left) to the lift's ceiling (right; DIAL.tape: 0 to ceilM, waveM on a wave day, whose
//               lift climbs past the thermals' ceiling), a cream mark at the height, an
//               amber tick at the day's best (the session's highest, never stored): it moves on as a climb beats it, no number
//   THE MAP  Sail's chart (chartplotter drawMap) round the craft, heading up, its rim AIRCRAFT[craft].mapM away; the craft's mark at
//            the centre, north riding the rim, the nearest place's name in the foot; a place reached this session (the island, a ridge
//            run, a beach) a small engraved tick (f.ticks); the glider's air over it (sky(): ui/chart/flightLayer.js, the full chart's
//            glider lens in small: its track, the lift, the fields and beaches, its launch, the glide's reach), the chart's sailor's marks
//            and anchorages left out (drawMap's sea false)
//     FLOW      the arcade's (row.flow): a thin amber arc just inside the speed arcs, from the scale's zero round as far as the flow is
//               full (0..1: sim/glider/arcade.js, flying low over trees, rock or water); nothing while it is empty
//   airReading(row, { iasMs, heightM, groundM, climbMs, bestM, wave, flow }, unit) → the instrument's reading (pure)
//   aircraftSvg(row, unit) → the instrument's SVG; paintAircraft(el, R) writes a reading into it (only what changed)
//   craftRow(craft, { stallMs, smoothMs, vneMs }) → the row airReading and aircraftSvg read (the face and the craft's indicated speeds)
//   const D = mountFlightDials({ craft, speeds, unit, map, sky, doc })  D.show(on), D.paint({ x, z, heading, iasMs, heightM, groundM, climbMs, bestM, ticks, wave }, dt), D.el
//   tickPx(view, f, p) → [x, y] the map's px of a world point p { x, z } for the craft's pose f (heading up), or null past the rim  pure
//   unit: 'kn' (the game's speeds, the top bar's wind) or 'kmh'. Nothing on them animates (the needles are set each frame, no
//   transition), so reduced motion needs no rule of its own
import { dialSpotCss } from './activityDials.js';
import { MARKS } from './activityMarks.js';
import { drawFlight } from './chart/flightLayer.js';

const DEG = Math.PI / 180, KN = 1.852 / 3.6, KMH = 1 / 3.6;
// a unit's factor (m/s per unit) and its word on the face
export const SPEED_UNITS = Object.freeze({ kn: Object.freeze({ ms: KN, word: 'KNOTS' }), kmh: Object.freeze({ ms: KMH, word: 'KM/H' }) });
// a craft's face: its activity mark, the scale per unit (max, a heavy tick and number each major, a fine tick each minor), the
// variometer's end (m/s), the map's rim (m)
export const AIRCRAFT = Object.freeze({
  hang: Object.freeze({ id: 'hang', mark: 'glider', scale: Object.freeze({ kn: Object.freeze({ max: 60, major: 10, minor: 2 }), kmh: Object.freeze({ max: 100, major: 20, minor: 5 }) }), varioMs: 5, mapM: 3000 }),
  // the paraglider: 22 to 55 km/h fills the face (its trim near the top, the bar's end two thirds round); it stays low and local
  para: Object.freeze({ id: 'para', mark: 'paraglider', scale: Object.freeze({ kn: Object.freeze({ max: 40, major: 10, minor: 2 }), kmh: Object.freeze({ max: 80, major: 20, minor: 5 }) }), varioMs: 5, mapM: 2000 }),
  // the sailplane: 0 to 140 kn (260 km/h) holds its stall near 30 kn, its rough-air top near 80 and its Vne near 120; it goes far, so
  // the map reaches 8 km
  sailplane: Object.freeze({ id: 'sailplane', mark: 'sailplane', scale: Object.freeze({ kn: Object.freeze({ max: 140, major: 20, minor: 5 }), kmh: Object.freeze({ max: 260, major: 40, minor: 10 }) }), varioMs: 5, mapM: 8000 }),
});
// speeds: m/s indicated (stallMs: the lowest steady flight; smoothMs: the top of the normal range; vneMs: never exceed); scale: the face's
// own scale (the arcade's, past the real wing's speeds), else the craft's; flow: the flow's thin arc on the face (the arcade's)
export const craftRow = (craft, { stallMs, smoothMs, vneMs, scale = null, flow = false }) => Object.freeze({ ...AIRCRAFT[craft], ...(scale ? { scale } : {}), stallMs, smoothMs, vneMs, flow });
// tail: the needle's tail (from the hub); climbY: the climb figures' baseline, their top clear of the tail at every angle
export const DIAL = Object.freeze({ a0: -130, sweep: 260, arcR: 50.6, flowR: 47.6, tick0: 57.2, tickMin: 54, tickMaj: 52.2, labelR: 43.4, needleR: 52, tail: 6,
  climbY: 82.6, vario: Object.freeze({ r: 27.5, half: 75 }), slowK: 1.07, liftMs: 0.2,   // slowK: the stall's lit margin (x the stall speed); liftMs: the climb that reads as lift
  // the height tape under the window, as wide as its inside: its y, the lake's x and the ceiling's; the best's tick from bestUp over it
  // to bestDown under it (4.3 units, 5.6 px on the 170 px dial, 2.6 thick: 3.4 px), between the window and the tape, so the height's
  // mark under the tape never hides it; under the window, far from the speed scale's numbers (the 0 and the top sit beside the window)
  tape: Object.freeze({ y: 117.4, x0: 46, x1: 86, ceilM: 1100, waveM: 4000, bestUp: 3.4, bestDown: 0.9 }) });

// the scale's angle (deg clockwise from 12 o'clock) of a speed in the unit; a point at radius r and angle a
const angOf = (s, v) => DIAL.a0 + DIAL.sweep * Math.min(1, Math.max(0, v / s.max));
const at = (a, r) => [+(66 + Math.sin(a * DEG) * r).toFixed(2), +(66 - Math.cos(a * DEG) * r).toFixed(2)];
const arc = (a1, a2, r) => { const [x1, y1] = at(a1, r), [x2, y2] = at(a2, r); return a2 - a1 < 0.05 ? '' : `M${x1} ${y1}A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
const varioAng = (row, ms) => DIAL.vario.half * Math.max(-1, Math.min(1, ms / row.varioMs));

const tapeX = (m, top) => +(DIAL.tape.x0 + (DIAL.tape.x1 - DIAL.tape.x0) * Math.min(1, Math.max(0, m / top))).toFixed(2);
export function airReading(row, { iasMs = 0, heightM = 0, groundM = null, climbMs = 0, bestM = null, wave = false, flow = 0 } = {}, unit = 'kn') {
  const top = wave ? DIAL.tape.waveM : DIAL.tape.ceilM;
  const U = SPEED_UNITS[unit] ?? SPEED_UNITS.kn, s = row.scale[unit] ?? row.scale.kn, v = Math.max(0, iasMs) / U.ms;
  const band = iasMs > row.vneMs ? 'over' : iasMs > row.smoothMs ? 'caution' : iasMs > 0.5 && iasMs < row.stallMs * DIAL.slowK ? 'slow' : 'normal';
  const h = Math.max(0, heightM), agl = groundM == null ? null : Math.max(0, h - groundM), c = Number.isFinite(climbMs) ? climbMs : 0;
  const c1 = Math.round(c * 10) / 10;
  return { speed: Math.round(v), unit: U.word, angle: +angOf(s, v).toFixed(1), band,
    height: Math.round(h), agl: agl == null ? null : Math.round(agl), climb: c1, climbText: `${c1 > 0 ? '+' : c1 < 0 ? '−' : ''}${Math.abs(c1).toFixed(1)}`,
    varioAngle: +varioAng(row, c).toFixed(1), lift: c >= DIAL.liftMs, tapeX: tapeX(h, top), bestX: Number.isFinite(bestM) ? tapeX(Math.max(h, bestM), top) : null,
    flowAngle: row.flow ? +(DIAL.a0 + DIAL.sweep * Math.min(1, Math.max(0, Number.isFinite(flow) ? flow : 0))).toFixed(1) : null };
}

export function aircraftSvg(row, unit = 'kn') {
  const s = row.scale[unit] ?? row.scale.kn, U = SPEED_UNITS[unit] ?? SPEED_UNITS.kn, A = (ms) => angOf(s, ms / U.ms);
  let fine = '', heavy = '', nums = '';
  for (let v = 0; v <= s.max + 1e-6; v += s.minor) {
    const a = angOf(s, v), maj = Math.abs(v / s.major - Math.round(v / s.major)) < 1e-6, [x0, y0] = at(a, DIAL.tick0), [x1, y1] = at(a, maj ? DIAL.tickMaj : DIAL.tickMin);
    if (maj) { heavy += `M${x0} ${y0}L${x1} ${y1}`; const [tx, ty] = at(a, DIAL.labelR); nums += `<text class="sl" x="${tx}" y="${(ty + 2.9).toFixed(2)}">${Math.round(v)}</text>`; }
    else fine += `M${x0} ${y0}L${x1} ${y1}`;
  }
  const V = DIAL.vario, vt = Array.from({ length: 2 * row.varioMs + 1 }, (_, i) => i - row.varioMs).map((m) => { const a = varioAng(row, m), [x0, y0] = at(a, V.r + 1), [x1, y1] = at(a, V.r + (m === 0 ? 6.5 : m % 5 ? 3.6 : 5)); return `M${x0} ${y0}L${x1} ${y1}`; }).join('');
  const [nx0, ny0] = at(A(row.vneMs), DIAL.arcR - 4.6), [nx1, ny1] = at(A(row.vneMs), DIAL.tick0);
  return `<svg viewBox="0 0 132 132"><defs><radialGradient id="fd-face" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="rgb(255 255 255 / .05)"/><stop offset="1" stop-color="rgb(0 0 0 / .18)"/></radialGradient></defs>
<circle class="face" cx="66" cy="66" r="60"/><circle class="ring" cx="66" cy="66" r="63.9"/>
<path class="st1" d="${fine}"/><path class="st5" d="${heavy}"/>${nums}
<path class="ab ok" d="${arc(A(row.stallMs), A(row.smoothMs), DIAL.arcR)}"/><path class="ab cau" d="${arc(A(row.smoothMs), A(row.vneMs), DIAL.arcR)}"/><path class="ab slow" d="${arc(A(row.stallMs), A(row.stallMs * DIAL.slowK), DIAL.arcR)}"/>
<path class="vne" d="M${nx0} ${ny0}L${nx1} ${ny1}"/>${row.flow ? '<path class="fl" d=""/>' : ''}
<path class="vk" d="${arc(-V.half, V.half, V.r)}"/><path class="vt" d="${vt}"/>${[[-1, '−'], [1, '+']].map(([k, w]) => { const [x, y] = at(k * (V.half + 9), V.r); return `<text class="vs" x="${x}" y="${(y + 3).toFixed(2)}">${w}</text>`; }).join('')}<path class="vb" d=""/><g class="vp" transform="rotate(0 66 66)"><path d="M66 ${66 - V.r + 0.8}l-4 -7.4h8Z"/></g>
<text class="u" x="66" y="55.4">${U.word}</text>
<text class="vr" x="66" y="${DIAL.climbY}"><tspan class="vv">0.0</tspan><tspan class="vu" dx="1.4">m/s</tspan></text>
<rect class="win" x="44" y="88" width="44" height="25" rx="3.5"/><text class="h" x="78.6" y="102.2"><tspan class="hv">0</tspan></text><text class="hu" x="79.8" y="102.2">m</text>
<path class="tp" d="M${DIAL.tape.x0} ${DIAL.tape.y}H${DIAL.tape.x1}"/><path class="tb" d=""/><path class="tn" d=""/>
<text class="ag" x="66" y="110.2"></text>
<g class="nd" transform="rotate(${DIAL.a0} 66 66)"><path class="nt" d="M64.6 66L65.3 ${66 + DIAL.tail}H66.7L67.4 66Z"/><path class="nb" d="M66 ${66 - DIAL.needleR}L67.9 62L66 70L64.1 62Z"/></g><circle class="hub" cx="66" cy="66" r="4.4"/><circle class="hub2" cx="66" cy="66" r="1.4"/></svg>`;
}

// write a reading into the instrument (el: its root): only the attributes and texts that changed
export function paintAircraft(el, R) {
  if (!el || !R) return false;
  const q = (s) => el.querySelector?.(s) ?? null, set = (e, a, v) => { if (e && e.getAttribute(a) !== v) e.setAttribute(a, v); }, txt = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
  set(q('.nd'), 'transform', `rotate(${R.angle} 66 66)`);
  set(q('.vp'), 'transform', `rotate(${R.varioAngle} 66 66)`);
  set(q('.vb'), 'd', R.varioAngle >= 0 ? arc(0, R.varioAngle, DIAL.vario.r) : arc(R.varioAngle, 0, DIAL.vario.r));
  if (R.flowAngle != null) set(q('.fl'), 'd', arc(DIAL.a0, R.flowAngle, DIAL.flowR));
  txt(q('.vv'), R.climbText); txt(q('.hv'), String(R.height)); txt(q('.ag'), R.agl == null ? '' : `${R.agl} m AGL`);
  const Y = DIAL.tape.y;
  set(q('.tn'), 'd', `M${R.tapeX} ${Y + 0.9}l-1.5 2.4h3Z`);
  set(q('.tb'), 'd', R.bestX == null ? '' : `M${R.bestX} ${Y - DIAL.tape.bestUp}V${Y + DIAL.tape.bestDown}`);
  if (el.dataset) {
    if (el.dataset.band !== R.band) el.dataset.band = R.band;
    el.toggleAttribute('data-lift', R.lift);
    Object.assign(el.dataset, { speed: String(R.speed), height: String(R.height), agl: R.agl == null ? '' : String(R.agl), climb: R.climbText });
  }
  return true;
}

const CSS = `${dialSpotCss({ scope: '#lk-fly', left: '.fd-map', right: '.fd-air', sizeVar: '--fd-d', tablet: ':root.lk-tablet #lk-fly' })}
#lk-fly{position:fixed;inset:0;z-index:4;pointer-events:none;font:400 15px/1.2 var(--lk-ui,system-ui);color:var(--lk-ink,#f3ecdc)}
#lk-fly[hidden],#lk-fly [hidden]{display:none!important}
#lk-fly .fd{position:absolute;box-sizing:border-box;border-radius:50%;background:var(--lk-glass-dense,rgb(var(--lk-brand-navy) / .93));-webkit-backdrop-filter:var(--lk-glass-blur);backdrop-filter:var(--lk-glass-blur);border:var(--lk-line,1px) solid var(--lk-glass-edge,rgb(var(--lk-cream) / .25));box-shadow:var(--lk-glass-shadow);container-type:size;overflow:hidden}
#lk-fly .fd::before{content:'';position:absolute;inset:0;border-radius:50%;background:url(/brand/dial/dial-glass.webp) center/cover;opacity:.13;mix-blend-mode:screen;pointer-events:none}
#lk-fly .fd svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#lk-fly .fd .ring{fill:none;stroke:rgb(var(--lk-cream) / .7);stroke-width:1.6}
#lk-fly .fd-air .face{fill:url(#fd-face)}
#lk-fly .fd-air .st1{fill:none;stroke:rgb(var(--lk-cream) / .7);stroke-width:1}
#lk-fly .fd-air .st5{fill:none;stroke:rgb(var(--lk-cream));stroke-width:2}
#lk-fly .fd-air .sl{font:600 8.4px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .95);text-anchor:middle;font-variant-numeric:tabular-nums}
#lk-fly .fd-air .ab{fill:none;stroke-width:3.4}
#lk-fly .fd-air .ok{stroke:rgb(var(--lk-cream) / .82)}
#lk-fly .fd-air .cau{stroke:rgb(var(--lk-cream) / .82);stroke-dasharray:2.2 1.6}
#lk-fly .fd-air .slow{stroke:none}
#lk-fly .fd-air .vne{fill:none;stroke:rgb(var(--lk-cream));stroke-width:3;stroke-linecap:butt}
#lk-fly .fd-air .fl{fill:none;stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.3;stroke-linecap:round}
#lk-fly .fd-air[data-band=caution] .cau,#lk-fly .fd-air[data-band=over] .cau{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air[data-band=over] .vne{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air[data-band=slow] .slow{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air .vk{fill:none;stroke:rgb(var(--lk-cream) / .16);stroke-width:3.2}
#lk-fly .fd-air .vs{font:600 8px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .85);text-anchor:middle}
#lk-fly .fd-air .vt{fill:none;stroke:rgb(var(--lk-cream) / .8);stroke-width:1.2}
#lk-fly .fd-air .vb{fill:none;stroke:rgb(var(--lk-cream) / .85);stroke-width:3.2}
#lk-fly .fd-air .vp path{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:.6;stroke-linejoin:round}
#lk-fly .fd-air .vr{font:650 12.5px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream));text-anchor:middle;font-variant-numeric:tabular-nums}
#lk-fly .fd-air .vu{font:500 6.4px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .8)}
#lk-fly .fd-air[data-lift] .vb{stroke:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air[data-lift] .vp path{fill:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air[data-lift] .vv{fill:rgb(var(--lk-amber,240 172 64))}
#lk-fly .fd-air .u{font:600 6.2px/1 var(--lk-ui,system-ui);letter-spacing:.16em;fill:rgb(var(--lk-cream) / .85);text-anchor:middle}
#lk-fly .fd-air .win{fill:rgb(4 10 18 / .72);stroke:rgb(var(--lk-cream) / .4);stroke-width:.7}
#lk-fly .fd-air .h{font:600 14.5px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream));text-anchor:end;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
#lk-fly .fd-air .hu{font:500 7px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-cream) / .8)}
#lk-fly .fd-air .tp{fill:none;stroke:rgb(var(--lk-cream) / .5);stroke-width:1.1}
#lk-fly .fd-air .tn{fill:rgb(var(--lk-cream))}
#lk-fly .fd-air .tb{fill:none;stroke:rgb(var(--lk-amber,240 172 64));stroke-width:2.6;stroke-linecap:butt}
#lk-fly .fd-air .ag{font:500 7.2px/1 var(--lk-ui,system-ui);letter-spacing:.04em;fill:rgb(var(--lk-cream) / .82);text-anchor:middle;font-variant-numeric:tabular-nums}
#lk-fly .fd-air .nd .nb{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy) / .9);stroke-width:.8;stroke-linejoin:round}
#lk-fly .fd-air .nd .nt{fill:rgb(var(--lk-cream) / .8)}
#lk-fly .fd-air .hub{fill:rgb(var(--lk-cream));stroke:rgb(var(--lk-brand-navy));stroke-width:1.2}
#lk-fly .fd-air .hub2{fill:rgb(var(--lk-brand-navy))}
#lk-fly .fd-map .mp{position:absolute;inset:0;width:100%;height:100%;border-radius:50%}
#lk-fly .fd-map .sc{position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(0deg,rgb(var(--lk-brand-navy) / .88) 0 62%,transparent)}
#lk-fly .fd-map .nn circle{fill:rgb(var(--lk-brand-navy));stroke:rgb(var(--lk-amber,240 172 64));stroke-width:1.2}
#lk-fly .fd-map .nn text{font:800 7.2px/1 var(--lk-ui,system-ui);fill:rgb(var(--lk-amber,240 172 64));text-anchor:middle}
#lk-fly .fd-map .me path{fill:none;stroke:rgb(var(--lk-cream));stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#lk-fly .fd-map .me .ho{stroke:rgb(var(--lk-brand-navy) / .85);stroke-width:4.4}
#lk-fly .fd-map .pl{position:absolute;left:14%;right:14%;bottom:13%;text-align:center;font:500 7.6cqw/1.1 var(--lk-font,var(--lk-ui,system-ui));font-variant:small-caps;letter-spacing:.08em;color:rgb(var(--lk-cream));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:2}
`;
// the craft's mark at the map's centre (heading up): its activity mark, a navy halo under its cream line so it reads on any ground
const markSvg = (id) => { const d = [...(MARKS[id] ?? MARKS.glider).matchAll(/ d="([^"]+)"/g)].map((m) => m[1]); const p = d.map((x) => `<path d="${x}"/>`).join(''); return `<g class="me" transform="translate(54 54)"><g class="ho">${p}</g>${p}</g>`; };

// the map's px of a world point (heading up), unclipped
function mapPx(view, f, x, z) {
  const mpp = view.rimM / (view.size / 2), dx = x - f.x, dz = z - f.z, c = Math.cos(f.heading), s = Math.sin(f.heading);
  return [view.ox + (dx * c + dz * s) / mpp, view.oy - (dx * s - dz * c) / mpp];
}
export function tickPx(view, f, p) {
  const [x, y] = mapPx(view, f, p.x, p.z);
  return Math.hypot(x - view.size / 2, y - view.size / 2) <= view.size / 2 - 6 ? [x, y] : null;
}
// the glider's air on the map (ui/chart/flightLayer.js), inside its round edge
function drawAir(cv, view, f, F) {
  const g = cv.getContext?.('2d'); if (!g || !F) return;
  const dpr = cv.width / view.size, R = view.size / 2;
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.clip();
  drawFlight(g, F, { toPx: (x, z) => mapPx(view, f, x, z), mpp: view.rimM / R, track: true,
    I: (a) => `rgb(239 230 210 / ${a.toFixed(3)})`, E: (a) => `rgb(18 24 48 / ${a.toFixed(3)})` });
  g.restore();
}
// the places reached: a small check engraved on the chart (a navy cut under a cream line), heading up with the map
function drawTicks(cv, view, f) {
  const g = cv.getContext?.('2d'); if (!g || !f.ticks?.length) return;
  const dpr = cv.width / view.size;
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const p of f.ticks) {
    const q = tickPx(view, f, p); if (!q) continue;
    for (const [w, c] of [[3.2, 'rgba(18,24,48,.85)'], [1.5, 'rgba(239,230,210,.95)']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(q[0] - 3.5, q[1]); g.lineTo(q[0] - 1, q[1] + 2.6); g.lineTo(q[0] + 4, q[1] - 3.4); g.stroke(); }
  }
  g.restore();
}

export function mountFlightDials({ craft = 'hang', speeds, unit = 'kn', map = null, sky = null, doc = globalThis.document, mapHz = 5 } = {}) {
  if (!doc?.body) return null;
  const row = craftRow(craft, speeds);
  if (!doc.getElementById('lk-fly-css')) { const st = doc.createElement('style'); st.id = 'lk-fly-css'; st.textContent = CSS; doc.head.appendChild(st); }
  const el = doc.createElement('div'); el.id = 'lk-fly'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="fd fd-map"><canvas class="mp"></canvas><i class="sc"></i><svg viewBox="0 0 132 132"><circle class="ring" cx="66" cy="66" r="63.9"/><g class="nn" transform="translate(66 7.4)"><circle r="5.2"/><text y="2.7">N</text></g>${markSvg(row.mark)}</svg><b class="pl"></b></div>
<div class="fd fd-air" data-craft="${row.id}" data-band="normal">${aircraftSvg(row, unit)}</div>`;
  doc.body.appendChild(el);
  const mapEl = el.querySelector('.fd-map'), air = el.querySelector('.fd-air'), cv = el.querySelector('.mp'), pl = el.querySelector('.pl'), nn = el.querySelector('.nn');
  let mapT = Infinity;
  return {
    el, air, map: mapEl,
    show(on) { if (el.hidden === !!on) el.hidden = !on; if (on) mapT = Infinity; },
    // f: { x, z, heading (rad, 0 north, clockwise), iasMs, heightM, groundM, climbMs }; the map redrawn at mapHz
    paint(f, dt = 0) {
      if (el.hidden || !f) return null;
      const R = airReading(row, f, unit);
      paintAircraft(air, R);
      mapT += dt;
      if (map && mapT >= 1 / mapHz) {
        mapT = 0;
        let m = null; const size = mapEl.clientWidth;
        if (size > 0) { try { m = map(cv, { x: f.x, z: f.z, heading: f.heading, size, rimM: row.mapM, up: 'head', at: 0.5 }) || null; } catch { m = null; } }
        if (m) {
          const F = sky?.() ?? null; drawAir(cv, m, f, F); mapEl.toggleAttribute('data-air', !!F);   // data-air: the glider's air drawn (the page tests)
          drawTicks(cv, m, f);
          const a = -f.heading;
          nn.setAttribute('transform', `translate(${(66 + 58.6 * Math.sin(a)).toFixed(2)} ${(66 - 58.6 * Math.cos(a)).toFixed(2)})`);
          if (pl.textContent !== (m.place ?? '')) pl.textContent = m.place ?? '';
          mapEl.dataset.place = m.place ?? '';
        }
      }
      return R;
    },
    dispose() { el.remove(); },
  };
}
