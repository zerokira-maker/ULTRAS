/** Chances and lots shared by the law modules. Lots never consume the RNG stream (core/lots.ts). */
import type { SimContext } from '@/core/system';
import { lot } from '@/sim/football/math';
import type { Roll } from './justice';

/** Pure roller over (seed, date, salt, n): deterministic, no RNG state. */
export function lotRoller(ctx: SimContext, salt: string): Roll {
  let n = 0;
  return () => lot(ctx.world.seed, ctx.world.date, salt, n++);
}

/** Linear chance from a threshold: 0 at `threshold`, `atMax` at 100. */
export function ramp(value: number, threshold: number, atMax: number): number {
  if (value < threshold) return 0;
  return atMax * ((value - threshold) / Math.max(1, 100 - threshold));
}

/** Weighted pick with a lot `u` in [0, 1). Null without candidates. */
export function pickWeighted<T>(items: readonly T[], weight: (item: T) => number, u: number): T | null {
  let left = u * items.reduce((sum, i) => sum + weight(i), 0);
  return items.find((i) => (left -= weight(i)) < 0) ?? items.at(-1) ?? null;
}
