// NOVA SALVAGE — boot, the fixed-step loop and the state machine.
//
// The engine owns the frame: it reads the pad, advances the world in
// 1/120 s steps, drains the world's sound cues, paints, and keeps the
// screen-reader status line in step with the game. Staged screenshot
// scenes (`?shot=...`) freeze the simulation after staging and raise
// `window.__shotReady` once the first frame is painted.

import { VIEW, STEP } from './tune.js';
import { makeWorld, startRun, stepWorld } from './world.js';
import { paintFrame } from './draw.js';
import { stageScene } from './stage.js';
import { Pad } from './keys.js';
import { Sfx } from './sound.js';

const BEST_KEY = 'nova-salvage-best';

function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const n = raw === null ? 0 : parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (_err) {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch (_err) {
    /* best score is cosmetic; a blocked store must not break play */
  }
}

function statusText(world) {
  if (world.phase === 'title') return 'NOVA SALVAGE — press Enter to launch';
  if (world.phase === 'paused') return 'Paused — press P to resume';
  if (world.phase === 'over') {
    return (
      `Game over — Final score ${world.score} · Wave ${world.wave} ` +
      `· Cores ${world.cores} · Best combo x${Math.min(Math.max(world.bestStreak, 1), 5)}`
    );
  }
  return (
    `Score ${world.score} · Wave ${world.wave} ` +
    `· Cores ${world.cores} · Lives ${world.lives}`
  );
}

export function boot() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const ctx = canvas.getContext('2d');
  const pad = new Pad(canvas);
  const sfx = new Sfx();

  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seedParam = parseInt(params.get('seed') || '7', 10);
  const seed = Number.isFinite(seedParam) ? seedParam : 7;

  let world;
  if (shotName) {
    world = stageScene(shotName, seed);
  } else {
    world = makeWorld((Date.now() % 2147483647) || 7);
    world.bestScore = loadBest();
  }

  let lastStatus = '';
  function refreshStatus() {
    const text = statusText(world);
    if (text !== lastStatus) {
      lastStatus = text;
      if (statusEl) statusEl.textContent = text;
    }
  }

  function playCues() {
    for (const cue of world.cues) {
      if (cue === 'shoot') sfx.shoot();
      else if (cue === 'crack') sfx.crack();
      else if (cue === 'blast') sfx.blast();
      else if (cue === 'catch') sfx.catchCore(false);
      else if (cue === 'catchDanger') sfx.catchCore(true);
      else if (cue === 'lose') sfx.loseCore();
      else if (cue === 'power') sfx.powerUp();
      else if (cue === 'shield') sfx.shieldBlock();
      else if (cue === 'hit') sfx.hit();
      else if (cue === 'horn') sfx.waveHorn();
      else if (cue === 'over') sfx.gameOver();
    }
    world.cues.length = 0;
  }

  function handleEdges() {
    sfx.unlock();
    if (pad.tapped('KeyM')) {
      sfx.toggleMute();
    }
    if (world.phase === 'title') {
      if (pad.tapped('Enter') || pad.tapped('Space') || pad.tapped('MouseFire')) {
        startRun(world);
      }
    } else if (world.phase === 'playing') {
      if (pad.tapped('KeyP') || pad.tapped('Escape')) {
        world.phase = 'paused';
      } else if (pad.tapped('KeyR')) {
        startRun(world);
      }
    } else if (world.phase === 'paused') {
      if (pad.tapped('KeyP') || pad.tapped('Escape') || pad.tapped('Enter')) {
        world.phase = 'playing';
      } else if (pad.tapped('KeyR')) {
        startRun(world);
      }
    } else if (world.phase === 'over') {
      if (pad.tapped('KeyR') || pad.tapped('Enter')) {
        world.bestScore = Math.max(world.bestScore, world.score);
        saveBest(world.bestScore);
        startRun(world);
      }
    }
  }

  let last = performance.now();
  let acc = 0;
  let shotSignalled = false;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    handleEdges();

    if (world.phase === 'playing' && !world.frozen) {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 10) {
        const before = world.phase;
        stepWorld(world, pad, STEP);
        acc -= STEP;
        guard += 1;
        if (world.phase !== 'playing') {
          // The run ended mid-frame (game over): bank the best score.
          if (before === 'playing' && world.phase === 'over') {
            world.bestScore = Math.max(world.bestScore, world.score);
            saveBest(world.bestScore);
          }
          acc = 0;
          break;
        }
      }
      if (guard >= 10) acc = 0; // never spiral after a long hitch
      playCues();
    } else if (world.phase === 'over') {
      playCues();
    }

    paintFrame(ctx, world);
    refreshStatus();
    pad.endFrame();

    if (shotName && !shotSignalled) {
      shotSignalled = true;
      window.__shotReady = true;
    }
    requestAnimationFrame(frame);
  }

  // Losing the tab mid-run pauses instead of letting the field play on.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.phase === 'playing') world.phase = 'paused';
  });

  canvas.width = VIEW.w;
  canvas.height = VIEW.h;
  refreshStatus();
  requestAnimationFrame(frame);
}

boot();
