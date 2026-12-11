/**
 * Deterministic pseudo-random helpers for mock data.
 * A fixed seed means the demo looks identical on every reload and in screenshots.
 */
export function createRandom(seed: number) {
  let state = seed >>> 0;

  // mulberry32
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    float: (min: number, max: number) => min + next() * (max - min),
    int: (min: number, max: number) => Math.floor(min + next() * (max - min + 1)),
    bool: (probability = 0.5) => next() < probability,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
    /** Picks an item using relative weights, e.g. weighted(['a','b'], [3,1]). */
    weighted: <T>(items: readonly T[], weights: readonly number[]): T => {
      const total = weights.reduce((a, b) => a + b, 0);
      let r = next() * total;
      for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    /** Approximately normal noise (Irwin–Hall), centered on 0. */
    noise: (amplitude: number) => (next() + next() + next() - 1.5) * (amplitude / 1.5),
  };
}

export type Random = ReturnType<typeof createRandom>;
