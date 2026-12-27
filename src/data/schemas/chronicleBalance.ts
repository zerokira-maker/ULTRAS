import { z } from 'zod';

/**
 * Schema of src/data/balance/chronicle.json: text chronicle of the live match
 * (src/sim/football/chronicle.ts) and match-result news (matchNews.ts).
 * Pacing is read by the UI through the chronicle view (never hard-coded there).
 */

const prob = z.number().min(0).max(1);
const weight = z.number().int().min(0).max(3);

export const chronicleBalanceSchema = z.object({
  /** Last N variants of a template family not picked again within a match (capped at variants - 1). */
  variantMemory: z.number().int().min(0),
  /** Goals from this minute on use the "late" family. */
  lateGoalMinute: z.number().int().min(1).max(120),
  pacing: z.object({
    /** Pause after a line shown at 1x speed, indexed by event weight 0-3 (ms). */
    pauseMs: z.tuple([z.number().min(0), z.number().min(0), z.number().min(0), z.number().min(0)]),
    /** Speed label -> divisor. "Instant" is handled by the UI (no pause). */
    speedDivisor: z.record(z.string(), z.number().positive()),
    minPauseMs: z.number().min(0),
  }),
  /** Life-of-the-curva colour lines inserted after filler events. */
  colour: z.object({
    weight,
    eligibleMaxWeight: weight,
    chance: prob,
    /** Minimum number of events between two colour lines. */
    minGap: z.number().int().min(0),
    maxPerMatch: z.number().int().min(0),
    familyWeights: z.object({
      ownChant: z.number().min(0),
      rivalChant: z.number().min(0),
      whistles: z.number().min(0),
      silence: z.number().min(0),
      steward: z.number().min(0),
      tension: z.number().min(0),
      cold: z.number().min(0),
      rain: z.number().min(0),
      heat: z.number().min(0),
      wind: z.number().min(0),
      /** Only with our sector closed and the curva singing outside. */
      outside: z.number().min(0),
    }),
    /** Chant weights change by this share of (barometer - 50). */
    barometerSwing: z.number().min(0),
    /** Barometer value at which chant weights are unchanged. */
    barometerNeutral: z.number().min(0).max(100),
    /** Lower bound of the chant weight multiplier. */
    swingFloor: z.number().min(0),
    /** Extra weight of whistles/silence when the followed club is behind. */
    losingBoost: z.number().min(0),
  }),
  /**
   * How often a woodwork is a post, the crossbar or the angle where they meet (relative weights), in open
   * play and from the spot. Chosen before the phrase, so text, pitch and sound tell the same thing.
   */
  woodwork: z.object({
    open: z.object({ post: z.number().min(0), bar: z.number().min(0), angle: z.number().min(0) }),
    penalty: z.object({ post: z.number().min(0), bar: z.number().min(0) }),
  }),
  /** Rules of the match-result news choice. */
  news: z.object({
    bigMargin: z.number().int().min(2),
    lastMinute: z.number().int().min(60).max(120),
    collapseLead: z.number().int().min(1),
    supportHigh: z.number().min(0).max(100),
    supportLow: z.number().min(0).max(100),
    supportGap: z.number().min(0).max(100),
  }),
  /**
   * Families (without `chronicle.`) whose usual lines speak of our curva: with our sector closed
   * `chronicle.closed.<family>` replaces them.
   */
  closedFamilies: z.array(z.string().min(1)),
  /**
   * Lines (without `chronicle.`) that cannot be told when the away fans are kept out (sim/politics,
   * questura): `ours` tell of our curva, for our away matches; `theirs` of the guests, for our home ones.
   */
  absent: z.object({ ours: z.array(z.string().min(1)), theirs: z.array(z.string().min(1)) }),
});

export type ChronicleBalance = z.infer<typeof chronicleBalanceSchema>;
