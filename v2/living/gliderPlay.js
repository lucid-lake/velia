// The glider's own chunk (engine/activities.js, its row's chunk): its player and everything only it needs (the flight, the air, the
// camera rig, the wing's drawing). Fetched by the activity switch on its first pick (the menu card's Glider tab, the wheel, the top
// bar's activity menu, T's way back), or with the load where the pipelines are built before the first frame (a capture); never by
// the first paint, and never on a phone (src/core/features.js playGlider).
export { createGliderPlayer } from './gliderPlayer.js';
export { createGliderRender } from '../render/glider.js';
export { loadCrafts } from '../render/craftModels.js';
export { createGates } from '../render/gates.js';
export { createWingSmoke } from '../render/wingSmoke.js';
export { airfieldParts } from '../render/airfieldParts.js';
export { craftBytes } from '../render/craftModels.js';
export { createLaunchProps } from '../render/launchSite.js';
export { mindenParts } from '../render/minden.js';
