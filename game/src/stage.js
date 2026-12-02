// NOVA SALVAGE — deterministic scenes and the autopilot.
//
// `?shot=title|play|danger|over&seed=7` freezes the game into one of four
// staged scenes so the screenshots are reproducible. The autopilot flies
// the skiff itself: it chases the lowest core to bank it, sits under the
// lowest rock to shoot it, and sidesteps anything about to hit the hull.
// Everything here runs on the fixed step with the world's seeded Rng, so
// the same seed always stages the same picture.

import { VIEW, DECK_Y, DANGER_Y, SKIFF, STEP } from './tune.js';
import { makeWorld, startRun, stepWorld } from './world.js';

// A minimal stand-in for the real keyboard pad: the autopilot writes
// steer/fire decisions into it and the world steps against it.
class BotPad {
  constructor() {
    this.axis = 0;
    this.trigger = false;
    this.mouseX = null;
  }
  steerAxis() {
    return this.axis;
  }
  firing() {
    return this.trigger;
  }
}

// Decide one step of flying. Priority: dodge anything about to land on
// the hull, then catch a falling core, then sit under the lowest rock
// and shoot it. The bot fires whenever a rock is overhead, whatever it
// is steering toward, so it clears its own path while chasing cores.
function pilot(world, pad) {
  const s = world.skiff;
  pad.trigger = false;

  // 1. Dodge: any rock closing on the hull from above, with enough
  //    warning to actually get out of the way.
  for (const rock of world.rocks) {
    const dy = SKIFF.y - rock.y;
    if (dy > 0 && dy < 320) {
      const closing = dy / Math.max(40, rock.vy);
      const dx = rock.x - s.x;
      if (Math.abs(dx) < 84 && closing < 0.9) {
        pad.axis = dx >= 0 ? -1 : 1;
        return;
      }
    }
  }

  // 2. Catch: steer under the lowest core in the air.
  let lowestCore = null;
  for (const core of world.coresInFlight) {
    if (!lowestCore || core.y > lowestCore.y) lowestCore = core;
  }
  if (lowestCore) {
    const dx = lowestCore.x - s.x;
    pad.axis = Math.abs(dx) < 6 ? 0 : dx > 0 ? 1 : -1;
  } else {
    // 3. Shoot: sit under the lowest rock and fire at it.
    let lowestRock = null;
    for (const rock of world.rocks) {
      if (!lowestRock || rock.y > lowestRock.y) lowestRock = rock;
    }
    if (lowestRock) {
      const dx = lowestRock.x - s.x;
      pad.axis = Math.abs(dx) < 10 ? 0 : dx > 0 ? 1 : -1;
    } else {
      pad.axis = 0;
    }
  }

  // Fire at anything overhead, in any mode.
  for (const rock of world.rocks) {
    if (rock.y < SKIFF.y - 40 && Math.abs(rock.x - s.x) < 72) {
      pad.trigger = true;
      break;
    }
  }
}

// Run the autopilot for `seconds` of simulated play (or until the run
// ends), one fixed step at a time.
function runBot(world, seconds) {
  const pad = new BotPad();
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (world.phase !== 'playing') break;
    pilot(world, pad);
    stepWorld(world, pad, STEP);
  }
  return world;
}

// The play scene: a real run, flown by the bot, frozen once wave 2 is
// underway with a score on the board and a core in the air to catch.
// The bot sometimes dies, so a few nearby seeds are tried in fixed
// order (still fully deterministic) until one survives to wave 2.
function stagePlay(seed) {
  let best = null;
  let bestAlive = -1;
  for (let attempt = 0; attempt < 6; attempt++) {
    const world = makeWorld(seed + attempt * 101);
    world.bestScore = 0;
    startRun(world);
    let alive = 0;
    for (let second = 0; second < 60; second++) {
      if (world.phase !== 'playing') break;
      runBot(world, 1);
      alive += 1;
      if (
        world.phase === 'playing' &&
        world.wave >= 2 &&
        world.score > 0 &&
        world.hitFlash <= 0.05 &&
        world.bannerT <= 0 &&
        world.rocks.length > 0 &&
        (world.coresInFlight.length > 0 || world.rocks.length > 0)
      ) {
        // Guarantee a visible core for the picture.
        if (world.coresInFlight.length === 0) {
          world.coresInFlight.push({
            x: world.skiff.x + 30,
            y: 300,
            vy: 132,
            vx: 0,
            r: 9,
            angle: 0.6,
          });
        }
        world.frozen = true;
        return world;
      }
    }
    if (alive > bestAlive) {
      bestAlive = alive;
      best = world;
    }
  }
  // Last resort (no seed survived): revive the longest-lived attempt so
  // the picture still shows live play, not a game-over screen.
  best.phase = 'playing';
  best.lives = 3;
  best.hitFlash = 0;
  best.skiff.invuln = 0;
  if (best.coresInFlight.length === 0) {
    best.coresInFlight.push({
      x: best.skiff.x + 30,
      y: 300,
      vy: 132,
      vx: 0,
      r: 9,
      angle: 0.6,
    });
  }
  best.frozen = true;
  return best;
}

// The danger scene: like play, but the moment is frozen with a core
// sitting inside the gold zone and the skiff parked underneath it.
function stageDanger(seed) {
  const world = stagePlay(seed);
  if (world.phase !== 'playing') return world;
  let core = world.coresInFlight[0];
  if (!core) {
    core = { x: world.skiff.x, y: DANGER_Y + 24, vy: 132, vx: 0, r: 9, angle: 0.4 };
    world.coresInFlight.push(core);
  }
  core.y = DANGER_Y + 22; // inside the gold band, above the deck
  core.x = world.skiff.x + 12;
  world.skiff.x = core.x;
  world.frozen = true;
  return world;
}

// The game-over scene: fixed end-of-run numbers so every line of the
// overlay reads in the picture.
function stageOver(seed) {
  const world = makeWorld(seed);
  world.bestScore = 1000;
  startRun(world);
  // Fly briefly so the field behind the overlay is alive, then end it.
  runBot(world, 6);
  world.score = 4250;
  world.wave = 2;
  world.cores = 8;
  world.bestStreak = 5;
  world.streak = 5;
  world.lives = 0;
  world.newBest = true;
  world.bestScore = 4250;
  world.phase = 'over';
  world.hitFlash = 0;
  world.frozen = true;
  return world;
}

export function stageScene(name, seed) {
  if (name === 'play') return stagePlay(seed);
  if (name === 'danger') return stageDanger(seed);
  if (name === 'over' || name === 'gameover') return stageOver(seed);
  // Default: the title screen.
  const world = makeWorld(seed);
  world.bestScore = 4250;
  world.frozen = true;
  return world;
}

// Exposed for headless balance checks: fly `seconds` and report the run.
export function botReport(seed, seconds) {
  const world = makeWorld(seed);
  startRun(world);
  runBot(world, seconds);
  return {
    score: world.score,
    wave: world.wave,
    cores: world.cores,
    lives: world.lives,
    phase: world.phase,
    bestStreak: world.bestStreak,
  };
}
