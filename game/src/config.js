// Every tuning number and colour in one place. The pitch is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// The pitch itself, inside the stands. Goals sit on the left and right lines.
export const PITCH = { x: 70, y: 90, width: 1140, height: 540 };
export const GOAL = { halfHeight: 62, depth: 30, post: 6 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate.
export const STEP = 1 / 60;

// A real-time match of 120 s is shown as a 90-minute game: two 45-minute halves.
export const HALF_SECONDS = 60;
export const MATCH_MINUTES = 90;

export const PLAYER = {
  radius: 13,
  speed: 235,
  sprint: 305,
  accel: 1500,
  friction: 6,
  tackleRange: 30,
  tackleCooldown: 0.9,
  controlRange: 26,
};

export const BALL = {
  radius: 9,
  friction: 1.15,
  maxSpeed: 900,
  dribbleOffset: 20,
  passSpeed: 520,
  shootSpeed: 780,
};

export const AI = {
  thinkEvery: 0.22,
  chaseSpeed: 0.94,
  shootRange: 300,
  shootCooldown: 1.6,
  passChance: 0.45,
  gkRushRange: 150,
};

export const TEAMS = [
  {
    id: 0,
    name: 'AZURE FC',
    short: 'AZU',
    colour: '#2f7fe0',
    dark: '#1d5cb0',
    trim: '#ffffff',
    attack: 1, // attacks the right-hand goal
    playerControlled: true,
  },
  {
    id: 1,
    name: 'CRIMSON FC',
    short: 'CRI',
    colour: '#e0403c',
    dark: '#a92a28',
    trim: '#ffffff',
    attack: -1, // attacks the left-hand goal
    playerControlled: false,
  },
];

// 5-a-side formation, as fractions of the pitch from the team's own goal line.
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.25, y: 0.28 },
  { role: 'DF', x: 0.25, y: 0.72 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.72, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0c2417',
  stand: '#12301f',
  crowdA: '#e8d44d',
  crowdB: '#e07b39',
  crowdC: '#7fb3e0',
  crowdD: '#e0e0e0',
  grassA: '#3da33f',
  grassB: '#37973a',
  line: 'rgba(255,255,255,0.85)',
  panel: 'rgba(8, 26, 16, 0.88)',
  text: '#f4f7f2',
  muted: '#b9cbbd',
  gold: '#f2c94c',
  banner: 'rgba(6, 20, 12, 0.82)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the win/draw/loss record is kept between visits (this browser only). */
export const RECORD_KEY = 'azure-soccer.record';

/** Where the juice accessibility settings are kept (this browser only). */
export const SETTINGS_KEY = 'azure-soccer.settings';

// Juice tiers (game-feel skill): trauma 0..1, hit-stop seconds, particle counts.
// Visual only — nothing here touches the simulation in world.js.
export const JUICE = {
  // Screen shake caps, in logical pixels at trauma 1.
  shakeMaxX: 12,
  shakeMaxY: 8,
  // Trauma decay per real second; trauma reaches 0 within ~1/decay s.
  traumaDecay: 1.6,
  goal: { trauma: 0.85, stop: 0.12, particles: 30, flash: 0.22 },
  save: { trauma: 0.45, stop: 0.05, particles: 10, flash: 0.10 },
  shot: { trauma: 0.25, stop: 0.0, particles: 6, flash: 0.0 },
  tackle: { trauma: 0.35, stop: 0.04, particles: 8, flash: 0.0 },
  kickoff: { trauma: 0.12, stop: 0.0, particles: 0, flash: 0.0 },
  click: { trauma: 0.08, stop: 0.0, particles: 0, flash: 0.0 },
};
