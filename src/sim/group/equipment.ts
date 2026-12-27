/**
 * Flags, drums and megaphones of a group: what it needs, what it is missing, what it can buy and why not
 * (error.equipment.<key>). Formulas: header of src/data/schemas/equipmentBalance.ts, the same for every group of
 * the curva. Pure reads, no RNG: equipmentMoves.ts acts on them, equipmentViews.ts shows them, and
 * sim/support/brought.ts says what goes to a match.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { EQUIPMENT, type Equipment } from '@/data/schemas/equipmentBalance';
import { cashOverRent } from '@/sim/economy/spending';
import { roomInHq, stockOf } from './inventory';
import { groupRunBy, protagonistLeads } from './queries';
import type { Group } from './types';

export type Units = Record<Equipment, number>;

export const EQUIPMENT_ERRORS = ['notMember', 'role', 'noMoney', 'rentAside', 'noRoom'] as const;
export type EquipmentError = (typeof EQUIPMENT_ERRORS)[number];
export const equipmentErrorKey = (e: EquipmentError): string => `error.equipment.${e}`;

export const isEquipment = (type: string): type is Equipment => (EQUIPMENT as readonly string[]).includes(type);
export const unitsOf = (count: (type: Equipment) => number): Units => ({
  megaphone: count('megaphone'),
  drum: count('drum'),
  flag: count('flag'),
});

const holders = (group: Pick<Group, 'roles'>, roleIds: readonly string[]): string[] => roleIds.flatMap((r) => group.roles[r] ?? []);

/** Its flag wavers and drummers by role, and the members a match plan adds to them. */
export const flagWaversOf = (data: GameData, group: Pick<Group, 'roles'>, assigned: readonly string[] = []): string[] => [
  ...new Set([...holders(group, data.balance.support.flags.waverRoles), ...assigned]),
];
export const drummersOf = (data: GameData, group: Pick<Group, 'roles'>, assigned: readonly string[] = []): string[] => [
  ...new Set([...holders(group, data.balance.support.coordination.drummerRoles), ...assigned]),
];

/** What the group makes use of at a match: a drum for each of its drummers and for each one the plan adds, both as many as serve. */
export function equipmentNeed(
  data: GameData,
  group: Pick<Group, 'roles'>,
  assigned: { flagWavers: readonly string[]; drummers: readonly string[] } = { flagWavers: [], drummers: [] },
): Units {
  const { leaderRoles, drummersNeeded } = data.balance.support.coordination;
  // Nobody takes more than this of a type (balance items.maxCarried).
  const most = (units: number): number => Math.min(units, data.balance.items.maxCarried);
  const drummers = drummersOf(data, group).length;
  const added = drummersOf(data, group, assigned.drummers).length - drummers;
  return {
    megaphone: holders(group, leaderRoles).length > 0 ? 1 : 0,
    drum: most(Math.min(drummersNeeded, drummers) + Math.min(drummersNeeded, added)),
    flag: most(flagWaversOf(data, group, assigned.flagWavers).length),
  };
}

/** Units it should have and has not. */
export function missingEquipment(data: GameData, group: Pick<Group, 'roles' | 'inventory'>): Units {
  const need = equipmentNeed(data, group);
  return unitsOf((type) => Math.max(0, need[type] - stockOf(group, type)));
}

export const costOf = (data: GameData, units: Units): number =>
  EQUIPMENT.reduce((sum, type) => sum + units[type] * data.balance.equipment.types[type].price, 0);
export const countOf = (units: Units): number => EQUIPMENT.reduce((sum, type) => sum + units[type], 0);

/** Units that still fit where the group keeps its material. */
export function roomFor(data: GameData, group: Pick<Group, 'inventory' | 'hq'>): number {
  if (group.hq) return roomInHq(data, group);
  const kept = group.inventory.reduce((sum, item) => sum + item.quantity, 0);
  return Math.max(0, data.balance.equipment.homeRoom - kept);
}

/** What can be spent on it: the leader answers for the whole cash, anybody else leaves the rent aside. */
export const moneyFor = (data: GameData, group: Group, alone: boolean): number =>
  alone ? group.treasury : Math.min(group.treasury, cashOverRent(data, group));

/**
 * What to buy of what is missing, as far as money and room go. `share`: a type is bought only when at least
 * this share of its need is missing.
 */
export function shoppingList(data: GameData, group: Group, money: number, share = 0): Units {
  const need = equipmentNeed(data, group);
  const missing = missingEquipment(data, group);
  let left = money;
  let room = roomFor(data, group);
  const list = unitsOf(() => 0);
  for (const type of EQUIPMENT) {
    if (missing[type] < share * need[type]) continue;
    const { price } = data.balance.equipment.types[type];
    const n = Math.max(0, Math.min(missing[type], room, Math.floor(left / price)));
    list[type] = n;
    left -= n * price;
    room -= n;
  }
  return list;
}

/** The protagonist's group and whether he decides alone or for his leader; else why it is not up to him. */
export function equipmentBuyer(world: World, data: GameData): { group: Group; alone: boolean } | EquipmentError {
  const group = groupRunBy(world, data, [ROLE.materialsKeeper]);
  return typeof group === 'string' ? group : { group, alone: protagonistLeads(world, data, group.id) };
}

/** Is the equipment of this group the business of the protagonist? */
export function protagonistBuys(world: World, data: GameData, group: Group): boolean {
  const buyer = equipmentBuyer(world, data);
  return typeof buyer !== 'string' && buyer.group.id === group.id;
}

export function buyBlock(data: GameData, group: Group, units: Units, alone: boolean): EquipmentError | null {
  const cost = costOf(data, units);
  if (group.treasury < cost) return 'noMoney';
  if (moneyFor(data, group, alone) < cost) return 'rentAside';
  return roomFor(data, group) < countOf(units) ? 'noRoom' : null;
}
