// The page's dev label (#label-hour, #label-wind, #label-boat; hidden in captures): the clock, the wind and the boat's speed, heading
// and heel, written only when one of them changed.
//   const label = createDevLabel({ doc, hour: () => clock.hour, wind: () => windNow, boat: () => B?.state });   label() once a frame
const KN = 0.514444, DEG = 57.2958;
export function createDevLabel({ doc = globalThis.document, hour, wind, boat }) {
  const hourEl = doc?.getElementById?.('label-hour'), windEl = doc?.getElementById?.('label-wind'), boatEl = doc?.getElementById?.('label-boat');
  const hh = () => { const h = hour(), m = Math.floor((h % 1) * 60); return `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
  let last = '';
  return function label() {
    const st = boat(), w = wind(), bs = st ? `${(st.sog / KN).toFixed(1)}|${Math.round(st.heading * DEG)}|${Math.round(st.heel * DEG)}` : '';
    const s = `${hh()}|${w.speedMs.toFixed(1)}|${Math.round(w.dirDeg)}|${bs}`;
    if (s === last) return;
    last = s;
    if (hourEl) hourEl.textContent = hh();
    if (windEl) windEl.textContent = `${(w.speedMs / KN).toFixed(0)} kn from ${String(Math.round(w.dirDeg)).padStart(3, '0')}°`;
    if (boatEl && st) boatEl.textContent = `${(st.sog / KN).toFixed(1)} kn · ${String(((Math.round(st.heading * DEG) % 360) + 360) % 360).padStart(3, '0')}° · heel ${Math.round(Math.abs(st.heel * DEG))}°`;
  };
}
