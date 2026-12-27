/**
 * View model of the flags, drums and megaphones of our group (sez. 12): what there is, what it takes, how worn it
 * is, and what the protagonist can buy. Read-only, rules in equipment.ts.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { EQUIPMENT, type Equipment } from '@/data/schemas/equipmentBalance';
import { buyBlock, costOf, countOf, equipmentBuyer, equipmentErrorKey, equipmentNeed, missingEquipment, unitsOf, type Units } from './equipment';
import { equipmentNamesKey } from './equipmentMessages';
import { stockOf } from './inventory';
import type { Group } from './types';

export interface EquipmentRow {
  type: Equipment;
  have: number;
  need: number;
  /** Percent: at 100 one of them breaks. */
  wear: number;
  price: number;
  /** Why he cannot buy one, null = he can. */
  blockedKey: string | null;
}

export interface EquipmentView {
  /** He decides (leader), buys for his leader (keeper) or watches (null). */
  access: 'leader' | 'keeper' | null;
  rows: EquipmentRow[];
  /** What is missing, all together; null = nothing. */
  missing: { units: Units; namesKey: string; cost: number; blockedKey: string | null } | null;
}

export function getEquipmentView(world: World, data: GameData, group: Group): EquipmentView {
  const buyer = equipmentBuyer(world, data);
  const access = typeof buyer === 'string' ? null : buyer.alone ? 'leader' : 'keeper';
  const blockOf = (units: Units): string | null => {
    const blocked = access && buyBlock(data, group, units, access === 'leader');
    return blocked && equipmentErrorKey(blocked);
  };
  const need = equipmentNeed(data, group);
  const missing = missingEquipment(data, group);
  return {
    access,
    // Most of them first.
    rows: [...EQUIPMENT].reverse().map((type) => ({
      type,
      have: stockOf(group, type),
      need: need[type],
      // What was lost took its wear with it (buyEquipment starts again from new).
      wear: stockOf(group, type) > 0 ? Math.round(group.wear[type] * 100) : 0,
      price: data.balance.equipment.types[type].price,
      blockedKey: blockOf(unitsOf((t) => (t === type ? 1 : 0))),
    })),
    missing:
      countOf(missing) > 0
        ? { units: missing, namesKey: equipmentNamesKey(missing), cost: costOf(data, missing), blockedKey: blockOf(missing) }
        : null,
  };
}
