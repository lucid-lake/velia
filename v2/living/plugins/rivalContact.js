// The sloops' contact on the boat's rival slots: its row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createRivalContact } from '../../render/rivalContact.js';

// Regatta's near rivals, the busy lake's boats and the boats at anchor sit in the water (render/rivalContact.js; src/core/features.js
// craftContact: a desktop or a tablet): their records after the boat's update (her rival slots' poses and patches), their quad after
// the player's, in a race too (the start area's fleet)
export const RIVAL_CONTACT_ROW = {
  id: 'rivals', group: 'boatfx', createAt: 'living',
  on: (c) => c.boatOn && c.feature('craftContact').on,
  create: (c) => createRivalContact({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat }),
  at: {
    'fill.living': (h, c) => h.fill(c.boatR && c.L.boat && c.L.water && c.PG.boatfx ? c.boatR : null, c.B?.t ?? 0),
    'scene.water': (h, c, pass, cc, s) => { if (c.L.boat && c.L.water && c.PG.boatfx && !s.uw) h.draw(pass, cc); },
  },
  hook: (h) => ({ rivalContact: h }),
};
