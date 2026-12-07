// The match itself: no DOM here, so Node can simulate a whole game headlessly.
// A fixed 1280x720 pitch, 5-a-side, two 60-second halves shown as a 90-minute match.
import { AI, BALL, FORMATION, GOAL, HALF_SECONDS, MATCH_MINUTES, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_FULL = 4;
export const EVENT_SHOT = 8;
export const EVENT_TACKLE = 16;
export const EVENT_SAVE = 32;
export const EVENT_KICKOFF = 64;

const GOAL_TOP = 360 - GOAL.halfHeight;
const GOAL_BOTTOM = 360 + GOAL.halfHeight;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player stands at kickoff, given the team's attack direction. */
function homeSpot(team, slot) {
  const f = FORMATION[slot];
  const x = team.attack === 1
    ? PITCH.x + f.x * PITCH.width
    : PITCH.x + (1 - f.x) * PITCH.width;
  return { x, y: PITCH.y + f.y * PITCH.height };
}

export function createWorld(random) {
  const state = {
    phase: 'kickoff', // kickoff | play | goal | halftime | fulltime
    phaseTime: 0,
    half: 1,
    clock: 0, // seconds into the current half
    score: [0, 0],
    shots: [0, 0],
    passes: [0, 0],
    possession: [0, 0],
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: 0, ownedTime: 0 },
    goalBanner: null, // { team, minute } while celebrating
    events: [], // { minute, text } newest last, for the feed
    kickoffTeam: 0,
    activePlayer: null, // the human-controlled player (team 0)
    result: null, // 'win' | 'draw' | 'loss' once full time
    seed: 0,
  };

  function makePlayers() {
    state.players = [];
    for (let t = 0; t < 2; t += 1) {
      const team = TEAMS[t];
      for (let s = 0; s < 5; s += 1) {
        const spot = homeSpot(team, s);
        state.players.push({
          team: t,
          role: FORMATION[s].role,
          num: s + 1,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          homeX: spot.x,
          homeY: spot.y,
          faceX: team.attack,
          faceY: 0,
          stamina: 1,
          tackleCd: 0,
          shootCd: 0,
          passCd: 0,
          dive: 0,
          think: random.range(0, AI.thinkEvery),
          tx: spot.x,
          ty: spot.y,
          speedMul: 1,
        });
      }
    }
  }

  function minute() {
    const total = (state.half - 1) * (MATCH_MINUTES / 2) + (state.clock / HALF_SECONDS) * (MATCH_MINUTES / 2);
    const cap = state.half === 1 ? MATCH_MINUTES / 2 : MATCH_MINUTES;
    return Math.min(cap, Math.floor(total) + 1);
  }

  function logEvent(text) {
    state.events.push({ minute: minute(), text });
    if (state.events.length > 6) state.events.shift();
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    for (const p of state.players) {
      const spot = homeSpot(TEAMS[p.team], p.num - 1);
      p.x = spot.x;
      p.y = spot.y;
      p.homeX = spot.x;
      p.homeY = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = TEAMS[p.team].attack;
      p.faceY = 0;
    }
    // The kickoff taker stands on the ball; the other forward waits just outside the circle.
    const taker = state.players.find((p) => p.team === team && p.role === 'FW');
    const mate = state.players.find((p) => p.team === team && p.role === 'MF');
    taker.x = 640 - 24 * TEAMS[team].attack;
    taker.y = 360;
    mate.x = 640 - 70 * TEAMS[team].attack;
    mate.y = 360;
    // Nobody from the other team inside the centre circle at kickoff.
    for (const p of state.players) {
      if (p.team === team) continue;
      const d = dist(p.x, p.y, 640, 360);
      if (d < 105) {
        const k = 105 / (d || 1);
        p.x = 640 + (p.x - 640) * k;
        p.y = 360 + (p.y - 360) * k;
        if (dist(p.x, p.y, 640, 360) < 105) {
          p.x = 640;
          p.y = 360 - 105;
        }
      }
    }
    state.ball.x = 640;
    state.ball.y = 360;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = taker;
    state.ball.ownedTime = 0;
    state.ball.lastTouch = team;
    state.activePlayer = taker;
    state.phase = 'play';
    state.phaseTime = 0;
  }

  function reset() {
    // A fresh match always starts the same way: Azure attacks right, Crimson left.
    TEAMS[0].attack = 1;
    TEAMS[1].attack = -1;
    state.phase = 'kickoff';
    state.phaseTime = 0;
    state.half = 1;
    state.clock = 0;
    state.score = [0, 0];
    state.shots = [0, 0];
    state.passes = [0, 0];
    state.possession = [0, 0];
    state.events = [];
    state.goalBanner = null;
    state.result = null;
    makePlayers();
    kickoff(0);
  }

  function opponentGoalX(team) {
    return TEAMS[team].attack === 1 ? PITCH.x + PITCH.width : PITCH.x;
  }
  function ownGoalX(team) {
    return TEAMS[team].attack === 1 ? PITCH.x : PITCH.x + PITCH.width;
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.goalBanner = { team, minute: minute() };
    logEvent(`GOAL — ${TEAMS[team].name} ${state.score[0]}-${state.score[1]}`);
    state.phase = 'goal';
    state.phaseTime = 0;
    return EVENT_GOAL;
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2;
      state.clock = 0;
      logEvent('Half-time');
      state.phase = 'halftime';
      state.phaseTime = 0;
      // Swap ends: both teams turn around.
      for (const t of TEAMS) t.attack = -t.attack;
      return EVENT_HALF;
    }
    state.phase = 'fulltime';
    state.phaseTime = 0;
    const [a, b] = state.score;
    state.result = a > b ? 'win' : a < b ? 'loss' : 'draw';
    logEvent(`Full-time ${a}-${b}`);
    return EVENT_FULL;
  }

  // ---- actions ---------------------------------------------------------------

  function shoot(player) {
    if (state.ball.owner !== player || player.shootCd > 0) return 0;
    // No instant shots off a steal or a kickoff: the carrier must settle first.
    if (state.ball.ownedTime < 0.35) return 0;
    const gx = opponentGoalX(player.team);
    // Aim at the goal mouth, with real inaccuracy: pressed or long-range shots miss.
    let pressD = Infinity;
    for (const o of state.players) {
      if (o.team === player.team) continue;
      pressD = Math.min(pressD, dist(o.x, o.y, player.x, player.y));
    }
    const spread = pressD < 50 ? 105 : 70;
    const gy = 360 + random.range(-spread, spread) + (player.faceY * 20);
    const dx = gx - state.ball.x;
    const dy = gy - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const power = BALL.shootSpeed * random.range(0.88, 1.02);
    state.ball.vx = (dx / d) * power;
    state.ball.vy = (dy / d) * power;
    state.ball.owner = null;
    state.ball.lastTouch = player.team;
    state.shots[player.team] += 1;
    player.shootCd = AI.shootCooldown;
    player.faceX = dx / d;
    player.faceY = dy / d;
    // The keeper dives: send him at the ball's projected crossing point — but he
    // guesses, so a well-placed shot beats him.
    const gk = state.players.find((p) => p.team !== player.team && p.role === 'GK');
    if (gk) {
      const t = Math.abs((gx - state.ball.x) / (state.ball.vx || 1));
      gk.tx = gx + (TEAMS[gk.team].attack === 1 ? 24 : -24);
      gk.ty = clamp(state.ball.y + state.ball.vy * t + random.range(-75, 75), GOAL_TOP - 10, GOAL_BOTTOM + 10);
      gk.speedMul = 1.4;
      gk.dive = 0.55;
    }
    return EVENT_SHOT;
  }

  function pass(player, tx, ty) {
    if (state.ball.owner !== player) return;
    if (player.passCd > 0) return;
    // Aim at the point, or lead the teammate nearest to it.
    let targetX = tx;
    let targetY = ty;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== player.team || p === player) continue;
      const d = dist(p.x, p.y, tx, ty);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best && bestD < 190) {
      targetX = best.x + best.vx * 0.25;
      targetY = best.y + best.vy * 0.25;
    }
    const dx = targetX - state.ball.x;
    const dy = targetY - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.min(BALL.passSpeed, 240 + d * 0.9);
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.owner = null;
    state.ball.lastTouch = player.team;
    state.passes[player.team] += 1;
    player.passCd = 1.0;
    player.faceX = dx / d;
    player.faceY = dy / d;
  }

  function tackle(player) {
    if (player.tackleCd > 0) return 0;
    player.tackleCd = PLAYER.tackleCooldown;
    const owner = state.ball.owner;
    if (!owner || owner.team === player.team) return 0;
    if (dist(player.x, player.y, owner.x, owner.y) > PLAYER.tackleRange + 14) return 0;
    if (random.next() < 0.5) {
      state.ball.owner = player;
      state.ball.ownedTime = 0;
      state.ball.lastTouch = player.team;
      state.ball.vx = player.vx * 0.4;
      state.ball.vy = player.vy * 0.4;
      return EVENT_TACKLE;
    }
    player.vx *= 0.3;
    player.vy *= 0.3;
    return 0;
  }

  // ---- AI --------------------------------------------------------------------

  function aiThink(p) {
    const ball = state.ball;
    const oppGoalX = opponentGoalX(p.team);
    const ownGX = ownGoalX(p.team);
    const myTeamHasBall = ball.owner !== null && ball.owner.team === p.team;
    const oppHasBall = ball.owner !== null && ball.owner.team !== p.team;

    if (p.role === 'GK') {
      // A keeper who catches it distributes: pick the most open outfield teammate.
      if (state.ball.owner === p && state.ball.ownedTime > 0.4) {
        let mate = null;
        let mateScore = -Infinity;
        for (const m of state.players) {
          if (m.team !== p.team || m.role === 'GK') continue;
          let nearestOpp = Infinity;
          for (const o of state.players) {
            if (o.team === p.team) continue;
            nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, m.x, m.y));
          }
          const score = nearestOpp + (m.x - p.x) * TEAMS[p.team].attack * 0.3;
          if (score > mateScore) {
            mateScore = score;
            mate = m;
          }
        }
        if (mate) pass(p, mate.x, mate.y);
        return;
      }
      // Mid-dive the keeper is committed to the crossing point: don't re-aim him.
      if (p.dive > 0) return;
      // Track the ball along the line; rush out when it comes close and fast.
      const rush = ball.owner === null
        && Math.abs(ball.x - ownGX) < AI.gkRushRange
        && Math.abs(ball.vx) > 120
        && Math.sign(ball.vx) === Math.sign(ownGX - 640) * -1;
      if (rush || (ball.owner === null && dist(ball.x, ball.y, ownGX, 360) < 130)) {
        p.tx = ball.x;
        p.ty = ball.y;
        p.speedMul = 1.25;
      } else {
        p.tx = ownGX + (TEAMS[p.team].attack === 1 ? 26 : -26);
        p.ty = clamp(ball.y, GOAL_TOP + 8, GOAL_BOTTOM - 8);
        p.speedMul = 0.9;
      }
      return;
    }

    if (myTeamHasBall && ball.owner === p) {
      // I have it: drive at goal, shoot in range, pass when pressed.
      const dGoal = dist(p.x, p.y, oppGoalX, 360);
      let presser = null;
      let pressD = Infinity;
      for (const o of state.players) {
        if (o.team === p.team) continue;
        const d = dist(o.x, o.y, p.x, p.y);
        if (d < pressD) {
          pressD = d;
          presser = o;
        }
      }
      if (dGoal < AI.shootRange && p.shootCd <= 0) {
        shoot(p);
        p.tx = p.x;
        p.ty = p.y;
        return;
      }
      if (presser && pressD < 55 && random.next() < AI.passChance) {
        // Pass to the teammate furthest upfield who is open.
        let mate = null;
        let mateScore = -Infinity;
        for (const m of state.players) {
          if (m.team !== p.team || m === p || m.role === 'GK') continue;
          const forward = (m.x - p.x) * TEAMS[p.team].attack;
          let nearestOpp = Infinity;
          for (const o of state.players) {
            if (o.team === p.team) continue;
            nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, m.x, m.y));
          }
          const score = forward * 0.8 + nearestOpp;
          if (score > mateScore) {
            mateScore = score;
            mate = m;
          }
        }
        if (mate) pass(p, mate.x, mate.y);
        return;
      }
      // Dribble: at the goal, steering around the nearest defender.
      let tx = oppGoalX;
      let ty = 360;
      if (presser && pressD < 90) {
        ty = presser.y > p.y ? 360 - 90 : 360 + 90;
        ty = clamp(ty, PITCH.y + 40, PITCH.y + PITCH.height - 40);
      }
      p.tx = tx;
      p.ty = ty;
      p.speedMul = 1;
      return;
    }

    if (myTeamHasBall) {
      // Support run: push up, stay open, keep shape.
      p.tx = clamp(p.homeX + TEAMS[p.team].attack * 90 + (ball.x - 640) * 0.25, PITCH.x + 30, PITCH.x + PITCH.width - 30);
      p.ty = clamp(p.homeY + (ball.y - 360) * 0.35, PITCH.y + 30, PITCH.y + PITCH.height - 30);
      p.speedMul = 0.9;
      return;
    }

    if (oppHasBall) {
      // Nearest outfield player presses; the rest drop goal-side.
      let nearest = null;
      let nearestD = Infinity;
      for (const m of state.players) {
        if (m.team !== p.team || m.role === 'GK') continue;
        const d = dist(m.x, m.y, ball.x, ball.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = m;
        }
      }
      if (nearest === p) {
        p.tx = ball.owner.x + ball.owner.vx * 0.15;
        p.ty = ball.owner.y + ball.owner.vy * 0.15;
        p.speedMul = 1.08;
        if (nearestD < PLAYER.tackleRange + 10) tackle(p);
      } else if (dist(ball.x, ball.y, ownGX, 360) < 380) {
        // Ball in our defensive third: a second defender converges too.
        const ranked = state.players
          .filter((m) => m.team === p.team && m.role !== 'GK')
          .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
        if (ranked[1] === p) {
          p.tx = ball.owner.x;
          p.ty = ball.owner.y;
          p.speedMul = 1.05;
        } else {
          const gx = ownGoalX(p.team);
          p.tx = clamp(p.homeX + (ball.x - p.homeX) * 0.3 + (gx - p.homeX) * 0.15, PITCH.x + 30, PITCH.x + PITCH.width - 30);
          p.ty = clamp(p.homeY + (ball.y - p.homeY) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30);
          p.speedMul = 0.95;
        }
      } else {
        const gx = ownGoalX(p.team);
        p.tx = clamp(p.homeX + (ball.x - p.homeX) * 0.3 + (gx - p.homeX) * 0.15, PITCH.x + 30, PITCH.x + PITCH.width - 30);
        p.ty = clamp(p.homeY + (ball.y - p.homeY) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30);
        p.speedMul = 0.95;
      }
      return;
    }

    // Loose ball: nearest chases, the rest hold shape.
    let nearest = null;
    let nearestD = Infinity;
    for (const m of state.players) {
      if (m.team !== p.team || m.role === 'GK') continue;
      const d = dist(m.x, m.y, ball.x, ball.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = m;
      }
    }
    if (nearest === p) {
      p.tx = ball.x + ball.vx * 0.2;
      p.ty = ball.y + ball.vy * 0.2;
      p.speedMul = 1;
    } else {
      p.tx = p.homeX + (ball.x - 640) * 0.2;
      p.ty = p.homeY + (ball.y - 360) * 0.2;
      p.speedMul = 0.9;
    }
  }

  // ---- the human player ------------------------------------------------------

  function pickActive() {
    const ball = state.ball;
    if (ball.owner && ball.owner.team === 0) {
      state.activePlayer = ball.owner;
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    state.activePlayer = best;
  }

  // ---- physics ---------------------------------------------------------------

  function stepPlayer(p, dt, mx, my, sprinting) {
    const dribbling = state.ball.owner === p;
    const base = PLAYER.speed * p.speedMul * (p.role === 'GK' ? 0.92 : 1) * (dribbling ? 0.88 : 1);
    // No sprinting with the ball: a dribbler cannot outrun a chasing defender.
    const want = sprinting && p.stamina > 0.05 && !dribbling ? PLAYER.sprint : base;
    const tx = mx * want;
    const ty = my * want;
    p.vx += (tx - p.vx) * Math.min(1, PLAYER.accel * dt / want + 0.12);
    p.vy += (ty - p.vy) * Math.min(1, PLAYER.accel * dt / want + 0.12);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x - 6, PITCH.x + PITCH.width + 6);
    p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.height + 6);
    if (Math.hypot(p.vx, p.vy) > 30) {
      const d = Math.hypot(p.vx, p.vy);
      p.faceX = p.vx / d;
      p.faceY = p.vy / d;
    }
    if (sprinting && Math.hypot(mx, my) > 0.1) p.stamina = Math.max(0, p.stamina - dt * 0.35);
    else p.stamina = Math.min(1, p.stamina + dt * 0.18);
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.shootCd = Math.max(0, p.shootCd - dt);
    p.passCd = Math.max(0, p.passCd - dt);
    if (p.dive > 0) {
      p.dive = Math.max(0, p.dive - dt);
      if (p.dive === 0) p.speedMul = 1;
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    let events = 0;
    if (ball.owner) {
      const o = ball.owner;
      ball.ownedTime += dt;
      const ox = o.x + o.faceX * BALL.dribbleOffset;
      const oy = o.y + o.faceY * BALL.dribbleOffset;
      ball.x += (ox - ball.x) * Math.min(1, dt * 14);
      ball.y += (oy - ball.y) * Math.min(1, dt * 14);
      ball.vx = o.vx;
      ball.vy = o.vy;
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 8) {
      ball.vx = 0;
      ball.vy = 0;
    }

    // Goal mouths: crossing the line inside the posts is a goal, unless the keeper
    // is on it — then he parries it back into play. The posts bounce.
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    const saveAtLine = (gx) => {
      const gk = state.players.find((p) => p.role === 'GK' && ownGoalX(p.team) === gx);
      if (!gk) return false;
      if (dist(gk.x, gk.y, ball.x, ball.y) > 38) return false;
      if (random.next() > 0.45) return false;
      ball.vx = (gx === PITCH.x ? 1 : -1) * Math.abs(ball.vx) * 0.55;
      ball.vy += random.range(-260, 260);
      ball.x = gx + (gx === PITCH.x ? BALL.radius + 2 : -BALL.radius - 2);
      ball.owner = null;
      return true;
    };
    if (ball.x - BALL.radius <= PITCH.x) {
      if (inMouth && ball.vx < 0) {
        if (saveAtLine(PITCH.x)) return EVENT_SAVE;
        state.ball.x = PITCH.x - GOAL.depth + 12;
        return goalScored(TEAMS.findIndex((t) => t.attack === -1));
      }
      if (ball.x - BALL.radius < PITCH.x) {
        ball.x = PITCH.x + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.62;
      }
    }
    if (ball.x + BALL.radius >= PITCH.x + PITCH.width) {
      if (inMouth && ball.vx > 0) {
        if (saveAtLine(PITCH.x + PITCH.width)) return EVENT_SAVE;
        state.ball.x = PITCH.x + PITCH.width + GOAL.depth - 12;
        return goalScored(TEAMS.findIndex((t) => t.attack === 1));
      }
      if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
        ball.x = PITCH.x + PITCH.width - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.62;
      }
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.62;
    }
    if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.62;
    }

    // Pick-up: a slow ball near a player is controlled. The keeper also catches
    // middling shots and parries fast ones that reach him.
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best && best.role === 'GK' && bestD < 40 && speed >= 420 && speed < 900) {
      if (random.next() < 0.5) {
        ball.vx = -ball.vx * 0.5 + random.range(-120, 120);
        ball.vy = random.range(-260, 260);
        ball.owner = null;
        return EVENT_SAVE;
      }
    }
    if (best && bestD < PLAYER.controlRange && (speed < 420 || (best.role === 'GK' && speed < 520))) {
      ball.owner = best;
      ball.ownedTime = 0;
      best.passCd = 0.8; // a receiver must settle before passing on
      ball.lastTouch = best.team;
      ball.vx = 0;
      ball.vy = 0;
      if (best.role === 'GK' && speed > 380) events |= EVENT_SAVE;
    }
    return events;
  }

  // ---- main step -------------------------------------------------------------

  /**
   * @param {number} dt seconds (STEP in the loop; the shot stager may call with STEP too)
   * @param {(active: object, state: object) => {mx:number,my:number,sprint:boolean,shoot:boolean,pass:{x:number,y:number}|null,switch:boolean}} getInput
   *        Called after the active player is picked, so the input is always for the player
   *        it will move; the autopilot passes the same shape. Null in demo/celebration.
   * @param {boolean} demo true while the title screen idles behind the menu
   */
  function step(dt, getInput, demo) {
    let events = 0;
    if (state.phase === 'goal') {
      state.phaseTime += dt;
      // The ball rests in the net; players drift back toward shape.
      for (const p of state.players) {
        stepPlayer(p, dt, (p.homeX - p.x) * 0.004, (p.homeY - p.y) * 0.004, false);
      }
      if (state.phaseTime >= 2.8) {
        state.goalBanner = null;
        kickoff(state.score[0] + state.score[1] > 0 ? 1 - state.ball.lastTouch : state.kickoffTeam);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === 'halftime') {
      state.phaseTime += dt;
      if (state.phaseTime >= 4) kickoff(1);
      return events;
    }
    if (state.phase === 'fulltime' || state.phase === 'kickoff') return events;

    // Play.
    state.clock += dt;
    if (state.ball.owner) state.possession[state.ball.owner.team] += dt;
    else state.possession[state.ball.lastTouch] += dt * 0.5;

    pickActive();
    const input = getInput ? getInput(state.activePlayer, state) : { mx: 0, my: 0, sprint: false, shoot: false, pass: null, switch: false };
    for (const p of state.players) {
      p.think -= dt;
      if (p.think <= 0) {
        p.think = AI.thinkEvery * random.range(0.8, 1.2);
        if (demo || !(p.team === 0 && p === state.activePlayer)) aiThink(p);
      }
    }

    for (const p of state.players) {
      if (p.team === 0 && p === state.activePlayer && !demo) {
        const mx = input.mx || 0;
        const my = input.my || 0;
        stepPlayer(p, dt, mx, my, !!input.sprint);
        // SPACE shoots when we own the ball, tackles when we don't.
        if (input.shoot) events |= state.ball.owner === p ? shoot(p) : tackle(p);
        if (input.pass) {
          pass(p, input.pass.x, input.pass.y);
          input.pass = null;
        }
        if (input.tackle) events |= tackle(p);
        if (input.switch) {
          input.switch = false;
          // Switch to the next-nearest outfield player to the ball.
          const sorted = state.players
            .filter((q) => q.team === 0 && q.role !== 'GK')
            .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
          const i = sorted.indexOf(state.activePlayer);
          state.activePlayer = sorted[(i + 1) % sorted.length];
        }
      } else {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy);
        const mx = d > 6 ? dx / d : 0;
        const my = d > 6 ? dy / d : 0;
        stepPlayer(p, dt, mx, my, d > 140 && p.stamina > 0.3);
      }
    }

    events |= stepBall(dt);

    if (state.phase === 'play' && state.clock >= HALF_SECONDS) {
      events |= endHalf();
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    minute,
    kickoff,
    shoot,
    pass,
    tackle,
    pickActive,
    STEP,
  };
}
