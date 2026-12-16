// The GPU device gone mid-play. On iPhone WebKit, once the GPU process resets, every createCommandEncoder throws
// "GPUDevice.createCommandEncoder: Unable to make command encoder." while device.lost stays pending (the same fault v1 met), so
// the frame loop saw only throws. WebGPU's createCommandEncoder never throws on a live device (its errors go to the error scope),
// so a throw there is the device's loss. A reload gets a new device: the page reloads once per tab, back at the same pick
// (engine/bootFail.js saves the voyage), one quality level lower; a second loss in the tab gets the failed card with Reload.
//   gone(e)                     → an Error marked gone (device.js: an encoder that threw); guardFrames ends the loop as 'lost'
//   relaunchLower(level, env)   → true when the reload started; the level floor is kept for the tab's next loads
//   lostFloor(env)              → that floor (engine/quality.js startLevel's floor), or null
export const LOST_KEY = 'velia.lostLevel';

export const gone = (e) => Object.assign(new Error(`device lost: ${e?.message ?? e}`), { gone: true });

export function relaunchLower(level, env = globalThis) {
  try {
    const s = env.sessionStorage;
    if (!s || s.getItem(LOST_KEY) != null || !Number.isInteger(level)) return false;
    s.setItem(LOST_KEY, String(level + 1));
    env.location.reload();
    return true;
  } catch { return false; }   // no store: no guard, so no reload (never a loop)
}

export function lostFloor(env = globalThis) {
  try { const v = parseInt(env.sessionStorage?.getItem(LOST_KEY) ?? '', 10); return Number.isInteger(v) ? v : null; } catch { return null; }
}
