// The layers switch's icons (mapUx.js): one small set on a 20-unit grid, drawn for 20 px (26 px on a finger), one stroke weight,
// round caps and joins, the button's ink (currentColor). Each draws the thing a sailor knows from the chart: the start pin with
// its pennant, an anchor, the water's depth between surface and bed, a red and a green lateral buoy (the only colour, the chart's muted port
// and starboard), the wind's streaming lines with their curls. Regatta's Races and Tessie's two chips share the same hand.
const ink = 'currentColor';
const PORT = '#B4574C', STBD = '#4E8A63';   // the chart's lateral colours, muted to sit inside a 32 px button

// the start pin: the chart's teardrop (head r 5.6 at y 7.6, tip at y 18.2) with its pennant in the head
const START = '<path d="M10 18.2 5.25 10.56A5.6 5.6 0 1 1 14.75 10.56Z"/>'
  + '<path d="M8.6 10.6V4.7"/><path d="M8.6 4.7 12.4 6.2 8.6 7.7Z" fill="currentColor"/>';
// a classic anchor: ring, stock, shank, crown and two flukes
const ANCHOR = '<circle cx="10" cy="3.7" r="1.7"/><path d="M10 5.4V17.6M6.4 7.8H13.6"/>'
  + '<path d="M3.4 11.4Q4.4 17.6 10 17.6 15.6 17.6 16.6 11.4"/><path d="M2.2 13 3.4 11.4 5.2 12.3M17.8 13 16.6 11.4 14.8 12.3"/>';
// depth: the water's surface, the bed, and the measure between them (a dimension line, a head at each end)
const DEPTH = '<path d="M2 4.6Q4 3 6 4.6T10 4.6 14 4.6 18 4.6"/><path d="M10 7.4V15M7.9 9.5 10 7.4 12.1 9.5M7.9 12.9 10 15 12.1 12.9"/>'
  + '<path d="M2.4 18Q6.2 16.4 10 17.6T17.6 17.2"/>';
// marks: a green can and a red nun on the water line (red right returning)
const MARKS = `<path d="M3.6 7.2H8.6L8.2 14.6H4Z" fill="${STBD}"/><path d="M11.4 14.6V10.2L13.9 5.4 16.4 10.2V14.6Z" fill="${PORT}"/>`
  + '<path d="M2 17.2Q4 15.6 6 17.2T10 17.2 14 17.2 18 17.2"/>';
// wind: three streaming lines, the outer two ending in a curl
const WIND = '<path d="M2.4 7.4H12a2.6 2.6 0 1 0-2.6-2.6"/><path d="M2.4 11H15a2.6 2.6 0 1 1-2.6 2.6"/><path d="M2.4 14.6H7.6"/>';
// Races: a swallowtail race flag on its staff
const RACES = '<path d="M5 18V2.6"/><path d="M5 3.4H15.4L12.8 6.8 15.4 10.2H5"/>';
// Dive spots: the diver-down flag (its diagonal band)
const DIVE = '<rect x="3" y="4.4" width="14" height="11.2" rx="1.2"/><path d="M3 7.6 12.8 15.6M7.2 4.4 17 12.4"/>';
// Sightings: an eye
const SEEN = '<path d="M1.8 10Q10 2.6 18.2 10 10 17.4 1.8 10Z"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/>';

export const LAYER_ICONS = Object.freeze({ birthplaces: START, anchorages: ANCHOR, depth: DEPTH, marks: MARKS, wind: WIND, races: RACES, dive: DIVE, seen: SEEN });
// the icon's svg for a layer id (an unknown id: an empty svg; the button's label still names it). The drawings sit on the 24-unit grid
// of the chart's other controls (scaled from 20 units), the stroke 1.7 on that grid. Size and fill are inline: the page shell's
// "#lk-load svg" rule (fill and width) would win over a class
export function layerIconSvg(id) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="fill:none;width:var(--lsw-ic,20px);height:var(--lsw-ic,20px)">'
    + `<g transform="scale(1.2)" stroke="${ink}" stroke-width="1.417" stroke-linecap="round" stroke-linejoin="round">${LAYER_ICONS[id] ?? ''}</g></svg>`;
}
