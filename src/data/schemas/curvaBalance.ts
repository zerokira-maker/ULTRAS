import { z } from 'zod';

/**
 * Schema of src/data/balance/curva.json (sez. 9.1, 13): how the groups of a curva live without us
 * and what the curva decides together. Relations and hegemony margin stay in group.json `curva`.
 * All draws are lots, except the people of a new group (engine RNG).
 *
 * `phases`: every NPC group of the followed curva (all but the protagonist's own or frequented one)
 * goes through phases of `months` length: rise, steady, fall, each with a cause read from the facts.
 *   anchor(g)   = anchor.base + anchor.perShare * share of the group in the size of its curva
 *   weight      = weights[kind] * exp(+-(anchor - respect) / pull)       (+ rise, - fall, steady: 1)
 *                 * (1 + facts * strongest fact of that kind, 0-1)       (facts: sim/curva/phases.ts)
 *                 * exp(+-(1/n - share) * crowd)                          (+ rise, - fall)
 *   fact        = (raw - from) / (to - from), 0-1, with the `factRanges` of the raw value; weakLeader,
 *                 quarrels = 1 - captain, unity. A typical group is around 0.5 in all of them.
 *   every month end: respect += respect[kind], reputation += reputation[kind], size *= 1 + size[kind]
 *   (size moves the people without a record; records come and go with the group system)
 * The respect of these groups has no other drift (group.json drift.respect is for the protagonist's).
 *
 * `aggregate`: the fanbases of the other clubs take one step in each of `months`: rise / steady /
 * fall with the same weights (facts: 0), respect +- respect, reputation +- reputation, size *= 1 +- size.
 *
 * `contest`: followed curva only. When the strongest challenger is within `range` of the hegemon and
 * they are not allies:  k = 1 - gap / range;  hegemon respect -= hegemonLoss * k,
 * challenger respect += challengerGain * k, every month. The protagonist's group is no exception.
 *
 * `lifecycle`: births (month end of births.months, by lot, chance by number of active groups, index
 * = groups, last value for more; never above maxGroups), endings (a falling NPC group below minSize
 * or minRespect, chance a month; never below minGroups). A group that ends merges with the group it
 * gets on best with, when their relation is >= merge.minRelation, else it is dissolved.
 *
 * `common`: decisions of the whole curva for the next match (sim/curva/table.ts). One a match.
 *   u(leader) = base[kind] + relation * curva relation with the proposer's group / 100
 *             + personal * relation(leader, proposer) / 100
 *             + skill * (mean(negotiation, charisma) of the proposer - 10) / 10
 *             + spokesperson (the proposer holds the role)
 *             + protestAnger * (- club relation of the leader's group) / 100      (protest only)
 *             + U(-noise, noise)                                                  >= 0: yes
 *   heads are counted, one for each group, the proposer's group votes yes; on a tie the hegemon's
 *   ballot decides. Groups in open conflict with the proposer's group are never in: they do not vote.
 *   share = size of the groups that take part (ours included) / size of the curva, 0-1
 *
 * `npc` (in common): an NPC hegemon proposes from leadDays before the match, once in each month drawn; the
 *   protagonist who leads another group has voteDays to answer (never later than closeDays before it).
 *
 * `mediation`: P = 1 / (1 + exp(-slope * s)), s = base + skill * (as above) + personal * mean relation
 *   of the mediator with the two leaders / 100 + capo (when he is capo ultras) - grudge * grudge / 100
 *
 * `bond` (CurvaRelation.bond, 0-max): what the groups of a pair did together. It raises the monthly
 * target of their relation (group.json curva.relations) and fades by `decay` a month.
 *
 * `confirmation`: every June the other groups confirm the protagonist as spokesperson / capo ultras.
 *   u(leader) = base + relation, personal, skill as in `common`; heads, on a tie he stays.
 */

const num = z.number();
const prob = z.number().min(0).max(1);
const months = z.array(z.number().int().min(1).max(12)).min(1);
const range = z
  .object({ min: z.number().int().min(1), max: z.number().int().min(1) })
  .refine((r) => r.max >= r.min, { message: 'max must be >= min' });
const between = z.object({ from: num, to: num }).refine((r) => r.to > r.from, { message: 'to must be > from' });
const byPhase = z.object({ rise: num, steady: num, fall: num });
const vote = { relation: num, personal: num, skill: num };

export const COMMON_KINDS = ['support', 'choreography', 'trip', 'protest'] as const;
export type CommonKind = (typeof COMMON_KINDS)[number];

export const curvaBalanceSchema = z.object({
  phases: z.object({
    months: range,
    weights: byPhase,
    anchor: z.object({ base: num, perShare: num }),
    pull: z.number().positive(),
    crowd: z.number().min(0),
    facts: z.number().min(0),
    /** Raw values worth 0 and 1: leadership and charisma / 20, shares of members, cohesion / 100. */
    factRanges: z.object({ captain: between, youth: between, unity: between, aging: between }),
    /** Who counts for the facts youth and aging. */
    ages: z.object({ youngUpTo: z.number().int(), oldFrom: z.number().int() }),
    respect: byPhase,
    reputation: byPhase,
    size: byPhase,
  }),
  aggregate: z.object({
    months,
    respect: z.number().min(0),
    reputation: z.number().min(0),
    size: z.number().min(0).max(0.5),
    minGroups: z.number().int().min(1),
    maxGroups: z.number().int().min(1),
    minSize: z.number().int().min(1),
    birthChance: prob,
    birthShare: prob,
  }),
  contest: z.object({ range: z.number().positive(), hegemonLoss: z.number().min(0), challengerGain: z.number().min(0) }),
  /** Morale of the members of the group that wins / loses the centre of the curva. */
  hegemony: z.object({ gainedMorale: num, lostMorale: num }),
  lifecycle: z.object({
    minGroups: z.number().int().min(1),
    maxGroups: z.number().int().min(1),
    births: z.object({
      months,
      chanceByGroups: z.array(prob).min(1),
      members: range,
      baseMembers: range,
      respect: range,
      age: range,
    }),
    endings: z.object({ minSize: num, minRespect: num, chance: prob }),
    merge: z.object({ minRelation: num, respect: num, cohesion: num, offerDays: z.number().int().min(1) }),
  }),
  common: z.object({
    horizonDays: z.number().int().min(1),
    pauseDays: z.number().int().min(0),
    vote: z.object({
      ...vote,
      base: z.record(z.enum(COMMON_KINDS), num),
      spokesperson: num,
      protestAnger: num,
      noise: z.number().min(0),
    }),
    /** Shown mood of the other groups: share of heads in favour below low / from high on. */
    moods: z.object({ low: prob, high: prob }),
    /** Capo ultras deciding alone: relation of every group that was against, with his group. */
    alone: z.object({ relation: num }),
    /** Relation of a group outvoted, and of one that stays out after voting no. */
    outvoted: z.object({ relation: num }),
    /** Bond added to every pair of groups that took part. */
    bond: num,
    /** respect: gained by every group that sings along (not the proposer's): the price of one voice. */
    support: z.object({ coordination: num, respect: num }),
    choreography: z.object({ minCostShare: prob, success: num, reputation: num }),
    trip: z.object({ extraShare: prob, reputation: num }),
    protest: z.object({ clubRelation: num, reputation: num, level: num }),
    npc: z.object({
      perSeason: range,
      months,
      kinds: z.array(z.enum(['support', 'trip'])).min(1),
      leadDays: z.number().int().min(1),
      voteDays: z.number().int().min(1),
      closeDays: z.number().int().min(1),
    }),
  }),
  mediation: z.object({
    slope: z.number().positive(),
    base: num,
    skill: num,
    personal: num,
    capo: num,
    grudge: num,
    success: z.object({ value: num, bond: num, grudge: num }),
    failure: z.object({ value: num, personal: num }),
    pauseDays: z.number().int().min(0),
    restDays: z.number().int().min(0),
    moods: z.object({ low: prob, high: prob }),
  }),
  bond: z.object({ max: z.number().min(0), decay: z.number().min(0) }),
  confirmation: z.object({ ...vote, base: num }),
  /**
   * Month ends kept for the trend shown in the screen, episodes kept in the story of the curva,
   * days a new group is still a novelty (event condition curvaGroup, `newest`).
   */
  keep: z.object({
    points: z.number().int().min(2),
    episodes: z.number().int().min(1),
    trendMonths: z.number().int().min(1),
    newGroupDays: z.number().int().min(1),
  }),
});
export type CurvaBalance = z.infer<typeof curvaBalanceSchema>;
