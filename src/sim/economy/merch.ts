/**
 * Scarves, hoodies, T-shirts and stickers of a group (sez. 21): who sees to them, how many are likely to be sold, what
 * can be ordered and why not (error.merch.<key>). Formulas: header of src/data/schemas/merchBalance.ts, the same
 * for every group of the curva. Pure reads, no RNG: merchMoves.ts acts on them, merchViews.ts shows them.
 */
import { month } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { MERCH, type Merch } from '@/data/schemas/merchBalance';
import { homeSchedule, sectorClosed } from '@/sim/club/sector';
import type { Match } from '@/sim/football/types';
import { countOf, missingEquipment, moneyFor } from '@/sim/group/equipment';
import { capacityOf, placeOf } from '@/sim/group/hq';
import { unitsInHq } from '@/sim/group/inventory';
import { groupRunBy, protagonistLeads } from '@/sim/group/queries';
import type { Group, MerchState } from '@/sim/group/types';
import { ATTRIBUTE_MAX } from '@/sim/members/growth';
import { groupSize } from './groupFinance';

export type Pieces = Record<Merch, number>;

export const MERCH_ERRORS = ['notMember', 'role', 'noMoney', 'rentAside', 'noRoom'] as const;
export type MerchError = (typeof MERCH_ERRORS)[number];
export const merchErrorKey = (e: MerchError): string => `error.merch.${e}`;

/** Appetites are kept with this many decimals: sums of small shares, always the same. */
const PRECISION = 1e4;
export const tidy = (share: number): number => Math.round(share * PRECISION) / PRECISION;

export const piecesOf = (count: (type: Merch) => number): Pieces => ({
  scarf: count('scarf'),
  hoodie: count('hoodie'),
  tshirt: count('tshirt'),
  sticker: count('sticker'),
});
export const totalOf = (pieces: Pieces): number => MERCH.reduce((sum, type) => sum + pieces[type], 0);

export const newMerch = (data: GameData): MerchState => ({
  stock: piecesOf(() => 0),
  old: piecesOf(() => 0),
  sold: piecesOf(() => 0),
  appetite: piecesOf(() => data.balance.merch.startAppetite),
  orders: [],
});

/* ------------------------------------------------------------- the store */

export const arriving = (group: Pick<Group, 'merch'>, type: Merch): number =>
  group.merch.orders.reduce((sum, o) => sum + (o.type === type ? o.pieces : 0), 0);

/** Boxes of merchandise, what is on its way included when `ordered`: a started one counts whole. */
export function boxesOf(data: GameData, group: Pick<Group, 'merch'>, ordered = false): number {
  const { stock, old } = group.merch;
  return MERCH.reduce((sum, type) => {
    const pieces = stock[type] + old[type] + (ordered ? arriving(group, type) : 0);
    return sum + Math.ceil(pieces / data.balance.merch.types[type].batch);
  }, 0);
}

/** Where its boxes are: they get what the material leaves them, so they never keep a flag out of the place. */
export function boxesAt(data: GameData, group: Pick<Group, 'merch' | 'hq' | 'inventory'>): { hq: number; home: number } {
  const boxes = boxesOf(data, group);
  const hq = Math.min(boxes, Math.max(0, capacityOf(data, placeOf(group)) - unitsInHq(group)));
  return { hq, home: boxes - hq };
}

/** Batches that can still be ordered: the material and what is missing of it come first. */
export function merchRoom(data: GameData, group: Group): number {
  const kept = group.hq ? unitsInHq(group) : group.inventory.reduce((sum, item) => sum + item.quantity, 0);
  const place = group.hq ? capacityOf(data, placeOf(group)) : data.balance.equipment.homeRoom;
  return Math.max(0, place - kept - countOf(missingEquipment(data, group)) - boxesOf(data, group, true));
}

/* ------------------------------------------------------------ the demand */

/** Who runs the stall: the better he is with money and ideas, the more he sells. */
export function sellerFactor(world: World, data: GameData, group: Group): number {
  const cfg = data.balance.merch.seller;
  const a = world.members[group.roles[ROLE.merchandising]?.[0] ?? '']?.attributes;
  return a ? cfg.min + ((cfg.max - cfg.min) * (a.moneyManagement + a.creativity)) / 2 / ATTRIBUTE_MAX : cfg.none;
}

/** Pieces its people would have in all, if everybody who likes one had it. */
export function wantedBy(data: GameData, group: Group, type: Merch): number {
  const { respect, types } = data.balance.merch;
  return groupSize(group) * types[type].wanted * (respect.min + ((respect.max - respect.min) * group.stats.respect) / 100);
}

/** Expected sale at a home match of that month. */
export function expectedSale(
  data: GameData,
  group: Group,
  type: Merch,
  at: { month: number; seller: number; appetite?: number },
): number {
  const cfg = data.balance.merch;
  const appetite = at.appetite ?? group.merch.appetite[type];
  return wantedBy(data, group, type) * appetite * cfg.perMatch * (cfg.types[type].months[String(at.month)] ?? 1) * at.seller;
}

/** Home matches still to play with the curva open, today's included. */
export const stallsToCome = (world: World): Match[] =>
  homeSchedule(world).filter((m) => !m.result && m.date >= world.date && !sectorClosed(world, m));

export const renewed = (data: GameData, appetite: number): number => tidy(appetite + data.balance.merch.renewal * (1 - appetite));

/** Pieces he can expect to sell at these matches, when there are always enough. */
export function expectedSales(world: World, data: GameData, group: Group, type: Merch, matches: readonly Match[]): number {
  const seller = sellerFactor(world, data, group);
  const wanted = wantedBy(data, group, type);
  if (wanted <= 0) return 0;
  let appetite = group.merch.appetite[type];
  let now = month(world.date);
  let total = 0;
  for (const match of matches) {
    const at = month(match.date);
    for (; now !== at; now = (now % 12) + 1) appetite = renewed(data, appetite);
    const sale = expectedSale(data, group, type, { month: at, seller, appetite });
    total += sale;
    appetite = Math.max(0, appetite - sale / wanted);
  }
  return total;
}

/* -------------------------------------------------------------------- who */

/** The protagonist's group and whether he decides alone or for his leader; else why it is not up to him. */
export function merchRunner(world: World, data: GameData): { group: Group; alone: boolean } | MerchError {
  const group = groupRunBy(world, data, [ROLE.merchandising]);
  return typeof group === 'string' ? group : { group, alone: protagonistLeads(world, data, group.id) };
}

export function protagonistSells(world: World, data: GameData, group: Group): boolean {
  const runner = merchRunner(world, data);
  return typeof runner !== 'string' && runner.group.id === group.id;
}

/** Whole euros, as every price at the stall. */
export const priceOf = (data: GameData, type: Merch, old = false): number => {
  const { price } = data.balance.merch.types[type];
  return old ? Math.max(1, Math.round(price * data.balance.merch.old.price)) : price;
};

export const orderCost = (data: GameData, type: Merch, batches: number): number =>
  batches * data.balance.merch.types[type].batch * data.balance.merch.types[type].cost;

export function orderBlock(data: GameData, group: Group, type: Merch, batches: number, alone: boolean): MerchError | null {
  const cost = orderCost(data, type, batches);
  if (group.treasury < cost) return 'noMoney';
  if (moneyFor(data, group, alone) < cost) return 'rentAside';
  return merchRoom(data, group) < batches ? 'noRoom' : null;
}
