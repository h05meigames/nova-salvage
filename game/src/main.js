// NOVA SALVAGE — entry point. Boots the world, runs the fixed-step loop,
// reads the input, plays the synthesised sounds for what the world did, and
// draws each frame. With ?shot=<scene> in the URL it stages one deterministic
// screenshot scene instead of live play and sets window.__shotReady when the
// frame is painted.
import { FIELD, STEP } from './config.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_WAVE } from './entities.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { render, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') ?? '7') || 7;

const audio = makeAudio();
const input = makeInput(canvas);
const world = createWorld((Date.now() ^ 0x9e3779b9) >>> 0);

let sessionBest = 0;
let paused = false;
let lastPhase = world.state.phase;
let lastLives = world.state.lives;
let lastCores = 0;
let lastCoreCount = 0;
let lastShards = 0;
let lastBullets = 0;
let lastStatus = '';

function setStatus(text) {
  if (text === lastStatus) return;
  lastStatus = text;
  if (statusEl) statusEl.textContent = text;
}

function launch() {
  const s = world.state;
  if (s.phase !== 'title' && s.phase !== 'over') return;
  audio.unlock();
  world.reset((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  world.state.hi = sessionBest;
  world.state.phase = 'banner';
  world.state.bannerUntil = world.state.time + 2.4;
  audio.waveStart();
}

/** Play the sounds for what changed since the last frame. */
function playChanges(events) {
  const s = world.state;
  if (s.bullets.length > lastBullets) audio.shoot();
  if (s.shardsCracked > lastShards) audio.crack();
  if (s.coresBanked > lastCores) {
    const danger = s.floaters.some((f) => f.text.includes('DANGER'));
    audio.catchCore(danger);
  } else if (s.cores.length < lastCoreCount) {
    // A core vanished without being banked: it hit the floor.
    audio.lostCore();
  }
  if (s.floaters.some((f) => f.text === 'OVERDRIVE!' || f.text === 'SHIELD UP')) audio.powerup();
  if (s.lives < lastLives) audio.hit();
  if (events & EVENT_WAVE) audio.waveStart();
  if (s.phase === 'over' && lastPhase !== 'over') {
    audio.gameOver();
    if (s.score > sessionBest) sessionBest = s.score;
  }
  lastLives = s.lives;
  lastCores = s.coresBanked;
  lastCoreCount = s.cores.length;
  lastShards = s.shardsCracked;
  lastBullets = s.bullets.length;
  lastPhase = s.phase;
}

function screenFor(state) {
  if (state.phase === 'title') return SCREEN_TITLE;
  if (state.phase === 'over') return SCREEN_OVER;
  return SCREEN_PLAY;
}

function handleKeys() {
  const s = world.state;
  if (input.wasPressed('m') || input.wasPressed('M')) {
    audio.toggleMute();
    setStatus(audio.muted ? 'Sound off' : 'Sound on');
  }
  if (input.wasPressed('p') || input.wasPressed('P')) {
    if (s.phase === 'playing' || s.phase === 'banner') paused = !paused;
  }
  if (input.wasPressed('Enter') || input.wasClicked()) {
    audio.unlock();
    if (s.phase === 'title' || s.phase === 'over') launch();
  }
  if ((input.wasPressed('r') || input.wasPressed('R')) && s.phase === 'over') launch();
}

function frame() {
  const s = world.state;
  handleKeys();
  if (!paused) {
    const control = {
      dir: input.moveDirection(),
      targetX: input.mouseX(),
      firing: input.firing(),
    };
    const events = world.step(STEP, control);
    playChanges(events);
    if (events & EVENT_OVER) setStatus(`Game over. Final score ${s.score}.`);
    else if (s.phase === 'playing') {
      setStatus(`Score ${s.score}, wave ${s.wave}, ${s.lives} lives, combo times ${s.combo}.`);
    }
  }
  render(ctx, world.state, screenFor(world.state), paused);
  input.endFrame();
}

// --- Screenshot mode: stage one scene, paint it once, say it is ready. ---
if (shotName) {
  const staged = stageShot(shotName, world);
  world.state.hi = Math.max(world.state.hi, staged.best);
  render(ctx, world.state, staged.screen, false);
  setStatus(`Screenshot scene ${shotName}. Score ${world.state.score}, wave ${world.state.wave}.`);
  window.__shotReady = true;
} else {
  // --- Live play: a fixed-step loop, so the game runs the same on any display. ---
  let last = performance.now();
  let accumulator = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.phase === 'playing') paused = true;
  });
  function loop(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      frame();
      accumulator -= STEP;
    }
    requestAnimationFrame(loop);
  }
  setStatus('NOVA SALVAGE. Press Enter to launch.');
  requestAnimationFrame(loop);
}
