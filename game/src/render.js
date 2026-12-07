// Everything the eye sees: stands and crowd, the marked pitch, the goals, the players,
// the ball, the scoreboard and every screen. Canvas 2D only, no images, no network.
// Juice (shake, particles, pops, flash, squash-stretch) is drawn here but owned by
// juice.js; it never moves a body, only the camera offset and the pixels.
import { FIELD, GOAL, PALETTE, PITCH, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const GOAL_TOP = 360 - GOAL.halfHeight;
const GOAL_BOTTOM = 360 + GOAL.halfHeight;

/** Deterministic crowd dots, so the stands look the same every frame. */
function makeCrowd() {
  let a = 1234567;
  const rnd = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
  const dots = [];
  for (let i = 0; i < 900; i += 1) {
    // Anywhere in the stands band around the pitch, never on the pitch itself.
    const x = rnd() * FIELD.width;
    const y = rnd() * FIELD.height;
    if (x > PITCH.x - 14 && x < PITCH.x + PITCH.width + 14 && y > PITCH.y - 14 && y < PITCH.y + PITCH.height + 14) continue;
    dots.push({ x, y, c: colours[Math.floor(rnd() * colours.length)], r: 1.6 + rnd() * 2.2, tw: rnd() * Math.PI * 2 });
  }
  return dots;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd();
  const trail = [];
  let time = 0;
  let juice = null;

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const w = Math.floor(FIELD.width * scale);
    const h = Math.floor(FIELD.height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands() {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(8, 8, FIELD.width - 16, FIELD.height - 16);
    for (const d of crowd) {
      const twinkle = 0.75 + 0.25 * Math.sin(time * 2 + d.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(640, PITCH.y);
    ctx.lineTo(640, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(640, 360, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(640, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH.y + 110, 150, PITCH.height - 220);
      ctx.strokeRect(Math.min(gx, gx + dir * 60), 360 - 130, 60, 260);
      ctx.beginPath();
      ctx.arc(gx + dir * 150, 360, 70, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), GOAL_TOP, GOAL.depth, GOAL_BOTTOM - GOAL_TOP);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + dir * GOAL.depth, y);
        ctx.stroke();
      }
      for (let x = 0; x <= GOAL.depth; x += 10) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * x, GOAL_TOP);
        ctx.lineTo(gx + dir * x, GOAL_BOTTOM);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 3, GOAL_TOP - 3, 6, 6);
      ctx.fillRect(gx - 3, GOAL_BOTTOM - 3, 6, 6);
      ctx.fillRect(gx - 3, GOAL_TOP - 3, 6, GOAL_BOTTOM - GOAL_TOP + 6);
    }
  }

  function drawPlayer(p, isActive, isBallOwner) {
    const team = TEAMS[p.team];
    const sc = juice ? juice.scaleOf(p) : { sx: 1, sy: 1 };
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sc.sx, sc.sy);
    ctx.translate(-p.x, -p.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isActive) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      // Little arrow above the controlled player.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 26);
      ctx.lineTo(p.x - 6, p.y - 35);
      ctx.lineTo(p.x + 6, p.y - 35);
      ctx.closePath();
      ctx.fill();
    }
    // Kit: coloured disc, white ring, number.
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (p.role === 'GK') {
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (p.role !== 'GK') ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 17, p.y + p.faceY * 17);
    ctx.stroke();
    if (isBallOwner) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBall(ball) {
    const sc = juice ? juice.scaleOf(ball) : { sx: 1, sy: 1 };
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 9) trail.shift();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const t of trail) ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.scale(sc.sx, sc.sy);
    ctx.translate(-ball.x, -ball.y);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 8, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 5, ball.y - 4, 1.6, 0, Math.PI * 2);
    ctx.arc(ball.x + 5, ball.y - 4, 1.6, 0, Math.PI * 2);
    ctx.arc(ball.x, ball.y + 6, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    if (!juice) return;
    for (const p of juice.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPops() {
    if (!juice) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of juice.pops) {
      const sc = juice.scaleOf('pop');
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = 'bold 44px ' + FONT;
      ctx.fillStyle = pop.colour;
      ctx.save();
      ctx.translate(pop.x, pop.y);
      ctx.scale(sc.sx, sc.sy);
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function clockText(state) {
    // Same minute as the event feed: the minute currently being played, 01' to 90'.
    const total = (state.half - 1) * 45 + (state.clock / 60) * 45;
    const cap = state.half === 1 ? 45 : 90;
    const m = Math.min(cap, Math.floor(total) + 1);
    return String(m).padStart(2, '0') + "'";
  }

  function drawScoreboard(state) {
    const w = 420;
    const h = 56;
    const x = (FIELD.width - w) / 2;
    const y = 6;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].colour;
    roundRect(x + 10, y + 10, 62, 36, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText(TEAMS[0].short, x + 41, y + 29);
    ctx.fillStyle = TEAMS[1].colour;
    roundRect(x + w - 72, y + 10, 62, 36, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(TEAMS[1].short, x + w - 41, y + 29);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText(`${state.score[0]}  -  ${state.score[1]}`, x + w / 2, y + 26);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${clockText(state)}  ·  ${state.half === 1 ? '1ST HALF' : '2ND HALF'}`, x + w / 2, y + 47);
    // Possession bar underneath.
    const total = state.possession[0] + state.possession[1];
    const share = total > 0 ? state.possession[0] / total : 0.5;
    ctx.fillStyle = TEAMS[1].colour;
    ctx.fillRect(x + 10, y + h - 4, w - 20, 3);
    ctx.fillStyle = TEAMS[0].colour;
    ctx.fillRect(x + 10, y + h - 4, (w - 20) * share, 3);
  }

  function drawFeed(state) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '13px ' + FONT;
    let y = FIELD.height - 14;
    for (let i = state.events.length - 1; i >= 0; i -= 1) {
      const e = state.events[i];
      ctx.fillStyle = 'rgba(6, 20, 12, 0.75)';
      const text = `${e.minute}'  ${e.text}`;
      const w = ctx.measureText(text).width + 16;
      roundRect(12, y - 16, w, 20, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(text, 20, y - 2);
      y -= 24;
    }
  }

  function drawHints() {
    ctx.textAlign = 'center';
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = 'rgba(244,247,242,0.85)';
    ctx.fillText('WASD / Arrows — move   ·   SPACE — shoot / tackle   ·   Click — pass   ·   SHIFT — sprint   ·   P — pause', FIELD.width / 2, FIELD.height - 8);
  }

  function drawBanner(big, small, colour) {
    const sc = juice ? juice.scaleOf('banner') : { sx: 1, sy: 1 };
    ctx.save();
    ctx.translate(FIELD.width / 2, 335);
    ctx.scale(sc.sx, sc.sy);
    ctx.translate(-FIELD.width / 2, -335);
    ctx.fillStyle = PALETTE.banner;
    ctx.fillRect(0, 250, FIELD.width, 170);
    ctx.textAlign = 'center';
    ctx.fillStyle = colour || PALETTE.gold;
    ctx.font = 'bold 84px ' + FONT;
    ctx.fillText(big, FIELD.width / 2, 330);
    if (small) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '24px ' + FONT;
      ctx.fillText(small, FIELD.width / 2, 385);
    }
    ctx.restore();
  }

  function drawTitle(state, record, settings) {
    ctx.fillStyle = 'rgba(6, 20, 12, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 92px ' + FONT;
    ctx.fillText('AZURE CUP', FIELD.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px ' + FONT;
    ctx.fillText('5-a-side soccer  ·  Azure FC vs Crimson FC', FIELD.width / 2, 262);
    ctx.font = '19px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Two 45-minute halves in two real minutes. First to the final whistle wins.', FIELD.width / 2, 300);
    const lines = [
      ['Move', 'WASD or Arrow keys'],
      ['Shoot / Tackle', 'SPACE'],
      ['Pass to where you click', 'Mouse click'],
      ['Sprint', 'SHIFT (uses stamina)'],
      ['Pause', 'P   ·   M mute'],
    ];
    ctx.font = '18px ' + FONT;
    let y = 350;
    for (const [k, v] of lines) {
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'right';
      ctx.fillText(k, FIELD.width / 2 - 12, y);
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(v, FIELD.width / 2 + 12, y);
      y += 30;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px ' + FONT;
    ctx.textAlign = 'center';
    const pulse = 0.75 + 0.25 * Math.sin(time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press ENTER to kick off', FIELD.width / 2, 540);
    ctx.globalAlpha = 1;
    if (record && (record.w + record.d + record.l) > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '15px ' + FONT;
      ctx.fillText(`Your record — ${record.w} wins, ${record.d} draws, ${record.l} losses`, FIELD.width / 2, 580);
    }
    if (settings) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '14px ' + FONT;
      const flags = [];
      if (settings.reduceFlash) flags.push('reduced flash');
      if (settings.reduceShake) flags.push('reduced shake');
      ctx.fillText(flags.length > 0 ? `Accessibility: ${flags.join(' · ')} on  (F flash · R shake to toggle)` : 'F — reduce flashing   ·   R — reduce screen shake', FIELD.width / 2, 612);
    }
  }

  function drawOver(state, record) {
    ctx.fillStyle = 'rgba(6, 20, 12, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const [a, b] = state.score;
    const title = state.result === 'win' ? 'YOU WIN!' : state.result === 'loss' ? 'FULL-TIME — DEFEAT' : 'FULL-TIME — DRAW';
    const colour = state.result === 'win' ? PALETTE.gold : PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = 'bold 76px ' + FONT;
    ctx.fillText(title, FIELD.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(`${TEAMS[0].name}  ${a} - ${b}  ${TEAMS[1].name}`, FIELD.width / 2, 260);
    const total = state.possession[0] + state.possession[1];
    const poss = total > 0 ? Math.round((state.possession[0] / total) * 100) : 50;
    ctx.font = '20px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Shots  ${state.shots[0]} - ${state.shots[1]}      Possession  ${poss}% - ${100 - poss}%      Passes  ${state.passes[0]} - ${state.passes[1]}`, FIELD.width / 2, 320);
    if (record) {
      ctx.fillText(`Record — ${record.w} wins, ${record.d} draws, ${record.l} losses`, FIELD.width / 2, 360);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px ' + FONT;
    const pulse = 0.75 + 0.25 * Math.sin(time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press ENTER to play again', FIELD.width / 2, 440);
    ctx.globalAlpha = 1;
  }

  function draw(state, screen, ui) {
    time += 1 / 60;
    if (ui && ui.juice) juice = ui.juice;
    fit();
    // The shake moves the world camera only: the HUD (scoreboard, feed, hints)
    // stays steady, so the juice never hides what the player needs to read.
    const shake = juice ? juice.shakeOffset() : { x: 0, y: 0, roll: 0 };
    ctx.save();
    ctx.translate(640 + shake.x, 360 + shake.y);
    ctx.rotate(shake.roll);
    ctx.translate(-640, -360);
    drawStands();
    drawPitch();
    drawGoals();
    for (const p of state.players) {
      drawPlayer(p, screen === SCREEN_PLAY && p === state.activePlayer, state.ball.owner === p);
    }
    drawBall(state.ball);
    drawParticles();
    drawPops();
    ctx.restore();
    drawScoreboard(state);
    if (screen === SCREEN_PLAY) {
      drawFeed(state);
      drawHints();
      if (ui && ui.mouse && state.ball.owner && state.ball.owner.team === 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ui.mouse.x, ui.mouse.y, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ui.mouse.x - 15, ui.mouse.y);
        ctx.lineTo(ui.mouse.x + 15, ui.mouse.y);
        ctx.moveTo(ui.mouse.x, ui.mouse.y - 15);
        ctx.lineTo(ui.mouse.x, ui.mouse.y + 15);
        ctx.stroke();
      }
      if (state.phase === 'goal' && state.goalBanner) {
        const t = TEAMS[state.goalBanner.team];
        drawBanner('GOAL!', `${t.name}  ·  ${state.score[0]} - ${state.score[1]}  ·  ${state.goalBanner.minute}'`, t.colour);
      } else if (state.phase === 'halftime') {
        drawBanner('HALF-TIME', `${TEAMS[0].short} ${state.score[0]} - ${state.score[1]} ${TEAMS[1].short}`, PALETTE.text);
      }
    } else if (screen === SCREEN_TITLE) {
      drawTitle(state, ui ? ui.record : null, ui ? ui.settings : null);
    } else if (screen === SCREEN_PAUSED) {
      drawBanner('PAUSED', 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, ui ? ui.record : null);
    }
    // Flash overlay last, over the world but under nothing the player must read
    // twice: it is brief and translucent by design.
    if (juice && juice.flash) {
      ctx.globalAlpha = juice.flash.alpha;
      ctx.fillStyle = juice.flash.colour;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.globalAlpha = 1;
    }
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER };
}
