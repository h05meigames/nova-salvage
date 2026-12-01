// The world: everything that moves, collides and scores in NOVA SALVAGE.
// A world is plain data plus `step`; the renderer only reads it, never
// mutates it. All randomness comes from the world's own seeded generator, so
// a fixed seed replays the same game — the screenshot scenes use that, live
// play seeds from the clock.
import { BULLET, COMBO, CORE, DANGER_Y, DEBRIS, FIELD, FLOOR_Y, PLAYER, POWERUP, STEP, WAVE } from './config.js';
import { chance, float, int, makeRng, pick } from './random.js';
import { makeDirector } from './waves.js';

export const EVENT_OVER = 1;
export const EVENT_HIT = 2;
export const EVENT_WAVE = 4;

export const KIND_SHARD = 'shard';

// --- small builders -------------------------------------------------------

function buildStars(rng) {
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: float(rng, 0, FIELD.width),
      y: float(rng, 0, FIELD.height),
      size: float(rng, 0.6, 2.4),
      speed: float(rng, 4, 22),
      twinkle: float(rng, 0, Math.PI * 2),
    });
  }
  return stars;
}

/** A jagged shard silhouette: seven vertices, each radius rolled from its own seed. */
function buildShape(rng, radius) {
  const points = [];
  const n = 7;
  for (let i = 0; i < n; i += 1) {
    const angle = (i / n) * Math.PI * 2;
    const r = radius * float(rng, 0.68, 1.12);
    points.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return points;
}

function freshState(rng) {
  return {
    time: 0,
    score: 0,
    hi: 0,
    lives: PLAYER.startLives,
    wave: 1,
    combo: 1,
    bestCombo: 1,
    coresBanked: 0,
    shardsCracked: 0,
    capsulesCaught: 0,
    phase: 'title', // title | banner | playing | over
    bannerUntil: 0,
    shake: 0,
    flash: 0,
    player: {
      x: FIELD.width / 2,
      y: PLAYER.y,
      width: PLAYER.width,
      height: PLAYER.height,
      invulnerableUntil: 0,
      fireCooldown: 0,
      overdriveUntil: 0,
      shield: false,
    },
    bullets: [],
    debris: [],
    cores: [],
    powerups: [],
    particles: [],
    floaters: [], // score popups: {x, y, text, color, life}
    stars: buildStars(rng),
    dangerPulse: 0,
  };
}

// --- the world ------------------------------------------------------------

export function createWorld(seed) {
  const world = {
    rng: makeRng(seed),
    state: null,
    director: null,
  };

  function reset(seedValue) {
    world.rng = makeRng(seedValue);
    world.state = freshState(world.rng);
    world.director = makeDirector(world.rng);
    world.director.bind((kind, x, y) => spawnDebris(kind, x, y));
    world.director.startWave(1);
  }

  function addFloater(x, y, text, color) {
    world.state.floaters.push({ x, y, text, color, life: 1.1 });
  }

  function burst(x, y, color, count, speed) {
    const rng = world.rng;
    for (let i = 0; i < count; i += 1) {
      const angle = float(rng, 0, Math.PI * 2);
      const v = float(rng, speed * 0.3, speed);
      world.state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 40,
        life: float(rng, 0.35, 0.8),
        maxLife: 0.8,
        color,
        size: float(rng, 2, 5),
      });
    }
  }

  function spawnDebris(kind, x, y) {
    const rng = world.rng;
    const def = DEBRIS[kind];
    const speedScale = 1 + (world.state.wave - 1) * WAVE.speedPerWave;
    world.state.debris.push({
      kind,
      x,
      y,
      vx: float(rng, -24, 24),
      vy: float(rng, def.fallMin, def.fallMax) * speedScale,
      rot: float(rng, 0, Math.PI * 2),
      rotSpeed: float(rng, -1.6, 1.6),
      radius: def.radius,
      hp: def.hp,
      maxHp: def.hp,
      shape: buildShape(rng, def.radius),
      flash: 0,
      steer: kind === 'diver',
    });
  }

  function spawnCore(x, y) {
    const rng = world.rng;
    world.state.cores.push({
      x: x + float(rng, -8, 8),
      y,
      vx: float(rng, -CORE.drift, CORE.drift),
      vy: CORE.fallSpeed * float(rng, 0.85, 1.15),
      spin: float(rng, 0, Math.PI * 2),
      spinSpeed: float(rng, -4, 4),
    });
  }

  function spawnPowerup(x, y) {
    const rng = world.rng;
    world.state.powerups.push({
      x,
      y,
      vy: POWERUP.fallSpeed,
      kind: chance(rng, 0.55) ? 'overdrive' : 'shield',
      bob: float(rng, 0, Math.PI * 2),
    });
  }

  /** Crack one debris: score, cores, splits, and a volatile's chain blast. */
  function crackDebris(index, byBlast) {
    const s = world.state;
    const d = s.debris[index];
    if (!d) return false;
    const def = DEBRIS[d.kind];
    s.debris.splice(index, 1);
    s.shardsCracked += 1;
    s.score += def.score;
    addFloater(d.x, d.y, `+${def.score}`, '#f4f6ff');
    burst(d.x, d.y, d.kind === 'volatile' ? '#ff4d5e' : '#8b93b8', d.kind === 'volatile' ? 26 : 14, 260);
    for (let i = 0; i < def.cores; i += 1) spawnCore(d.x, d.y);
    if (d.kind === 'splitter') {
      spawnDebris('small', d.x - 26, d.y);
      spawnDebris('small', d.x + 26, d.y);
    }
    if (d.kind === 'volatile') {
      s.flash = 0.18;
      s.shake = Math.max(s.shake, 0.25);
      // Chain: every shard inside the blast cracks too (small ones included).
      const near = [];
      for (let j = 0; j < s.debris.length; j += 1) {
        const other = s.debris[j];
        const dx = other.x - d.x;
        const dy = other.y - d.y;
        if (dx * dx + dy * dy < def.blastRadius * def.blastRadius) near.push(j);
      }
      // Crack from the end so indices stay valid; volatiles in the list chain on.
      near.sort((a, b) => b - a);
      for (const j of near) {
        if (s.debris[j]) crackDebris(j, true);
      }
      // A blast next to the skiff still stings.
      const p = s.player;
      const pdx = p.x - d.x;
      const pdy = p.y + p.height / 2 - d.y;
      if (pdx * pdx + pdy * pdy < (def.blastRadius * 0.8) ** 2) hurtPlayer();
    }
    // Every Nth cracked shard drops a capsule (only for shards the player shot).
    if (!byBlast && s.shardsCracked % POWERUP.everyShards === 0) spawnPowerup(d.x, d.y);
    return true;
  }

  function hurtPlayer() {
    const s = world.state;
    const p = s.player;
    if (s.time < p.invulnerableUntil || s.phase === 'over') return false;
    if (p.shield) {
      p.shield = false;
      p.invulnerableUntil = s.time + 1.2;
      burst(p.x, p.y, '#4de3ff', 22, 300);
      addFloater(p.x, p.y - 30, 'SHIELD DOWN', '#4de3ff');
      return true;
    }
    s.lives -= 1;
    s.combo = 1;
    s.shake = 0.5;
    s.flash = 0.22;
    p.invulnerableUntil = s.time + PLAYER.invulnerableSeconds;
    burst(p.x, p.y + 10, '#ff4d5e', 30, 340);
    if (s.lives <= 0) {
      s.phase = 'over';
      if (s.score > s.hi) s.hi = s.score;
    }
    return true;
  }

  function fireBullet() {
    const s = world.state;
    const p = s.player;
    const overdrive = s.time < p.overdriveUntil;
    const spread = overdrive ? [-160, 0, 160] : [0];
    for (const vx of spread) {
      s.bullets.push({ x: p.x, y: p.y - 16, vx, vy: -BULLET.speed });
    }
    p.fireCooldown = PLAYER.fireCooldown;
  }

  function bankCore(core) {
    const s = world.state;
    const danger = core.y >= DANGER_Y;
    const points = CORE.points * s.combo * (danger ? CORE.dangerMultiplier : 1);
    s.score += points;
    s.coresBanked += 1;
    addFloater(
      core.x,
      core.y - 14,
      danger ? `+${points} DANGER!` : `+${points}`,
      danger ? '#ffc93c' : '#7dff6a',
    );
    burst(core.x, core.y, '#ffc93c', 8, 140);
    if (s.combo < COMBO.cap) s.combo += COMBO.step;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
    return danger;
  }

  /** Fall, spin and floor handling for debris, cores and capsules (no collisions). */
  function updateFalling(dt, live) {
    const s = world.state;
    for (let i = s.debris.length - 1; i >= 0; i -= 1) {
      const d = s.debris[i];
      if (d.steer && d.y > 360 && live) {
        const p = s.player;
        d.vx += Math.max(-140 * dt, Math.min(140 * dt, (p.x - d.x) * 0.9 * dt));
        d.vx = Math.max(-160, Math.min(160, d.vx));
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.rotSpeed * dt;
      if (d.flash > 0) d.flash -= dt;
      if (d.x < d.radius) { d.x = d.radius; d.vx = Math.abs(d.vx); }
      if (d.x > FIELD.width - d.radius) { d.x = FIELD.width - d.radius; d.vx = -Math.abs(d.vx); }
      if (d.y - d.radius > FLOOR_Y) {
        s.debris.splice(i, 1);
        burst(d.x, FLOOR_Y, '#8b93b8', 8, 160);
      }
    }
    for (let i = s.cores.length - 1; i >= 0; i -= 1) {
      const c = s.cores[i];
      c.x += c.vx * dt + Math.sin(s.time * 2 + c.spin) * 12 * dt;
      c.y += c.vy * dt;
      c.spin += c.spinSpeed * dt;
      if (c.x < CORE.radius) { c.x = CORE.radius; c.vx = Math.abs(c.vx); }
      if (c.x > FIELD.width - CORE.radius) { c.x = FIELD.width - CORE.radius; c.vx = -Math.abs(c.vx); }
      if (c.y > FLOOR_Y) {
        s.cores.splice(i, 1);
        if (live && s.phase === 'playing') {
          s.combo = 1;
          burst(c.x, FLOOR_Y, '#ffc93c', 6, 120);
        }
      }
    }
    for (let i = s.powerups.length - 1; i >= 0; i -= 1) {
      const u = s.powerups[i];
      u.y += u.vy * dt;
      u.bob += dt * 3;
      if (u.y > FLOOR_Y) s.powerups.splice(i, 1);
    }
  }

  function moveBullets(dt) {
    const s = world.state;
    for (let bi = s.bullets.length - 1; bi >= 0; bi -= 1) {
      const b = s.bullets[bi];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > FIELD.width + 20) {
        s.bullets.splice(bi, 1);
        continue;
      }
      for (let di = s.debris.length - 1; di >= 0; di -= 1) {
        const d = s.debris[di];
        const dx = b.x - d.x;
        const dy = b.y - d.y;
        const reach = d.radius + 8;
        if (dx * dx + dy * dy < reach * reach) {
          s.bullets.splice(bi, 1);
          d.hp -= 1;
          d.flash = 0.08;
          burst(b.x, b.y, '#f4f6ff', 3, 120);
          if (d.hp <= 0) crackDebris(di, false);
          break;
        }
      }
    }
  }

  function collideWithSkiff() {
    const s = world.state;
    const p = s.player;
    let events = 0;
    const px = p.x;
    const py = p.y;
    for (let di = s.debris.length - 1; di >= 0; di -= 1) {
      const d = s.debris[di];
      const closestX = Math.max(px - p.width / 2, Math.min(d.x, px + p.width / 2));
      const closestY = Math.max(py, Math.min(d.y, py + p.height));
      const dx = d.x - closestX;
      const dy = d.y - closestY;
      if (dx * dx + dy * dy < d.radius * d.radius * 0.72) {
        s.debris.splice(di, 1);
        burst(d.x, d.y, '#8b93b8', 12, 240);
        if (hurtPlayer()) events |= EVENT_HIT;
        if (s.phase === 'over') events |= EVENT_OVER;
      }
    }
    for (let ci = s.cores.length - 1; ci >= 0; ci -= 1) {
      const c = s.cores[ci];
      if (Math.abs(c.x - px) < p.width / 2 + 12 && c.y > py - 6 && c.y < py + p.height + 10) {
        s.cores.splice(ci, 1);
        bankCore(c);
      }
    }
    for (let ui = s.powerups.length - 1; ui >= 0; ui -= 1) {
      const u = s.powerups[ui];
      if (Math.abs(u.x - px) < p.width / 2 + 14 && u.y > py - 8 && u.y < py + p.height + 12) {
        s.powerups.splice(ui, 1);
        s.capsulesCaught += 1;
        if (u.kind === 'overdrive') {
          p.overdriveUntil = s.time + POWERUP.overdriveSeconds;
          addFloater(px, py - 34, 'OVERDRIVE!', '#ffc93c');
        } else {
          p.shield = true;
          addFloater(px, py - 34, 'SHIELD UP', '#4de3ff');
        }
        burst(u.x, u.y, '#ffc93c', 16, 200);
      }
    }
    return events;
  }

  function tickAmbient(dt) {
    const s = world.state;
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
    s.dangerPulse = (s.dangerPulse + dt) % 1;

    // The starfield drifts, always.
    for (const star of s.stars) {
      star.y += star.speed * dt;
      star.twinkle += dt * 2;
      if (star.y > FIELD.height) {
        star.y = -2;
        star.x = float(world.rng, 0, FIELD.width);
      }
    }
    for (const part of s.particles) {
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vy += 320 * dt;
      part.life -= dt;
    }
    s.particles = s.particles.filter((part) => part.life > 0);
    for (const f of s.floaters) {
      f.y -= 42 * dt;
      f.life -= dt;
    }
    s.floaters = s.floaters.filter((f) => f.life > 0);
  }

  /**
   * Advance the world one fixed step. `control` is {dir, targetX, firing}:
   * dir -1/0/1 from keys, targetX the mouse's canvas x (or null), firing a
   * boolean. Returns an event bitmask (EVENT_OVER when the skiff is destroyed,
   * EVENT_HIT on a hit, EVENT_WAVE when a wave is cleared). Sounds are the
   * caller's job: it reads the returned events and the world's counters.
   */
  function step(dt, control) {
    const s = world.state;
    const p = s.player;
    s.time += dt;
    tickAmbient(dt);

    if (s.phase === 'title') {
      // Attract mode: debris tumbles behind the title, nothing can hurt anyone.
      world.director.update(dt, true);
      updateFalling(dt, false);
      return 0;
    }
    if (s.phase === 'banner') {
      updateFalling(dt, false);
      if (s.time >= s.bannerUntil) s.phase = 'playing';
      return 0;
    }
    if (s.phase === 'over') {
      updateFalling(dt, false);
      return 0;
    }

    // --- playing ---
    let events = 0;
    if (control.targetX !== null && control.targetX !== undefined) {
      const dx = control.targetX - p.x;
      p.x += Math.max(-PLAYER.speed * dt, Math.min(PLAYER.speed * dt, dx));
    } else {
      p.x += control.dir * PLAYER.speed * dt;
    }
    p.x = Math.max(p.width / 2 + 6, Math.min(FIELD.width - p.width / 2 - 6, p.x));
    p.fireCooldown -= dt;
    if (control.firing && p.fireCooldown <= 0) fireBullet();

    world.director.update(dt, false);
    updateFalling(dt, true);
    moveBullets(dt);
    events |= collideWithSkiff();

    if (world.director.remaining === 0 && s.debris.length === 0) {
      s.wave += 1;
      s.phase = 'banner';
      s.bannerUntil = s.time + WAVE.bannerSeconds;
      world.director.startWave(s.wave);
      events |= EVENT_WAVE;
    }
    return events;
  }

  reset(seed);
  return {
    get state() { return world.state; },
    reset, step, spawnDebris,
    get director() { return world.director; },
  };
}

export { STEP };
