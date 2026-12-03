// Photo for the page's two modes (the top bar's button after Full, the P key): one clean frame saved as a PNG (src/ui/photo.js).
// A phone has neither the button nor the function (src/core/features.js 'photo', read from the device profile): `go` then does nothing.
//   const shot = createPhotoShot({ afterFrame: (fn) => m4.onAfterFrame(fn), canvas, name: () => photoName(place, hour), share: () => isCoarse() });
//   shot.on → whether Photo exists on this device; shot.go() → the shot's result, null when off, busy or unreadable
import { takePhoto } from '../../src/ui/photo.js';
import { feature } from '../../src/core/features.js';

export function createPhotoShot({ afterFrame, canvas = null, name, share = () => false, on = () => feature('photo').on } = {}) {
  let shooting = false;
  const S = {
    get on() { return !!on() && typeof afterFrame === 'function'; },
    get busy() { return shooting; },
    async go() {
      if (!S.on || shooting) return null;
      shooting = true;
      try { return await takePhoto({ afterFrame, canvas, name: name(), share: !!share() }); } finally { shooting = false; }
    },
  };
  return S;
}
