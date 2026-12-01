// The screenshot scenes behind ?shot=title|play|danger|over. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by an autopilot, so the frame is what a short game really looks like and
// the same seed always gives the same frame. Nothing here edits the world by
// hand: the pilot only moves and fires.
import { FIELD, FLOOR_Y, PLAYER, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 32;
const DANGER_SECONDS = 48;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;
const DIRECTIONS = [-1, 0, 1];
/** Extra room, each side, the pilot keeps between the skiff and a shard. */
const MARGIN = 12;

/** Seconds until moving in `direction` runs the skiff into debris; Infinity if never. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(
      FIELD.width - player.width / 2 - 6,
      Math.max(player.width / 2 + 6, player.x + direction * PLAYER.speed * t),
    );
    for (const d of state.debris) {
      const y = d.y + d.vy * t;
      const dx = d.x + d.vx * t;
      if (y + d.radius > player.y && y - d.radius < player.y + player.height
        && dx > x - player.width / 2 - MARGIN && dx < x + player.width / 2 + MARGIN) return t;
    }
  }
  return Infinity;
}

function lowestDebris(state) {
  let target = null;
  for (const d of state.debris) {
    if (d.y < state.player.y - 60 && (target === null || d.y > target.y)) target = d;
  }
  return target;
}

function lowestCore(state) {
  let core = null;
  for (const c of state.cores) {
    if (core === null || c.y > core.y) core = c;
  }
  return core;
}

function steerToward(player, x, deadZone) {
  if (x > player.x + deadZone) return 1;
  if (x < player.x - deadZone) return -1;
  return 0;
}

/**
 * Steer: get under the lowest shard overhead to shoot it, unless that move
 * is unsafe — then dodge. Chase a low core when one is falling (for the
 * danger scene, only once it has fallen into the lower third, so cores are
 * caught deep, in the gold zone). Fires when a shard is overhead. `mode` is
 * 'play', 'danger' or 'careless' (the last steers INTO shards, so the run ends).
 */
function autopilot(state, mode) {
  const player = state.player;
  const horizon = mode === 'play' ? 0.8 : 0.55;
  let wanted = 0;
  if (mode === 'careless') {
    let nearest = null;
    for (const d of state.debris) {
      if (d.y < player.y && (nearest === null || d.y > nearest.y)) nearest = d;
    }
    if (nearest !== null) wanted = steerToward(player, nearest.x, 6);
  } else {
    // The lowest shard overhead is the shooting target.
    const target = lowestDebris(state);
    if (target !== null) wanted = steerToward(player, target.x, 6);
    // A falling core outranks the shooting target once it is low enough to catch.
    const core = lowestCore(state);
    if (core !== null) {
      const chaseLine = mode === 'play' ? 380 : 470;
      if (core.y > chaseLine) wanted = steerToward(player, core.x, 8);
    }
    // Never walk into a shard: if the wanted move is hit soon, take the safest one.
    if (timeToHit(state, wanted, 0.35) < 0.35) {
      let safest = 0;
      let safestTime = timeToHit(state, 0, horizon);
      for (const dir of DIRECTIONS) {
        const time = timeToHit(state, dir, horizon);
        if (time > safestTime) {
          safestTime = time;
          safest = dir;
        }
      }
      wanted = safest;
    }
  }
  let firing = false;
  for (const d of state.debris) {
    if (d.y < player.y - 30 && d.y > 60 && Math.abs(d.x - player.x) < 70) {
      firing = true;
      break;
    }
  }
  return { dir: wanted, targetX: null, firing: mode === 'careless' ? false : firing };
}

/** Start a real game from the title screen, as Enter would. */
function launch(world) {
  const s = world.state;
  s.phase = 'banner';
  s.bannerUntil = s.time + 2.4;
}

function runSteps(world, seconds, mode) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilot(world.state, mode));
    if (world.state.phase === 'over') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * `best` is the best score the HUD shows (the shots carry no saved best yet).
 */
export function stageShot(name, world) {
  world.reset(7);
  if (name !== 'play' && name !== 'danger' && name !== 'over') {
    runSteps(world, TITLE_SECONDS, 'play');
    return { screen: SCREEN_TITLE, best: 0 };
  }
  launch(world);
  if (name === 'over') {
    // Score first, like a real run, then get careless and die.
    runSteps(world, 15, 'play');
    if (world.state.phase !== 'over') {
      const steps = Math.round(END_LIMIT_SECONDS / STEP);
      for (let i = 0; i < steps; i += 1) {
        world.step(STEP, autopilot(world.state, 'careless'));
        if (world.state.phase === 'over') break;
      }
    }
    // Let the hit flash fade before the frame is taken.
    const settle = Math.round(1.5 / STEP);
    for (let i = 0; i < settle; i += 1) {
      world.step(STEP, { dir: 0, targetX: null, firing: false });
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'danger') {
    const steps = Math.round(DANGER_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      world.step(STEP, autopilot(world.state, 'danger'));
      // Stop on a frame where a core hangs in the danger zone near the skiff:
      // that is the shot — a gold core about to pay double.
      const s = world.state;
      const near = s.cores.some((c) => c.y > 560 && Math.abs(c.x - s.player.x) < 190);
      if (near && s.combo >= 2 && s.phase === 'playing' && i > Math.round(12 / STEP)) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runSteps(world, PLAY_SECONDS, 'play');
  return { screen: SCREEN_PLAY, best: world.state.score };
}
