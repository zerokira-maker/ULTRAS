import { z } from 'zod';

/**
 * Schema of src/data/balance/merch.json: scarves, hoodies, T-shirts and stickers of a group, its collections and
 * its parties (sez. 21). Rules in sim/economy/merch.ts and sim/economy/fundraising.ts, the same for every group of
 * the curva.
 *
 * PRODUCING. Ordered in batches of `batch` pieces, each paid `cost` euro at once from the cash; they arrive after
 *   `deliveryDays`. A batch is a box and takes the room of one unit of material: what is started counts whole. An
 *   order must fit in what is left once the material and the flags, drums and megaphones still missing have their
 *   place. Afterwards the boxes give way: what does not fit any more is kept at the members' homes.
 * SELLING. At every home match with the sector open, for each type:
 *     expected = size x wanted x appeal x appetite x perMatch x months[month] x seller
 *     appeal   = respect.min .. respect.max, with the respect of the group in the curva
 *     appetite = 0-1, share of those who would like one and have none (Group.merch.appetite)
 *     seller   = seller.min .. seller.max with the mean of money management and creativity of who holds the role
 *                merchandising; seller.none when nobody does
 *   Pieces sold = expected x (1 -/+ spread), at most the stock, at `price` euro each. A piece sold takes 1 / (size x
 *   wanted x appeal) off the appetite; at month end the appetite gets back `renewal` of what it is missing. So who
 *   floods the curva sells no more: the demand of a year is limited, whatever the stock.
 * UNSOLD. The pieces carry the season they were made for. At the end of it what is left is old: it goes for
 *   `price` x old.price (whole euros), and only old.demand of those who would buy a new one take it. What is still there a season
 *   later is thrown away.
 * A LEADER who is not the protagonist (`npc`), once a month on `day`: with the cash left once the rent is aside, at
 *   most `share` of it, he orders a type when what he expects to sell in the home matches still to come (at most
 *   `matches`) is more than the stock by at least `fill` of a batch.
 *
 * COLLECTION among the members, at most one every `restDays`:
 *     raised = size x perHead x response,  response = base + cohesion / 100 x cohesion + (skill - 10) / 10 x skill
 *              -/+ spread, within `least` and 1;  skill = mean of charisma and sociability of who runs it
 *   Everybody pays also with some patience: `morale` for the members.
 *   Below `poor` the message says that the envelope came back light.
 * PARTY, at most one every `restDays`: paid at once, it is held on the first of `weekdays` (0 = Sunday) without a match
 *   after `prepDays`.
 *     cost     = fixed + perHead x size + hall (without a place of `placeLevels`)
 *     turnout  = base + cohesion / 100 x cohesion + (skill - 10) / 10 x skill -/+ spread, within `least` and 1; skill =
 *                mean of organization and sociability of who runs it
 *     takings  = size x turnout x spend
 *   Good from a turnout of `good`: cohesion and morale go up; below `flop` the morale goes down.
 * A LEADER who is not the protagonist: a collection when there is rent owed or the cash is below `needMonths` months
 *   of rent (`needCash` without a place); a party, with chance `npcChance` a month, when it is likely to pay for itself
 *   and the cash over the rent is at least `cashTimes` its cost.
 * NEWS: from `newsFrom` euro of one type on their way, `newsFrom` euro raised, `newsFrom` people at the party.
 */
export const MERCH = ['scarf', 'hoodie', 'tshirt', 'sticker'] as const;
export type Merch = (typeof MERCH)[number];

const share = z.number().min(0).max(1);
const monthFactors = z.record(z.string().regex(/^([1-9]|1[0-2])$/), z.number().min(0));

const merchTypeSchema = z
  .object({
    batch: z.number().int().min(1),
    cost: z.number().positive(),
    price: z.number().int().positive(),
    /** Pieces a member of the group would like to have. */
    wanted: z.number().positive(),
    /** Month (1-12) -> factor; 1 when it is not there. */
    months: monthFactors.default({}),
  })
  .refine((t) => t.price > t.cost, 'A piece must be sold for more than it costs');

const turnoutFields = { base: share, cohesion: share, skill: share, spread: share, least: share };

export const merchBalanceSchema = z.object({
  types: z.object({ scarf: merchTypeSchema, hoodie: merchTypeSchema, tshirt: merchTypeSchema, sticker: merchTypeSchema }),
  deliveryDays: z.number().int().min(1),
  perMatch: share,
  spread: share,
  renewal: share,
  /** Appetite of a new group. */
  startAppetite: share,
  respect: z.object({ min: z.number().positive(), max: z.number().positive() }),
  seller: z.object({ none: z.number().positive(), min: z.number().positive(), max: z.number().positive() }),
  old: z.object({ price: share, demand: share }),
  npc: z.object({
    day: z.number().int().min(1).max(28),
    share,
    matches: z.number().int().min(1),
    fill: share,
  }),
  newsFrom: z.number().min(0),
  collection: z.object({
    restDays: z.number().int().min(1),
    perHead: z.number().positive(),
    ...turnoutFields,
    poor: share,
    morale: z.number().max(0),
    needMonths: z.number().min(0),
    needCash: z.number().min(0),
    newsFrom: z.number().min(0),
  }),
  party: z.object({
    restDays: z.number().int().min(1),
    prepDays: z.number().int().min(1),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1),
    fixed: z.number().min(0),
    perHead: z.number().min(0),
    hall: z.number().min(0),
    placeLevels: z.array(z.enum(['garage', 'small', 'full'])),
    spend: z.number().positive(),
    ...turnoutFields,
    good: share,
    flop: share,
    goodCohesion: z.number().min(0),
    goodMorale: z.number().min(0),
    flopMorale: z.number().max(0),
    npcChance: share,
    cashTimes: z.number().min(1),
    newsFrom: z.number().min(0),
  }),
});

export type MerchBalance = z.infer<typeof merchBalanceSchema>;
