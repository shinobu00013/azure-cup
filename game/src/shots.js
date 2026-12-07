// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chase the ball, shoot in range, pass when pressed), so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { EVENT_FULL, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { TEAMS } from './config.js';

const START_SECONDS = 1.5;
const PLAY_SECONDS = 26;
const GOAL_LIMIT_SECONDS = 100;
const SAMPLE = 1 / 60;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** What the autopilot would press this step, for the active player it is given. */
export function autopilot(world, active) {
  const s = world.state;
  const ball = s.ball;
  const input = { mx: 0, my: 0, sprint: false, shoot: false, pass: null, switch: false };
  if (!active) return input;
  // Attack direction swaps at half-time: always aim at the goal this team attacks now.
  const oppGoalX = TEAMS[active.team].attack === 1 ? 1220 : 60;
  if (ball.owner === active) {
    const dGoal = dist(active.x, active.y, oppGoalX, 360);
    if (dGoal < 280) {
      input.shoot = true;
      return input;
    }
    let tx = oppGoalX;
    let ty = 360;
    let presser = null;
    let pressD = Infinity;
    for (const o of s.players) {
      if (o.team === active.team) continue;
      const d = dist(o.x, o.y, active.x, active.y);
      if (d < pressD) {
        pressD = d;
        presser = o;
      }
    }
    if (presser && pressD < 80 && active.passCd <= 0) {
      // Pass to the most open teammate, like the AI does — not just the nearest.
      let mate = null;
      let mateScore = -Infinity;
      for (const m of s.players) {
        if (m.team !== active.team || m === active || m.role === 'GK') continue;
        const forward = (m.x - active.x) * TEAMS[active.team].attack;
        let nearestOpp = Infinity;
        for (const o of s.players) {
          if (o.team === active.team) continue;
          nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, m.x, m.y));
        }
        const score = forward * 0.8 + nearestOpp;
        if (score > mateScore) {
          mateScore = score;
          mate = m;
        }
      }
      if (mate) {
        input.pass = { x: mate.x, y: mate.y };
        return input;
      }
    }
    if (presser && pressD < 90) ty = presser.y > active.y ? 270 : 450;
    const dx = tx - active.x;
    const dy = ty - active.y;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = d > 200;
    return input;
  }
  const dx = ball.x + ball.vx * 0.2 - active.x;
  const dy = ball.y + ball.vy * 0.2 - active.y;
  const d = Math.hypot(dx, dy) || 1;
  input.mx = dx / d;
  input.my = dy / d;
  input.sprint = d > 220;
  // Defending: tackle the carrier when close enough (SPACE tackles when we
  // don't own the ball, shoots when we do).
  if (ball.owner && ball.owner.team !== active.team && d < 44 && active.tackleCd <= 0) {
    input.shoot = true;
  }
  return input;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over a kickoff about to happen.
 * play: mid-match, ball live, clock running.
 * goal: frozen just after a goal, the GOAL! banner up.
 * end: the full-time screen after a whole match.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, null, true);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, (a) => autopilot(world, a), false);
    // If the frame landed mid-celebration, let it finish so the shot shows live play.
    for (let i = 0; world.state.phase === 'goal' && i < 3 / SAMPLE; i += 1) {
      world.step(SAMPLE, null, true);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    for (let i = 0; i < GOAL_LIMIT_SECONDS / SAMPLE; i += 1) {
      const events = world.step(SAMPLE, (a) => autopilot(world, a), false);
      if (events & EVENT_GOAL) {
        // Let the celebration frame settle: ball in the net, banner up.
        for (let j = 0; j < 0.6 / SAMPLE; j += 1) world.step(SAMPLE, null, true);
        return { screen: SCREEN_PLAY };
      }
      if (events & EVENT_FULL) break;
    }
    // No goal in the window: fall back to a play frame rather than a blank one.
    return { screen: SCREEN_PLAY };
  }
  // end: a whole match, autopilot on both sides.
  for (let i = 0; i < 400 / SAMPLE; i += 1) {
    if (world.step(SAMPLE, (a) => autopilot(world, a), false) & EVENT_FULL) break;
  }
  return { screen: SCREEN_OVER };
}
