// Halcyon's contact with the lake: its row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createHeroContact } from '../../render/heroContact.js';

// the player's sloop sits in the water (render/heroContact.js; src/core/features.js heroContact, every device): her record after the
// boat's update, her quad first after the water (beside the moored fleet's contact, before the birds' shadows), in a race too
export const HERO_CONTACT_ROW = {
  id: 'contact', group: 'boatfx', createAt: 'living',
  on: (c) => c.boatOn && c.feature('heroContact').on,
  create: (c) => createHeroContact({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, hdrTarget: c.hdrTarget,
    msaa: c.P.msaa, depthFormat: c.depthFormat, heightAt: (x, z) => c.water.heightAt(x, z) }),
  at: {
    // the water's rim and band too (F.hero: main.js); the rings age on her own clock (the idle bob's: sim/idleBob.js)
    'fill.living': (h, c) => h.fill(c.B && c.boatR && c.L.boat && c.L.water && c.PG.boatfx ? c.B.pose : null, c.B?.t ?? 0),
    'scene.water': (h, c, pass, cc, s) => { if (c.L.boat && c.L.water && c.PG.boatfx && !s.uw) h.draw(pass, cc); },
  },
  hook: (h) => ({ heroContact: h }),
};
