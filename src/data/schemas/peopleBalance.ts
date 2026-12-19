import { z } from 'zod';
import { idSchema, percentSchema } from './common';
import { attributeKeySchema, ideologySchema, MATCH_SLOTS } from './people';

/**
 * Balance schemas for M2 (protagonist, members, career, events, texts, ideology).
 * Files: src/data/balance/{career,members,events,text,ideology}.json.
 */

const minMax = z
  .object({ min: z.number(), max: z.number() })
  .refine((r) => r.max >= r.min, { message: 'max must be >= min' });
const meanStdev = z.object({ mean: z.number(), stdev: z.number().min(0) });
const practiceMap = z.partialRecord(attributeKeySchema, z.number().min(0));
const byLevel = <T extends z.ZodType>(item: T) => z.array(item).length(6);

/* ------------------------------------------------------------------- career */

export const occupationSchema = z.object({
  /** Monthly net income (euro), drawn once at hire. */
  salary: minMax,
  /** Living costs taken from personal money at month end. */
  monthlyExpenses: z.number().min(0),
  /** % chance of being free for a match in each slot (sez. 9.3). */
  availability: z.record(z.enum(MATCH_SLOTS), percentSchema),
  startingStanding: percentSchema,
  /** jobStanding lost when a match overlaps work/study and the protagonist goes anyway. */
  absencePenalty: z.number().min(0),
  standingRecoveryPerMonth: z.number().min(0),
  /** Job lost when jobStanding drops below this (0 = never). */
  firedBelow: percentSchema,
  /** Occupation after being fired/expelled (null = keep). */
  afterFired: idSchema.nullable(),
  ageRange: minMax,
});

export const standPositionSchema = z.object({
  inCurva: z.boolean(),
  /** Per attended match. */
  respect: z.number(),
  relation: z.number(),
  heat: z.number(),
  practice: practiceMap,
});

export const careerBalanceSchema = z.object({
  protagonist: z.object({
    defaultAge: z.number().int(),
    age: minMax,
    startingMoney: z.number().int().min(0),
    startingRespect: percentSchema,
    startingMorale: percentSchema,
    startingCondition: percentSchema,
    attributes: meanStdev,
    hidden: meanStdev,
    defaultOccupation: idSchema,
    defaultIdeology: ideologySchema,
    personalLife: z.object({ partnerSatisfaction: percentSchema, familyPressure: percentSchema }),
  }),
  /** Availability for a match slot = occupation.availability[slot] - familyPressure * factor. */
  familyPressureAvailabilityFactor: z.number().min(0),
  occupations: z.record(idSchema, occupationSchema),
  /** sez. 9.2: score = sum(weight_i * term_i), every term normalized to 0-100. */
  candidacy: z.object({
    weights: z.object({
      respect: z.number().min(0),
      attributes: z.number().min(0),
      seniority: z.number().min(0),
      relation: z.number().min(0),
      attendance: z.number().min(0),
    }),
    seniorityCapYears: z.number().positive(),
    attendanceCap: z.number().positive(),
    /** Minimum score per role level 0-5. */
    thresholdByLevel: byLevel(z.number()),
    /** +/- uniform noise of the decider's judgement. */
    noise: z.number().min(0),
    /** Applications are evaluated at the first week end after this many days. */
    evaluationDelayDays: z.number().int().min(0),
    reapplyCooldownDays: z.number().int().min(0),
    /** Highest role level the protagonist can apply for (M2: 1, raised by M3). */
    maxApplicableLevel: z.number().int().min(0).max(5),
  }),
  level0: z.object({
    curvaFanMinCurvaMatches: z.number().int().min(0),
    sympathizerMinHubVisits: z.number().int().min(0),
    sympathizerMinContactRelation: z.number(),
  }),
  seasonTicket: z.object({
    priceByTier: z.array(z.number().min(0)).min(1),
    months: z.array(z.number().int()),
  }),
  matchTicket: z.object({
    homePriceByTier: z.array(z.number().min(0)).min(1),
    awayBase: z.number().min(0),
    awayPerKm: z.number().min(0),
  }),
  standPositions: z.record(idSchema, standPositionSchema),
  defaultStandPosition: idSchema,
  attendance: z.object({
    awayRespectBonus: z.number(),
    membersMet: minMax,
    morale: z.object({ win: z.number(), draw: z.number(), loss: z.number() }),
    absentMorale: z.object({ win: z.number(), draw: z.number(), loss: z.number() }),
  }),
  hub: z.object({
    cost: z.number().min(0),
    membersMet: minMax,
    relationGain: minMax,
    practice: practiceMap,
  }),
  tasks: z.object({
    assignChancePerDay: z.number().min(0).max(1),
    maxActive: z.number().int().min(0),
    ignoredPenalty: z.object({ respect: z.number(), relation: z.number() }),
    declinePenalty: z.object({ respect: z.number(), relation: z.number() }),
    historyLimit: z.number().int().min(0),
  }),
  growth: z.object({
    /** xp needed for +1 = base + perPoint * current value. */
    xpPerPoint: z.object({ base: z.number().positive(), perPoint: z.number().min(0) }),
    /** First entry whose maxAge >= age applies; the last one should have a high maxAge. */
    ageFactors: z.array(z.object({ maxAge: z.number(), factor: z.number().min(0) })).min(1),
    /** Weekly xp to each key attribute of the primary role. */
    dutyPracticePerWeek: z.number().min(0),
  }),
});

/* ------------------------------------------------------------------ members */

export const membersBalanceSchema = z.object({
  attributes: z.object({
    mean: z.number(),
    stdev: z.number().min(0),
    /** Added to the key attributes of the member's roles. */
    roleKeyBonus: z.number(),
    /** Added to every attribute per role level. */
    levelBonus: z.number(),
  }),
  hidden: meanStdev,
  ageByLevel: byLevel(minMax),
  respectByLevel: byLevel(percentSchema),
  respectNoise: z.number().min(0),
  femaleShare: z.number().min(0).max(1),
  /** Initial relation protagonist <-> each NPC. */
  startingRelation: meanStdev,
  startingMorale: percentSchema,
  minimalGroup: z.object({
    composition: z.array(z.object({ role: idSchema, count: z.number().int().min(1) })).min(1),
    stats: z.object({
      respect: percentSchema,
      reputation: percentSchema,
      publicImage: percentSchema,
      cohesion: percentSchema,
      heat: percentSchema,
    }),
    foundedYearsAgo: minMax,
    hasHq: z.boolean(),
  }),
});

/* ------------------------------------------------------------------- events */

export const eventsBalanceSchema = z.object({
  pace: z.object({
    /** Chance that a random (non-forced) event fires in the morning / evening pass. */
    morningChance: z.number().min(0).max(1),
    eveningChance: z.number().min(0).max(1),
    /** Added to both chances on the followed club's matchdays. */
    matchdayBonus: z.number().min(0).max(1),
    maxRandomPerDay: z.number().int().min(0),
    maxForcedPerPass: z.number().int().min(0),
  }),
  /**
   * Quiet start: during the first N days of a career (days since career.startedOn)
   * the morning/evening passes fire only events with `allowEarly: true`.
   * Chained events and events triggered from code are never held back.
   */
  noEventsDays: z.number().int().min(0),
  defaultCooldownDays: z.number().int().min(0),
  /** No new decision event while this many are pending. */
  maxPendingDecisions: z.number().int().min(1),
  decisionExpiryDays: z.number().int().min(1),
  /** Attribute checks: p = 1 / (1 + exp(-slope * (avg + modifier - difficulty))), clamped. */
  check: z.object({
    slope: z.number().positive(),
    minChance: z.number().min(0).max(1),
    maxChance: z.number().min(0).max(1),
    /** xp given to every attribute of a check. */
    practiceXp: z.number().min(0),
    /** UI hint of a check's success chance: >= high -> 'high', >= medium -> 'medium', else 'low'. */
    hintThresholds: z.object({ medium: z.number().min(0).max(1), high: z.number().min(0).max(1) }),
  }),
});

/* --------------------------------------------------------------------- text */

export const textBalanceSchema = z.object({
  /** Last N variants of a key that are not picked again (capped at variants - 1). */
  antiRepetitionMemory: z.number().int().min(0),
  maxNews: z.number().int().min(10),
});

/* ----------------------------------------------------------------- ideology */

export const ideologyBalanceSchema = z.object({
  /** Accumulated shift needed to move the protagonist's axis by one step. */
  axisShiftThreshold: z.number().positive(),
});

export type CareerBalance = z.infer<typeof careerBalanceSchema>;
export type Occupation = z.infer<typeof occupationSchema>;
export type StandPosition = z.infer<typeof standPositionSchema>;
export type MembersBalance = z.infer<typeof membersBalanceSchema>;
export type EventsBalance = z.infer<typeof eventsBalanceSchema>;
export type TextBalance = z.infer<typeof textBalanceSchema>;
export type IdeologyBalance = z.infer<typeof ideologyBalanceSchema>;
