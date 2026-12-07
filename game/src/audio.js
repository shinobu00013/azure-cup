// Synthesized sound: every effect is built from oscillators and filtered
// noise, so the game needs no audio files and works fully offline.
// The context is created lazily on the first user gesture (autoplay rules)
// and every call is guarded, so a missing AudioContext never breaks play.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // One shared white-noise buffer, reused by every noise-based effect.
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** Call from a user gesture so the context is allowed to start. */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  /** A short tone with an optional pitch slide and exponential decay. */
  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c || !master) return;
    try {
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish: never let it interrupt the game.
    }
  }

  /** Filtered noise burst: a crowd swell, a thud, or a whistle's breath. */
  function noise(dur, filterFreq, gain, type = 'bandpass', q = 1) {
    if (muted) return;
    const c = ensure();
    if (!c || !master || !noiseBuf) return;
    try {
      const t0 = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      filter.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch {
      // See tone(): sound must never break play.
    }
  }

  /** Boot / kick thump: a sine dropping from 130 Hz to the floor. */
  function kick() {
    tone(130, 0.12, 'sine', 0.9, 45);
    noise(0.06, 300, 0.25, 'lowpass');
  }

  /** A soft glove thud for a save or a tackle landing. */
  function thud() {
    tone(90, 0.1, 'sine', 0.7, 50);
    noise(0.08, 500, 0.2, 'lowpass');
  }

  /** Referee whistle. kind: 'short' | 'double' | 'long'. */
  function whistle(kind = 'short') {
    if (muted) return;
    const c = ensure();
    if (!c || !master) return;
    // A pea whistle is a loud, slightly unsteady high tone: two detuned
    // triangles with a fast tremolo, plus a breath of noise.
    const blast = (start, dur) => {
      try {
        const t0 = c.currentTime + start;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
        g.gain.setValueAtTime(0.5, t0 + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        const trem = c.createOscillator();
        trem.frequency.value = 28;
        const tremGain = c.createGain();
        tremGain.gain.value = 0.18;
        trem.connect(tremGain);
        tremGain.connect(g);
        for (const f of [2280, 2345]) {
          const osc = c.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = f;
          osc.connect(g);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
        }
        g.connect(master);
        trem.start(t0);
        trem.stop(t0 + dur + 0.02);
      } catch {
        // Garnish only.
      }
    };
    if (kind === 'double') {
      blast(0, 0.16);
      blast(0.22, 0.16);
    } else if (kind === 'long') {
      blast(0, 0.7);
    } else {
      blast(0, 0.18);
    }
    noise(0.15, 2400, 0.08, 'bandpass', 2);
  }

  /** Crowd cheer: a rising band of noise that swells, then settles. */
  function cheer() {
    if (muted) return;
    const c = ensure();
    if (!c || !master || !noiseBuf) return;
    try {
      const t0 = c.currentTime;
      const dur = 1.4;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, t0);
      filter.frequency.linearRampToValueAtTime(1100, t0 + 0.25);
      filter.frequency.linearRampToValueAtTime(700, t0 + dur);
      filter.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.18);
      g.gain.setValueAtTime(0.55, t0 + 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
      // A few scattered voices on top: short bright blips.
      tone(660, 0.12, 'sine', 0.12);
      tone(880, 0.1, 'sine', 0.1);
    } catch {
      // Garnish only.
    }
  }

  /** Tiny UI blip for menu confirms. */
  function click() {
    tone(740, 0.06, 'sine', 0.35, 980);
  }

  return {
    unlock,
    setMuted,
    get muted() {
      return muted;
    },
    kick,
    thud,
    whistle,
    cheer,
    click,
  };
}
