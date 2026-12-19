/**
 * Seedable PRNG (sfc32). The full state is four uint32 words, stored in the World
 * so that a save restores the exact random sequence.
 *
 * Rule: simulation code never calls Math.random. It receives an Rng from the engine
 * (ctx.rng) or forks a sub-stream with rng.fork().
 */

export type RngState = [number, number, number, number];

const UINT32 = 0x1_0000_0000;

/** splitmix32: expands a single seed into well-mixed words. */
function splitmix32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** Normalizes any number (including negatives and floats) to a uint32 seed. */
export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) throw new Error(`Invalid seed: ${seed}`);
  return Math.trunc(seed) >>> 0;
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  private constructor(state: RngState) {
    [this.a, this.b, this.c, this.d] = state.map((v) => v >>> 0) as RngState;
  }

  static fromSeed(seed: number): Rng {
    const mix = splitmix32(normalizeSeed(seed));
    const rng = new Rng([mix(), mix(), mix(), mix()]);
    // Warm-up to decorrelate close seeds.
    for (let i = 0; i < 12; i++) rng.nextUint32();
    return rng;
  }

  static fromState(state: RngState): Rng {
    if (state.length !== 4 || state.some((v) => !Number.isInteger(v))) {
      throw new Error('Invalid RNG state');
    }
    return new Rng(state);
  }

  getState(): RngState {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0];
  }

  /** Raw uint32 in [0, 2^32). */
  nextUint32(): number {
    const t = (((this.a + this.b) >>> 0) + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = (this.b ^ (this.b >>> 9)) >>> 0;
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = ((this.c << 21) | (this.c >>> 11)) >>> 0;
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** Float in [0, 1). */
  float(): number {
    return this.nextUint32() / UINT32;
  }

  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new Error(`Invalid int range [${min}, ${max}]`);
    }
    return min + Math.floor(this.float() * (max - min + 1));
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + this.float() * (max - min);
  }

  /** True with probability p (clamped to [0, 1]). */
  chance(p: number): boolean {
    if (p <= 0) return false;
    if (p >= 1) return true;
    return this.float() < p;
  }

  /** Uniformly picks one element. Throws on empty arrays. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick() on empty array');
    return items[this.int(0, items.length - 1)] as T;
  }

  /**
   * Picks one element with probability proportional to its weight.
   * Non-positive weights are never picked. Throws if no weight is positive.
   * Used by the event engine (M2) and every weighted table.
   */
  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    let total = 0;
    for (const item of items) total += Math.max(0, weightOf(item));
    if (total <= 0) throw new Error('weighted() with no positive weight');
    let roll = this.float() * total;
    for (const item of items) {
      const w = Math.max(0, weightOf(item));
      if (w <= 0) continue;
      if (roll < w) return item;
      roll -= w;
    }
    // Floating point fallback: last positive item.
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i] as T;
      if (weightOf(item) > 0) return item;
    }
    throw new Error('unreachable');
  }

  /** Returns a shuffled copy (Fisher-Yates). The input is not modified. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = out[i] as T;
      out[i] = out[j] as T;
      out[j] = tmp;
    }
    return out;
  }

  /**
   * Creates an independent sub-stream. Advances this generator by 4 draws, so the
   * result is deterministic given the parent state. Use it to isolate a long
   * consumer (e.g. a match simulation) from the main stream.
   *
   * Lifetime: a fork must not outlive the current simulation turn (the hook or
   * command that created it). Its state is not part of the World and is never
   * saved, so keeping it across days would break save/load determinism. Fork
   * again from ctx.rng when needed.
   */
  fork(): Rng {
    const mix = splitmix32(this.nextUint32() ^ this.nextUint32());
    const child = new Rng([mix() ^ this.nextUint32(), mix(), mix() ^ this.nextUint32(), mix()]);
    for (let i = 0; i < 12; i++) child.nextUint32();
    return child;
  }
}
