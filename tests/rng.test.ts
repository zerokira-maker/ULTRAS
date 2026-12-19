import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';

const draw = (rng: Rng, n: number) => Array.from({ length: n }, () => rng.nextUint32());

describe('Rng (sfc32)', () => {
  it('is deterministic for a seed', () => {
    expect(draw(Rng.fromSeed(42), 100)).toEqual(draw(Rng.fromSeed(42), 100));
  });

  it('differs across close seeds', () => {
    expect(draw(Rng.fromSeed(1), 10)).not.toEqual(draw(Rng.fromSeed(2), 10));
  });

  it('restores the exact sequence from a saved state', () => {
    const rng = Rng.fromSeed(7);
    draw(rng, 37);
    const state = rng.getState();
    const expected = draw(rng, 50);
    const restored = Rng.fromState(JSON.parse(JSON.stringify(state)));
    expect(draw(restored, 50)).toEqual(expected);
  });

  it('state is four uint32 words', () => {
    const state = Rng.fromSeed(-5.7).getState();
    expect(state).toHaveLength(4);
    for (const v of state) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('int stays in bounds and covers the range', () => {
    const rng = Rng.fromSeed(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = rng.int(-2, 3);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThanOrEqual(3);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
    expect(() => rng.int(5, 1)).toThrow();
  });

  it('float is in [0,1) with a plausible mean', () => {
    const rng = Rng.fromSeed(11);
    let sum = 0;
    for (let i = 0; i < 10000; i++) {
      const f = rng.float();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      sum += f;
    }
    expect(sum / 10000).toBeCloseTo(0.5, 1);
  });

  it('chance handles edges', () => {
    const rng = Rng.fromSeed(5);
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
    let hits = 0;
    for (let i = 0; i < 10000; i++) if (rng.chance(0.3)) hits++;
    expect(hits / 10000).toBeGreaterThan(0.27);
    expect(hits / 10000).toBeLessThan(0.33);
  });

  it('pick, shuffle and weighted are deterministic', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const a = Rng.fromSeed(9);
    const b = Rng.fromSeed(9);
    expect(a.pick(items)).toBe(b.pick(items));
    const shuffled = a.shuffle(items);
    expect(shuffled).toEqual(b.shuffle(items));
    expect([...shuffled].sort()).toEqual(items);
    expect(items).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(() => a.pick([])).toThrow();
  });

  it('weighted respects weights and skips zero weights', () => {
    const rng = Rng.fromSeed(21);
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    const weights: Record<string, number> = { a: 1, b: 3, c: 0 };
    for (let i = 0; i < 8000; i++) {
      const k = rng.weighted(['a', 'b', 'c'], (x) => weights[x] ?? 0);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    expect(counts.c).toBe(0);
    expect((counts.b ?? 0) / (counts.a ?? 1)).toBeGreaterThan(2.6);
    expect((counts.b ?? 0) / (counts.a ?? 1)).toBeLessThan(3.4);
    expect(() => rng.weighted(['x'], () => 0)).toThrow();
  });

  it('fork is deterministic and independent from the parent', () => {
    const p1 = Rng.fromSeed(100);
    const p2 = Rng.fromSeed(100);
    const c1 = p1.fork();
    const c2 = p2.fork();
    expect(draw(c1, 20)).toEqual(draw(c2, 20));
    expect(draw(p1, 20)).toEqual(draw(p2, 20));
    const p3 = Rng.fromSeed(100);
    const c3 = p3.fork();
    expect(draw(c3, 20)).not.toEqual(draw(p3, 20));
  });
});
