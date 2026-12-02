// NOVA SALVAGE — deterministic randomness.
//
// A small splitmix32 generator: cheap, dependency-free, and fully
// reproducible from its seed, which is what makes the staged screenshots
// and any replay byte-for-byte repeatable. The game never calls
// Math.random for gameplay; every roll goes through one of these.

export class Rng {
  constructor(seed) {
    // Force the seed into an unsigned 32-bit integer; 0 would lock the
    // generator, so it is folded to 1.
    this.state = (seed >>> 0) || 1;
  }

  // Next unsigned 32-bit integer.
  nextUint() {
    this.state = (this.state + 0x9e3779b9) >>> 0;
    let z = this.state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return (z ^ (z >>> 15)) >>> 0;
  }

  // Float in [0, 1).
  next() {
    return this.nextUint() / 4294967296;
  }

  // Float in [lo, hi).
  range(lo, hi) {
    return lo + this.next() * (hi - lo);
  }

  // Integer in [lo, hi] inclusive.
  int(lo, hi) {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  // True with probability p (0..1).
  chance(p) {
    return this.next() < p;
  }

  // Pick one entry from an array.
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  // Pick an index from a weight table (weights need not sum to 1).
  weighted(weights) {
    let total = 0;
    for (const w of weights) total += w;
    let roll = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return i;
    }
    return weights.length - 1;
  }

  // Fisher-Yates shuffle, in place, driven by this generator.
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }
}
