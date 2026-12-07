// Synthesised sound only: a kick thump, a referee whistle, a goal cheer and a click.
// No audio files, no network. Created lazily on the first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t);
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    kick() {
      ensure();
      tone(140, 0.09, 'sine', 0.35);
      noise(0.05, 0.12, 900);
    },
    whistle(long) {
      ensure();
      tone(2350, long ? 0.7 : 0.28, 'square', 0.12);
      tone(2480, long ? 0.7 : 0.28, 'square', 0.07);
      if (long) {
        tone(2350, 0.5, 'square', 0.12, 0.8);
        tone(2480, 0.5, 'square', 0.07, 0.8);
      }
    },
    cheer() {
      ensure();
      noise(1.6, 0.5, 1100);
      noise(1.2, 0.3, 2200, 0.15);
      tone(660, 0.5, 'triangle', 0.1, 0.1);
      tone(880, 0.5, 'triangle', 0.1, 0.25);
    },
    click() {
      ensure();
      tone(880, 0.05, 'triangle', 0.15);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
