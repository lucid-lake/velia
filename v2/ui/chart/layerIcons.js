// The layers switch's icons (mapUx.js): one small set on a 20-unit grid, drawn for 20 px (26 px on a finger), one stroke weight,
// round caps and joins, the button's ink (currentColor). Each draws the thing a sailor knows from the chart: the start pin with
// its pennant, an anchor, the depth contours, a red and a green lateral buoy (the only colour, the chart's muted port
// and starboard), the wind's streaming lines with their curls, the services' fuel pump. Regatta's Races and Tessie's two chips share the same hand.
// The table below (LAYERS) holds each layer's icon beside the rest of its facts.
const ink = 'currentColor';
const PORT = '#B4574C', STBD = '#4E8A63';   // the chart's lateral colours, muted to sit inside a 32 px button

// the start pin: the chart's teardrop (head r 5.6 at y 7.6, tip at y 18.2) with its pennant in the head
const START = '<path d="M10 18.2 5.25 10.56A5.6 5.6 0 1 1 14.75 10.56Z"/>'
  + '<path d="M8.6 10.6V4.7"/><path d="M8.6 4.7 12.4 6.2 8.6 7.7Z" fill="currentColor"/>';
// a classic anchor: ring, stock, shank, crown and two flukes
const ANCHOR = '<circle cx="10" cy="3.7" r="1.7"/><path d="M10 5.4V17.6M6.4 7.8H13.6"/>'
  + '<path d="M3.4 11.4Q4.4 17.6 10 17.6 15.6 17.6 16.6 11.4"/><path d="M2.2 13 3.4 11.4 5.2 12.3M17.8 13 16.6 11.4 14.8 12.3"/>';
// depth: the lake in section, a steep bank and a shelving one running down to the bed under the water's ripple, the deep water shaded darker (the layer's contours)
const DEPTH = '<path d="M3.5 7.4C4.1 11 5.1 15.6 8 15.6 11 15.6 12 12 14 11 15.4 10.3 16.2 8.6 16.7 7.4Z" fill="currentColor" fill-opacity=".22" stroke="none"/>'
  + '<path d="M4.5 11.4C5.2 14.2 6.3 15.6 8 15.6 9.8 15.6 11 14 11.8 11.4Z" fill="currentColor" fill-opacity=".6" stroke="none"/>'
  + '<path d="M1 6.4H3.2C3.9 10.6 5 15.6 8 15.6 11 15.6 12 12 14 11 15.6 10.2 16.4 8 17 6.8L19 6.4"/>'
  + '<path d="M3.6 7.4Q5.3 6 7 7.4T10.4 7.4 13.8 7.4 16.6 7.2"/>';
// marks: a green can (flat top) and a red nun (pointed top) riding on the water line (red right returning)
const MARKS = `<path d="M2.8 6.4H8.6V14.8H2.8Z" fill="${STBD}"/><path d="M11.2 14.8V9.8L14 4.2 16.8 9.8V14.8Z" fill="${PORT}"/>`
  + '<path d="M1.6 17.4Q3.6 15.8 5.7 17.4T9.9 17.4 14.1 17.4 18.4 17.4"/>';
// wind: three streaming lines, the outer two ending in a curl
const WIND = '<path d="M2.4 7.4H12a2.6 2.6 0 1 0-2.6-2.6"/><path d="M2.4 11H15a2.6 2.6 0 1 1-2.6 2.6"/><path d="M2.4 14.6H7.6"/>';
// services: the fuel pump of the chart's services mark, its window, its hose up and over to the nozzle hung on its side, on its base
const SERVICES = '<path d="M4.4 17.4V4.4A1.4 1.4 0 0 1 5.8 3H10.6A1.4 1.4 0 0 1 12 4.4V17.4"/><path d="M6.4 5.6H10V8.6H6.4Z"/>'
  + '<path d="M2.8 17.4H13.6"/><path d="M12 10.4H13.6A1.2 1.2 0 0 1 14.8 11.6V14.6A1.3 1.3 0 0 0 17.4 14.6V7.4L15.4 5.2"/>';
// Races: a swallowtail race flag on its staff
const RACES = '<path d="M5 18V2.6"/><path d="M5 3.4H15.4L12.8 6.8 15.4 10.2H5"/>';
// Dive spots: the diver-down flag (its diagonal band)
const DIVE = '<rect x="3" y="4.4" width="14" height="11.2" rx="1.2"/><path d="M3 7.6 12.8 15.6M7.2 4.4 17 12.4"/>';
// Sightings: an eye
const SEEN = '<path d="M1.8 10Q10 2.6 18.2 10 10 17.4 1.8 10Z"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/>';

// THE layer table: one row per layer, in bar order (the choices, then the toggles). Every other fact about a layer derives from it: the bar,
// the toggles, the stored-state keys, the hints, the icons and the where-to rule. A lens shows a row when its id is in the row's `lenses`
// ('boat' is Sail's, chartLenses.js); a row with `regatta` joins only while Regatta is the mode (the page has race pins).
//   id, word, hint   the button's name and its few words (the label, mapUx.js .lkc-tip)
//   icon             the drawing (above)
//   kind             'choice' (one lit at most: it shows its kinds alone) or 'toggle' (on or off; drawn by the sailor layers, sailor.js)
//   kinds            the point kinds a choice selects (a toggle or Sightings: none)
//   default          a toggle's first state
//   opensCard        a tap on the choice also opens the nearest point's card: 'start' (Sail here) or 'race' (Race here); false: no card
//   lenses           the lens ids that show it
//   regatta          true: only in Regatta
export const LAYERS = Object.freeze([
  { id: 'birthplaces', word: 'Starts', hint: 'where you can set sail', icon: START, kind: 'choice', kinds: ['birthplace'], opensCard: 'start', lenses: ['boat'] },
  { id: 'anchorages', word: 'Anchorages', hint: 'sheltered spots to drop anchor', icon: ANCHOR, kind: 'choice', kinds: ['anchorage'], opensCard: 'start', lenses: ['boat'] },
  { id: 'races', word: 'Races', hint: 'where each race starts', icon: RACES, kind: 'choice', kinds: ['racePin'], opensCard: 'race', lenses: ['boat'], regatta: true },
  { id: 'dive', word: 'Dive spots', hint: 'spots 10 m or deeper', icon: DIVE, kind: 'choice', kinds: ['birthplace'], opensCard: 'start', lenses: ['tessie'] },
  { id: 'seen', word: 'Sightings', hint: 'where Tessie was seen', icon: SEEN, kind: 'choice', kinds: [], opensCard: false, lenses: ['tessie'] },   // her sightings are notes on the chart, not points
  { id: 'depth', word: 'Depth', hint: 'contours and soundings', icon: DEPTH, kind: 'toggle', kinds: [], default: true, lenses: ['boat', 'tessie', 'glider'] },
  { id: 'marks', word: 'Marks', hint: 'buoys, rocks and the 5 mph line', icon: MARKS, kind: 'toggle', kinds: [], default: true, lenses: ['boat'] },
  { id: 'wind', word: 'Wind', hint: 'the wind at the four lake buoys', icon: WIND, kind: 'toggle', kinds: [], default: true, lenses: ['boat'] },
  { id: 'services', word: 'Services', hint: 'marinas, fuel and ramps', icon: SERVICES, kind: 'toggle', kinds: [], default: false, lenses: ['boat'] },   // services.js: off until turned on
].map((l) => Object.freeze(l)));
const ROW = Object.fromEntries(LAYERS.map((l) => [l.id, l]));
export const layerRow = (id) => ROW[id] ?? null;
// the layers a lens shows now (regatta: the page has race pins), in table order; of a kind ('choice' | 'toggle') when given
export const layersFor = (lensId, regatta = false, kind = null) => LAYERS.filter((l) => l.lenses.includes(lensId) && (!l.regatta || regatta) && (!kind || l.kind === kind));
// the icon's svg for a layer id (an unknown id: an empty svg; the button's label still names it). The drawings sit on the 24-unit grid
// of the chart's other controls (scaled from 20 units), the stroke 1.7 on that grid. Size and fill are inline: the page shell's
// "#lk-load svg" rule (fill and width) would win over a class
const svgOf = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="fill:none;width:var(--lsw-ic,20px);height:var(--lsw-ic,20px)">'
  + `<g transform="scale(1.2)" stroke="${ink}" stroke-width="1.417" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`;
export const layerIconSvg = (id) => svgOf(ROW[id]?.icon ?? '');
// Full screen (the map's own button, not a layer): four corner brackets pointing out to enter, in to leave; the same hand and grid
const FULL_IN = '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/>', FULL_OUT = '<path d="M7 3v4H3M13 3v4h4M17 13h-4v4M3 13h4v4"/>';
export const fullIconSvg = (on) => svgOf(on ? FULL_OUT : FULL_IN);
