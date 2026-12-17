// The scene's draw layers that the measurement switch can drop (main.js ?layers= and __velia.setLayers: the names a list keeps), one
// list for the page that reads them (main.js, render/forest.js and render/water.js setAirParts), its profiling sweep (?diag=2) and the
// air budget (tools/air-budget.mjs --off).
//   layerFilter(list) → (name) → whether that layer draws (null: all); a name not in LAYERS throws, so a layer the page reads is listed
export const LAYERS = Object.freeze(['terrain', 'rocks', 'forest', 'boat', 'kayaks', 'tessie', 'birds', 'water', 'sky', 'night', 'storm', 'fireworks', 'cockpit', 'towns', 'glider', 'smoke',
  'canopymap', 'airfloor', 'airdensity', 'nearclouds', 'airwater']);
export function layerFilter(list) {
  return (name) => {
    if (!LAYERS.includes(name)) throw new Error(`layer ${name} is not in engine/layers.js LAYERS`);
    return !list || list.includes(name);
  };
}
