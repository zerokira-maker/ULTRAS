/** Small numeric helpers for the football simulation. All randomness comes from an engine Rng. */
import { cyrb53 } from '@/core/hash';
import type { Rng } from '@/core/rng';

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** One decimal, avoids -0 (JSON-stable). */
export function round1(v: number): number {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? 0 : r;
}

/** Standard normal draw (Box-Muller), scaled. Consumes two floats. */
export function normal(rng: Rng, mean = 0, sd = 1): number {
  const u = 1 - rng.float(); // (0, 1]
  const v = rng.float();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Poisson draw (Knuth), capped at `max`. Fine for the small lambdas of football. */
export function poisson(rng: Rng, lambda: number, max: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = rng.float();
  while (p > limit && k < max) {
    k += 1;
    p *= rng.float();
  }
  return k;
}

/**
 * Deterministic "lot" (sorteggio) in [0, 1) that consumes no RNG state, so read
 * queries (standings) can break ties without mutating the World.
 */
export function lot(...parts: (string | number)[]): number {
  return parseInt(cyrb53(parts.join('|')).slice(-8), 16) / 0x1_0000_0000;
}

/** Smallest power of two >= n (n >= 1). */
export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}
