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
  /**
   * matchEngine.ts: goal rate per 90' = baseGoals * exp(strengthFactor * diff / 100 +- homeAdvantage / 2),
   * spread minute by minute by liveEngine.ts (block `liveMatch`).
   */
  match: z.object({
    baseGoals: z.number().positive(),
    strengthFactor: z.number().min(0),
    /** Stdev of the per-match strength noise (form of the day). */
    strengthNoise: z.number().min(0),
    /** Strength points per coach quality point above/below 10. */
    coachEffectPerPoint: z.number().min(0),
    /** Goals per team cap (further goals become saved shots). */
    maxGoals: z.number().int().min(3),
    /** sez. 16.4: base * (0.5 + IT_home/100) - supportReduction * IT_away/100, capped. */
    homeAdvantage: z.object({
      base: z.number().min(0),
      supportReduction: z.number().min(0),
      cap: z.number().min(0),
    }),
    /** Extra time lambda = 90' lambda * extraTimeFactor. */
    extraTimeFactor: z.number().min(0).max(1),
    penalties: z.object({
      kicks: z.number().int().min(1),
      scoreProbability: prob,
      /** Max sudden-death rounds; then the home side is awarded the shoot-out (never reached in practice). */
      suddenDeathCap: z.number().int().min(1),
    }),
  }),
  /**
   * Event engine (liveEngine.ts), minute by minute. Goal rates come from `match`
   * (expectedGoals per 90', homeAdvantage from the live barometers); this block
   * turns them into shots, set pieces, fouls and cards. Per-match counts are
   * converted to per-minute probabilities (count / 90).
   *   r            = goal rate / base goal rate (team quality of the minute)
   *   shots/min    = shots.perTeamPerMatch / 90 * r^shots.elasticity
   *   P(goal|shot) = goal rate / shots per minute
   */
  liveMatch: z.object({
    /** Added minutes, drawn at kickoff. */
    stoppage: z.object({ firstHalf: rangeSchema, secondHalf: rangeSchema, extraTimeHalf: rangeSchema }),
    shots: z.object({
      perTeamPerMatch: z.number().positive(),
      /** 0 = shot count independent of quality (all quality in conversion), 1 = conversion constant. */
      elasticity: z.number().min(0).max(1),
      /** Safety cap on P(goal | shot). */
      maxConversion: prob,
    }),
    /** Relative weights of the non-goal outcomes of a shot. */
    shotOutcome: z.object({
      saved: z.number().min(0),
      woodwork: z.number().min(0),
      blocked: z.number().min(0),
      off: z.number().min(0),
    }),
    /** Goal rate multipliers by score: trailing side pushes, leading side sits back (scaled by minute / 90). */
    gameState: z.object({ trailingBoost: z.number().min(0), leadingDamp: z.number().min(0).max(1) }),
    /** Goal rate * (1 + lateGoalSlope * (minute / 90 - 0.5)): more goals late on. */
    lateGoalSlope: z.number().min(-1).max(1),
    /** Home share of possession = 0.5 + perStrengthDiff * diff / 100 (+- trailingShift), clamped. */
    possession: z.object({
      perStrengthDiff: z.number().min(0),
      trailingShift: z.number().min(0),
      min: prob,
      max: prob,
    }),
    /** Events per match (both teams), excluding shots and goals. */
    /** At most one per minute: the counts must add up to <= 90. */
    perMatch: z
      .object({
        fouls: z.number().min(0),
        corners: z.number().min(0),
        offsides: z.number().min(0),
        attacks: z.number().min(0),
        /** Balls won back: like an attack, they leave a chance open for the next minute. */
        recoveries: z.number().min(0),
        penalties: z.number().min(0),
        /** Filler "possession" notes for the chronicle (no effect on the result). */
        possessionNotes: z.number().min(0),
      })
      .refine((p) => Object.values(p).reduce((a, b) => a + b, 0) <= 90, { message: 'perMatch total > 90' }),
    /** Foul side tilt: P(home commits) = 0.5 + foulTilt * (0.5 - home attacking share). */
    foulTilt: z.number().min(0).max(1),
    penaltyScore: prob,
    /** Penalty miss outcomes (relative weights). */
    penaltyMiss: z.object({ saved: z.number().min(0), woodwork: z.number().min(0), off: z.number().min(0) }),
    /** Chance that a shot is preceded by a key pass event; key passes by key footballers become assists. */
    keyPassBeforeShot: prob,
    keyPasserShare: prob,
    assistWeights: z.record(positionSchema, z.number().min(0)),
    recoveryWeights: z.record(positionSchema, z.number().min(0)),
    /** What a minute leaves open for the next one: shot rate factors, and how often a stopped shot is a corner. */
    chain: z.object({
      boost: z.object({ corner: z.number().min(1), recovery: z.number().min(1), attack: z.number().min(1) }),
      /** Shot rate factor when nothing was left open (keeps the total). */
      otherwise: prob,
      cornerAfterShot: prob,
    }),
    /** Inertia (flow.ts), on a scale from -1 to 1. */
    flow: z.object({
      /** Share left after a minute. */
      keep: prob,
      push: z.object({
        goal: prob,
        shot: prob,
        onTarget: prob,
        corner: prob,
        attack: prob,
        recovery: prob,
        /** To the other side: a sending off, a missed penalty. */
        red: prob,
        miss: prob,
      }),
      /** Goal rate factor = exp(+-goalRate * flow); share of possession at full flow. */
      goalRate: z.number().min(0).max(1),
      possession: prob,
      /** A spell of pressure starts and ends here; from `siegeFrom` on, for who needs a goal, it is a siege. */
      spellAt: prob,
      spellOver: prob,
      siegeFrom: z.number().int().min(1),
      /** A goal scored with this much flow against. */
      againstAt: prob,
      /** What the curva can do: per point of barometer, at most per action, and how far it gets alone. */
      curva: z.object({ perPoint: prob, perAction: prob, cap: prob, felt: prob }),
    }),
    /** Legs, substitutions and injuries (bench.ts). */
    bench: z.object({
      legs: z.object({
        perMinute: z.number().min(0),
        /** Extra load of who is behind, and per man missing. */
        chasing: z.number().min(0),
        shortHanded: z.number().min(0),
        /** Given back by a fresh footballer. */
        relief: z.number().min(0),
        strengthPerPoint: z.number().min(0),
      }),
      subs: z.object({
        max: z.number().int().min(0),
        from: z.number().int().min(1),
        attackFrom: z.number().int().min(1),
        coverFrom: z.number().int().min(1),
        /** Chance per minute = changes left / minutes left (at least minTime) * pace, up to maxChance; behind, times hurry. */
        minTime: z.number().int().min(1),
        pace: z.number().min(0),
        maxChance: prob,
        hurry: z.number().min(1),
        bookedFactor: z.number().min(1),
        out: z.object({
          attack: z.record(positionSchema, z.number().min(0)),
          cover: z.record(positionSchema, z.number().min(0)),
          fresh: z.record(positionSchema, z.number().min(0)),
        }),
        /** Goal rate per step of stance, own and against. */
        stanceMax: z.number().int().min(0),
        stanceOwn: prob,
        stanceAgainst: prob,
      }),
      injuriesPerMatch: z.number().min(0),
      keeperInjury: prob,
    }),
    ownGoalShare: prob,
    cards: z.object({
      yellowPerFoul: prob,
      redPerFoul: prob,
      /** Share of cards shown to a key footballer (the rest: anonymous squad footballers). */
      keyFootballerShare: prob,
      /** Foul weight of an already booked footballer (1 = as careless as before the booking). */
      bookedFoulFactor: prob,
      weights: z.record(positionSchema, z.number().min(0)),
    }),
    /** Strength points lost per red card for the rest of the match. */
    redCardStrengthPenalty: z.number().min(0),
    /** Followed-club match reports kept in world.matchReports (newest last). */
    keepReports: z.number().int().min(1),
    /** Barometer trace sample interval (minutes) in detailed matches. */
    traceEvery: z.number().int().min(1),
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
