// Boot + game loop for Azure Cup.
//
// Two ways in: a normal visit runs the interactive match (title screen with
// a demo game idling behind it, ENTER to kick off), while ?shot=<scene>
// stages one deterministic frame for the screenshots and draws it once.
//
// The loop is a fixed-step accumulator (STEP = 1/60 s) on top of
// requestAnimationFrame, so the match plays the same speed on any display.
// Juice is visual only: a goal or a save adds trauma / particles / flash
// through the renderer and freezes the sim for a hit-stop blink, while the
// world itself never sees any of it.

import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_KICKOFF, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import { createRandom } from './random.js';
import { JUICE, RECORD_KEY, SETTINGS_KEY, STEP, TEAMS } from './config.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or no storage: the game plays on without saving.
  }
}

// ---- screenshot mode: one staged frame, drawn once, no loop ---------------
if (params.has('shot')) {
  const scene = params.get('shot') || 'play';
  const seed = Number(params.get('seed') || 5);
  const staged = stageShot(scene, seed);
  renderer.resize();
  renderer.draw(staged.world, { overlay: staged.overlay });
} else {
  runGame();
}

function runGame() {
  const settings = loadJSON(SETTINGS_KEY, { reduceShake: false, reduceFlash: false, muted: false });
  const record = loadJSON(RECORD_KEY, { w: 0, d: 0, l: 0 });
  const audio = createAudio();
  audio.setMuted(settings.muted);
  const input = createInput(canvas, () => renderer.getView());
  input.attach();

  let seedCounter = (Date.now() % 2147483647) || 7;
  let world = createWorld(createRandom(seedCounter));
  let mode = 'title'; // title | playing | paused | fulltime
  let hitStop = 0;
  let lastStatus = '';
  let acc = 0;
  let lastNow = performance.now();

  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());

  function freshMatch() {
    seedCounter = (seedCounter + 7919) % 2147483647;
    world = createWorld(createRandom(seedCounter));
    mode = 'playing';
    hitStop = 0;
    acc = 0;
    input.clearPass();
    audio.unlock();
    audio.whistle('short');
  }

  function toggleSetting(key) {
    settings[key] = !settings[key];
    saveJSON(SETTINGS_KEY, settings);
    if (key === 'muted') audio.setMuted(settings.muted);
  }

  function announceStatus() {
    const s = world.state;
    const text = `${TEAMS[0].name} ${s.score[0]}, ${TEAMS[1].name} ${s.score[1]}, `
      + `minute ${world.minute()}, ${s.phase}`
      + (s.result ? `, result ${s.result}` : '');
    if (text !== lastStatus) {
      lastStatus = text;
      statusEl.textContent = text;
    }
  }

  function handleEvents(events) {
    const s = world.state;
    if (events & EVENT_SHOT) {
      audio.kick();
      renderer.addTrauma(JUICE.shot.trauma);
      renderer.burst(s.ball.x, s.ball.y, JUICE.shot.particles, ['#ffffff', '#e8d44d']);
    }
    if (events & EVENT_TACKLE) {
      audio.thud();
      renderer.addTrauma(JUICE.tackle.trauma);
      renderer.burst(s.ball.x, s.ball.y, JUICE.tackle.particles, ['#ffffff', '#b9cbbd']);
    }
    if (events & EVENT_SAVE) {
      audio.thud();
      renderer.addTrauma(JUICE.save.trauma);
      renderer.setFlash(JUICE.save.flash);
      renderer.burst(s.ball.x, s.ball.y, JUICE.save.particles, ['#ffffff', '#f2c94c']);
      hitStop = Math.max(hitStop, JUICE.save.stop);
    }
    if (events & EVENT_GOAL) {
      const team = TEAMS[s.goalBanner ? s.goalBanner.team : 0];
      audio.cheer();
      audio.whistle('short');
      renderer.addTrauma(JUICE.goal.trauma);
      renderer.setFlash(JUICE.goal.flash);
      renderer.burst(s.ball.x, s.ball.y, JUICE.goal.particles, [team.colour, '#f2c94c', '#ffffff']);
      hitStop = Math.max(hitStop, JUICE.goal.stop);
    }
    if (events & EVENT_KICKOFF) {
      renderer.addTrauma(JUICE.kickoff.trauma);
    }
    if (events & EVENT_HALF) {
      audio.whistle('double');
    }
    if (events & EVENT_FULL) {
      audio.whistle('long');
      if (s.result === 'win') record.w += 1;
      else if (s.result === 'loss') record.l += 1;
      else record.d += 1;
      saveJSON(RECORD_KEY, record);
      mode = 'fulltime';
    }
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;

    // Menu keys work in every mode.
    if (input.consume('KeyM')) toggleSetting('muted');
    if (input.consume('KeyF')) toggleSetting('reduceShake');
    if (input.consume('KeyR')) toggleSetting('reduceFlash');
    if (mode === 'title' && (input.consume('Enter') || input.consumeClick())) {
      freshMatch();
    } else if (mode === 'fulltime' && (input.consume('Enter') || input.consumeClick())) {
      freshMatch();
    } else if (mode === 'playing' && input.consume('KeyP')) {
      mode = 'paused';
    } else if (mode === 'paused' && input.consume('KeyP')) {
      mode = 'playing';
      lastNow = performance.now();
    }

    if (mode === 'title') {
      // The match idles behind the menu in full autopilot; restart it if
      // it ever runs out while nobody is watching.
      acc += dt;
      let events = 0;
      while (acc >= STEP) {
        events |= world.step(STEP, null, true);
        acc -= STEP;
      }
      if (world.state.phase === 'fulltime') {
        seedCounter = (seedCounter + 104729) % 2147483647;
        world = createWorld(createRandom(seedCounter));
      }
      void events;
    } else if (mode === 'playing') {
      if (hitStop > 0) {
        hitStop -= dt;
      } else {
        acc += dt;
        let events = 0;
        let guard = 0;
        while (acc >= STEP && guard < 8) {
          events |= world.step(STEP, (active) => input.poll(), false);
          acc -= STEP;
          guard += 1;
        }
        if (events) handleEvents(events);
      }
    }

    renderer.update(dt);
    const overlay = mode === 'title' ? 'title' : mode === 'paused' ? 'pause' : mode === 'fulltime' ? 'fulltime' : null;
    renderer.draw(world, { overlay, record, settings });
    announceStatus();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
