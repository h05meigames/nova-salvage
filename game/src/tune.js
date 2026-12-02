// NOVA SALVAGE — tuning table.
//
// Every number the game balances on lives in this one file, grouped by
// what it governs, so the rest of the code reads named values instead of
// magic literals. Nothing here imports anything else.

export const VIEW = {
  w: 1280,
  h: 720,
};

export const DECK_Y = 700; // floor line: a core that reaches it is lost
export const DANGER_Y = 596; // cores banked below this line pay double
export const GRAVITY_PULL = 0; // debris falls at its own speed; no gravity

export const SKIFF = {
  y: 652, // vertical centre of the hull
  halfW: 42, // half the hull width (catch window is a little wider)
  halfH: 13,
  speed: 540, // px per second
  catchHalfW: 56, // horizontal reach for catching cores
  catchTop: 18, // how far above the hull a core may be and still count
  catchBottom: 24, // how far below the hull a core may be and still count
  fireCooldown: 0.17, // seconds between shots
  overdriveCooldown: 0.13,
  invulnerableFor: 1.6, // seconds of mercy after taking a hit
  startLives: 3,
};

export const BOLT = {
  speed: 820, // px per second, straight up
  radius: 4,
  spread: 0.16, // radians of sideways tilt for the outer overdrive shots
};

export const CORE = {
  radius: 9,
  fallSpeed: 132,
  points: 100, // multiplied by the combo, doubled in the danger zone
  spin: 5.2, // radians per second, purely visual
};

export const CAPSULE = {
  radius: 12,
  fallSpeed: 92,
  everyKills: 14, // one capsule per this many debris destroyed
  overdriveSeconds: 12,
  points: 250, // bonus for banking a capsule
};

// One entry per debris kind. `speed` is a [slow, fast] range in px/s;
// `hp` is how many bolts it takes to crack; `score` is paid on the crack.
export const DEBRIS_KINDS = {
  shard: { radius: 16, hp: 1, speed: [95, 142], score: 25, tint: '#b8c4d8' },
  splitter: { radius: 22, hp: 2, speed: [80, 116], score: 40, tint: '#8fd0ff' },
  small: { radius: 10, hp: 1, speed: [122, 162], score: 15, tint: '#cfe6ff' },
  diver: { radius: 18, hp: 2, speed: [104, 136], score: 60, tint: '#ffb454' },
  volatile: { radius: 20, hp: 1, speed: [70, 102], score: 80, tint: '#ff5a4e' },
};

export const BLAST_RADIUS = 170; // volatile chain blast, px
export const COMBO_CAP = 5; // multiplier tops out at x5

// The wave director. Wave n throws total = 7 + 3 (n - 1) pieces of debris.
// The gap between spawns shrinks toward 0.38 s and everything falls
// 8% faster per wave. The roster opens up as the waves climb.
export function waveSpec(n) {
  const total = 7 + 3 * (n - 1);
  const gap = Math.max(0.38, 1.15 * Math.pow(0.88, n - 1));
  const fallBoost = 1 + 0.08 * (n - 1);
  // Weights for [shard, splitter, diver, volatile]; kinds unlock by wave.
  let roster = [1, 0, 0, 0];
  if (n >= 2) roster = [0.72, 0.28, 0, 0];
  if (n >= 3) roster = [0.58, 0.22, 0.2, 0];
  if (n >= 4) roster = [0.5, 0.2, 0.18, 0.12];
  if (n >= 6) roster = [0.44, 0.2, 0.2, 0.16];
  return { total, gap, fallBoost, roster };
}

export const BANNER_SECONDS = 1.8; // how long "WAVE N" stays on screen
export const HIT_FLASH_SECONDS = 0.45; // red flash after the hull is hit
export const FLOATER_SECONDS = 1.1; // score popups drift up for this long
export const PARTICLE_SECONDS = 0.7; // sparks live at most this long
export const STEP = 1 / 120; // fixed simulation step, seconds

// Colours used by the renderer, kept here so the palette is one decision.
export const PALETTE = {
  spaceTop: '#070b1d',
  spaceBottom: '#131a3a',
  deck: '#1c2447',
  deckLine: '#3a4a7d',
  dangerFill: 'rgba(255, 190, 60, 0.10)',
  dangerLine: 'rgba(255, 190, 60, 0.55)',
  hull: '#e8eefc',
  hullTrim: '#57e6c9',
  core: '#ffd94d',
  coreGlow: 'rgba(255, 217, 77, 0.35)',
  capsule: '#ffd94d',
  text: '#f2f5ff',
  dimText: '#9aa7cc',
  goldText: '#ffd94d',
  dangerText: '#ffb454',
  redFlash: 'rgba(255, 60, 40, 0.28)',
};
