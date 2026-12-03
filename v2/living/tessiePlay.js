// Play as Tessie's own chunk (engine/activities.js, her row's chunk): her player and everything only it needs (her camera, HUD,
// skills, hits, settings). Fetched by the activity switch on her first pick (T, the menu's Dive in, the chart's Be Tessie), never by
// the first paint, Sail or a phone; the creature itself (living/tessie.js) is world and loads apart.
export { createTessiePlayer } from './tessiePlayer.js';
