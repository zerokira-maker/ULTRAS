/** What events see and do about the flags, drums and megaphones of the protagonist's group (condition equipment, effect buyEquipment, text params). */
import type { SimContext } from '@/core/system';
import type { TextParams } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition } from '@/data/schemas/events';
import { buyBlock, costOf, countOf, missingEquipment, moneyFor, shoppingList } from './equipment';
import { equipmentNames } from './equipmentMessages';
import { buyEquipment } from './equipmentMoves';
import { moveCash } from '@/sim/economy/ledger';
import { getProtagonist } from '@/sim/members/people';
import { equipmentAt } from '@/sim/support/brought';
import { protagonistLeads } from './queries';
import type { Group } from './types';

type EquipmentCondition = Extract<Condition, { type: 'equipment' }>;

export function equipmentCondition({ world, data }: Pick<SimContext, 'world' | 'data'>, group: Group | null, c: EquipmentCondition): boolean {
  if (!group) return false;
  const last = getProtagonist(world).career.lastMatch;
  if (c.brought && !(last && equipmentAt(world, data, group, last.matchId)[c.brought] > 0)) return false;
  const missing = missingEquipment(data, group);
  if (c.missing !== undefined && countOf(missing) > 0 !== c.missing) return false;
  return c.payable === undefined || (buyBlock(data, group, missing, protagonistLeads(world, data, group.id)) === null) === c.payable;
}

/**
 * The answer can come days later: what is missing by then, as far as money and room go. `collected`: the share of
 * the cost that comes from the members, never more than what is spent.
 */
export function buyMissing(ctx: SimContext, group: Group, collected = 0): void {
  const { world, data } = ctx;
  const list = shoppingList(data, group, moneyFor(data, group, protagonistLeads(world, data, group.id)));
  if (collected > 0) moveCash(world, data, group, 'eventsIn', Math.round(collected * costOf(data, list)));
  buyEquipment(ctx, group, list);
}

export function equipmentParams(data: GameData, group: Group): TextParams {
  const missing = missingEquipment(data, group);
  return countOf(missing) > 0 ? { missing: equipmentNames(missing), missingCost: costOf(data, missing) } : {};
}
