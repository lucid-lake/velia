// The sightseeing helicopters heard (synthesised, no file; the runabouts' way: living/powerBoats-sound.js): one voice that follows
// the nearest helicopter within HELI_SOUND.farM. Three parts, each a real source of an R44's sound:
//   the main rotor's blade slap   2 blades × 408 rpm = 13.6 Hz: low-passed noise gated by a pulse at that rate (the "thwop")
//   the tail rotor's buzz         2 blades × 2,550 rpm = 85 Hz and its harmonics (a saw through a band-pass)
//   the engine                    a six-cylinder piston engine at 2,718 rpm: 136 Hz firing (two detuned saws, low-passed)
// Distance: 1/d from the reference distance, air absorption (each voice's low-pass falls with distance), silent past farM.
// Direction: panned left or right by where it is across the camera (its bearing on the camera's right), so a pass sweeps across.
// Doppler on every voice: f' = f · c / (c − v_r) (v_r: the speed toward the listener). On v2's page sound (engine/audio.js: made in
// the first gesture; a capture is silent).
//   const S = createHeliSound({ audio })   S.update(helis, eye, right) once a frame (right: the camera's right in the world, or null)
export const HELI_SOUND = Object.freeze({ gain: 0.55, refM: 60, farM: 3500, c: 343,
  slapHz: 2 * 408 / 60, tailHz: 2 * 2550 / 60, engineHz: 2718 / 60 * 3 });

// the level by distance (m): 1 within refM, 1/d beyond, faded to 0 at farM
export const heliGain = (d, S = HELI_SOUND) => (d >= S.farM ? 0 : Math.min(1, S.refM / Math.max(1, d)) * (1 - (d / S.farM) ** 2));
// the air's absorption as a low-pass cutoff (Hz) for a distance: bright close, dull far
export const airCutoff = (d) => 350 + 7000 * Math.exp(-d / 450);
// the Doppler factor for a source at p moving with velocity (vx, vy, vz), heard at eye
export function doppler(p, vel, eye, c = HELI_SOUND.c) {
  const dx = eye[0] - p.x, dy = eye[1] - p.y, dz = eye[2] - p.z, d = Math.hypot(dx, dy, dz) || 1;
  const vr = (vel[0] * dx + vel[1] * dy + vel[2] * dz) / d;   // + toward the listener
  return c / (c - Math.max(-0.9 * c, Math.min(0.9 * c, vr)));
}
// the pan (−1 left … 1 right) for a source at p heard at eye facing with right the camera's right: the bearing's share across, a
// little narrower than hard left or right (a pass overhead or straight ahead stays near the middle)
export function heliPan(p, eye, right) {
  if (!right) return 0;
  const dx = p.x - eye[0], dy = p.y - eye[1], dz = p.z - eye[2], d = Math.hypot(dx, dy, dz) || 1, rl = Math.hypot(right[0], right[1], right[2]) || 1;
  return Math.max(-0.85, Math.min(0.85, 0.9 * (dx * right[0] + dy * right[1] + dz * right[2]) / (d * rl)));
}
// the voice's target (pure: the tests): the nearest flying helicopter, its distance, level, Doppler, cutoff and pan
export function heliVoice(helis, eye, S = HELI_SOUND, right = null) {
  let best = null, bd = Infinity;
  for (const H of helis ?? []) { const p = H.pose; if (!p?.on) continue; const d = Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]); if (d < bd) { bd = d; best = H; } }
  if (!best || bd >= S.farM) return null;
  const p = best.pose, vel = p.vx != null ? [p.vx, p.vy ?? 0, p.vz] : [Math.sin(p.heading) * p.v, 0, -Math.cos(p.heading) * p.v];
  return { heli: best, d: bd, gain: heliGain(bd, S), doppler: doppler(p, vel, eye, S.c), cutoff: airCutoff(bd), pan: heliPan(p, eye, right) };
}

export function createHeliSound({ audio } = {}) {
  let ctx = null, out = null, started = false, N = null;
  audio?.ready?.then(({ ctx: c, master }) => { ctx = c; out = new GainNode(c, { gain: 0 }); out.connect(master); });
  function start() {
    started = true;
    const n = ctx.sampleRate * 2, buf = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate }), d = buf.getChannelData(0);
    let s = 13579; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
    const noise = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true });
    // the blade slap: noise through a low-pass, its level gated by a sharp pulse at the blade rate
    const slapLp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420, Q: 0.9 });
    const slapG = new GainNode(ctx, { gain: 0 });
    const pulse = new OscillatorNode(ctx, { frequency: HELI_SOUND.slapHz });
    const re = new Float32Array(24), im = new Float32Array(24); for (let k = 1; k < 24; k++) re[k] = Math.exp(-k / 9);   // a narrow pulse (a sum of cosines)
    pulse.setPeriodicWave(ctx.createPeriodicWave(re, im));
    const shaper = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 256 }, (_, i) => { const x = i / 127.5 - 1; return Math.max(0, x) ** 1.5; }) });
    const pulseK = new GainNode(ctx, { gain: 1.4 });
    pulse.connect(pulseK).connect(shaper).connect(slapG.gain);
    noise.connect(slapLp).connect(slapG);
    // the tail rotor's buzz
    const tail = new OscillatorNode(ctx, { type: 'sawtooth', frequency: HELI_SOUND.tailHz });
    const tailBp = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: HELI_SOUND.tailHz * 3, Q: 1.2 });
    const tailG = new GainNode(ctx, { gain: 0.16 });
    tail.connect(tailBp).connect(tailG);
    // the engine
    const e1 = new OscillatorNode(ctx, { type: 'sawtooth', frequency: HELI_SOUND.engineHz }), e2 = new OscillatorNode(ctx, { type: 'sawtooth', frequency: HELI_SOUND.engineHz * 1.008 });
    const eLp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 0.7 }), eG = new GainNode(ctx, { gain: 0.12 });
    e1.connect(eLp); e2.connect(eLp); eLp.connect(eG);
    // the air: one low-pass over the mix, falling with distance
    const air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 4000, Q: 0.5 });
    const pan = new StereoPannerNode(ctx, { pan: 0 });
    slapG.connect(air); tailG.connect(air); eG.connect(air); air.connect(pan).connect(out);
    noise.start(); pulse.start(); tail.start(); e1.start(); e2.start();
    N = { pulse, tail, e1, e2, air, tailBp, slapLp, pan };
  }
  const stats = { d: null, gain: 0, doppler: 1, pan: 0 };
  return {
    stats,
    update(helis, eye, right = null) {
      if (!ctx || !out || ctx.state === 'closed') return;
      const v = heliVoice(helis, eye, HELI_SOUND, right), g = v?.gain ?? 0;
      stats.d = v ? Math.round(v.d) : null; stats.gain = +g.toFixed(3); stats.doppler = v ? +v.doppler.toFixed(3) : 1; stats.pan = v ? +v.pan.toFixed(2) : 0;
      if (!started) { if (g <= 0) return; start(); }
      const now = ctx.currentTime;
      out.gain.setTargetAtTime(g * HELI_SOUND.gain, now, 0.2);
      if (!v) return;
      const k = v.doppler;
      N.pulse.frequency.setTargetAtTime(HELI_SOUND.slapHz * k, now, 0.1);
      N.tail.frequency.setTargetAtTime(HELI_SOUND.tailHz * k, now, 0.1); N.tailBp.frequency.setTargetAtTime(HELI_SOUND.tailHz * 3 * k, now, 0.1);
      N.e1.frequency.setTargetAtTime(HELI_SOUND.engineHz * k, now, 0.1); N.e2.frequency.setTargetAtTime(HELI_SOUND.engineHz * 1.008 * k, now, 0.1);
      N.air.frequency.setTargetAtTime(v.cutoff, now, 0.2);
      N.pan.pan.setTargetAtTime(v.pan, now, 0.08);
    },
  };
}

// One filtered noise voice while a nearby burner fires. Each burst expires
// independently, including when the sim pauses or the view switches away.
export function createBurner(audio) {
  let ctx, master, noise, next = 0;
  audio?.ready?.then(a => { ctx = a.ctx; master = a.master; });
  return (b, eye, view) => {
    if (!b?.on || b.heat < .15 || !ctx || ctx.state !== 'running' || ctx.currentTime < next) return;
    const dx = b.basket.x-eye[0], dz = b.basket.z-eye[2];
    const d = Math.hypot(dx, dz, b.basket.y+3.55-eye[1]);
    if (d > 360) return;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      let seed = 441;
      for (let i = 0; i < samples.length; i++) { seed = Math.imul(seed, 1664525)+1013904223 | 0; samples[i] = seed / 2147483648; }
    }
    const now = ctx.currentTime, fire = new AudioBufferSourceNode(ctx, { buffer: noise });
    const filter = new BiquadFilterNode(ctx, { type:'lowpass', frequency:550, Q:.65 });
    const gain = new GainNode(ctx, { gain:0 });
    const pan = new StereoPannerNode(ctx, { pan:view ? (dx*view[0]+dz*view[8])/Math.max(d,1) : 0 });
    fire.connect(filter).connect(gain).connect(pan).connect(master);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.2*(1-d/360)/(1+d/60),now+.13);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.98);
    fire.start(now); next = now+2;
  };
}
