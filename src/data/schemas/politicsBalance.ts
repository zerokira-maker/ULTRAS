import { z } from 'zod';
import { RIVALRY_TYPE_VALUES } from './rivalsBalance';

/**
 * Schema of src/data/balance/politics.json: the measures of the government about the stands
 * (sez. 22.2, src/sim/politics). Not to be confused with `ideology`: no side, party or person here,
 * and nothing in these rules looks at who thinks what.
 *
 * Once a week (`week.day`), in this order:
 *   tension   -= week.decay                         forgetting
 *   fact      with chance facts.chance * climate.facts, one of the matches of the last 7 days
 *             elsewhere had a serious incident: which one by facts.pairs (rivalry of the two
 *             fanbases), what by facts.kinds. News, and tension += facts.kinds[kind].tension
 *   ours      tension += ours.clash / ours.closure for each clash of ours stopped by the police and
 *             each closed sector of the last 7 days
 *   measure   if today a new one is possible (`limits`, `week.months`):
 *             chance = min(chance.max, climate.base + max(0, tension - chance.tensionFrom) * chance.perPoint)
 *
 * A measure: kind by kinds[k].weight[cause], decided `week.noticeDays` before it starts, long
 * `weeks` weeks. The cause is the last fact within `week.causeDays`; without one, the climate.
 * `climate` is drawn once a season.
 */
export const MEASURE_KINDS = ['riskTrips', 'regionTrips', 'fewerSeats', 'fanCard', 'namedTickets', 'harshDaspo', 'zeroPyro', 'tightGates'] as const;
export type MeasureKind = (typeof MEASURE_KINDS)[number];

/** Serious incidents at the match of two other clubs. */
export const FACT_KINDS = ['clash', 'stadium', 'pyro'] as const;
export type FactKind = (typeof FACT_KINDS)[number];

export const MEASURE_CAUSES = [...FACT_KINDS, 'ours', 'climate'] as const;
export type MeasureCause = (typeof MEASURE_CAUSES)[number];

export const CLIMATES = ['calm', 'normal', 'hard'] as const;
export type Climate = (typeof CLIMATES)[number];

const prob = z.number().min(0).max(1);
const factor = z.number().positive();

/** What a measure does to the matches it is about, or (daspo) to everybody while it lasts. Left out = nothing. */
const effectsSchema = z.strictObject({
  /** The away fans stay out when the two fanbases are in one of these relations. */
  bans: z.array(z.enum(RIVALRY_TYPE_VALUES)).default([]),
  /** Factor on the people who can travel. */
  tripShare: prob.default(1),
  /** Factor on the crowd of the home curva. */
  homeShare: prob.default(1),
  /** Factor on the length of a DASPO. */
  daspo: factor.default(1),
  /** Factor on the risk of sanctions and on the attention of pyro in the stand. */
  pyro: factor.default(1),
  /** Factor on the chances that something is stopped, and the curva delayed, at the gates. */
  gate: factor.default(1),
});
export type MeasureEffects = z.infer<typeof effectsSchema>;

const kindSchema = z.strictObject({
  weight: z.record(z.enum(MEASURE_CAUSES), z.number().min(0)),
  /** always: only for the matches played in one region. Otherwise the chance that it is so. */
  regional: z.union([z.literal('always'), prob]),
  weeks: z.strictObject({ min: z.number().int().min(4), max: z.number().int().max(12) }).refine((w) => w.min <= w.max, 'min <= max'),
  effects: effectsSchema,
});

export const politicsBalanceSchema = z.strictObject({
  week: z.strictObject({
    /** 0 = Sunday, as date.ts weekday(). */
    day: z.number().int().min(0).max(6),
    decay: z.number().min(0),
    causeDays: z.number().int().positive(),
    /** Longer than trips.prescriptions.decideDays: nobody finds out on the eve. */
    noticeDays: z.number().int().min(4),
    /** Months in which a measure can be decided. */
    months: z.array(z.number().int().min(1).max(12)).min(1),
  }),
  limits: z.strictObject({
    perSeason: z.number().int().min(0).max(2),
    /** In force or announced. */
    together: z.number().int().min(1).max(2),
    /** Measures with `bans` in a season. */
    bansPerSeason: z.number().int().min(0),
    gapDays: z.number().int().min(0),
  }),
  climate: z.record(z.enum(CLIMATES), z.strictObject({ weight: z.number().positive(), base: prob, facts: z.number().min(0) })),
  chance: z.strictObject({ tensionFrom: z.number().min(0).max(100), perPoint: z.number().min(0), max: prob, /** Factor on the tension once a measure is decided. */ after: prob }),
  facts: z.strictObject({
    chance: prob,
    pairs: z.record(z.enum(RIVALRY_TYPE_VALUES), z.number().min(0)),
    kinds: z.record(z.enum(FACT_KINDS), z.strictObject({ weight: z.number().positive(), tension: z.number().positive() })),
  }),
  ours: z.strictObject({ clash: z.number().min(0), closure: z.number().min(0) }),
  kinds: z.record(z.enum(MEASURE_KINDS), kindSchema),
  /** The screen: how likely a new measure is, by the chance of the week. */
  outlook: z.strictObject({ medium: prob, high: prob }),
  /** Ended measures and facts kept. */
  keep: z.strictObject({ past: z.number().int().positive(), facts: z.number().int().positive() }),
});
export type PoliticsBalance = z.infer<typeof politicsBalanceSchema>;
