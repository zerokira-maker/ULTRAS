/**
 * Group material stock (sez. 12, 18.5). The ONLY place that changes Group.inventory.
 *
 * Model (decided with the owner): the material lives in the group stock, kept in the hq
 * (group.hq, as much as fits: balance hq.capacity) or at members' homes ('home': higher
 * search risk). For every
 * match the plan chooses what to bring (MatchdayPlan.carried, sim/support/carried.ts);
 * carried illegal items face the gate check, used ones are consumed.
 *
 * Stacks: one per (type, storage), id `${type}@${storage}`, kept sorted by id (stable
 * order = deterministic iteration). Stats come from balance items.json `types`.
 *
 *   addItems(data, group, type, qty, storage?)   stock up (loot, events, purchases); what does not fit goes home
 *   removeItems(group, itemId, qty)               consume / lose / confiscate; returns removed
 *   findItem(group, itemId), stockOf(group, type), itemsWithUse(data, group, use)
 *   moveItems(data, group, itemId, storage, qty)  hq <-> home
 *   fitStock(data, group)                         after a change of place: the surplus goes home
 *   moveIntoHq(data, group)                       first place: everything that fits
 *   handOverItems(data, from, into)               everything, kept where the other keeps its own
 *   defaultStorage(group)                         'hq' if the group has one
 */
import type { GameData } from '@/data/loader';
import type { ItemTypeDef, ItemUse } from '@/data/schemas/itemsBalance';
import { capacityOf, placeOf } from './hq';
import type { Group, Item, ItemStorage } from './types';

export function itemTypeDef(data: GameData, type: string): ItemTypeDef | undefined {
  return data.balance.items.types[type];
}

export function itemId(type: string, storage: ItemStorage): string {
  return `${type}@${storage}`;
}

export const typeOfStack = (id: string): string => id.slice(0, id.lastIndexOf('@'));

export function defaultStorage(group: Pick<Group, 'hq'>): ItemStorage {
  return group.hq ? 'hq' : 'home';
}

export function findItem(group: Pick<Group, 'inventory'>, id: string): Item | undefined {
  return group.inventory.find((i) => i.id === id);
}

/** Units of a type, in one storage or across them. */
export function stockOf(group: Pick<Group, 'inventory'>, type: string, storage?: ItemStorage): number {
  let n = 0;
  for (const i of group.inventory) if (i.type === type && (!storage || i.storage === storage)) n += i.quantity;
  return n;
}

export function hasUse(data: GameData, type: string, use: ItemUse): boolean {
  return itemTypeDef(data, type)?.uses.includes(use) ?? false;
}

export function itemsWithUse(data: GameData, group: Pick<Group, 'inventory'>, use: ItemUse): Item[] {
  return group.inventory.filter((i) => i.quantity > 0 && hasUse(data, i.type, use));
}

/** Units kept in the hq. */
export function unitsInHq(group: Pick<Group, 'inventory'>): number {
  let n = 0;
  for (const i of group.inventory) if (i.storage === 'hq') n += i.quantity;
  return n;
}

/** Units that still fit in the hq. */
export const roomInHq = (data: GameData, group: Pick<Group, 'inventory' | 'hq'>): number =>
  Math.max(0, capacityOf(data, placeOf(group)) - unitsInHq(group));

function put(group: Pick<Group, 'inventory'>, type: string, def: ItemTypeDef, quantity: number, storage: ItemStorage): void {
  if (quantity <= 0) return;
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
  item.quantity += quantity;
}

/**
 * Adds units (unknown types are ignored: content removed in a newer version). In the hq only as many as
 * fit, the others go home.
 */
export function addItems(
  data: GameData,
  group: Pick<Group, 'inventory' | 'hq'>,
  type: string,
  quantity: number,
  storage: ItemStorage = defaultStorage(group),
): void {
  const def = itemTypeDef(data, type);
  if (!def) return;
  const units = Math.round(quantity);
  const inside = storage === 'hq' ? Math.min(units, roomInHq(data, group)) : 0;
  put(group, type, def, inside, 'hq');
  put(group, type, def, units - inside, 'home');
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

/** Moves units between hq and home. Into the hq only as many as fit, none without one. Returns the units moved. */
export function moveItems(
  data: GameData,
  group: Pick<Group, 'inventory' | 'hq'>,
  id: string,
  storage: ItemStorage,
  quantity: number,
): number {
  const item = findItem(group, id);
  if (!item || item.storage === storage) return 0;
  const type = item.type;
  const n = removeItems(group, id, storage === 'hq' ? Math.min(quantity, roomInHq(data, group)) : quantity);
  if (n > 0) addItems(data, group, type, n, storage);
  return n;
}

/** A group that ends leaves its whole stock to another one. */
export function handOverItems(data: GameData, from: Pick<Group, 'inventory'>, into: Pick<Group, 'inventory' | 'hq'>): void {
  for (const item of [...from.inventory]) addItems(data, into, item.type, removeItems(from, item.id, item.quantity));
}

/** The stacks of a storage, illegal ones first (they are safer in the hq) or last. */
const stacksIn = (group: Pick<Group, 'inventory'>, storage: ItemStorage, illegalFirst: boolean): Item[] =>
  [false, true].flatMap((legal) => group.inventory.filter((i) => i.storage === storage && i.illegal === (legal !== illegalFirst)));

/** What does not fit any more goes home, legal material first. Without an hq nothing fits. Returns the units moved. */
export function fitStock(data: GameData, group: Pick<Group, 'inventory' | 'hq'>): number {
  const surplus = unitsInHq(group) - capacityOf(data, placeOf(group));
  let left = surplus;
  for (const item of stacksIn(group, 'hq', false)) if (left > 0) left -= moveItems(data, group, item.id, 'home', left);
  return Math.max(0, surplus);
}

/** A group that had no place takes its material out of the homes, illegal first, as much as fits. */
export function moveIntoHq(data: GameData, group: Pick<Group, 'inventory' | 'hq'>): void {
  for (const item of stacksIn(group, 'home', true)) moveItems(data, group, item.id, 'hq', item.quantity);
}

/** Stock of a new group (balance items.startingInventory). */
export function startingInventory(data: GameData, group: Pick<Group, 'hq'>): Item[] {
  const holder: Pick<Group, 'inventory' | 'hq'> = { inventory: [], hq: group.hq };
  for (const s of data.balance.items.startingInventory) addItems(data, holder, s.type, s.quantity);
  return holder.inventory;
}
