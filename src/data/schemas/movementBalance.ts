import { z } from 'zod';
import { MEASURE_KINDS } from './politicsBalance';

/**
 * Schema of src/data/balance/movement.json: the national campaigns against modern football (sim/movement) and the truces
 * between our fanbase and a rival one (sim/rivals/truces.ts). Every draw is a lot; no orientation enters anywhere.
 *
 * WHEN: one a season, in `months`, for minDays..maxDays days and never past lastDay; not together with a campaign against coach
 *   or president. CAUSES: card and guests only while one of their `measures` is announced or in force with at least minLeft days
 *   to go; prices or tv, at most one of the two a season, from a month drawn in air.months for air.days: prices unless the club
 *   already gives our group cheaper tickets, tv when at least tv.matches of our matches of the next tv.days are in the evening
 *   or in midweek.
 * WHO (monthly, once a season, while there is a cause): the protagonist who leads or who can propose is asked with `ask`;
 *   an NPC leader takes it to the board with npc.chance * determination / 10.
 *   a voter is for it when  base + determination * (determination - 10)/10 + relation * rel(voter, proposer)/100 + U(-1, 1) * noise >= 0
 *   heads are counted, a tie passes. The leader who decides alone pays `alone`: relation with who is against, cohesion * their share.
 * CURVA: the other groups come along with curva.base + relation/curva.scale; all of those not in open conflict with us when
 *   the protagonist speaks for the curva.
 * EVERY WEEK:
 *   join       chance of each other fanbase: base + honour * pull + relation * value/100 + reputation * (reputation - 50)/50
 *              + bandwagon * support/100, within min..max; friends at the start with `friends`. support = share of their people
 *   pressure   + (base + support * support/100) * (own + (1 - own) * share of our curva)
 *   wear       + wear.base + U * wear.spread + wear.match for every home match
 *   club       relation with the club; tired: cohesion from wear tiredFrom up; mood: every four weeks, factions whose leader is against
 * HOME MATCHES: support.points of the support index less, times (own + (1 - own) * share of our curva).
 * END: score = pressure * p/100 + support * s/100 - wear * w/100 + honour * pull + U(-1, 1) * noise -> won, partial, compromise
 *   from their thresholds, else failed. `effects` on the group (club: relation with the club).
 *   RELIEF of a campaign that won something, for relief.days: what is left of the measure lasts `measure` times as long and
 *   the same kinds weigh `kinds` times in the next decisions; tickets cost `tickets` times; `turnout` times the people at home.
 * TRUCE: one at a time, days.min..max.
 *   ask        weekly chance that a hostile fanbase that joined asks for one, once a campaign
 *   answer     to us: base + honour * pull + relation * value/100 + campaign (ours is on) + joined (they are in it), within min..max
 *   npc        our leader says yes: base + honour * pull - aggression * (aggression - 10)/10 + U(-1, 1) * noise >= 0
 *   slip       a meeting that would be a clash becomes one all the same, and the truce is over; whim: once a truce, without a meeting.
 *              theirs: chance that it was one of them. ourScale: of the honour lost when it was one of ours
 *   rivalry    scale of the episodes truce (made, kept) and snub (broken, refused)
 *   tempt      part of the truce in which the leader is tempted, once
 */
export const MOVEMENT_CAUSES = ['prices', 'tv', 'card', 'guests'] as const;
export type MovementCause = (typeof MOVEMENT_CAUSES)[number];

/** From the best. */
export const MOVEMENT_OUTCOMES = ['won', 'partial', 'compromise', 'failed'] as const;
export type MovementOutcome = (typeof MOVEMENT_OUTCOMES)[number];

const num = z.number();
const plus = z.number().min(0);
const minus = z.number().max(0);
const share = z.number().min(0).max(1);
const day = z.number().int().min(1);
const month = z.number().int().min(1).max(12);
const range = (n: z.ZodNumber) => z.object({ min: n, max: n }).refine((r) => r.min <= r.max, 'min must not exceed max');
const measures = z.array(z.enum(MEASURE_KINDS)).min(1);
const effects = z.object({ respect: num, reputation: num, publicImage: num, cohesion: num, morale: num, club: num });
const earned = <T extends z.ZodTypeAny>(value: T) => z.object({ won: value, partial: value });

export const movementBalanceSchema = z.object({
  months: z.array(month).min(1),
  lastDay: z.string().regex(/^\d{2}-\d{2}$/),
  minDays: day,
  maxDays: day,
  causes: z.object({
    measures: z.object({ card: measures, guests: measures }),
    minLeft: day,
    air: z.object({ prices: share, tv: share, months: z.array(month).min(1), days: day }),
    tv: z.object({ days: day, matches: day }),
  }),
  ask: share,
  npc: z.object({ chance: share, voteDays: day }),
  vote: z.object({ base: num, determination: num, relation: num, noise: plus }),
  alone: z.object({ relation: minus, cohesion: minus }),
  curva: z.object({ base: share, scale: z.number().positive() }),
  join: z.object({
    base: plus,
    honour: plus,
    relation: plus,
    reputation: plus,
    bandwagon: plus,
    min: share,
    max: share,
    friends: share,
    /** Support at which the papers write about it. */
    news: z.array(z.number()),
  }),
  pressure: z.object({ base: plus, support: plus, own: share }),
  wear: z.object({ base: plus, spread: plus, match: plus, tiredFrom: num, tired: minus }),
  club: minus,
  mood: minus,
  support: z.object({ points: plus }),
  outcome: z.object({ pressure: plus, support: plus, wear: plus, honour: plus, noise: plus, won: num, partial: num, compromise: num }),
  effects: z.object({ won: effects, partial: effects, compromise: effects, failed: effects, withdrawn: effects }),
  relief: z.object({
    days: day,
    measure: earned(share),
    kinds: earned(share),
    tickets: earned(share),
    turnout: earned(z.number().min(1)),
  }),
  /** Said in words from these values. */
  words: z.object({ medium: num, high: num }),
  truce: z.object({
    days: range(day),
    answerDays: range(day),
    ask: share,
    answer: z.object({ base: num, honour: plus, relation: plus, campaign: plus, joined: plus, min: share, max: share }),
    npc: z.object({ base: num, honour: plus, aggression: plus, noise: plus }),
    slip: z.object({ chance: share, whim: share, theirs: share, ourScale: share }),
    rivalry: z.object({ made: plus, kept: plus, broken: plus, refused: plus }),
    tempt: range(share),
  }),
});
export type MovementBalance = z.infer<typeof movementBalanceSchema>;
