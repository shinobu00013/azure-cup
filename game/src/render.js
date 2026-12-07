// Everything the eye sees: pitch, stands, players, ball, HUD, overlays and
// the juice (screen shake, particles, flash). The simulation never reads
// this module's state, so all of it is visual only — trauma, particles and
// flash live here and decay in update(), while the game loop only calls
// draw() once per animation frame.
//
// Coordinates: the game world is a fixed 1280x720 logical field. resize()
// fits that field into the canvas with letterboxing and returns the view
// (CSS-pixel scale + offsets) the input module reuses for click mapping.

import {
  BALL,
  FIELD,
  FONT,
  GOAL,
  JUICE,
  PALETTE,
  PITCH,
  PLAYER,
  TEAMS,
} from './config.js';

const LOGICAL_W = FIELD.width;
const LOGICAL_H = FIELD.height;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  let trauma = 0;
  let flash = 0;
  let particles = [];
  let time = 0;

  // The crowd never moves, so its dots are fixed once: a seeded scatter in
  // the stand band around the pitch, four shirt colours, deterministic.
  const crowd = (() => {
    const rnd = mulberry(20261207);
    const dots = [];
    const tones = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
    for (let i = 0; i < 750; i += 1) {
      const x = rnd() * LOGICAL_W;
      const y = rnd() * LOGICAL_H;
      const inPitch = x > PITCH.x - 10 && x < PITCH.x + PITCH.width + 10
        && y > PITCH.y - 10 && y < PITCH.y + PITCH.height + 10;
      if (inPitch) continue;
      dots.push({ x, y, r: 2 + rnd() * 2.4, c: tones[Math.floor(rnd() * tones.length)] });
    }
    return dots;
  })();

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || LOGICAL_W;
    const ch = canvas.clientHeight || LOGICAL_H;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const s = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    view = { scale: s, ox: (cw - LOGICAL_W * s) / 2, oy: (ch - LOGICAL_H * s) / 2, dpr };
    return view;
  }

  function getView() {
    return view;
  }

  function addTrauma(amount) {
    trauma = Math.min(1, trauma + amount);
  }

  function setFlash(alpha) {
    flash = Math.max(flash, alpha);
  }

  function burst(x, y, count, colors, speed = 260, size = 5) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 120,
        life: 0.5 + Math.random() * 0.5,
        max: 1,
        size: size * (0.6 + Math.random() * 0.8),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    if (particles.length > 240) particles.splice(0, particles.length - 240);
  }

  function update(dt) {
    time += dt;
    trauma = Math.max(0, trauma - JUICE.traumaDecay * dt);
    flash = Math.max(0, flash - dt * 3.2);
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
  }

  // ---- pieces ---------------------------------------------------------------

  function drawStands() {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    for (const d of crowd) {
      ctx.fillStyle = d.c;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGrass() {
    const stripes = 12;
    const w = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * w, PITCH.y, w + 1, PITCH.height);
    }
  }

  function drawLines() {
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line + centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(640, PITCH.y);
    ctx.lineTo(640, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(640, 360, 84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(640, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes + goal areas, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 168), PITCH.y + 108, 168, PITCH.height - 216);
      ctx.strokeRect(Math.min(x0, x0 + dir * 66), PITCH.y + 178, 66, PITCH.height - 356);
      // The goal itself: a shallow box past the line.
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      ctx.fillRect(gx, 360 - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      ctx.fillStyle = PALETTE.line;
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawPlayer(p, isActive) {
    const team = TEAMS[p.team];
    // Soft shadow, then the body.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 5, PLAYER.radius, PLAYER.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.dive > 0) {
      // A diving keeper stretches toward the ball: draw the body pulled long.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.faceY, p.faceX));
      ctx.fillStyle = team.colour;
      ctx.beginPath();
      ctx.ellipse(0, 0, PLAYER.radius + 10, PLAYER.radius - 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = team.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = p.role === 'GK' ? PALETTE.gold : team.trim;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 5), p.y + p.faceY * (PLAYER.radius + 5));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    if (isActive) {
      // The human-controlled player gets a pulsing ring + stamina bar.
      const pulse = 3 + Math.sin(time * 5) * 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 7 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      const bw = 34;
      const bx = p.x - bw / 2;
      const by = p.y - PLAYER.radius - 16;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = p.stamina > 0.35 ? '#7be07b' : '#e07b39';
      ctx.fillRect(bx, by, bw * Math.max(0, p.stamina), 5);
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 4, BALL.radius, BALL.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h, alpha = 0.88) {
    ctx.fillStyle = `rgba(8, 26, 16, ${alpha})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawScoreboard(world, minute) {
    const s = world.state;
    const w = 460;
    const x = (LOGICAL_W - w) / 2;
    const y = 8;
    panel(x, y, w, 58);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].colour;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('AZURE', x + 150, y + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${s.score[0]} — ${s.score[1]}`, x + w / 2, y + 26);
    ctx.fillStyle = TEAMS[1].colour;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('CRIMSON', x + w - 150, y + 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    const halfLabel = s.phase === 'fulltime' ? 'FULL TIME' : s.half === 1 ? '1st HALF' : '2nd HALF';
    ctx.fillText(`${minute}'  ·  ${halfLabel}`, x + w / 2, y + 48);
  }

  function drawFeed(world) {
    const events = world.state.events.slice(-4);
    if (events.length === 0) return;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let y = LOGICAL_H - 18 - (events.length - 1) * 20;
    for (const e of events) {
      ctx.fillStyle = 'rgba(8, 26, 16, 0.72)';
      const text = `${e.minute}'  ${e.text}`;
      ctx.font = `14px ${FONT}`;
      const tw = ctx.measureText(text).width;
      ctx.fillRect(12, y - 11, tw + 16, 20);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(text, 20, y);
      y += 20;
    }
  }

  function drawHint() {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD move · SHIFT sprint · SPACE shoot / tackle · CLICK pass · Q switch · P pause', LOGICAL_W - 14, LOGICAL_H - 16);
  }

  function drawGoalBanner(world) {
    const banner = world.state.goalBanner;
    if (!banner) return;
    const team = TEAMS[banner.team];
    const w = 520;
    const h = 118;
    const x = (LOGICAL_W - w) / 2;
    const y = 168;
    ctx.fillStyle = PALETTE.banner;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = team.colour;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('GOAL!', LOGICAL_W / 2, y + 42);
    ctx.fillStyle = team.colour;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`${team.name}  ${world.state.score[0]} — ${world.state.score[1]}`, LOGICAL_W / 2, y + 88);
  }

  function bigPanel(title, lines, accent) {
    const w = 640;
    const h = 118 + lines.length * 30;
    const x = (LOGICAL_W - w) / 2;
    const y = (LOGICAL_H - h) / 2;
    ctx.fillStyle = 'rgba(4, 14, 8, 0.78)';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    panel(x, y, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(title, LOGICAL_W / 2, y + 52);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `19px ${FONT}`;
    lines.forEach((line, i) => {
      ctx.fillText(line, LOGICAL_W / 2, y + 104 + i * 30);
    });
  }

  function drawTitle(world, record, settings) {
    const rec = record ? `Record  ${record.w}W — ${record.d}D — ${record.l}L` : '';
    const lines = [
      '5-a-side soccer · Azure FC vs Crimson FC',
      'Two 45-minute halves in two real minutes',
      '',
      'Press ENTER or click to kick off',
      'WASD / arrows move · SHIFT sprint · SPACE shoot or tackle',
      'Click to pass · Q switches player · P pauses',
      '',
      rec,
      settings.muted ? 'Sound off (M to unmute)' : 'Sound on (M to mute)',
    ].filter((line) => line !== '');
    bigPanel('AZURE CUP', lines, PALETTE.gold);
  }

  function drawPause() {
    bigPanel('PAUSED', ['Press P to resume', 'F toggles reduced shake · R toggles reduced flash']);
  }

  function drawFullTime(world, record) {
    const s = world.state;
    const resultWord = s.result === 'win' ? 'YOU WIN!' : s.result === 'loss' ? 'YOU LOSE' : 'DRAW';
    const accent = s.result === 'win' ? PALETTE.gold : s.result === 'loss' ? '#e0403c' : '#ffffff';
    const lines = [
      `${TEAMS[0].name} ${s.score[0]} — ${s.score[1]} ${TEAMS[1].name}`,
      `Shots ${s.shots[0]} — ${s.shots[1]} · Passes ${s.passes[0]} — ${s.passes[1]}`,
      '',
      record ? `Record  ${record.w}W — ${record.d}D — ${record.l}L` : '',
      'Press ENTER to play again',
    ].filter((line) => line !== '');
    bigPanel(resultWord, lines, accent);
  }

  // ---- the frame ------------------------------------------------------------

  /**
   * @param {object} world the match object from createWorld()
   * @param {object} opts { overlay: 'title'|'pause'|'fulltime'|null, record, settings }
   */
  function draw(world, opts = {}) {
    const settings = opts.settings || {};
    const dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.clientWidth || LOGICAL_W, canvas.clientHeight || LOGICAL_H);

    const shakeMag = settings.reduceShake ? trauma * trauma * 0.25 : trauma * trauma;
    const sx = shakeMag * JUICE.shakeMaxX * (Math.random() * 2 - 1);
    const sy = shakeMag * JUICE.shakeMaxY * (Math.random() * 2 - 1);
    ctx.save();
    ctx.translate(view.ox + sx, view.oy + sy);
    ctx.scale(view.scale, view.scale);

    drawStands();
    drawGrass();
    drawLines();
    const s = world.state;
    for (const p of s.players) {
      drawPlayer(p, s.activePlayer === p && opts.overlay !== 'title');
    }
    drawBall(s.ball);
    drawParticles();
    drawGoalBanner(world);
    ctx.restore();

    // HUD + overlays sit in screen space, above the shake.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    drawScoreboard(world, world.minute());
    drawFeed(world);
    if (!opts.overlay) drawHint();
    ctx.restore();

    if (opts.overlay === 'title') drawTitle(world, opts.record, settings);
    else if (opts.overlay === 'pause') drawPause();
    else if (opts.overlay === 'fulltime') drawFullTime(world, opts.record);

    const flashAlpha = settings.reduceFlash ? flash * 0.3 : flash;
    if (flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.clientWidth || LOGICAL_W, canvas.clientHeight || LOGICAL_H);
    }
  }

  return { resize, getView, update, addTrauma, setFlash, burst, draw };
}
