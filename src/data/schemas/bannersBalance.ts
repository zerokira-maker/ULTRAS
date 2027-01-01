/**
 * Schema of src/data/balance/banners.json: what follows the theft of a pezza (sez. 12, 14, 18).
 *
 * NPC decision to burn a trophy, every month end, when the protagonist holds no level 5 role:
 *   c = mean over the level 5 members of our group of
 *       (aggression + temperament - composure - discipline) / 40            (-1..1)
 *   p = clamp(base + character * c, min, max), one trophy a month at most
 * Thefts between the other fanbases, for every match played today:
 *   p = chance[type of their relation], stopped at maxPerSeason; the away side is the victim with
 *   probability awayVictim.
 */
import { z } from 'zod';

const prob = z.number().min(0).max(1);
const range = z
  .object({ min: z.number().int().min(0), max: z.number().int().min(0) })
  .refine((r) => r.min <= r.max, { message: 'min must not be above max' });

export const bannersBalanceSchema = z.object({
  /** What burning a trophy does to our group; friendsScale weighs 'sided' on the twins of the victim. */
  burn: z.object({
    respect: z.number(),
    reputation: z.number(),
    publicImage: z.number(),
    heat: z.number().min(0),
    friendsScale: z.number().min(0),
  }),
  npcBurn: z.object({ base: prob, character: z.number().min(0), min: prob, max: prob }),
  /** Share of the people of an ended group who go to the other groups of the curva. The others leave. */
  dispersal: z.object({ toOthers: prob }),
  /** A new group where one has ended (fanbases of the other clubs); always, and sooner, in an empty curva. */
  rebirth: z.object({
    chance: prob,
    days: range,
    emptyDays: range,
    /** Size: share of the people of the ended group. */
    sizeShare: prob,
    minSize: z.number().int().min(1),
    respect: range,
  }),
  /** The group the protagonist founds after the end of his own. */
  restart: z.object({
    minRelation: z.number(),
    maxFollowers: z.number().int().min(0),
    /** The closest ones come anyway, up to this number. */
    minFollowers: z.number().int().min(0),
    baseMembers: z.number().int().min(0),
    respect: z.number().min(0).max(100),
    reputation: z.number().min(0).max(100),
    nameLength: range,
  }),
  thefts: z.object({
    chance: z.object({ hatred: prob, rival: prob, neutral: prob, friendly: prob, twinned: prob }),
    maxPerSeason: z.number().int().min(0),
    awayVictim: prob,
  }),
  /** Thefts kept in the record: the ones of our curva are never dropped. */
  maxHistory: z.number().int().min(1),
});
