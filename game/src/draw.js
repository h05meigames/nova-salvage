// NOVA SALVAGE — everything drawn on the canvas.
//
// The renderer is pure presentation: it reads the world and paints it,
// never mutating state. One frame is: starfield, danger zone and deck,
// capsules, cores, rocks, bolts, the skiff, particles, floaters, then the
// HUD and whichever overlay the phase calls for.

import {
  VIEW,
  DECK_Y,
  DANGER_Y,
  SKIFF,
  PALETTE,
  DEBRIS_KINDS,
  CORE,
  CAPSULE,
  BLAST_RADIUS,
  BANNER_SECONDS,
} from './tune.js';

const FONT_STACK = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
const MONO_STACK = "'Consolas', 'Lucida Console', monospace";

function pad6(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

function paintStars(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, PALETTE.spaceTop);
  g.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  for (const s of world.stars) {
    const alpha = 0.35 + 0.4 * Math.abs(Math.sin(world.time * 1.4 + s.tw));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#cdd8ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // A faint nebula wash low in the field, purely decorative.
  const neb = ctx.createRadialGradient(980, 180, 20, 980, 180, 420);
  neb.addColorStop(0, 'rgba(120, 90, 220, 0.10)');
  neb.addColorStop(1, 'rgba(120, 90, 220, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function paintDeck(ctx) {
  // Danger zone: the gold band near the floor where cores pay double.
  ctx.fillStyle = PALETTE.dangerFill;
  ctx.fillRect(0, DANGER_Y, VIEW.w, DECK_Y - DANGER_Y);
  ctx.strokeStyle = PALETTE.dangerLine;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, DANGER_Y);
  ctx.lineTo(VIEW.w, DANGER_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.dangerText;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('DANGER ZONE x2', 14, DANGER_Y - 8);

  // The deck itself.
  ctx.fillStyle = PALETTE.deck;
  ctx.fillRect(0, DECK_Y, VIEW.w, VIEW.h - DECK_Y);
  ctx.fillStyle = PALETTE.deckLine;
  ctx.fillRect(0, DECK_Y, VIEW.w, 3);
  // Deck rivets, for a little texture.
  ctx.fillStyle = '#2c3a68';
  for (let x = 24; x < VIEW.w; x += 64) {
    ctx.fillRect(x, DECK_Y + 9, 10, 3);
  }
}

function paintSkiff(ctx, world) {
  const s = world.skiff;
  const x = s.x;
  const y = SKIFF.y;
  // Blink while invulnerable so the mercy window reads clearly.
  if (s.invuln > 0 && Math.floor(world.time * 12) % 2 === 0) return;
  ctx.save();
  ctx.translate(x, y);
  // Engine glow.
  ctx.fillStyle = 'rgba(87, 230, 201, 0.5)';
  ctx.beginPath();
  ctx.moveTo(-12, 12);
  ctx.lineTo(0, 12 + 10 + Math.sin(world.time * 22) * 3);
  ctx.lineTo(12, 12);
  ctx.closePath();
  ctx.fill();
  // Hull: a swept dart.
  ctx.fillStyle = PALETTE.hull;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(30, 8);
  ctx.lineTo(42, 12);
  ctx.lineTo(18, 13);
  ctx.lineTo(-18, 13);
  ctx.lineTo(-42, 12);
  ctx.lineTo(-30, 8);
  ctx.closePath();
  ctx.fill();
  // Trim stripe and cockpit.
  ctx.fillStyle = PALETTE.hullTrim;
  ctx.fillRect(-26, 2, 52, 3);
  ctx.fillStyle = '#1b2b52';
  ctx.beginPath();
  ctx.ellipse(0, -4, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.ellipse(-1, -5, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shield ring when a shield is banked.
  if (s.shield) {
    ctx.strokeStyle = 'rgba(87, 230, 201, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 52, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function paintBolt(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));
  const g = ctx.createLinearGradient(0, -14, 0, 6);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#ffd94d');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -4, 3, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintRock(ctx, rock) {
  const def = DEBRIS_KINDS[rock.kind];
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.fillStyle = def.tint;
  ctx.strokeStyle = 'rgba(10, 14, 30, 0.6)';
  ctx.lineWidth = 2;
  if (rock.kind === 'volatile') {
    // A spiked red mine: a circle ringed with warning ticks.
    ctx.beginPath();
    ctx.arc(0, 0, rock.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ff5a4e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (rock.r - 3), Math.sin(a) * (rock.r - 3));
      ctx.lineTo(Math.cos(a) * (rock.r + 6), Math.sin(a) * (rock.r + 6));
      ctx.stroke();
    }
    ctx.fillStyle = '#2b0a08';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (rock.kind === 'diver') {
    // A dart that leans into its steering.
    ctx.beginPath();
    ctx.moveTo(0, -rock.r);
    ctx.lineTo(rock.r * 0.8, rock.r * 0.7);
    ctx.lineTo(0, rock.r * 0.35);
    ctx.lineTo(-rock.r * 0.8, rock.r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b1a05';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Shards, splitters and smalls: tumbling faceted polygons.
    const sides = rock.kind === 'splitter' ? 6 : 5;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = rock.r * (i % 2 === 0 ? 1 : 0.78);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // A crack line shows damage on two-hit rocks.
    if (rock.maxHp > 1 && rock.hp < rock.maxHp) {
      ctx.strokeStyle = '#20294a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rock.r * 0.6, -rock.r * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(rock.r * 0.5, rock.r * 0.6);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Blast radius hint while a volatile is on screen.
  if (rock.kind === 'volatile') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 90, 78, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rock.x, rock.y, BLAST_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function paintCore(ctx, core) {
  ctx.save();
  ctx.translate(core.x, core.y);
  ctx.rotate(core.angle);
  // Glow first, then a four-point star.
  ctx.fillStyle = CORE_GLOW;
  ctx.beginPath();
  ctx.arc(0, 0, CORE.radius + 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.core;
  ctx.beginPath();
  ctx.moveTo(0, -CORE.radius);
  ctx.lineTo(3.4, -3.4);
  ctx.lineTo(CORE.radius, 0);
  ctx.lineTo(3.4, 3.4);
  ctx.lineTo(0, CORE.radius);
  ctx.lineTo(-3.4, 3.4);
  ctx.lineTo(-CORE.radius, 0);
  ctx.lineTo(-3.4, -3.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const CORE_GLOW = 'rgba(255, 217, 77, 0.35)';

function paintCapsule(ctx, cap) {
  ctx.save();
  ctx.translate(cap.x, cap.y);
  ctx.rotate(Math.sin(cap.angle) * 0.25);
  ctx.fillStyle = 'rgba(255, 217, 77, 0.30)';
  ctx.beginPath();
  ctx.arc(0, 0, CAPSULE.radius + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.capsule;
  ctx.beginPath();
  ctx.arc(0, 0, CAPSULE.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5b00';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#3a2c00';
  ctx.font = `800 13px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cap.kind === 'overdrive' ? '3x' : 'S', 0, 1);
  ctx.restore();
}

function paintSparks(ctx, world) {
  for (const p of world.sparks) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.ttl);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function paintFloaters(ctx, world) {
  ctx.textAlign = 'center';
  ctx.font = `800 17px ${FONT_STACK}`;
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.ttl);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// The HUD: score centred, wave + cores left, lives right, combo and
// overdrive under the score.
function paintHud(ctx, world) {
  ctx.textBaseline = 'alphabetic';
  // Score, dead centre at the top.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText('SCORE', VIEW.w / 2, 26);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 30px ${MONO_STACK}`;
  ctx.fillText(pad6(world.score), VIEW.w / 2, 58);

  // Combo + overdrive countdown under the score.
  const mult = Math.min(Math.max(world.streak, 1), 5);
  ctx.font = `800 16px ${FONT_STACK}`;
  ctx.fillStyle = world.streak >= 2 ? PALETTE.goldText : PALETTE.dimText;
  ctx.fillText(world.streak >= 2 ? `COMBO x${mult}` : 'COMBO x1', VIEW.w / 2, 82);
  if (world.skiff.overdrive > 0) {
    ctx.fillStyle = '#57e6c9';
    ctx.fillText(`OVERDRIVE ${Math.ceil(world.skiff.overdrive)}s`, VIEW.w / 2, 104);
  } else if (world.skiff.shield) {
    ctx.fillStyle = '#57e6c9';
    ctx.fillText('SHIELD READY', VIEW.w / 2, 104);
  }

  // Wave + cores, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText('WAVE', 20, 26);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 26px ${MONO_STACK}`;
  ctx.fillText(String(world.wave), 20, 56);
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText('CORES', 20, 82);
  ctx.fillStyle = PALETTE.goldText;
  ctx.font = `800 22px ${MONO_STACK}`;
  ctx.fillText(String(world.cores), 92, 84);

  // Lives as little skiffs, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText('LIVES', VIEW.w - 20, 26);
  for (let i = 0; i < world.lives; i++) {
    const cx = VIEW.w - 34 - i * 34;
    const cy = 48;
    ctx.fillStyle = PALETTE.hull;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 12, cy + 6);
    ctx.lineTo(cx - 12, cy + 6);
    ctx.closePath();
    ctx.fill();
  }
}

function paintBanner(ctx, world) {
  if (world.bannerT <= 0 || world.phase !== 'playing') return;
  const alpha = Math.min(1, world.bannerT / 0.4, (BANNER_SECONDS - world.bannerT) / 0.3 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 54px ${FONT_STACK}`;
  ctx.fillText(`WAVE ${world.wave}`, VIEW.w / 2, 300);
  ctx.fillStyle = PALETTE.goldText;
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText('SALVAGE EVERY CORE', VIEW.w / 2, 336);
  ctx.restore();
}

function centredLines(ctx, lines, startY, gap) {
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.font = line.font;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, VIEW.w / 2, startY + i * gap);
  });
}

function paintTitle(ctx, world) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  centredLines(
    ctx,
    [
      { text: 'NOVA SALVAGE', font: `800 72px ${FONT_STACK}`, color: PALETTE.text },
      { text: 'SHOOT THE DEBRIS  ·  CATCH THE STAR-CORES', font: `700 22px ${FONT_STACK}`, color: PALETTE.goldText },
      { text: 'Cores caught in the gold DANGER ZONE pay double.', font: `400 19px ${FONT_STACK}`, color: PALETTE.dimText },
      { text: 'Chain catches to raise your combo to x5 — one lost core breaks it.', font: `400 19px ${FONT_STACK}`, color: PALETTE.dimText },
      { text: '← → or A / D or mouse to fly  ·  SPACE / Z / click to fire', font: `700 19px ${FONT_STACK}`, color: PALETTE.text },
      { text: 'P pause  ·  M mute  ·  R restart', font: `400 18px ${FONT_STACK}`, color: PALETTE.dimText },
      { text: 'PRESS ENTER TO LAUNCH', font: `800 26px ${FONT_STACK}`, color: PALETTE.hullTrim },
    ],
    190,
    52,
  );
  if (world.bestScore > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = `700 17px ${FONT_STACK}`;
    ctx.fillText(`BEST SCORE ${pad6(world.bestScore)}`, VIEW.w / 2, 560);
  }
}

function paintPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  centredLines(
    ctx,
    [
      { text: 'PAUSED', font: `800 56px ${FONT_STACK}`, color: PALETTE.text },
      { text: 'Press P to keep flying', font: `400 20px ${FONT_STACK}`, color: PALETTE.dimText },
    ],
    320,
    48,
  );
}

function paintOver(ctx, world) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.68)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const lines = [
    { text: 'GAME OVER', font: `800 64px ${FONT_STACK}`, color: '#ff6a5e' },
    { text: `FINAL SCORE ${pad6(world.score)}`, font: `800 34px ${MONO_STACK}`, color: PALETTE.text },
    { text: `WAVE ${world.wave}   ·   CORES BANKED ${world.cores}   ·   BEST COMBO x${Math.min(Math.max(world.bestStreak, 1), 5)}`, font: `700 22px ${FONT_STACK}`, color: PALETTE.dimText },
  ];
  if (world.newBest) {
    lines.push({ text: 'NEW BEST SCORE!', font: `800 28px ${FONT_STACK}`, color: PALETTE.goldText });
  }
  lines.push({ text: 'PRESS R TO FLY AGAIN', font: `800 26px ${FONT_STACK}`, color: PALETTE.hullTrim });
  centredLines(ctx, lines, 240, 58);
}

// One full frame.
export function paintFrame(ctx, world) {
  paintStars(ctx, world);
  paintDeck(ctx);
  for (const cap of world.capsules) paintCapsule(ctx, cap);
  for (const core of world.coresInFlight) paintCore(ctx, core);
  for (const rock of world.rocks) paintRock(ctx, rock);
  for (const b of world.bolts) paintBolt(ctx, b);
  if (world.phase !== 'over') paintSkiff(ctx, world);
  paintSparks(ctx, world);
  paintFloaters(ctx, world);
  paintHud(ctx, world);
  paintBanner(ctx, world);
  if (world.phase === 'title') paintTitle(ctx, world);
  if (world.phase === 'paused') paintPaused(ctx);
  if (world.phase === 'over') paintOver(ctx, world);
  // Red wash while the hit flash is alive.
  if (world.hitFlash > 0) {
    ctx.fillStyle = PALETTE.redFlash;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}
