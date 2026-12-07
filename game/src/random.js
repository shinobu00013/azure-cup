// A tiny seeded RNG (mulberry32): the same seed always gives the same match, which is
// what the deterministic screenshot scenes need. No Math.random anywhere in the sim.
/** @param {number} seed */
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** @param {number} min @param {number} max */
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** @param {number} n */
    int(n) {
      return Math.floor(this.next() * n);
    },
  };
}
