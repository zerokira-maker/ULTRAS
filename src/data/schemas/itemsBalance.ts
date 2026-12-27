import { z } from 'zod';
import { idSchema } from './common';

/**
 * Schema of src/data/balance/items.json: the group's material (sez. 12, 18.5).
 * Illegal items exist ONLY as abstract inventory entries with game statistics
 * (sez. 3): no real information on how to get, make or use them.
 *
 * Item types are data: add a type here (JSON only) and it can be stocked, carried,
 * looted and used. Uses:
 *   pyro      consumed by the curva panel 'pyro' action (sim/support/panel.ts)
 *   clash     raises the power of the side that carries it (sim/clashes/power.ts)
 *   support   legal stadium material; flags, drums and megaphones work, wear out and are bought: equipmentBalance.ts
 */

const prob = z.number().min(0).max(1);

export const ITEM_USES = ['pyro', 'clash', 'support'] as const;
export type ItemUse = (typeof ITEM_USES)[number];

export const ITEM_STORAGES = ['hq', 'home'] as const;
export type ItemStorage = (typeof ITEM_STORAGES)[number];

export const itemTypeSchema = z.object({
  illegal: z.boolean(),
  /** 0-1: effect when used (pyro: barometer boost share; clash: power contribution per unit). */
  impact: prob,
  /** 0-1: chance a stack is found when its storage is searched (x storage factor). */
  searchRisk: prob,
  /** Group heat added by each unit used. */
  heatOnUse: z.number().min(0),
  /** 0-1: base chance a carried stack is stopped at the stadium gate (legal items: 0). */
  gateRisk: prob,
  uses: z.array(z.enum(ITEM_USES)),
  /** Relative weight in clash loot tables (0 = never looted). */
  lootWeight: z.number().min(0),
});

export const itemsBalanceSchema = z.object({
  types: z.record(idSchema, itemTypeSchema),
  /** Stock of every new group (createGroup). Unknown types are rejected by the loader. */
  startingInventory: z.array(z.object({ type: idSchema, quantity: z.number().int().min(1) })),
  /** searchRisk multiplier by storage: at home is riskier than a group hq. */
  storage: z.object({ hq: z.number().min(0), home: z.number().min(0) }),
  /**
   * Gate check of carried illegal items (per stack, all or nothing):
   *   p = gateRisk * (1 + heat/100 * heatWeight) * (1 - relation/200 * relationWeight)
   *       * arrival factor (matchday.gate.arrival) * (heated gate ? heatedFactor) * (strict checks ? strictFactor)
   * capped at max. Confiscated units are lost; each adds heatPerConfiscated to the group heat.
   */
  gate: z.object({
    heatWeight: z.number().min(0),
    relationWeight: z.number().min(0),
    heatedFactor: z.number().min(1),
    strictFactor: z.number().min(1),
    max: prob,
    heatPerConfiscated: z.number().min(0),
  }),
  /** Max units of one stack carried to a match. */
  /** Minimum career level to move or throw away the group stock (inventory commands). */
  manageLevel: z.number().int().min(0),
  maxCarried: z.number().int().min(1),
});

export type ItemsBalance = z.infer<typeof itemsBalanceSchema>;
export type ItemTypeDef = z.infer<typeof itemTypeSchema>;
