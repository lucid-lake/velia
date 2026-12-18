// The wooden deck under a running pilot. A short heel impact excites two damped
// resonances. Bake it once per audio context and play it only on foot contact.
export function deckStep(samples, sampleRate) {
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate, phase = 2 * Math.PI * t;
    const heel = Math.sin(phase * 870) * Math.exp(-310 * t);
    const plank = Math.sin(phase * 119) + 0.45 * Math.sin(phase * 244);
    samples[i] = 0.085 * (heel + plank * Math.exp(-55 * t)) * (1 - Math.exp(-2000 * t));
  }
}

export function createDeckSteps(audio) {
  let play = () => {};
  audio?.ready?.then(({ ctx, master }) => {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.14), ctx.sampleRate);
    deckStep(buffer.getChannelData(0), ctx.sampleRate);
    play = (weight, left) => {
      if (ctx.state !== 'running' || weight <= 0) return;
      const source = ctx.createBufferSource(), level = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = left ? 0.96 : 1.04;
      level.gain.value = weight;
      source.connect(level).connect(master);
      source.start();
    };
  });
  return (weight, left) => play(weight, left);
}
