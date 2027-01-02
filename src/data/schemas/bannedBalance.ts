import { z } from 'zod';

/**
 * Schema of src/data/balance/banned.json: what a group does for its members with a DASPO (sim/law/banned.ts, bannedMoves.ts).
 * Single gestures, each decided once: nothing is spent by itself. A group with nobody banned is not touched by any of this.
 *
 * GESTURES: banner (and chant, for everybody, shown at the next home match with the sector open), collection (for one or for
 *   everybody), visit and job (for one). `cost` from the cash box: what there is, never below zero. The same gesture for the same
 *   person only after restDays. To who gets it: morale, attachment, relation with who decided it, loyalty (practice points).
 *   To the group: cohesion, attention of the questura (heat), relation with the club.
 *   collectionForAll   perHead for each of them, max in all
 *   collectionLeast    what a collection is worth at least, however little was in the cash box
 *   caps               a gesture never takes loyalty and attachment beyond these
 *   returns            the group earns `factor` times less (cohesion, and honour `bannedHelped`) for each gesture of the last `days`:
 *                      below honourFrom no honour at all
 * TREATMENT: supported for supportedDays after the last gesture; forgotten when he has been out for forgottenDays and for as
 *   many days nobody has done anything for him or for all of them; in between, waiting. The leader is never forgotten by himself.
 * FORGOTTEN, every month: morale, attachment, relation with the leader; informer = times his weight among who may talk to the
 *   questura; the honour `bannedForgotten` once in honourEvery days at most, however many they are.
 * OWN: a visit of the protagonist on his own, out of his pocket: `share` of morale and attachment, nothing for the group.
 * PROPOSAL: days before he can propose again after a no (the yes: balance powers.ask).
 * NPC leaders, monthly, one gesture at most: chance = base + care * (mean(loyalty, reliability) - 10) / 10. For who has waited
 *   longest, longer with respect and a good relation (favour). `weights` of what is possible; what costs only with cashTimes
 *   its cost in the cash box.
 */
export const BANNED_GESTURES = ['banner', 'collection', 'visit', 'job'] as const;
/** Labels: bannedUi.gesture.<gesture>. */
export type BannedGesture = (typeof BANNED_GESTURES)[number];

/** Labels: bannedUi.treatment.<treatment>. */
export const BANNED_TREATMENTS = ['supported', 'waiting', 'forgotten'] as const;
export type BannedTreatment = (typeof BANNED_TREATMENTS)[number];

const num = z.number();
const gain = z.number().min(0);
const loss = z.number().max(0);
const share = z.number().min(0).max(1);
const days = z.number().int().min(1);

const gestureSchema = z.object({
  cost: gain,
  restDays: days,
  morale: gain,
  attachment: gain,
  relation: gain,
  loyalty: gain,
  cohesion: gain,
  heat: gain,
  club: loss,
});

export const bannedBalanceSchema = z.object({
  supportedDays: days,
  forgottenDays: days,
  gestures: z.record(z.enum(BANNED_GESTURES), gestureSchema),
  collectionForAll: z.object({ perHead: gain, max: gain }),
  collectionLeast: share,
  caps: z.object({ loyalty: z.number().int().min(1).max(20), attachment: z.number().min(0).max(100) }),
  returns: z.object({ days, factor: share, honourFrom: share }),
  forgotten: z.object({ morale: loss, attachment: loss, leader: loss, informer: z.number().min(1), honourEvery: days }),
  own: z.object({ cost: gain, restDays: days, share }),
  proposal: z.object({ restDays: days }),
  npc: z.object({
    base: num,
    care: num,
    cashTimes: z.number().min(1),
    favour: share,
    weights: z.record(z.enum(BANNED_GESTURES), gain),
  }),
});
export type BannedBalance = z.infer<typeof bannedBalanceSchema>;
