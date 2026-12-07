// Game feel (juice): layered, exaggerated, brief feedback fired together on one event.
// Visual only — this module never touches the simulation in world.js. Shake moves the
// camera offset, hit-stop scales time; neither moves bodies or stalls game logic.
//
// Tiers (from the game-feel skill): small 0.10–0.20 trauma, medium 0.30–0.50 + short
// hit-stop, large 0.70–1.00 + longer hit-stop + flash + number pop. Every effect ends
// at exactly its rest value; trauma decays in REAL time so a hit-stop never freezes
// the shake off-centre, and overlapping hit-stops only restore on the newest call.
import { JUICE } from './config.js';

const POOL = 120;

/** Back-ease overshoot: pops past 1 and settles (used for banner and pop scales). */
function backOut(t) {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

export function createJuice(settings) {
  let trauma = 0;
  let timeScale = 1;
  let stopId = 0;
  let flashAlpha = 0;
  let flashColour = '#ffffff';
  let clock = 0; // real seconds, for the summed-sine shake
  const particles = [];
  for (let i = 0; i < POOL; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, colour: '#ffffff' });
  }
  const pops = [];
  const tweens = new Map(); // entity -> { sx, sy, t, dur, fromSx, fromSy }

  function shakeStrength() {
    return settings.reduceShake ? 0.25 : 1;
  }

  function burst(x, y, count, colour) {
    let made = 0;
    for (const p of particles) {
      if (made >= count) break;
      if (p.active) continue;
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 260;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed - 60;
      p.maxLife = 0.25 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.size = 2 + Math.random() * 3.5;
      p.colour = colour;
      made += 1;
    }
  }

  function pop(text, x, y, colour) {
    pops.push({ text, x, y, colour, life: 0.9, maxLife: 0.9 });
    if (pops.length > 8) pops.shift();
  }

  /** A squash-stretch pulse on an entity (a player, the ball, or the string 'banner'). */
  function pulse(entity, sx, sy, dur = 0.16) {
    tweens.set(entity, { sx, sy, t: 0, dur });
  }

  /** Current scale of an entity: exactly {1, 1} at rest, overshoot on the way back. */
  function scaleOf(entity) {
    const tw = tweens.get(entity);
    if (!tw) return { sx: 1, sy: 1 };
    const k = Math.min(1, tw.t / tw.dur);
    // First half: stretch to the target; second half: spring back with overshoot.
    if (k < 0.5) {
      const u = k / 0.5;
      return { sx: 1 + (tw.sx - 1) * u, sy: 1 + (tw.sy - 1) * u };
    }
    const u = (k - 0.5) / 0.5;
    const e = backOut(u);
    return { sx: 1 + (tw.sx - 1) * (1 - e), sy: 1 + (tw.sy - 1) * (1 - e) };
  }

  function hitStop(seconds) {
    if (seconds <= 0) return;
    const id = ++stopId;
    timeScale = 0.05;
    // Real-time restore: a scaled-time timer would never advance at 0.05.
    setTimeout(() => {
      if (id === stopId) timeScale = 1;
    }, seconds * 1000);
  }

  /** Fire one tier's whole bundle at a position: sound is the caller's job. */
  function feedback(tier, x, y, colour) {
    const t = JUICE[tier];
    if (!t) return;
    trauma = Math.min(1, trauma + t.trauma);
    hitStop(t.stop);
    if (t.particles > 0) burst(x, y, t.particles, colour);
    if (t.flash > 0) {
      flashAlpha = Math.max(flashAlpha, settings.reduceFlash ? Math.min(t.flash, 0.06) : t.flash);
      flashColour = colour;
    }
    if (tier === 'goal') {
      pop('GOAL!', x, y - 40, '#f2c94c');
      pulse('banner', 1.25, 0.8, 0.22);
    }
  }

  /** Advance every channel. dtReal is wall time (shake + flash), dtScaled is game time. */
  function update(dtReal, dtScaled) {
    clock += dtReal;
    trauma = Math.max(0, trauma - JUICE.traumaDecay * dtReal);
    flashAlpha = Math.max(0, flashAlpha - dtReal * 1.4);
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dtScaled;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dtScaled;
      p.y += p.vy * dtScaled;
      p.vy += 320 * dtScaled;
      p.vx *= 1 - 1.2 * dtScaled;
    }
    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const popItem = pops[i];
      popItem.life -= dtReal;
      popItem.y -= 30 * dtReal;
      if (popItem.life <= 0) pops.splice(i, 1);
    }
    for (const [entity, tw] of tweens) {
      tw.t += dtReal;
      if (tw.t >= tw.dur) tweens.delete(entity);
    }
  }

  /** Camera offset from decaying trauma: summed sines, never per-frame random. */
  function shakeOffset() {
    if (trauma <= 0) return { x: 0, y: 0, roll: 0 };
    const s = trauma * trauma * shakeStrength();
    return {
      x: JUICE.shakeMaxX * s * (Math.sin(clock * 47.3) * 0.6 + Math.sin(clock * 23.7) * 0.4),
      y: JUICE.shakeMaxY * s * (Math.sin(clock * 39.1 + 1.7) * 0.6 + Math.sin(clock * 19.3 + 0.6) * 0.4),
      roll: 0.015 * s * Math.sin(clock * 31.7),
    };
  }

  return {
    feedback,
    burst,
    pop,
    pulse,
    scaleOf,
    hitStop,
    update,
    shakeOffset,
    get timeScale() {
      return timeScale;
    },
    get trauma() {
      return trauma;
    },
    get flash() {
      return flashAlpha > 0 ? { alpha: flashAlpha, colour: flashColour } : null;
    },
    get particles() {
      return particles;
    },
    get pops() {
      return pops;
    },
  };
}
