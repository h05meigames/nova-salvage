// The wave director: what each wave throws, and when. A wave is a shuffled
// queue of debris kinds; the director feeds them in one at a time on a timer
// that tightens as the waves go on. It knows nothing about drawing or input —
// only the queue.
import { FIELD, WAVE } from './config.js';
import { float, pick } from './random.js';

export function makeDirector(rng) {
  let queue = [];
  let spawnTimer = 0;
  let interval = WAVE.intervalStart;
  let spawnFn = null;

  function startWave(wave) {
    const count = WAVE.baseCount + (wave - 1) * WAVE.perWave;
    const mix = WAVE.kinds(wave);
    queue = [];
    for (let i = 0; i < count; i += 1) queue.push(pick(rng, mix));
    // Shuffle, so one kind never arrives in a clump.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    interval = Math.max(WAVE.intervalMin, WAVE.intervalStart - (wave - 1) * WAVE.intervalPerWave);
    spawnTimer = 0.6;
  }

  return {
    /** The world hands the director its spawn function once, at boot. */
    bind(fn) {
      spawnFn = fn;
    },
    startWave,
    /** Feed the queue; `attract` keeps the title screen busy without counting a wave. */
    update(dt, attract) {
      if (attract) {
        // Title screen: a slow, harmless drift of shards for the backdrop.
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = 1.6;
          if (spawnFn) spawnFn('shard', float(rng, 60, FIELD.width - 60), -40);
        }
        return;
      }
      if (queue.length === 0) return;
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = interval * float(rng, 0.75, 1.25);
        const kind = queue.shift();
        if (spawnFn) spawnFn(kind, float(rng, 60, FIELD.width - 60), -40);
      }
    },
    /** How many debris are still queued for this wave. */
    get remaining() {
      return queue.length;
    },
  };
}
