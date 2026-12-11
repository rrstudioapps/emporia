import { createRandom } from './random';

describe('createRandom', () => {
  it('is deterministic for a given seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(createRandom(43).next()).not.toBe(seqA[0]);
  });

  it('keeps values inside the requested bounds', () => {
    const rnd = createRandom(7);
    for (let i = 0; i < 500; i++) {
      const n = rnd.int(3, 6);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(6);
      const f = rnd.float(-1, 1);
      expect(f).toBeGreaterThanOrEqual(-1);
      expect(f).toBeLessThan(1);
    }
  });

  it('respects weights in weighted()', () => {
    const rnd = createRandom(1);
    const picks = Array.from({ length: 2000 }, () => rnd.weighted(['a', 'b'], [9, 1]));
    const share = picks.filter((p) => p === 'a').length / picks.length;
    expect(share).toBeGreaterThan(0.85);
    expect(share).toBeLessThan(0.95);
  });
});
