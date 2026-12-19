// The glider sky: taking to the air on a page still under its opening Clear sets Fair, so the strong thermals carry their cumulus
// (sim/thermalClouds.js: Clear is a blue day, thermals with no clouds); back on the boat the sky returns to Clear. A weather the
// player chose (the URL's ?weather, the card's, any pick on the Weather menu, Setup's row) is kept as it is, in the air and after.
//   const gs = createGliderSky(menu, { chosen })   menu: src/sim/weather/weatherMenu.js; chosen: the page opened on a chosen weather
//   gs.menu        the menu every control uses: its pick() marks the weather chosen
//   gs.air(on)     each frame: the glider flies (true) or not
//   gs.chosen, gs.set   the player chose a weather; the glider set Fair (and will put Clear back)
//   gs.saved()     the base weather, Clear during the glider’s own Fair
//   gs.carry()     a reload carries a deliberate choice, otherwise null
//   skyMenu({ storm, deck, sky, wave, start }) → gs   the page's Weather menu (v2's numbers: Clear has no cloud) wrapped: start is
//                  startSky's input (sim/clouds.js); a weather the URL or the card named is chosen, except legacy default Clear without cardChosen
import { weatherMenu } from '../../src/sim/weather/weatherMenu.js';
import { V2_WEATHER, startSky } from './clouds.js';

export function skyMenu({ storm, deck, sky, wave, start }) {
  const menu = weatherMenu({ storm, deck, sky, wave, W: V2_WEATHER, start: startSky(start) });
  return createGliderSky(menu, { chosen: !!(start.cardChosen || start.flag || start.explicit || start.storm || (start.card && start.card !== 'clear')) });
}

export function createGliderSky(menu, { chosen = false } = {}) {
  let set = false;
  const wrapped = Object.create(menu, { pick: { value: (id, o) => { chosen = true; set = false; return menu.pick(id, o); } } });
  return {
    menu: wrapped,
    air(on) {
      if (on && !chosen && !set && menu.current() === 'clear') { menu.pick('fair'); set = true; }
      else if (!on && set && menu.current() !== 'storm') { menu.pick('clear'); set = false; }
    },
    carry: () => chosen ? menu.current() : null,
    saved: () => (set ? 'clear' : menu.current()),
    get chosen() { return chosen; },
    get set() { return set; },
  };
}

// Reloads carry only deliberate weather choices. A passing cell and the
// glider's thermal clouds belong to this scene.
export function createPageSky({ stormSim, storm, flags, card, coverage, sky, wave, seed, storage, live }) {
  storm.begin({ natural: flags.storms === 'natural' });
  const url = stormSim?.stormFromParams(flags);
  if (url) storm.start(url);
  const deckCover = { value: coverage };
  const coverExplicit = flags.cloudcov != null && Number.isFinite(flags.cloudcov);
  const gliderSky = skyMenu({ storm: stormSim ? storm : null, deck: deckCover, sky, wave,
    start: { flag: flags.weather, card, cardChosen: card != null, explicit: coverExplicit, storm: !!url } });
  const wx = gliderSky.menu;
  if (card === 'storm' && stormSim) wx.pick('storm');
  const passing = live && sky ? stormSim?.createPassingStorm({ storm, sky: gliderSky, flags, seed, storage }) : null;
  return { gliderSky, wx, deckCover, coverExplicit, passing };
}
