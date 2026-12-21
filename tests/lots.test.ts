import { describe, expect, it } from 'vitest';
import { LOT_SALTS } from '@/core/lots';

describe('lot salts (core/lots.ts)', () => {
  it('every salt is unique across modules', () => {
    const all = Object.values(LOT_SALTS).flatMap((m) => Object.values(m) as string[]);
    expect(new Set(all).size).toBe(all.length);
    for (const s of all) expect(s.length).toBeGreaterThan(0);
  });
});
