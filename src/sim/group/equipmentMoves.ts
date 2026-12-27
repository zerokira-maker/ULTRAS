/**
 * Flags, drums and megaphones come and go, here only (besides events, clashes and what is thrown away). Rules in
 * equipment.ts, numbers in balance/equipment.json, the same for every group of the curva. No RNG at all.
 *
 *   buyEquipment(ctx, group, units)          pays and puts it in the stock; the caller has checked money and room
 *   wearOut(ctx, group, taken, weather)      after a match: what the group took there wears, and breaks
 *   restock(ctx, group)                      what a leader who is not the protagonist buys, once a month
 */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import { EQUIPMENT } from '@/data/schemas/equipmentBalance';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { moveCash } from '@/sim/economy/ledger';
import { costOf, countOf, equipmentNeed, missingEquipment, moneyFor, protagonistBuys, roomFor, shoppingList, unitsOf, type Units } from './equipment';
import { tellEquipment } from './equipmentMessages';
import { addItems, removeItems, stockOf, typeOfStack } from './inventory';
import { groupLeaderId } from './queries';
import type { Group } from './types';

/** Wear is kept with this many decimals: sums of small shares, always the same. */
const PRECISION = 1e4;
const tidy = (wear: number): number => Math.round(wear * PRECISION) / PRECISION;

export function buyEquipment({ world, data }: SimContext, group: Group, units: Units): void {
  moveCash(world, data, group, 'equipment', -costOf(data, units));
  for (const type of EQUIPMENT) {
    if (units[type] <= 0) continue;
    // Nothing old is left: what comes now is all new.
    if (stockOf(group, type) === 0) group.wear[type] = 0;
    addItems(data, group, type, units[type]);
  }
}

/** `taken`: item id -> units the group had at the match. `weather`: factor of the day. */
export function wearOut(ctx: SimContext, group: Group, taken: Record<string, number>, weather: number): void {
  const { world, data } = ctx;
  const need = equipmentNeed(data, group);
  const short = unitsOf(() => 0);
  for (const type of EQUIPMENT) {
    const stacks = Object.entries(taken).filter(([id]) => typeOfStack(id) === type);
    const units = stacks.reduce((sum, [, n]) => sum + n, 0);
    const before = stockOf(group, type);
    if (units <= 0 || before <= 0) continue;
    const wear = tidy(group.wear[type] + units * data.balance.equipment.types[type].wear * weather);
    let broken = Math.floor(wear);
    group.wear[type] = tidy(wear - broken);
    for (const [id, n] of stacks) if (broken > 0) broken -= removeItems(group, id, Math.min(n, broken));
    const now = stockOf(group, type);
    if (now === 0) group.wear[type] = 0;
    if (now < before && before >= need[type] && now < need[type]) short[type] = need[type] - now;
  }
  if (countOf(short) > 0 && protagonistBuys(world, data, group)) tellEquipment(ctx, group, 'broken', short, { cost: costOf(data, short) });
}

/** What he cannot buy is not told every month. */
function tellBlocked(ctx: SimContext, group: Group, left: Units): void {
  const { world, data } = ctx;
  const told = group.equipmentToldOn;
  if (told && diffDays(told, world.date) < data.balance.equipment.npc.tellDays) return;
  group.equipmentToldOn = world.date;
  // "The money would be there": enough for one of the pieces, at least.
  const cheapest = Math.min(...EQUIPMENT.filter((type) => left[type] > 0).map((type) => data.balance.equipment.types[type].price));
  const noRoom = roomFor(data, group) <= 0 && moneyFor(data, group, false) >= cheapest;
  tellEquipment(ctx, group, noRoom ? 'noRoom' : 'noMoney', left, { cost: costOf(data, left) });
}

export function restock(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  // Who runs the material of our group sees to it himself.
  if (!groupLeaderId(group) || protagonistBuys(world, data, group)) return;
  const { missingShare } = data.balance.equipment.npc;
  const list = shoppingList(data, group, moneyFor(data, group, false), missingShare);
  if (countOf(list) > 0)
    withCashNotice(ctx, null, () => {
      buyEquipment(ctx, group, list);
      tellEquipment(ctx, group, 'bought', list, { cost: costOf(data, list) });
    });
  const need = equipmentNeed(data, group);
  const missing = missingEquipment(data, group);
  const left = unitsOf((type) => (missing[type] > 0 && missing[type] >= missingShare * need[type] ? missing[type] : 0));
  if (countOf(left) > 0) tellBlocked(ctx, group, left);
}
