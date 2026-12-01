// A small seeded generator (mulberry32) and the helpers the game rolls with.
// The world owns one instance; live play seeds it from the clock, and the
// screenshot scenes seed it with a fixed number, so the same seed always
// stages the same frame.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole number in [min, max], both ends included. */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Decimal in [min, max). */
export function float(rng, min, max) {
  return min + rng() * (max - min);
}

/** One element of `items`, each equally likely. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** True with probability `p` (0..1). */
export function chance(rng, p) {
  return rng() < p;
}
