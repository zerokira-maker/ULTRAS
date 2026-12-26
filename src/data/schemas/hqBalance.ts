import { z } from 'zod';

/**
 * Schema of src/data/balance/hq.json: the place of a group (sez. 12 "Sede"). Rent and bar are in
 * economy.json (`group.rent`, `group.bar`). Rules in sim/group/hq.ts, the same for every group of the curva.
 *
 * MOVING. Taking a place costs `advanceMonths` months of its rent, not given back, plus the rent still owed for
 *   the old one. Giving it up costs the rent owed.
 * RENT. What a group cannot pay at the end of the month is owed, and asked for again with the next rent. When it
 *   owes `evictionMonths` months, it loses the place: `evicted` hits respect, cohesion, the morale of the members
 *   and the respect of the leader.
 * WHAT IT GIVES. capacity: units of material (the rest stays at members' homes). workshop: days to prepare a
 *   choreography x this. meetingRoom: points added to the cohesion the group tends to.
 * A SENSIBLE LEADER (`npc`, also what the hq-manager suggests to the protagonist). With
 *   steady(P) = mean monthly balance of the fixed lines with the place P:
 *   bigger    next place up, if steady >= spare x its rent (trips and choreographies cost too), no move in the
 *             last restDays, and cash >= cost + keepMonths x its rent
 *   cheaper   when steady of today's place < 0, and there is rent owed or cash < worryMonths x rent: the best
 *             cheaper place with steady >= 0 whose cost it can pay, else none
 *   Every month, on `day`, a leader acts on it with chance: bigger growChance, cheaper organization / 20.
 * PROPOSAL of the hq-manager to a leader who is not him, P(yes) = 1 / (1 + e^(-slope * s)),
 *   s = sense * w_sense + relation / 100 * w_relation + (organization + negotiation - 20) / 20 * w_skill
 *   sense, -1..1: bigger = min(steady / rent, (cash - cost) / (keepMonths x rent) - 1);
 *   cheaper or none = 1 when today's place is too much (as above), else -1.
 *   After a no, he can try again in `restDays`. `likely` / `unlikely`: chances from which the screen says so.
 */
const months = z.number().int().min(1);
const chance = z.number().min(0).max(1);

export const HQ_LEVELS = ['garage', 'small', 'full'] as const;
export type HqLevel = (typeof HQ_LEVELS)[number];

export const hqBalanceSchema = z.object({
  advanceMonths: months,
  evictionMonths: months,
  capacity: z
    .object({ garage: z.number().int().min(1), small: z.number().int().min(1), full: z.number().int().min(1) })
    .refine((c) => c.garage <= c.small && c.small <= c.full, 'A bigger place cannot hold less'),
  workshop: z.object({ none: chance, garage: chance, small: chance, full: chance }),
  meetingRoom: z.object({ none: z.number(), garage: z.number(), small: z.number(), full: z.number() }),
  evicted: z.object({
    respect: z.number().max(0),
    cohesion: z.number().max(0),
    morale: z.number().max(0),
    leaderRespect: z.number().max(0),
  }),
  npc: z.object({
    day: z.number().int().min(1).max(28),
    restDays: z.number().int().min(0),
    keepMonths: months,
    worryMonths: months,
    spare: z.number().min(0),
    growChance: chance,
  }),
  proposal: z.object({
    slope: z.number().positive(),
    sense: z.number(),
    relation: z.number(),
    skill: z.number(),
    restDays: z.number().int().min(0),
    likely: chance,
    unlikely: chance,
  }),
});

export type HqBalance = z.infer<typeof hqBalanceSchema>;
