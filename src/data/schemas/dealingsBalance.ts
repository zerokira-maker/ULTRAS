import { z } from 'zod';

/**
 * Schema of src/data/balance/dealings.json: money that comes to a group of the curva from people outside it
 * (sim/economy/dealings*.ts). Everything is abstract: who they are and how it works is never said. A group that was never offered
 * anything, or always said no, has no income, no dependence and no trouble from any of this.
 *
 * OFFERS, monthly, to groups of our curva with minPeople and minRespect: `offer.first` for the first kind, `offer.next` for the
 *   others, in order, once the last one is `after.days` old and dependence is at least after.dependence. Each kind: perPerson euro
 *   a month (to the nearest income.step, from income.min to its own max), fixed on the day of the yes: all four together can
 *   never bring more than the sum of the max, which has to stay below what the dues of a big group bring.
 *   A no keeps them away for refused.days, having left for exit.quietDays.
 * DEPENDENCE 0-100: + accept on the yes, + grow a month for each kind, favours and events move it.
 * EVERY MONTH while it lasts: honour (share of the deed dealingsTaken, times the weight of the heaviest kind), cohesion and mood of
 *   the factions at dependence 100, the old guard oldGuard times as hard.
 * FAVOURS: chance = base + dependence * d/100 a month, gapDays apart. Done: dependence, a share of dealingsTaken, and what
 *   its kind costs. Refused: dependence, no money for freezeDays, and pressure += trouble + troubleDependence * d/100: the
 *   chance that something happens at the next month end (`trouble`, one of the kinds).
 * DOOR: with at least min dependence somebody brings up how to get out (event df-exit-door), gapDays apart.
 * INQUIRY: chance = (base + kind * kinds + dependence * d/100 + heat * h/100) * severity of the police, gapDays apart. Then
 *   heat, image, club and cohesion, one person stopped, two from twoFrom dependence, no money for freezeDays.
 * EXIT: cost = base + dependence * d + month * months (monthsMax at most). What the cash box does not have is paid by
 *   the group, each 100 euro (stepsMax at most): `missing`; and somebody comes for the rest (pressure 1).
 * NPC LEADERS: yes when lot < kind.npc * (base + honesty * (10 - h)/10 + poor (cash over the rent below poorBelow) - honour * pull).
 *   Favour done: favour + honesty * (10 - h)/10. Out: (out + inform * doubts) * (1 + honesty * (h - 10)/10) * (1 - d/200), times
 *   `short` when the cash does not cover it. Doubts: +1 for each pressure of the protagonist, max 3, half of them go every month.
 */
/** In the order they are offered. Labels: dealingsUi.kind.<kind>. */
export const DEALING_KINDS = ['merch', 'tickets', 'services', 'lenders'] as const;
export type DealingKind = (typeof DEALING_KINDS)[number];

export const DEALING_OPS = ['accept', 'refuse', 'favour', 'refuseFavour', 'leave', 'push', 'inform'] as const;
export type DealingOp = (typeof DEALING_OPS)[number];

/** Events df-favour-<kind>. */
export const FAVOUR_KINDS = ['silence', 'people', 'curva'] as const;
export type FavourKind = (typeof FAVOUR_KINDS)[number];

/** Messages dealingsMsg.trouble.<kind>. */
export const TROUBLE_KINDS = ['place', 'people', 'law'] as const;
export type TroubleKind = (typeof TROUBLE_KINDS)[number];

/** How tied the group is, as it is said. Labels: dealingsUi.tie.<word>. */
export const TIE_WORDS = ['loose', 'usual', 'tight', 'total'] as const;
export type TieWord = (typeof TIE_WORDS)[number];

const gain = z.number().min(0);
const loss = z.number().max(0);
const share = z.number().min(0).max(1);
const level = z.number().min(0).max(100);
const days = z.number().int().min(1);

export const dealingsBalanceSchema = z.object({
  minPeople: gain,
  minRespect: level,
  kinds: z.record(
    z.enum(DEALING_KINDS),
    z.object({ perPerson: gain, max: gain, accept: gain, grow: gain, weight: z.number().positive(), npc: share, after: z.object({ days: z.number().int().min(0), dependence: level }) }),
  ),
  income: z.object({ min: gain, step: z.number().int().min(1) }),
  offer: z.object({ first: share, next: share }),
  refused: z.object({ days, dependence: loss }),
  /** Up to these: loose, usual, tight; beyond: total. */
  words: z.tuple([level, level, level]),
  month: z.object({ honour: share, cohesion: loss, mood: loss, oldGuard: z.number().min(1) }),
  favour: z.object({
    base: share,
    dependence: share,
    gapDays: days,
    done: z.object({ dependence: gain, honour: share, cost: z.record(z.enum(FAVOUR_KINDS), z.object({ cohesion: loss.optional(), heat: gain.optional(), curva: loss.optional() })) }),
    refused: z.object({ dependence: loss, freezeDays: days, trouble: share, troubleDependence: share }),
  }),
  trouble: z.record(z.enum(TROUBLE_KINDS), z.object({ cash: gain.optional(), cohesion: loss.optional(), morale: loss.optional(), respect: loss.optional(), heat: gain.optional() })),
  door: z.object({ min: level, gapDays: days, chance: share }),
  inquiry: z.object({
    base: share,
    kind: share,
    dependence: share,
    heat: share,
    gapDays: days,
    freezeDays: days,
    twoFrom: level,
    effects: z.object({ heat: gain, leaderHeat: gain, image: loss, club: loss, cohesion: loss }),
  }),
  exit: z.object({
    base: gain,
    dependence: gain,
    month: gain,
    monthsMax: z.number().int().min(1),
    quietDays: days,
    missing: z.object({ stepsMax: z.number().int().min(1), respect: loss, cohesion: loss, heat: gain }),
  }),
  npc: z.object({ base: share, honesty: gain, poor: share, poorBelow: gain, honour: gain, favour: share, out: share, inform: share, short: share }),
});
export type DealingsBalance = z.infer<typeof dealingsBalanceSchema>;
