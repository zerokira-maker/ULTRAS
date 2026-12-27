import { z } from 'zod';

/**
 * Schema of src/data/balance/equipment.json: the flags, drums and megaphones of a group (sez. 12, 16.1).
 * They are stacks of the group stock (items.json); rules in sim/group/equipment.ts, the same for every
 * group of the curva. What they give is in support.json (`flags`, `coordination`).
 *
 * NEED of a group: a megaphone if it has somebody who leads the chants, a drum per drummer (at most
 *   coordination.drummersNeeded, and as many again for those the match plan adds), a flag per flag waver; never
 *   more than items.maxCarried of a type.
 * WEAR. After a match the group went to, each type it brought adds
 *     units brought x wear x weatherWear (heavy rain replaces rain, wind multiplies)
 *   to its wear; every whole point is a unit that breaks.
 * PRICE. Euro a unit, from the cash of the group. New units must fit in the hq; a group without one keeps at
 *   most `homeRoom` units of material at its members' homes.
 * A LEADER who is not the protagonist (`npc`), once a month on `day`: buys what is missing, in the order of
 *   `types`, when the missing units are at least `missingShare` of the need of that type, with the cash left once
 *   the rent is set aside. What he cannot buy is told at most every `tellDays` days.
 */
export const EQUIPMENT = ['megaphone', 'drum', 'flag'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

const equipmentTypeSchema = z.object({
  price: z.number().positive(),
  /** Share of a unit gone per match. */
  wear: z.number().min(0).max(1),
});

export const equipmentBalanceSchema = z.object({
  types: z.object({ megaphone: equipmentTypeSchema, drum: equipmentTypeSchema, flag: equipmentTypeSchema }),
  weatherWear: z.object({ rain: z.number().min(1), heavyRain: z.number().min(1), wind: z.number().min(1) }),
  homeRoom: z.number().int().min(1),
  npc: z.object({
    day: z.number().int().min(1).max(28),
    missingShare: z.number().min(0).max(1),
    tellDays: z.number().int().min(0),
  }),
});

export type EquipmentBalance = z.infer<typeof equipmentBalanceSchema>;
