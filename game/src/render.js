// Drawing: everything the player sees, from the world's plain data. The
// renderer never mutates the world; it reads the state and paints one frame
// on the canvas. The HUD is drawn on the canvas itself, so it is part of
// every screenshot: the score across the top, the wave at the top left, the
// lives at the top right.
import { COMBO, CORE, DANGER_Y, FIELD, FLOOR_Y, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const FONT = '"Segoe UI", system-ui, sans-serif';

function padScore(n) {
  return String(Math.max(0, Math.floor(n))).padStart(6, '0');
}

function paintBackground(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, PALETTE.spaceTop);
  g.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Two slow nebula blobs, painted once per frame from fixed positions.
  ctx.globalAlpha = 0.5;
  const neb1 = ctx.createRadialGradient(240, 150, 10, 240, 150, 320);
  neb1.addColorStop(0, PALETTE.nebulaA);
  neb1.addColorStop(1, 'rgba(59,29,94,0)');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, 560, 470);
  const neb2 = ctx.createRadialGradient(1060, 420, 10, 1060, 420, 300);
  neb2.addColorStop(0, PALETTE.nebulaB);
  neb2.addColorStop(1, 'rgba(14,58,92,0)');
  ctx.fillStyle = neb2;
  ctx.fillRect(760, 120, 520, 600);
  ctx.globalAlpha = 1;

  // A ringed planet hanging in the top right, behind the play.
  ctx.save();
  ctx.translate(1120, 92);
  ctx.fillStyle = '#2c3a6e';
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d5296';
  ctx.beginPath();
  ctx.arc(-12, -10, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(223,230,255,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 6, 72, 14, -0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (const star of state.stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(star.twinkle));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#dfe6ff';
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;

  // The danger zone: a pulsing gold band above the floor where cores pay double.
  const pulse = 0.10 + 0.07 * Math.sin(state.dangerPulse * Math.PI * 2);
  ctx.fillStyle = `rgba(255,201,60,${pulse.toFixed(3)})`;
  ctx.fillRect(0, DANGER_Y, FIELD.width, FLOOR_Y - DANGER_Y);
  ctx.strokeStyle = 'rgba(255,201,60,0.5)';
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, DANGER_Y + 0.5);
  ctx.lineTo(FIELD.width, DANGER_Y + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,201,60,0.75)';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('DANGER ZONE — CORES PAY DOUBLE', 14, DANGER_Y + 18);

  // The floor: a salvage deck with hazard striping.
  ctx.fillStyle = '#232a4a';
  ctx.fillRect(0, FLOOR_Y, FIELD.width, FIELD.height - FLOOR_Y);
  ctx.fillStyle = '#2f3a66';
  ctx.fillRect(0, FLOOR_Y, FIELD.width, 3);
  ctx.fillStyle = PALETTE.goldDim;
  for (let x = 8; x < FIELD.width; x += 46) {
    ctx.save();
    ctx.translate(x, FLOOR_Y + 16);
    ctx.rotate(-0.5);
    ctx.fillRect(0, 0, 22, 7);
    ctx.restore();
  }
}

const DEBRIS_COLORS = {
  shard: ['#7d86ad', '#5a648c'],
  splitter: ['#b48a3e', '#8a6a2c'],
  small: ['#9aa3c4', '#6e7699'],
  diver: ['#c65a7a', '#96405c'],
  volatile: ['#ff4d5e', '#c22e3e'],
};

function paintDebris(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  const [fill, dark] = DEBRIS_COLORS[d.kind] ?? DEBRIS_COLORS.shard;
  ctx.beginPath();
  d.shape.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = d.flash > 0 ? '#ffffff' : fill;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Inner cracks, so a shard reads as rock, not a blob.
  ctx.strokeStyle = 'rgba(10,14,36,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-d.radius * 0.4, -d.radius * 0.2);
  ctx.lineTo(0, d.radius * 0.25);
  ctx.lineTo(d.radius * 0.35, -d.radius * 0.1);
  ctx.stroke();
  if (d.kind === 'volatile') {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(0, 0, 5 + Math.sin(d.rot * 6) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (d.maxHp > 1) {
    ctx.fillStyle = 'rgba(244,246,255,0.85)';
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(d.hp), 0, 5);
  }
  ctx.restore();
}

function paintCore(ctx, c, time) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.spin);
  const glow = 0.55 + 0.45 * Math.sin(time * 6 + c.spin);
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 12 + glow * 8;
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(0, -CORE.radius);
  ctx.lineTo(CORE.radius * 0.7, 0);
  ctx.lineTo(0, CORE.radius);
  ctx.lineTo(-CORE.radius * 0.7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.moveTo(0, -CORE.radius * 0.45);
  ctx.lineTo(CORE.radius * 0.32, 0);
  ctx.lineTo(0, CORE.radius * 0.45);
  ctx.lineTo(-CORE.radius * 0.32, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintPowerup(ctx, u) {
  ctx.save();
  ctx.translate(u.x, u.y + Math.sin(u.bob) * 3);
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#1b1140';
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(u.kind === 'overdrive' ? 'x3' : 'S', 0, 5);
  ctx.restore();
}

function paintBullet(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = PALETTE.cyan;
  ctx.shadowColor = PALETTE.cyan;
  ctx.shadowBlur = 8;
  ctx.fillRect(-3, -10, 6, 20);
  ctx.restore();
}

function paintSkiff(ctx, state) {
  const p = state.player;
  const blink = state.time < p.invulnerableUntil && Math.floor(state.time * 12) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (blink) ctx.globalAlpha = 0.35;
  // Engine flame.
  const flame = 12 + Math.sin(state.time * 31) * 5;
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.moveTo(-9, p.height);
  ctx.lineTo(0, p.height + flame + 8);
  ctx.lineTo(9, p.height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(-5, p.height);
  ctx.lineTo(0, p.height + flame);
  ctx.lineTo(5, p.height);
  ctx.closePath();
  ctx.fill();
  // Hull: a swept dart.
  ctx.fillStyle = PALETTE.hull;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(p.width / 2, p.height - 4);
  ctx.lineTo(p.width / 2 - 12, p.height);
  ctx.lineTo(-p.width / 2 + 12, p.height);
  ctx.lineTo(-p.width / 2, p.height - 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5a648c';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Canopy and salvage claw.
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.ellipse(0, 8, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-p.width / 2 + 8, p.height - 2);
  ctx.lineTo(-p.width / 2 + 2, p.height + 6);
  ctx.moveTo(p.width / 2 - 8, p.height - 2);
  ctx.lineTo(p.width / 2 - 2, p.height + 6);
  ctx.stroke();
  if (state.time < p.overdriveUntil) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, p.height / 2, p.width / 2 + 8, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.shield) {
    ctx.strokeStyle = 'rgba(77,227,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, p.height / 2, p.width / 2 + 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function paintParticles(ctx, state) {
  for (const part of state.particles) {
    ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
    ctx.fillStyle = part.color;
    ctx.fillRect(part.x - part.size / 2, part.y - part.size / 2, part.size, part.size);
  }
  ctx.globalAlpha = 1;
}

function paintFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function paintShipIcon(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = PALETTE.hull;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(12, 8);
  ctx.lineTo(-12, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.arc(0, 1, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintHud(ctx, state) {
  ctx.textBaseline = 'alphabetic';
  // Score, dead centre at the top.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,14,36,0.55)';
  ctx.fillRect(FIELD.width / 2 - 150, 8, 300, 44);
  ctx.fillStyle = PALETTE.white;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(`SCORE ${padScore(state.score)}`, FIELD.width / 2, 34);
  ctx.fillStyle = PALETTE.grey;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText(`HI ${padScore(state.hi)}`, FIELD.width / 2, 50);

  // Wave, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.white;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`WAVE ${state.wave}`, 16, 34);
  ctx.fillStyle = PALETTE.grey;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(`CORES ${state.coresBanked}`, 16, 54);

  // Lives, top right, as little skiffs.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.white;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('LIVES', FIELD.width - 16, 20);
  for (let i = 0; i < PLAYER.startLives; i += 1) {
    const x = FIELD.width - 28 - i * 30;
    ctx.globalAlpha = i < state.lives ? 1 : 0.22;
    paintShipIcon(ctx, x, 42, 1);
  }
  ctx.globalAlpha = 1;

  // Combo, under the score, only while it pays.
  if (state.combo > 1) {
    ctx.textAlign = 'center';
    ctx.fillStyle = state.combo >= COMBO.cap ? PALETTE.gold : PALETTE.green;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(`COMBO x${state.combo}`, FIELD.width / 2, 76);
  }
  // Overdrive countdown.
  if (state.time < state.player.overdriveUntil) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(`OVERDRIVE ${Math.ceil(state.player.overdriveUntil - state.time)}s`, FIELD.width / 2, 98);
  }
}

function paintTitle(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,36,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText('NOVA SALVAGE', FIELD.width / 2, 210);
  ctx.fillStyle = PALETTE.white;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('Crack the debris. Bank the star-cores. Mind the floor.', FIELD.width / 2, 258);
  ctx.fillStyle = '#c8d0f0';
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText('← → or mouse to fly  •  SPACE or click to fire', FIELD.width / 2, 330);
  ctx.fillText('Cores caught in the gold DANGER ZONE pay double', FIELD.width / 2, 360);
  ctx.fillText('Red shards explode — shoot them from a distance', FIELD.width / 2, 390);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `700 22px ${FONT}`;
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', FIELD.width / 2, 470);
  ctx.fillStyle = PALETTE.grey;
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText('P pause   •   M mute   •   built for the make.fun arcade bounty', FIELD.width / 2, 640);
}

function paintBanner(ctx, state) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,14,36,0.45)';
  ctx.fillRect(0, 250, FIELD.width, 110);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText(`WAVE ${state.wave}`, FIELD.width / 2, 312);
  ctx.fillStyle = PALETTE.white;
  ctx.font = `600 20px ${FONT}`;
  const kinds = [];
  if (state.wave >= 2) kinds.push('splitters');
  if (state.wave >= 3) kinds.push('divers');
  if (state.wave >= 4) kinds.push('volatiles');
  ctx.fillText(
    kinds.length > 0 ? `New on this wave: ${kinds.join(' · ')}` : 'Shards incoming — crack them all',
    FIELD.width / 2,
    344,
  );
}

function paintGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,36,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.red;
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText('GAME OVER', FIELD.width / 2, 220);
  ctx.fillStyle = PALETTE.white;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(`FINAL SCORE  ${padScore(state.score)}`, FIELD.width / 2, 290);
  ctx.fillStyle = '#c8d0f0';
  ctx.font = `400 20px ${FONT}`;
  ctx.fillText(`WAVE ${state.wave}   •   CORES BANKED ${state.coresBanked}   •   BEST COMBO x${state.bestCombo}`, FIELD.width / 2, 336);
  if (state.score >= state.hi && state.score > 0) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('NEW BEST SCORE!', FIELD.width / 2, 372);
  }
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `700 22px ${FONT}`;
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS R TO FLY AGAIN', FIELD.width / 2, 440);
}

function paintPaused(ctx) {
  ctx.fillStyle = 'rgba(10,14,36,0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.white;
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.width / 2, 350);
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText('Press P to resume', FIELD.width / 2, 388);
}

/** Paint one frame. `screen` is one of the SCREEN_* constants; `paused` adds the veil. */
export function render(ctx, state, screen, paused) {
  ctx.save();
  if (state.shake > 0) {
    const m = state.shake * 14;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  paintBackground(ctx, state);
  for (const d of state.debris) paintDebris(ctx, d);
  for (const c of state.cores) paintCore(ctx, c, state.time);
  for (const u of state.powerups) paintPowerup(ctx, u);
  for (const b of state.bullets) paintBullet(ctx, b);
  if (screen !== SCREEN_TITLE) paintSkiff(ctx, state);
  paintParticles(ctx, state);
  paintFloaters(ctx, state);
  ctx.restore();

  paintHud(ctx, state);
  if (screen === SCREEN_TITLE) paintTitle(ctx, state);
  else if (screen === SCREEN_OVER) paintGameOver(ctx, state);
  else if (state.phase === 'banner') paintBanner(ctx, state);
  if (paused) paintPaused(ctx);

  // Hit flash, over everything.
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,77,94,${(state.flash * 1.6).toFixed(3)})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
}
