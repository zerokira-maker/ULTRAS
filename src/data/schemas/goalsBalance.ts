import { z } from 'zod';

/** src/data/balance/goals.json: goals (sim/goals). */
export const goalsBalanceSchema = z.strictObject({
  /** Personal goals proposed together, and followed at most. */
  offers: z.number().int().min(1),
  maxActive: z.number().int().min(1),
  /** Months whose first day brings new proposals. */
  renewMonths: z.array(z.number().int().min(1).max(12)).min(1),
  /**
   * Which role a goal is about: average of its key attributes, plus `vacancy` if there is a free seat, plus a draw
   * between 0 and `noise`.
   */
  roles: z.strictObject({ vacancy: z.number().min(0), noise: z.number().min(0) }),
  /** Not proposed when out of reach: people on a trip, or friends to have, as a share of the group. */
  possible: z.strictObject({ awayShare: z.number().min(0).max(1), friendsShare: z.number().min(0).max(1) }),
  /** Out for this many days (DASPO, injury), a goal that needs the stadium cannot be missed: it is called off. */
  waitDays: z.number().int().min(1),
  /** Closed goals kept, personal and of the group. */
  history: z.number().int().min(1),
  /** Usual price of a personal goal that is not reached, and of one given up. A goal that waits is given up for free. */
  costs: z.strictObject({
    failed: z.strictObject({ morale: z.number().max(0), relation: z.number().max(0) }),
    dropped: z.strictObject({ morale: z.number().max(0), relation: z.number().max(0) }),
  }),
  /** Usual reward of a personal goal, on top of its own. */
  reached: z.strictObject({ morale: z.number().min(0) }),
  /** Goals of the group, every season. */
  group: z.strictObject({
    /** How many it has, and among how many they are chosen. */
    perSeason: z.number().int().min(1),
    options: z.number().int().min(1),
    /** Days from the start of the season to the decision. */
    decideAfterDays: z.number().int().min(1),
    /** Who joins, or changes group, later than these days has none until the next season. */
    lateDays: z.number().int().min(0),
    /** From this level he has a ballot. */
    voteLevel: z.number().int().min(1),
    /** Weight of the leader's ballot, that of the others is 1. */
    leaderWeight: z.number().min(1),
    /** Points of approval of the leader at the June assembly, for each goal. */
    approval: z.strictObject({ reached: z.number().min(0), failed: z.number().max(0) }),
    /** On the group, for each goal. */
    reached: z.strictObject({ cohesion: z.number(), reputation: z.number(), morale: z.number() }),
    failed: z.strictObject({ cohesion: z.number(), reputation: z.number(), morale: z.number() }),
  }),
});
export type GoalsBalance = z.infer<typeof goalsBalanceSchema>;
