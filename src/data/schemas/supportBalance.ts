import { z } from 'zod';

/**
 * Schema of src/data/balance/support.json: support index (IT) and live
 * barometer (sez. 16.4), used by src/sim/support.
 *
 *   IT = w.presence * presence + w.vocal * vocal + w.coordination * coordination
 *      + w.choreography * choreography + w.morale * morale + w.flags * flags   (terms 0-1, weights in IT points)
 *      + weather + moment                                        (signed IT points)
 *   clamped to 0-100.
 * Flags, drums and megaphones count only as far as a group brings them (equipmentBalance.ts): they put a limit
 * on its flag wavers, its drummers and its chant leader, they add nothing by themselves.
 */

const prob = z.number().min(0).max(1);
const attr = z.number().min(1).max(20);

export const supportBalanceSchema = z.object({
  /** w1..w5 of sez. 16.4, in IT points (a term at 1 adds its full weight). */
  weights: z.object({
    presence: z.number().min(0),
    vocal: z.number().min(0),
    coordination: z.number().min(0),
    choreography: z.number().min(0),
    morale: z.number().min(0),
    /** Followed curva only: the aggregate curvas have no flag wavers to count. */
    flags: z.number().min(0),
  }),
  presence: z.object({
    /** Headcount that gives presence = 1 for a home curva, by tier of the club (index 0 = tier 1). */
    referenceByTier: z.array(z.number().positive()).min(1),
    /** Away sector reference = home reference * awayReferenceShare. */
    awayReferenceShare: prob,
    /**
     * Detailed member: P(present) = availability / 100 * (passionBase + passion * passionPerPoint),
     * 0 if injured, ill or under DASPO.
     */
    passionBase: z.number().min(0),
    passionPerPoint: z.number().min(0),
    /** Card holders without a Member record (Group.baseMembers). */
    baseTurnout: prob,
    /**
     * Members of aggregate groups (other clubs). Lower than baseTurnout because aggregate
     * sizes (balance group.generation.aggregate) run larger than the followed curva's records.
     */
    aggregateTurnout: prob,
    /** Away travel: turnout = clamp(awayBase * exp(-km / awayDecayKm), awayMin, 1). */
    awayBase: prob,
    awayDecayKm: z.number().positive(),
    awayMin: prob,
    /** Neutral venue (cup final): both sides travel with this turnout. */
    neutralTurnout: prob,
  }),
  /** Followed curva: mean(Voice, Stamina) of the present members; aggregate curvas: estimate below. */
  vocal: z.object({
    /** Aggregate estimate (1-20) = base + (respect - 50) * perRespect. */
    aggregateBase: attr,
    aggregatePerRespect: z.number().min(0),
  }),
  coordination: z.object({
    /** First role with a present holder leads the chants (hegemon group first). Role ids of content/roles.json. */
    leaderRoles: z.array(z.string().min(1)).min(1),
    drummerRoles: z.array(z.string().min(1)).min(1),
    /** coordination = leaderShare * leader + (1 - leaderShare) * drums * min(1, drummers / drummersNeeded). */
    leaderShare: prob,
    drummersNeeded: z.number().int().min(1),
    /** Leader term without any chant leader present (0-1). */
    noLeader: prob,
    /** Share of a chant leader's value whose group brought no megaphone. */
    noMegaphone: prob,
    /** Aggregate estimate (0-1) = base + (respect - 50) * perRespect. */
    aggregateBase: prob,
    aggregatePerRespect: z.number().min(0),
  }),
  morale: z.object({
    /** Aggregate curvas (0-100). */
    aggregate: z.number().min(0).max(100),
  }),
  /** flags = skill of the flag wavers (0-1) * min(1, flags waved / needed) * weather, over the whole curva. */
  flags: z.object({ waverRoles: z.array(z.string().min(1)).min(1), needed: z.number().int().min(1) }),
  /** Live barometer (sim/support/barometer.ts), updated every simulated minute. */
  live: z.object({
    /** Fraction of the gap to the target closed each minute. */
    relaxPerMinute: prob,
    /** Instant jumps on a goal (IT points). */
    goalFor: z.number(),
    goalAgainst: z.number(),
    /** Moment modifier (target): perGoalLead * lead or perGoalDeficit * deficit, clamped to +-momentCap. */
    perGoalLead: z.number(),
    perGoalDeficit: z.number(),
    momentCap: z.number().min(0),
    /** From lateMinute, a level or one-goal game adds lateCloseBoost. */
    lateMinute: z.number().int().min(1),
    lateCloseBoost: z.number(),
    energy: z.object({
      start: z.number().min(0).max(100),
      /** Per minute: energy -= decayPerMinute * (0.5 + level / 200) - regenPerMinute. */
      decayPerMinute: z.number().min(0),
      regenPerMinute: z.number().min(0),
      /** Target -= fatigueWeight * (100 - energy). */
      fatigueWeight: z.number().min(0),
    }),
    /** A crowd event is emitted when the barometer moves by this much since the last one. */
    crowdEventDelta: z.number().positive(),
  }),
});

export type SupportBalance = z.infer<typeof supportBalanceSchema>;
