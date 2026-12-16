import { describe, expect, it } from 'vitest';
import { SeededRNG } from '../sim/core/rng';

describe('SeededRNG (mulberry32)', () => {
  it('produces identical sequences for the same seed across next, range, and int', () => {
    const a = new SeededRNG(424242);
    const b = new SeededRNG(424242);

    const seqA = Array.from({ length: 50 }, (_, idx) => {
      if (idx % 3 === 0) return a.next();
      if (idx % 3 === 1) return a.range(-10.5, 25.75);
      return a.int(1, 100);
    });

    const seqB = Array.from({ length: 50 }, (_, idx) => {
      if (idx % 3 === 0) return b.next();
      if (idx % 3 === 1) return b.range(-10.5, 25.75);
      return b.int(1, 100);
    });

    expect(seqA).toEqual(seqB);
  });

  it('produces diverging sequences for different seeds', () => {
    const a = new SeededRNG(1337);
    const b = new SeededRNG(7331);

    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());

    expect(seqA).not.toEqual(seqB);
  });

  it('respects bounds for next(), range(), and inclusive int()', () => {
    const rng = new SeededRNG(987654321);

    for (let i = 0; i < 200; i += 1) {
      const n = rng.next();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);

      const r = rng.range(2.5, 5.5);
      expect(r).toBeGreaterThanOrEqual(2.5);
      expect(r).toBeLessThan(5.5);

      const k = rng.int(3, 7);
      expect(Number.isInteger(k)).toBe(true);
      expect(k).toBeGreaterThanOrEqual(3);
      expect(k).toBeLessThanOrEqual(7);

      expect(rng.int(4, 4)).toBe(4);
    }
  });
});
