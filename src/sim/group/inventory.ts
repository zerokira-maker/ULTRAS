/**
 * Group material stock (sez. 12, 18.5). The ONLY place that changes Group.inventory.
 *
 * Model (decided with the owner): the material lives in the group stock, kept in the hq
 * (group.hq) or, without one, at members' homes ('home': higher search risk). For every
 * match the plan chooses what to bring (MatchdayPlan.carried, sim/support/carried.ts);
 * carried illegal items face the gate check, used ones are consumed.
 *
 * Stacks: one per (type, storage), id `${type}@${storage}`, kept sorted by id (stable
 * order = deterministic iteration). Stats come from balance items.json `types`.
 *
 *   addItems(data, group, type, qty, storage?)   stock up (loot, events, purchases)
 *   removeItems(group, itemId, qty)               consume / lose / confiscate; returns removed
 *   findItem(group, itemId), stockOf(group, type), itemsWithUse(data, group, use)
 *   moveItems(data, group, itemId, storage, qty)  hq <-> home (Sonnet: inventory screen)
 *   handOverItems(data, from, into)               everything, kept where the other keeps its own
 *   defaultStorage(group)                         'hq' if the group has one
 */
import type { GameData } from '@/data/loader';
import type { ItemTypeDef, ItemUse } from '@/data/schemas/itemsBalance';
import type { Group, Item, ItemStorage } from './types';

export function itemTypeDef(data: GameData, type: string): ItemTypeDef | undefined {
  return data.balance.items.types[type];
}

export function itemId(type: string, storage: ItemStorage): string {
  return `${type}@${storage}`;
}

export function defaultStorage(group: Pick<Group, 'hq'>): ItemStorage {
  return group.hq ? 'hq' : 'home';
}

export function findItem(group: Pick<Group, 'inventory'>, id: string): Item | undefined {
  return group.inventory.find((i) => i.id === id);
}

/** Units of a type across storages. */
export function stockOf(group: Pick<Group, 'inventory'>, type: string): number {
  let n = 0;
  for (const i of group.inventory) if (i.type === type) n += i.quantity;
  return n;
}

export function hasUse(data: GameData, type: string, use: ItemUse): boolean {
  return itemTypeDef(data, type)?.uses.includes(use) ?? false;
}

export function itemsWithUse(data: GameData, group: Pick<Group, 'inventory'>, use: ItemUse): Item[] {
  return group.inventory.filter((i) => i.quantity > 0 && hasUse(data, i.type, use));
}

/** Adds units (unknown types are ignored: content removed in a newer version). Returns the stack. */
export function addItems(
  data: GameData,
  group: Pick<Group, 'inventory' | 'hq'>,
  type: string,
  quantity: number,
  storage: ItemStorage = defaultStorage(group),
): Item | null {
  const def = itemTypeDef(data, type);
  if (!def || quantity <= 0) return null;
  const id = itemId(type, storage);
  let item = findItem(group, id);
  if (!item) {
    item = {
      id,
      type,
      illegal: def.illegal,
      impact: def.impact,
      searchRisk: def.searchRisk,
      heatOnUse: def.heatOnUse,
      quantity: 0,
      storage,
    };
    group.inventory.push(item);
    group.inventory.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  item.quantity += Math.round(quantity);
  return item;
}

/** Removes up to `quantity` units; empty stacks are dropped. Returns the units removed. */
export function removeItems(group: Pick<Group, 'inventory'>, id: string, quantity: number): number {
  const item = findItem(group, id);
  if (!item || quantity <= 0) return 0;
  const n = Math.min(item.quantity, Math.round(quantity));
  item.quantity -= n;
  if (item.quantity <= 0) group.inventory = group.inventory.filter((i) => i.id !== id);
  return n;
}

/** Moves units between hq and home. 'hq' requires group.hq. Returns the units moved. */
export function moveItems(
  data: GameData,
  group: Pick<Group, 'inventory' | 'hq'>,
  id: string,
  storage: ItemStorage,
  quantity: number,
): number {
  const item = findItem(group, id);
  if (!item || item.storage === storage || (storage === 'hq' && !group.hq)) return 0;
  const type = item.type;
  const n = removeItems(group, id, quantity);
  if (n > 0) addItems(data, group, type, n, storage);
  return n;
}

/** A group that ends leaves its whole stock to another one. */
export function handOverItems(data: GameData, from: Pick<Group, 'inventory'>, into: Pick<Group, 'inventory' | 'hq'>): void {
  for (const item of [...from.inventory]) addItems(data, into, item.type, removeItems(from, item.id, item.quantity));
}

/** Without an hq nothing can stay there: everything goes home (call when the hq is lost, M8). */
export function relocateWithoutHq(data: GameData, group: Pick<Group, 'inventory' | 'hq'>): void {
  if (group.hq) return;
  for (const item of [...group.inventory]) {
    if (item.storage !== 'hq') continue;
    const n = removeItems(group, item.id, item.quantity);
    addItems(data, group, item.type, n, 'home');
  }
}

/** Stock of a new group (balance items.startingInventory). */
export function startingInventory(data: GameData, group: Pick<Group, 'hq'>): Item[] {
  const holder: Pick<Group, 'inventory' | 'hq'> = { inventory: [], hq: group.hq };
  for (const s of data.balance.items.startingInventory) addItems(data, holder, s.type, s.quantity);
  return holder.inventory;
}
