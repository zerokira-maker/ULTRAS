import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schema of src/data/balance/rivals.json (relations between fanbases, sez. 14) and of
 * the seed file src/data/world/rivalries.json. Used by src/sim/rivals.
 *
 * value -100..100 -> type by thresholds (value >= twinned -> 'twinned', >= friendly ->
 * 'friendly', > rival -> 'neutral', > hatred -> 'rival', else 'hatred').
 * Pairs not in world.rivalries are read from the baseline (never stored until touched):
 *   baseline = ideology term + geography term, clamped to +-baselineCap
 *   ideology  = ideologyWeight * (1 - distance/2) * Ia*Ib/10^4     (distance 0..4, symmetric)
 *   geography = sameCity (same city) or nearValue * max(0, 1 - km / nearKm)
 * Stored pairs drift monthly towards their `base`: value += (base - value) * driftRate.
 * An event moves value by `value` and base by `base` (memory: old wounds stay).
 * Pairs of the followed fanbase: twinnings are made and unmade by acts. Only a pact takes value to
 * thresholds.twinned, every other event stops just below; whoever is not twinned has a base below it
 * too; the drift never crosses it, in either direction (an event ends the twinning, not time).
 *
 * `evolution`: pairs without the followed fanbase live on their own (sim/rivals/evolution.ts),
 * every month end, drawn with lots:
 *   turns     changesPerSeason (min..max) changes of type a season in all Italy, each in one of
 *             `months`. First the step, by weight among `turns` with a candidate pair, then the
 *             pair, by weight exp(-|value - threshold to cross| / spread). Friends are always
 *             candidates, the others only if they met this month; a pair that changed type in
 *             this season or in the last restSeasons is not. value = base = threshold crossed by
 *             turnMargin (the effect in `events` is not used here).
 *   episodes  pairs that met this month and are not neutral: episodeChance by type, effect of
 *             events.incident (rival, hatred) or events.visit (friends), never past the type.
 *
 * `twinning`: the twinnings of the followed fanbase, proposed and broken by a group of our curva
 * (sim/rivals/diplomacy.ts). A motion is voted by the board, or decided alone by the leader; the
 * other fanbase answers some days later. All draws are lots.
 *   friction(x, them) = distance/4 * sqrt(Ix * Ithem)/100
 *   conflict 0..1     = sum, capped at 1, of conflictWeights[rival | hatred] for every fanbase that
 *                       is a friend or twin of one side and rival or hatred of the other
 *   a voter is for a twinning  when  vote.twin  + bond*value/100 - ideology*friction - conflict*conflict
 *                                    + relation*rel(voter, proposer)/100 + U(-noise, noise) >= 0
 *   a voter is for a break     when  vote.break - bond*value/100 + ideology*friction + conflict*conflict
 *                                    + relation*rel(voter, proposer)/100 + U(-noise, noise) >= 0
 *   the board counts heads (no weights): passed when yes > no; on a tie the leader's ballot decides,
 *   without a leader's ballot it passes. `moods` and `alone.cohesion` use the same share of heads.
 *   P(they accept) = 1 / (1 + exp(-slope * s)),  s = base + bond*value/100 - ideology*friction
 *                    - conflict*conflict + reputation*(group reputation - 50)/100
 *                    + standing*(group respect / highest respect of our curva - 1)
 *                    + negotiation*(mean(negotiation, contacts) of the proposer - 10)/10
 *                    - perTwin * twinnings they already have
 */

export const RIVALRY_TYPE_VALUES = ['twinned', 'friendly', 'neutral', 'rival', 'hatred'] as const;

export const RIVALRY_EVENT_KINDS = [
  /** Our side won / lost / drew a clash against them (scaled by severity 0-1). */
  'clashWon',
  'clashLost',
  'clashDraw',
  /** A pezza (historic banner) was taken by one side from the other. */
  'bannerStolen',
  /** It was burned: the group it belonged to has ended. */
  'bannerBurned',
  /** Help, hospitality, reinforcements given (positive). */
  'favour',
  /** Solidarity (mourning, disasters): positive. */
  'solidarity',
  /** Offensive banner or chant aimed at them. */
  'insult',
  /** A clash avoided by talking. */
  'truce',
  /** Two other fanbases: trouble around a match, a visit between friends, a friendship that ends. */
  'incident',
  'visit',
  'breakup',
  /** Ours: a twinning agreed, one turned down, hospitality or help denied, the side taken when twinned with an enemy. */
  'pact',
  'refusal',
  'snub',
  'sided',
] as const;
export type RivalryEventKind = (typeof RIVALRY_EVENT_KINDS)[number];

const eventEffect = z.object({ value: z.number(), base: z.number() });
const chance = z.number().min(0).max(1);

const rivalryTurnSchema = z
  .object({
    from: z.enum(RIVALRY_TYPE_VALUES),
    to: z.enum(RIVALRY_TYPE_VALUES),
    weight: z.number().min(0),
    /** Kind of the history entry. */
    episode: z.enum(RIVALRY_EVENT_KINDS),
  })
  .refine((t) => Math.abs(RIVALRY_TYPE_VALUES.indexOf(t.from) - RIVALRY_TYPE_VALUES.indexOf(t.to)) === 1, {
    message: 'a turn goes from a type to a neighbouring one',
  });

const evolutionSchema = z.object({
  /** Monthly chance of a minor episode for a pair that met. */
  episodeChance: z.object({ hatred: chance, rival: chance, friendly: chance, twinned: chance }),
  /** Changes of type a season, in all Italy. */
  changesPerSeason: z
    .object({ min: z.number().int().min(0), max: z.number().int().min(0) })
    .refine((c) => c.min <= c.max, { message: 'min must not be above max' }),
  /** Calendar months (1-12) in which a turn can fall. */
  months: z.array(z.number().int().min(1).max(12)).min(1),
  turns: z.array(rivalryTurnSchema).min(1),
  /** Points of value: the smaller, the more the pairs near the threshold are preferred. */
  spread: z.number().positive(),
  /** Distance from the threshold after a turn. Smaller than every type's range. */
  turnMargin: z.number().positive().max(30),
  /** Full seasons without another turn after the one of the change. */
  restSeasons: z.number().int().min(0),
});

const statDelta = z.object({ respect: z.number(), reputation: z.number(), morale: z.number() });

const twinningSchema = z.object({
  /** Twinnings our fanbase can hold at the same time. */
  maxOwn: z.number().int().min(1),
  /** Days before the other fanbase answers (drawn). */
  answerDays: z
    .object({ min: z.number().int().min(1), max: z.number().int().min(1) })
    .refine((d) => d.min <= d.max, { message: 'min must not be above max' }),
  /** Days between two motions of our curva, whatever the outcome. */
  cooldownDays: z.number().int().min(0),
  /** Days before the same fanbase can be the object of another motion (no, refusal, pact, break). */
  restDays: z.number().int().min(0),
  /** Weight in `conflict` of a fanbase in between, by the hostile side of its relations. */
  conflictWeights: z.object({ rival: chance, hatred: chance }),
  vote: z.object({
    twin: z.number(),
    break: z.number(),
    bond: z.number(),
    ideology: z.number().min(0),
    conflict: z.number().min(0),
    relation: z.number().min(0),
    noise: z.number().min(0),
  }),
  answer: z.object({
    base: z.number(),
    bond: z.number(),
    ideology: z.number().min(0),
    conflict: z.number().min(0),
    reputation: z.number().min(0),
    standing: z.number().min(0),
    negotiation: z.number().min(0),
    perTwin: z.number().min(0),
    slope: z.number().positive(),
  }),
  /** Shown moods: below `low` = low, from `high` = high (share of votes for, chance of a yes). */
  moods: z.object({ low: chance, high: chance }),
  /** A term of the answer is shown as a reason from this weight on (absolute value). */
  factorFrom: z.number().min(0),
  /** Agreed: value and base go to threshold + evolution.turnMargin; group stats; morale of who is far from them. */
  pact: statDelta.extend({ moraleFriction: z.number().min(0) }),
  /** Broken (one step down, twinned -> friendly -> neutral); friendlyScale weighs the end of a mere friendship. */
  breakup: statDelta.extend({ friendlyScale: chance }),
  /** Refused by them: reputation of the group, respect of the proposer. */
  refused: z.object({ reputation: z.number(), proposerRespect: z.number() }),
  /** Turned down by our board: respect of the proposer. */
  boardNo: z.object({ proposerRespect: z.number() }),
  /** The leader decides alone: relation with each board member who was against, cohesion if all were. */
  alone: z.object({ relation: z.number(), cohesion: z.number() }),
  /** Enemies of the new twin: events.sided scaled by their type towards it, times ourFriend if they are friends of ours. */
  sided: z.object({ rival: z.number().min(0), hatred: z.number().min(0), ourFriend: z.number().min(0) }),
  /**
   * Motions of the NPC head of external relations (or leader), at most one a season, in one of
   * `months`: a break when conflict >= breakConflict, else a twinning if P(accept) >= minAnswer.
   */
  npc: z.object({
    months: z.array(z.number().int().min(1).max(12)).min(1),
    twinChance: chance,
    breakChance: chance,
    minAnswer: chance,
    breakConflict: chance,
  }),
});

export const rivalsBalanceSchema = z.object({
  thresholds: z.object({
    twinned: z.number(),
    friendly: z.number(),
    rival: z.number(),
    hatred: z.number(),
  }),
  /** Seed entries given only by type get this value. */
  typeValues: z.object({
    twinned: z.number(),
    friendly: z.number(),
    neutral: z.number(),
    rival: z.number(),
    hatred: z.number(),
  }),
  baseline: z.object({
    ideologyWeight: z.number().min(0),
    sameCity: z.number(),
    nearValue: z.number(),
    nearKm: z.number().positive(),
    cap: z.number().min(0).max(100),
  }),
  driftRate: z.number().min(0).max(1),
  events: z.record(z.enum(RIVALRY_EVENT_KINDS), eventEffect),
  evolution: evolutionSchema,
  twinning: twinningSchema,
  /** History entries kept per pair. */
  maxHistory: z.number().int().min(1),
  /** Reinforcements from a twinned fanbase: share of its numbers that comes (clashes). */
  reinforcementShare: z.number().min(0).max(1),
});

export type RivalsBalance = z.infer<typeof rivalsBalanceSchema>;

/** Seed of src/data/world/rivalries.json (content agent fills it): club id pairs. */
export const rivalrySeedSchema = z.object({
  a: idSchema,
  b: idSchema,
  type: z.enum(RIVALRY_TYPE_VALUES),
  /** -100..100; default balance rivals.typeValues[type]. */
  value: z.number().min(-100).max(100).optional(),
});

export const rivalriesFileSchema = z.object({ rivalries: z.array(rivalrySeedSchema) });
export type RivalriesFile = z.infer<typeof rivalriesFileSchema>;
export type RivalrySeed = z.infer<typeof rivalrySeedSchema>;
