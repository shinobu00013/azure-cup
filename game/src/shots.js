// Staged screenshots: drive a fresh seeded match in demo (full autopilot)
// and freeze it at the exact moment a scene needs. The world itself is
// deterministic for a given seed, so seed 5 always walks the same path —
// the scenes below only decide WHERE on that path to stop.
//
// Scenes (demo autopilot, seed 5: full-time Azure 3 — 2 Crimson):
//   start — two seconds of demo play behind the title card
//   play  — open play once at least two goals are on the board
//   goal  — an Azure goal, frozen mid-celebration with the banner up
//   end   — the full-time whistle

import { createWorld } from './world.js';
import { STEP } from './config.js';
import { createRandom } from './random.js';

const MAX_STEPS = 60 * 180; // 180 simulated seconds: the 120 s match plus goal celebrations (2.8 s each) and half-time

function runDemo(world, until, maxSteps = MAX_STEPS) {
  let steps = 0;
  while (steps < maxSteps) {
    world.step(STEP, null, true);
    steps += 1;
    if (until(world.state)) return true;
  }
  return false;
}

/**
 * @param {'start'|'play'|'goal'|'end'} scene
 * @param {number} seed
 * @returns {{ world: object, overlay: 'title'|'fulltime'|null }}
 */
export function stageShot(scene, seed = 5) {
  const world = createWorld(createRandom(seed));
  const s = world.state;

  if (scene === 'start') {
    runDemo(world, () => false, 120); // two seconds of motion, then stop
    return { world, overlay: 'title' };
  }

  if (scene === 'play') {
    // Open play once the match is underway and goals are on the board,
    // then let the move breathe for three more seconds so the frame is
    // mid-action, not a kickoff freeze.
    let settled = 0;
    runDemo(world, () => {
      const total = s.score[0] + s.score[1];
      if (total >= 2 && s.phase === 'play' && s.clock > 15) {
        settled += 1;
        return settled >= 180;
      }
      settled = 0;
      return false;
    });
    return { world, overlay: null };
  }

  if (scene === 'goal') {
    // Freeze on the first frame of an Azure celebration: banner up, ball
    // in the net. If Azure never scores on this seed, take any goal.
    const found = runDemo(world, () => s.phase === 'goal' && s.goalBanner && s.goalBanner.team === 0);
    if (!found) {
      const retry = createWorld(createRandom(seed));
      runDemo(retry, () => retry.state.phase === 'goal' && !!retry.state.goalBanner);
      return { world: retry, overlay: null };
    }
    return { world, overlay: null };
  }

  // end: run the whole match out.
  runDemo(world, () => s.phase === 'fulltime');
  return { world, overlay: 'fulltime' };
}
