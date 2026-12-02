// NOVA SALVAGE — the world: state, entities, physics and scoring.
//
// Entities are plain flat objects in arrays (no classes), so a whole
// world is just data: easy to stage for screenshots, easy to reset for a
// fresh run. Every step is driven by the fixed 1/120 s clock; the world
// never reads the wall clock or Math.random — all rolls go through its
// seeded Rng, which keeps staged scenes reproducible.
//
// Sound stays out of here: a step records cue names in `world.cues`
// ('shoot', 'crack', 'catch', ...) and the engine plays them.

import {
  VIEW,
  DECK_Y,
  DANGER_Y,
  SKIFF,
  BOLT,
  CORE,
  CAPSULE,
  DEBRIS_KINDS,
  BLAST_RADIUS,
  COMBO_CAP,
  BANNER_SECONDS,
  HIT_FLASH_SECONDS,
  FLOATER_SECONDS,
  PARTICLE_SECONDS,
  waveSpec,
} from './tune.js';
import { Rng } from './rand.js';

let nextRockId = 1;

export function makeWorld(seed) {
  const rng = new Rng(seed);
  const stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({
      x: rng.range(0, VIEW.w),
      y: rng.range(0, VIEW.h),
      r: rng.range(0.6, 2.1),
      tw: rng.range(0, Math.PI * 2),
    });
  }
  return {
    seed,
    rng,
    phase: 'title', // title | playing | paused | over
    frozen: false, // staged screenshots freeze the simulation
    time: 0,
    score: 0,
    wave: 1,
    cores: 0,
    lives: SKIFF.startLives,
    streak: 0,
    bestStreak: 0,
    bestScore: 0,
    newBest: false,
    kills: 0,
    skiff: {
      x: VIEW.w / 2,
      cooldown: 0,
      invuln: 0,
      shield: false,
      overdrive: 0,
    },
    bolts: [],
    rocks: [],
    coresInFlight: [],
    capsules: [],
    sparks: [],
    floaters: [],
    spawnLeft: 0,
    spawnTimer: 0,
    bannerT: 0,
    hitFlash: 0,
    cues: [],
    stars,
  };
}

// Start (or restart) a run from wave 1 with a clean slate.
export function startRun(world) {
  world.phase = 'playing';
  world.time = 0;
  world.score = 0;
  world.wave = 1;
  world.cores = 0;
  world.lives = SKIFF.startLives;
  world.streak = 0;
  world.bestStreak = 0;
  world.newBest = false;
  world.kills = 0;
  world.skiff.x = VIEW.w / 2;
  world.skiff.cooldown = 0;
  world.skiff.invuln = 0;
  world.skiff.shield = false;
  world.skiff.overdrive = 0;
  world.bolts.length = 0;
  world.rocks.length = 0;
  world.coresInFlight.length = 0;
  world.capsules.length = 0;
  world.sparks.length = 0;
  world.floaters.length = 0;
  world.hitFlash = 0;
  world.cues.length = 0;
  beginWave(world);
}

function beginWave(world) {
  const spec = waveSpec(world.wave);
  world.spawnLeft = spec.total;
  world.spawnTimer = 0.6; // a breath before the first rock drops
  world.bannerT = BANNER_SECONDS;
  world.cues.push('horn');
}

function pickKind(world) {
  const spec = waveSpec(world.wave);
  const kinds = ['shard', 'splitter', 'diver', 'volatile'];
  return kinds[world.rng.weighted(spec.roster)];
}

function spawnRock(world, kind, x, y, vx) {
  const def = DEBRIS_KINDS[kind];
  const spec = waveSpec(world.wave);
  const speed = world.rng.range(def.speed[0], def.speed[1]) * spec.fallBoost;
  world.rocks.push({
    id: nextRockId++,
    kind,
    x: x !== undefined ? x : world.rng.range(40, VIEW.w - 40),
    y: y !== undefined ? y : -30,
    vx: vx !== undefined ? vx : 0,
    vy: speed,
    r: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    spin: world.rng.range(-1.6, 1.6),
    angle: world.rng.range(0, Math.PI * 2),
  });
}

// Drop one star-core from a cracked rock.
function dropCore(world, x, y) {
  world.coresInFlight.push({
    x: x + world.rng.range(-8, 8),
    y,
    vy: CORE.fallSpeed * world.rng.range(0.9, 1.15),
    vx: world.rng.range(-24, 24),
    r: CORE.radius,
    angle: world.rng.range(0, Math.PI * 2),
  });
}

function addSparks(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const v = world.rng.range(speed * 0.3, speed);
    world.sparks.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 40,
      t: 0,
      ttl: world.rng.range(0.3, PARTICLE_SECONDS),
      color,
      size: world.rng.range(2, 5),
    });
  }
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, t: 0, ttl: FLOATER_SECONDS, color });
}

// A rock is destroyed: pay its score, drop cores, split or blast.
function crackRock(world, rock, blown) {
  const def = DEBRIS_KINDS[rock.kind];
  world.score += def.score;
  world.kills += 1;
  addFloater(world, rock.x, rock.y - 10, `+${def.score}`, '#dfe8ff');
  addSparks(world, rock.x, rock.y, def.tint, rock.kind === 'volatile' ? 22 : 12, 260);
  world.cues.push(rock.kind === 'volatile' ? 'blast' : 'crack');

  if (rock.kind === 'splitter') {
    // No core from the shell itself — it breaks into two smalls.
    spawnRock(world, 'small', rock.x - 16, rock.y, -46);
    spawnRock(world, 'small', rock.x + 16, rock.y, 46);
  } else if (rock.kind === 'volatile') {
    // Chain blast: everything nearby goes up too.
    blastAround(world, rock.x, rock.y, new Set([rock.id]));
  } else {
    dropCore(world, rock.x, rock.y);
  }

  // Every Nth kill drops a golden capsule.
  if (world.kills % CAPSULE.everyKills === 0) {
    world.capsules.push({
      x: world.rng.range(80, VIEW.w - 80),
      y: -24,
      vy: CAPSULE.fallSpeed,
      r: CAPSULE.radius,
      kind: world.rng.chance(0.5) ? 'overdrive' : 'shield',
      angle: 0,
    });
  }
}

function blastAround(world, x, y, already) {
  addSparks(world, x, y, '#ff8a5c', 26, 380);
  const caught = [];
  for (const rock of world.rocks) {
    if (already.has(rock.id)) continue;
    const dx = rock.x - x;
    const dy = rock.y - y;
    if (dx * dx + dy * dy <= BLAST_RADIUS * BLAST_RADIUS) caught.push(rock);
  }
  for (const rock of caught) {
    already.add(rock.id);
    // Remove it from the field, then pay it out as a normal crack.
    const at = world.rocks.indexOf(rock);
    if (at >= 0) world.rocks.splice(at, 1);
    crackRock(world, rock, true);
  }
}

// The skiff takes a hit: a shield absorbs it, otherwise a life is lost.
function hurtSkiff(world, rock) {
  if (world.skiff.invuln > 0) return;
  if (world.skiff.shield) {
    world.skiff.shield = false;
    world.skiff.invuln = SKIFF.invulnerableFor;
    world.cues.push('shield');
    addFloater(world, world.skiff.x, SKIFF.y - 34, 'SHIELD!', '#57e6c9');
    return;
  }
  world.lives -= 1;
  world.streak = 0;
  world.skiff.invuln = SKIFF.invulnerableFor;
  world.hitFlash = HIT_FLASH_SECONDS;
  world.cues.push('hit');
  addSparks(world, world.skiff.x, SKIFF.y, '#ff5a4e', 26, 340);
  if (world.lives <= 0) {
    world.phase = 'over';
    world.newBest = world.score > world.bestScore;
    if (world.newBest) world.bestScore = world.score;
    world.cues.push('over');
  }
}

// A core is banked: combo climbs, the danger zone doubles the pay.
function bankCore(world, core) {
  world.streak += 1;
  if (world.streak > world.bestStreak) world.bestStreak = world.streak;
  const mult = Math.min(world.streak, COMBO_CAP);
  const danger = core.y >= DANGER_Y;
  const paid = CORE.points * mult * (danger ? 2 : 1);
  world.score += paid;
  world.cores += 1;
  const label = danger ? `+${paid} DANGER!` : `+${paid}`;
  addFloater(world, core.x, core.y - 14, label, danger ? '#ffb454' : '#ffd94d');
  addSparks(world, core.x, core.y, CORE.tint || '#ffd94d', 8, 160);
  world.cues.push(danger ? 'catchDanger' : 'catch');
}

function fireBolts(world) {
  const s = world.skiff;
  if (s.cooldown > 0) return;
  s.cooldown = s.overdrive > 0 ? SKIFF.overdriveCooldown : SKIFF.fireCooldown;
  if (s.overdrive > 0) {
    for (const tilt of [-BOLT.spread, 0, BOLT.spread]) {
      world.bolts.push({
        x: s.x,
        y: SKIFF.y - 18,
        vx: Math.sin(tilt) * BOLT.speed,
        vy: -Math.cos(tilt) * BOLT.speed,
        r: BOLT.radius,
      });
    }
  } else {
    world.bolts.push({ x: s.x, y: SKIFF.y - 18, vx: 0, vy: -BOLT.speed, r: BOLT.radius });
  }
  world.cues.push('shoot');
}

function moveSkiff(world, pad, dt) {
  const s = world.skiff;
  const axis = pad.steerAxis();
  if (axis !== 0) {
    s.x += axis * SKIFF.speed * dt;
  } else if (pad.mouseX !== null) {
    // Mouse steering: ease toward the pointer instead of snapping.
    const dx = pad.mouseX - s.x;
    if (Math.abs(dx) > 2) s.x += Math.max(-SKIFF.speed * dt, Math.min(SKIFF.speed * dt, dx * 10 * dt));
  }
  if (s.x < SKIFF.halfW) s.x = SKIFF.halfW;
  if (s.x > VIEW.w - SKIFF.halfW) s.x = VIEW.w - SKIFF.halfW;
  if (s.cooldown > 0) s.cooldown -= dt;
  if (s.invuln > 0) s.invuln -= dt;
  if (s.overdrive > 0) s.overdrive -= dt;
}

// One fixed step of the running game. The engine calls this only while
// the phase is 'playing' and the world is not frozen.
export function stepWorld(world, pad, dt) {
  world.time += dt;
  if (world.bannerT > 0) world.bannerT -= dt;
  if (world.hitFlash > 0) world.hitFlash -= dt;

  moveSkiff(world, pad, dt);
  if (pad.firing()) fireBolts(world);

  // Wave director: drip rocks in until the wave's quota is spawned.
  const spec = waveSpec(world.wave);
  if (world.bannerT <= 0 && world.spawnLeft > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnRock(world, pickKind(world));
      world.spawnLeft -= 1;
      world.spawnTimer = spec.gap * world.rng.range(0.85, 1.15);
    }
  }

  // Bolts fly up and crack rocks.
  for (let i = world.bolts.length - 1; i >= 0; i--) {
    const b = world.bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -12 || b.x < -12 || b.x > VIEW.w + 12) {
      world.bolts.splice(i, 1);
      continue;
    }
    let spent = false;
    for (let j = world.rocks.length - 1; j >= 0; j--) {
      const rock = world.rocks[j];
      const dx = b.x - rock.x;
      const dy = b.y - rock.y;
      const rr = b.r + rock.r;
      if (dx * dx + dy * dy <= rr * rr) {
        spent = true;
        rock.hp -= 1;
        if (rock.hp <= 0) {
          world.rocks.splice(j, 1);
          crackRock(world, rock, false);
        } else {
          addSparks(world, b.x, b.y, '#ffffff', 4, 140);
        }
        break;
      }
    }
    if (spent) world.bolts.splice(i, 1);
  }

  // Rocks fall; divers steer at the skiff; anything reaching the deck
  // fizzles out (only a core reaching the deck breaks the combo).
  for (let i = world.rocks.length - 1; i >= 0; i--) {
    const rock = world.rocks[i];
    if (rock.kind === 'diver') {
      const want = Math.max(-70, Math.min(70, (world.skiff.x - rock.x) * 1.4));
      rock.vx += (want - rock.vx) * Math.min(1, 2.2 * dt);
    }
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < rock.r) rock.x = rock.r;
    if (rock.x > VIEW.w - rock.r) rock.x = VIEW.w - rock.r;

    if (rock.y >= DECK_Y) {
      addSparks(world, rock.x, DECK_Y - 4, '#5a6a9a', 6, 120);
      world.rocks.splice(i, 1);
      continue;
    }

    // Hull collision, unless the skiff is still in its mercy window.
    if (world.skiff.invuln <= 0 && world.phase === 'playing') {
      const dx = rock.x - world.skiff.x;
      const dy = rock.y - SKIFF.y;
      const rr = rock.r + SKIFF.halfH + 4;
      if (dx * dx + dy * dy <= rr * rr) {
        world.rocks.splice(i, 1);
        if (rock.kind === 'volatile') blastAround(world, rock.x, rock.y, new Set([rock.id]));
        hurtSkiff(world, rock);
        if (world.phase !== 'playing') return; // game over ends the step
      }
    }
  }

  // Cores drift down; catch them in the skiff's window or lose them.
  for (let i = world.coresInFlight.length - 1; i >= 0; i--) {
    const core = world.coresInFlight[i];
    core.x += core.vx * dt;
    core.y += core.vy * dt;
    core.angle += CORE.spin * dt;
    if (core.x < core.r) core.x = core.r;
    if (core.x > VIEW.w - core.r) core.x = VIEW.w - core.r;

    const dx = Math.abs(core.x - world.skiff.x);
    if (
      dx <= SKIFF.catchHalfW &&
      core.y >= SKIFF.y - SKIFF.catchTop &&
      core.y <= SKIFF.y + SKIFF.catchBottom
    ) {
      world.coresInFlight.splice(i, 1);
      bankCore(world, core);
      continue;
    }
    if (core.y >= DECK_Y) {
      world.coresInFlight.splice(i, 1);
      if (world.streak > 0) {
        addFloater(world, core.x, DECK_Y - 30, 'COMBO LOST', '#ff8a7a');
        world.cues.push('lose');
      }
      world.streak = 0;
    }
  }

  // Capsules grant their power-up when caught.
  for (let i = world.capsules.length - 1; i >= 0; i--) {
    const cap = world.capsules[i];
    cap.y += cap.vy * dt;
    cap.angle += 2.4 * dt;
    const dx = Math.abs(cap.x - world.skiff.x);
    if (
      dx <= SKIFF.catchHalfW &&
      cap.y >= SKIFF.y - SKIFF.catchTop &&
      cap.y <= SKIFF.y + SKIFF.catchBottom
    ) {
      world.capsules.splice(i, 1);
      world.score += CAPSULE.points;
      if (cap.kind === 'overdrive') {
        world.skiff.overdrive = CAPSULE.overdriveSeconds;
        addFloater(world, cap.x, cap.y - 16, 'OVERDRIVE!', '#57e6c9');
      } else {
        world.skiff.shield = true;
        addFloater(world, cap.x, cap.y - 16, 'SHIELD!', '#57e6c9');
      }
      world.cues.push('power');
      continue;
    }
    if (cap.y >= DECK_Y) world.capsules.splice(i, 1);
  }

  // Sparks and floaters age out.
  for (let i = world.sparks.length - 1; i >= 0; i--) {
    const p = world.sparks[i];
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    if (p.t >= p.ttl) world.sparks.splice(i, 1);
  }
  for (let i = world.floaters.length - 1; i >= 0; i--) {
    const f = world.floaters[i];
    f.t += dt;
    f.y -= 34 * dt;
    if (f.t >= f.ttl) world.floaters.splice(i, 1);
  }

  // Wave cleared when its quota spawned and the field is empty of rocks.
  if (world.spawnLeft === 0 && world.rocks.length === 0 && world.phase === 'playing') {
    world.wave += 1;
    beginWave(world);
  }
}
