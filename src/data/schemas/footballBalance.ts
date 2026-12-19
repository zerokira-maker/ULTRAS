import { z } from 'zod';
import { AREAS } from './world';

/**
 * Schema of src/data/balance/football.json: every number of the football
 * simulation (sim/football). Formulas that use each block are referenced.
 */

const monthDaySchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});
const weekdaySchema = z.number().int().min(0).max(6);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');
const prob = z.number().min(0).max(1);
const rangeSchema = z
  .object({ min: z.number().int(), max: z.number().int() })
  .refine((r) => r.max >= r.min, { message: 'max < min' });
const weightedTimeSchema = z.array(z.object({ time: timeSchema, weight: z.number().positive() })).min(1);

export const POSITIONS = ['GK', 'DF', 'MF', 'FW'] as const;
export const positionSchema = z.enum(POSITIONS);

export const TIEBREAKERS = [
  'headToHeadPoints',
  'headToHeadGoalDifference',
  'goalDifference',
  'goalsFor',
] as const;

export const cupRoundConfigSchema = z.object({
  /** i18n label: football.cupRound.<key>. */
  key: z.string().regex(/^[a-z0-9]+$/),
  /** Clubs entering in this round (best-ranked clubs enter latest). */
  newEntrants: z.number().int().min(0),
  /** Played on the first `weekday` on/after this month/day of the season. */
  date: monthDaySchema,
  weekday: weekdaySchema,
  kickoff: timeSchema,
  /** No home advantage (e.g. the final). */
  neutralVenue: z.boolean().optional(),
});

export const footballBalanceSchema = z.object({
  points: z.object({ win: z.number().int(), draw: z.number().int(), loss: z.number().int() }),
  /** NPC attribute scale (sez. 10: 1-20): character traits, coach quality, wealth. */
  attributeScale: z
    .object({ min: z.number().int(), max: z.number().int() })
    .refine((r) => r.max > r.min, { message: 'max <= min' }),
  /** Applied in order to clubs level on points; a seeded lot decides last (standings.ts). */
  tiebreakers: z.array(z.enum(TIEBREAKERS)),
  /** matchEngine.ts: lambda = baseGoals * exp(strengthFactor * diff / 100 +- homeAdvantage / 2). */
  match: z.object({
    baseGoals: z.number().positive(),
    strengthFactor: z.number().min(0),
    /** Stdev of the per-match strength noise (form of the day). */
    strengthNoise: z.number().min(0),
    /** Strength points per coach quality point above/below 10. */
    coachEffectPerPoint: z.number().min(0),
    maxGoals: z.number().int().min(3),
    /** sez. 16.4: base * (0.5 + IT_home/100) - supportReduction * IT_away/100, capped. */
    homeAdvantage: z.object({
      base: z.number().min(0),
      supportReduction: z.number().min(0),
      cap: z.number().min(0),
    }),
    /** Extra time lambda = 90' lambda * extraTimeFactor. */
    extraTimeFactor: z.number().min(0).max(1),
    penalties: z.object({ kicks: z.number().int().min(1), scoreProbability: prob }),
  }),
  squad: z.object({
    keyFootballers: rangeSchema,
    /** Positions of a new squad, taken in order (first N, cycled); replacements keep the leaver's position. */
    positions: z.array(positionSchema).min(1),
    /** Key footballers are the best of the squad: mean rating = club strength + bonus. */
    keyRatingBonus: z.number(),
    /** Footballer rating bounds (same absolute scale as club strength). */
    ratingRange: rangeSchema,
    ratingSpread: z.number().min(0),
    age: z.object({
      min: z.number().int(),
      max: z.number().int(),
      mean: z.number(),
      stdev: z.number().min(0),
    }),
    development: z.object({
      peakAge: z.number().int(),
      declineAge: z.number().int(),
      growthPerYear: z.number().min(0),
      declinePerYear: z.number().min(0),
      noise: z.number().min(0),
    }),
    retirement: z.object({ fromAge: z.number().int(), chancePerYear: prob, maxAge: z.number().int() }),
    /** Chance per season that a key footballer leaves (sold, released) and is replaced. */
    departureChance: prob,
    /** Share of foreign footballers by tier (index 0 = tier 1). */
    foreignShareByTier: z.array(prob).min(1),
    goalWeights: z.record(positionSchema, z.number().min(0)),
    /** Probability that a goal is credited to one of the key footballers. */
    keyScorerShare: prob,
  }),
  staff: z.object({
    presidentAge: rangeSchema,
    coachAge: rangeSchema,
    coachForeignShare: prob,
    /** NPC character traits ~ N(mean, stdev), clamped to attributeScale. */
    character: z.object({ mean: z.number(), stdev: z.number().min(0) }),
    /** Coach quality (1-20) = strength * perStrength + N(0, noise). */
    coachQualityPerStrength: z.number().min(0),
    coachQualityNoise: z.number().min(0),
  }),
  /** Club objective from its expected rank (strength order) in its table. */
  objectives: z.object({
    titleMaxRank: z.number().int().min(1),
    europeMaxRank: z.number().int().min(1),
    survivalFromBottom: z.number().int().min(0),
  }),
  /** coach.ts: p = min(max, base + perPositionGap * max(0, gap - gapThreshold)) * patience multiplier. */
  coachSacking: z.object({
    seasonEnd: z.object({
      base: prob,
      perPositionGap: z.number().min(0),
      gapThreshold: z.number(),
      max: prob,
    }),
    midSeason: z.object({
      minRoundsPlayed: z.number().int().min(1),
      perPositionGap: z.number().min(0),
      gapThreshold: z.number(),
      max: prob,
    }),
    /** President patience equal to this value gives multiplier 1 (see coach.ts). */
    patienceNeutral: z.number().min(1).max(20),
  }),
  /** season.ts evolveClubStrength. */
  seasonEvolution: z.object({
    /** Long-run strength each tier pulls towards (index 0 = tier 1). */
    tierTargetStrength: z.array(z.number().min(1).max(100)).min(1),
    regression: z.number().min(0).max(1),
    noise: z.number().min(0),
    footballerInfluence: z.number().min(0).max(1),
    promotedBoost: z.number(),
    relegatedPenalty: z.number(),
    min: z.number().min(1),
    max: z.number().max(100),
  }),
  /** Pools of leagues with regroupPoolsByArea: sort by areaOrder, then by (latOrigin - lat) + lonWeight * lon. */
  poolGeography: z.object({
    areaOrder: z.record(z.enum(AREAS), z.number()),
    /** Latitude of the northern reference line: key = (latOrigin - lat) + lonWeight * lon. */
    latOrigin: z.number(),
    lonWeight: z.number(),
  }),
  calendar: z.object({
    weekendDay: weekdaySchema,
    midweekDay: weekdaySchema,
    /** First/last possible round date per tier (months 7-12 = season year, 1-6 = next year). */
    leagueWindows: z
      .array(
        z.object({
          tiers: z.array(z.number().int().min(1)).min(1),
          start: monthDaySchema,
          end: monthDaySchema,
        }),
      )
      .min(1),
    /** Inclusive date ranges without league rounds (winter break, national-team windows). */
    breaks: z.array(
      z.object({ tiers: z.array(z.number().int().min(1)).min(1), from: monthDaySchema, to: monthDaySchema }),
    ),
    kickoffs: z.object({ weekend: weightedTimeSchema, midweek: weightedTimeSchema, eveningFrom: timeSchema }),
    /** Safety horizon (days) for playing leftover matches when a season closes. */
    closeCatchUpDays: z.number().int().min(1),
    playoffs: z.object({
      startOffsetDays: z.number().int().min(1),
      daysBetweenRounds: z.number().int().min(1),
    }),
  }),
  cup: z
    .object({
      homeTeam: z.enum(['higherRanked', 'lowerRanked']),
      rounds: z.array(cupRoundConfigSchema).min(1),
    })
    .superRefine((c, ctx) => {
      // Simulate the bracket size: every round needs an even field; the last leaves one winner.
      let alive = 0;
      c.rounds.forEach((r, i) => {
        alive += r.newEntrants;
        if (alive < 2 || alive % 2 !== 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['rounds', i],
            message: `Round ${r.key} has ${alive} clubs (needs even >= 2)`,
          });
        }
        alive = Math.floor(alive / 2);
      });
      if (alive !== 1)
        ctx.addIssue({ code: 'custom', path: ['rounds'], message: `Cup ends with ${alive} winners` });
      const keys = c.rounds.map((r) => r.key);
      if (new Set(keys).size !== keys.length)
        ctx.addIssue({ code: 'custom', path: ['rounds'], message: 'Duplicate round key' });
    }),
});

export type FootballBalance = z.infer<typeof footballBalanceSchema>;
export type Position = z.infer<typeof positionSchema>;
export type Tiebreaker = (typeof TIEBREAKERS)[number];
export type CupRoundConfig = z.infer<typeof cupRoundConfigSchema>;
export type MonthDay = z.infer<typeof monthDaySchema>;

/** Total clubs entering the cup. */
export function cupSize(c: FootballBalance['cup']): number {
  return c.rounds.reduce((acc, r) => acc + r.newEntrants, 0);
}
