// Tiny synthesised sound: an engine hum whose pitch follows speed, a skid noise
// and short beeps for the countdown and the finish. Everything is guarded, so a
// browser without audio (or a headless screenshot run) simply stays silent.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let enabled = true;
  /** Audio only starts after a user gesture; before that nothing is created. */
  let unlocked = false;

  function ensure() {
    if (ctx !== null) return ctx !== false;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) {
        ctx = false;
        return false;
      }
      ctx = new AudioContext();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      const length = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skid.start();
    } catch {
      ctx = false;
      return false;
    }
    return true;
  }

  /** Call from a user gesture: browsers only allow audio after one. */
  function unlock() {
    unlocked = true;
    if (!ensure() || ctx === false) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function beep(frequency, duration, when = 0) {
    if (!unlocked || !enabled || !ensure() || ctx === false) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + duration + 0.02);
    } catch {
      // Silence is always acceptable.
    }
  }

  return {
    unlock,
    /** Engine pitch and skid volume follow the player's speed and sliding. */
    update(speed, skidding, racing) {
      if (!unlocked || !enabled || !ensure() || ctx === false) return;
      try {
        const target = racing ? 0.035 + Math.min(0.05, Math.abs(speed) / 430 * 0.05) : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.42, ctx.currentTime, 0.08);
        skidGain.gain.setTargetAtTime(skidding ? 0.05 : 0, ctx.currentTime, 0.06);
      } catch {
        // Silence is always acceptable.
      }
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.4 : 0.18);
    },
    finishJingle() {
      beep(523, 0.16, 0);
      beep(659, 0.16, 0.16);
      beep(784, 0.32, 0.32);
    },
    toggle() {
      enabled = !enabled;
      if (!enabled && ctx && ctx !== false) {
        try {
          engineGain.gain.value = 0;
          skidGain.gain.value = 0;
        } catch {
          // Already silent.
        }
      }
      return enabled;
    },
  };
}
