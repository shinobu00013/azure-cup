// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full-time.
// Juice (game-feel) rides on top: event hooks fire a tier bundle, hit-stop scales the
// time the world sees, and the shake/flash decay in real time so a freeze never
// leaves the camera off-centre.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { RECORD_KEY, SETTINGS_KEY, STEP, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_REDUCE_FLASH, ACTION_REDUCE_SHAKE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createJuice } from './juice.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readRecord() {
  try {
    return JSON.parse(window.localStorage.getItem(RECORD_KEY) ?? '{"w":0,"d":0,"l":0}');
  } catch {
    return { w: 0, d: 0, l: 0 };
  }
}
function saveRecord(record) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function readSettings() {
  try {
    const s = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? '{}');
    return { reduceFlash: !!s.reduceFlash, reduceShake: !!s.reduceShake };
  } catch {
    return { reduceFlash: false, reduceShake: false };
  }
}
function saveSettings(settings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be off: the settings then last this visit only.
  }
}

const settings = readSettings();
const juice = createJuice(settings);

function runShot(name) {
  const scene = stageShot(name, world);
  const record = readRecord();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { record, settings, juice });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let record = readRecord();
  let recorded = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    recorded = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    juice.feedback('click', 640, 360, '#ffffff');
    announce('Kick-off. Azure FC versus Crimson FC.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (!recorded) {
      recorded = true;
      if (world.state.result === 'win') record.w += 1;
      else if (world.state.result === 'loss') record.l += 1;
      else record.d += 1;
      saveRecord(record);
    }
    const [a, b] = world.state.score;
    announce(`Full-time. Azure FC ${a}, Crimson FC ${b}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_REDUCE_FLASH) {
      settings.reduceFlash = !settings.reduceFlash;
      saveSettings(settings);
      announce(settings.reduceFlash ? 'Reduced flashing on.' : 'Reduced flashing off.');
    }
    if (actions & ACTION_REDUCE_SHAKE) {
      settings.reduceShake = !settings.reduceShake;
      saveSettings(settings);
      announce(settings.reduceShake ? 'Reduced screen shake on.' : 'Reduced screen shake off.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, () => input.frame(), false);
    const ball = world.state.ball;
    if (events & EVENT_SHOT) {
      audio.kick();
      juice.feedback('shot', ball.x, ball.y, '#ffffff');
      juice.pulse(ball, 1.35, 0.7);
    }
    if (events & EVENT_TACKLE) {
      audio.kick();
      const tackler = world.state.activePlayer;
      juice.feedback('tackle', ball.x, ball.y, '#e8d44d');
      if (tackler) juice.pulse(tackler, 0.85, 1.18);
    }
    if (events & EVENT_SAVE) {
      audio.cheer();
      juice.feedback('save', ball.x, ball.y, '#7fb3e0');
      juice.pulse(ball, 0.7, 1.3);
    }
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(false);
      const team = TEAMS[world.state.goalBanner ? world.state.goalBanner.team : 0];
      juice.feedback('goal', ball.x, ball.y, team.colour);
      juice.pulse(ball, 1.4, 0.6);
      announce(`Goal! ${world.state.score[0]}-${world.state.score[1]}.`);
    }
    if (events & EVENT_HALF) {
      audio.whistle(true);
      announce('Half-time.');
    }
    if (events & EVENT_FULL) {
      audio.whistle(true);
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtReal = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    // Hit-stop scales the time the world sees; juice decays in real time.
    const dtScaled = dtReal * juice.timeScale;
    accumulator += dtScaled;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      step();
    }
    juice.update(dtReal, dtScaled);
    const mouse = screen === SCREEN_PLAY ? input.mouse : { x: 640, y: 360 };
    renderer.draw(world.state, screen, { record, settings, juice, mouse });
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
