/**
 * What a group takes to a match from its stock (sez. 16.1). Flags, drums and megaphones go by themselves, as many
 * as serve (sim/group/equipment.ts equipmentNeed); the plan of the protagonist's group can say otherwise
 * (MatchdayPlan.equipmentChosen) and add the rest (MatchdayPlan.carried). What is taken counts in the stand
 * (support/index.ts), wears out (group/equipmentMoves.ts) and can be lost on the way (clashes). Pure reads.
 *
 *   intendedFor(data, group, plan)            before the gate: item id -> units, never more than there is
 *   takenTo(world, data, group, match)        the same, or what passed the gate once the plan is sealed; nothing
 *                                             when the group does not travel (trip banned or cancelled)
 *   equipmentAt(world, data, group, match)    flags, drums and megaphones among it
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { EQUIPMENT, type Equipment } from '@/data/schemas/equipmentBalance';
import { ITEM_STORAGES } from '@/data/schemas/itemsBalance';
import { equipmentNeed, isEquipment, unitsOf, type Units } from '@/sim/group/equipment';
import { findItem, itemId, stockOf, typeOfStack } from '@/sim/group/inventory';
import type { Group } from '@/sim/group/types';
import { plannerGroup } from './planBase';
import type { MatchdayPlan } from './types';

type Taken = Record<string, number>;

const only = (taken: Taken, keep: (type: string) => boolean): Taken =>
  Object.fromEntries(Object.entries(taken).filter(([id]) => keep(typeOfStack(id))));

/** As many as serve, first those in the hq. */
function serving(data: GameData, group: Group, plan?: MatchdayPlan): Taken {
  const need = equipmentNeed(data, group, plan?.assignments);
  const out: Taken = {};
  for (const type of EQUIPMENT) {
    let left = need[type];
    for (const storage of ITEM_STORAGES) {
      const n = Math.min(left, stockOf(group, type, storage), data.balance.items.maxCarried);
      if (n > 0) out[itemId(type, storage)] = n;
      left -= n;
    }
  }
  return out;
}

export function intendedFor(data: GameData, group: Group, plan?: MatchdayPlan): Taken {
  const picked: Taken = {};
  for (const [id, n] of Object.entries(plan?.carried ?? {})) {
    const units = Math.min(n, findItem(group, id)?.quantity ?? 0);
    if (units > 0) picked[id] = units;
  }
  if (plan?.equipmentChosen) return picked;
  return { ...only(picked, (type) => !isEquipment(type)), ...serving(data, group, plan) };
}

export function takenTo(world: World, data: GameData, group: Group, matchId: string): Taken {
  const ours = plannerGroup(world)?.id === group.id;
  const trip = world.matchdayPlans[matchId]?.travel?.status;
  // A ban is for the whole curva, a trip nobody could organize for our group only.
  if (trip === 'banned' || (ours && trip === 'cancelled')) return {};
  const plan = ours ? world.matchdayPlans[matchId] : undefined;
  if (!plan?.prematch) return intendedFor(data, group, plan);
  // Closed sector: outside the walls they have what they would have brought in, no pyro.
  if (plan.prematch.closed) return plan.prematch.closed === 'outside' ? serving(data, group, plan) : {};
  return Object.fromEntries(plan.prematch.carried.filter((c) => !c.confiscated && c.quantity > 0).map((c) => [c.itemId, c.quantity]));
}

const countIn = (taken: Taken): Units => {
  const count = (type: Equipment): number =>
    Object.entries(taken).reduce((sum, [id, n]) => sum + (typeOfStack(id) === type ? n : 0), 0);
  return unitsOf(count);
};

export const equipmentAt = (world: World, data: GameData, group: Group, matchId: string): Units =>
  countIn(takenTo(world, data, group, matchId));

/** What it would take if nobody planned anything. */
export const usualEquipment = (data: GameData, group: Group): Units => countIn(serving(data, group));
