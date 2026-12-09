/**
 * Seeded pseudo-random numbers (mulberry32), so effects, AI and spawns are reproducible.
 */

/**
 * @param {number} seed 32-bit integer
 * @returns {{ next: () => number, range: (a: number, b: number) => number }} next() in [0, 1)
 */
export function createRng(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a, b) => a + (b - a) * next() };
}
