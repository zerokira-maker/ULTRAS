import { z } from 'zod';

/**
 * Schema of src/data/balance/honour.json: how a group behaves towards the others (sim/group/honour.ts), 0-100.
 *
 * VALUE: who never did anything stands at `neutral`. A deed moves it by `deeds[kind]` (times the scale of who calls it), all
 *   the deeds of a calendar month together by monthMax at most, up or down. Every month it goes back to neutral by driftRate
 *   of the distance. The last reasonsMax deeds are remembered.
 *   A group born from a split, or again after losing its pezza, starts with `inherit` of the distance of the old one.
 * CLASH (one reason each, both sides; numbers = everybody, allies and reinforcements included; the police end it without honour):
 *   ambush, or ambushUnderdog with at most `underdog` times their numbers; else, for who wins, outnumbered from
 *   `outnumbered` times theirs up; else, for who did not run, braveFight up to `underdog`, fairFight up to `fair`.
 *   A pezza taken in an unequal fight (outnumbered, ambush) is worth pezzaShare of its respect and reputation.
 * WEIGHTS: pull = (value - neutral) / neutral, -1..1, so that at neutral every one of them is zero.
 *   tie            added to the answer to a twinning (rivals.twinning.answer), times pull / 2
 *   cohesion       points of the cohesion the group tends to
 *   curvaRelation  points of the relation two groups of a curva tend to, mean of the two pulls
 *   newcomer       points of loyalty and reliability of who joins in July
 *   mood           of the factions of our group: `deed` per point of honour a clash has moved, `month` times pull every
 *                  month; the old guard takes both `oldGuard` times as hard
 * ALLY CALL (sim/rivals/allyCall.ts): a fanbase we are friends with asks for people against a rival of theirs.
 *   Once a season, twice with secondChance, on a day drawn in `months`. Candidates weigh 1 when twinned, friendlyWeight
 *   when friendly; a hated enemy weighs hatredWeight against a rival. It is for a day `days` from now without a match of ours.
 *   numbers        ours and theirs: a share of the people, within min and max; the enemy: times the two together
 *   npc            a leader goes when base + relation * value/100 + aggression * (aggression - 10)/10 + cash (only when the
 *                  cash is under cashTimes the cost) + advice (+/-, of our head of external relations) + U(-1, 1) * noise >= yes
 *   rivalry        scale of solidarity (helped), snub (refused, ignored, betrayed) and sided (with their enemy, when we go)
 */
export const HONOUR_KINDS = [
  'outnumbered',
  'ambush',
  'ambushUnderdog',
  'fairFight',
  'braveFight',
  'allyHelped',
  'allyRefused',
  'allyIgnored',
  'allyBetrayed',
  'mourningRespected',
  'mourningIgnored',
  'wordKept',
  'wordBroken',
  'truceKept',
  'truceBroken',
  'bannedHelped',
  'bannedForgotten',
  'solidarity',
  'dealingsTaken',
  'dealingsRefused',
  'dealingsLeft',
] as const;
export type HonourKind = (typeof HONOUR_KINDS)[number];

/** Labels: honourUi.word.<word>, from the worst. */
export const HONOUR_WORDS = ['none', 'poor', 'plain', 'good', 'high'] as const;
export type HonourWord = (typeof HONOUR_WORDS)[number];

const num = z.number();
const share = z.number().min(0).max(1);
const count = z.number().int().min(0);
const party = z.object({ share, min: count, max: count }).refine((p) => p.min <= p.max, 'min must not exceed max');

export const honourBalanceSchema = z.object({
  neutral: z.number().positive().max(99),
  driftRate: share,
  monthMax: z.number().positive(),
  reasonsMax: z.number().int().min(1),
  inherit: share,
  deeds: z.record(z.enum(HONOUR_KINDS), num),
  clash: z.object({
    outnumbered: z.number().min(1),
    fair: z.number().min(1),
    underdog: z.number().positive().max(1),
    pezzaShare: share,
  }),
  /** Up to none / up to poor / from good / from high; in between: plain. */
  words: z.object({ none: num, poor: num, good: num, high: num }),
  weights: z.object({
    tie: z.number().min(0),
    cohesion: z.number().min(0),
    curvaRelation: z.number().min(0),
    newcomer: z.number().min(0),
    mood: z.object({ deed: z.number().min(0), month: z.number().min(0), oldGuard: z.number().min(1) }),
  }),
  allyCall: z.object({
    months: z.array(z.number().int().min(1).max(12)).min(1),
    secondChance: share,
    friendlyWeight: z.number().min(0),
    hatredWeight: z.number().positive(),
    maxKm: z.number().positive(),
    days: z.object({ min: z.number().int().min(2), max: z.number().int().min(2) }).refine((d) => d.min <= d.max, 'min must not exceed max'),
    numbers: z.object({ own: party, friend: party, opponent: z.object({ min: z.number().positive(), max: z.number().positive() }) }),
    npc: z.object({
      base: num,
      relation: num,
      aggression: num,
      cash: z.number().max(0),
      cashTimes: z.number().min(0),
      advice: z.number().min(0),
      noise: z.number().min(0),
      yes: num,
    }),
    rivalry: z.object({ helped: num, refused: num, ignored: num, betrayed: num, sided: num }),
  }),
});
export type HonourBalance = z.infer<typeof honourBalanceSchema>;
