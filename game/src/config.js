// NOVA SALVAGE — every number the game balances on, in one place.
// Retune a wave, a weapon or a payout here; the rules in the other files
// only read these constants, they never hard-code a number of their own.
export const FIELD = { width: 1280, height: 720 };

// The salvage deck the skiff flies just above. Cores that reach it are lost.
export const FLOOR_Y = 668;
// A core banked with its centre below this line pays the danger bonus.
export const DANGER_Y = 596;
// One fixed simulation step, in seconds. The loop only ever advances in
// whole steps, so the game plays identically on any display.
export const STEP = 1 / 120;

export const PLAYER = {
  width: 74,
  height: 30,
  // The skiff's top edge sits 34px above the deck.
  y: FLOOR_Y - 34,
  speed: 560,
  fireCooldown: 0.16,
  startLives: 3,
  invulnerableSeconds: 2.0,
};

export const BULLET = {
  width: 6,
  height: 16,
  speed: 880,
};

// What falls from the sky. A shard cracks into cores; a splitter cracks into
// two small shards; a diver steers at the skiff once it is past mid-field; a
// volatile shard's blast cracks every shard near it — and stings the skiff
// if the skiff is close.
export const DEBRIS = {
  shard: { radius: 26, hp: 1, cores: 2, fallMin: 55, fallMax: 95, score: 50 },
  splitter: { radius: 34, hp: 2, cores: 1, fallMin: 45, fallMax: 70, score: 90 },
  small: { radius: 16, hp: 1, cores: 1, fallMin: 90, fallMax: 140, score: 40 },
  diver: { radius: 24, hp: 1, cores: 2, fallMin: 70, fallMax: 100, score: 120 },
  volatile: { radius: 28, hp: 1, cores: 3, fallMin: 60, fallMax: 90, score: 150, blastRadius: 170 },
};

export const CORE = {
  radius: 11,
  fallSpeed: 150,
  drift: 46,
  // Points for banking one core, before combo and before the danger bonus.
  points: 100,
  // A core caught below DANGER_Y pays this multiple of its points instead.
  dangerMultiplier: 2,
};

export const COMBO = {
  // Each banked core without a loss raises the multiplier by this, up to cap.
  // A hit, or a core lost to the floor, resets it to x1.
  step: 1,
  cap: 5,
};

// Power-ups. A golden capsule drifts down like a core; catching it arms the
// effect named on it.
export const POWERUP = {
  radius: 14,
  fallSpeed: 110,
  overdriveSeconds: 12,
  // On average, one capsule appears per this many cracked shards.
  everyShards: 14,
};

export const WAVE = {
  // Seconds the "WAVE N" banner stays up between waves.
  bannerSeconds: 2.4,
  // Shards per wave, before the wave's kind mix is rolled.
  baseCount: 7,
  perWave: 3,
  // Spawn pacing: a new shard every interval, tightened each wave.
  intervalStart: 1.15,
  intervalMin: 0.38,
  intervalPerWave: 0.08,
  // Fall speed grows a little every wave, so later waves read faster.
  speedPerWave: 0.08,
  // Kind mix by wave: splitters from wave 2, divers from wave 3, volatiles
  // from wave 4, and heavier mixes from wave 5 on.
  kinds: (wave) => {
    const mix = ['shard', 'shard', 'shard', 'shard'];
    if (wave >= 2) mix.push('splitter', 'splitter');
    if (wave >= 3) mix.push('diver', 'diver');
    if (wave >= 4) mix.push('volatile');
    if (wave >= 5) mix.push('diver', 'diver');
    if (wave >= 6) mix.push('diver', 'volatile');
    return mix;
  },
};

// The game's own palette: deep space, salvage gold, hazard red, shield cyan.
export const PALETTE = {
  spaceTop: '#0a0e24',
  spaceBottom: '#1b1140',
  nebulaA: '#3b1d5e',
  nebulaB: '#0e3a5c',
  gold: '#ffc93c',
  goldDim: '#c98f1b',
  cyan: '#4de3ff',
  red: '#ff4d5e',
  green: '#7dff6a',
  white: '#f4f6ff',
  grey: '#8b93b8',
  hull: '#dfe6ff',
};
