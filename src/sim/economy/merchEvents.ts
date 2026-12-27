/** What events see and do about the merchandise, the collections and the parties of the protagonist's group (conditions merch and fundraiser, effects orderMerch, sellMerch, loseMerch, merchAppetite, partyTurnout, text params). */
import { diffDays, type GameDate } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import { MERCH, type Merch } from '@/data/schemas/merchBalance';
import { protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { moveCash } from './ledger';
import { orderBlock, orderCost, tidy, totalOf } from './merch';
import { orderMerch, sellPieces } from './merchMoves';

type ConditionOf<T extends Condition['type']> = Extract<Condition, { type: T }>;
type MerchEffect = Extract<Effect, { type: 'orderMerch' | 'sellMerch' | 'loseMerch' | 'merchAppetite' | 'partyTurnout' }>;

/** Of one type, or all together. */
const count = (pieces: Record<Merch, number>, item: Merch | undefined): number => (item ? pieces[item] : totalOf(pieces));

export function merchCondition({ world, data }: Pick<SimContext, 'world' | 'data'>, group: Group | null, c: ConditionOf<'merch'>): boolean {
  if (!group) return false;
  const { merch } = group;
  if (c.min !== undefined && count(merch.stock, c.item) < c.min) return false;
  if (c.old !== undefined && count(merch.old, c.item) < c.old) return false;
  if (c.sold !== undefined && count(merch.sold, c.item) < c.sold) return false;
  if (c.idle !== undefined && (totalOf(merch.stock) + totalOf(merch.old) + merch.orders.length === 0) !== c.idle) return false;
  return !c.canOrder || orderBlock(data, group, c.canOrder, 1, protagonistLeads(world, data, group.id)) === null;
}

/** Days from the first date to the second one are within 0 and `max`. */
const within = (from: GameDate | null | undefined, to: GameDate | null | undefined, max: number): boolean => {
  const days = from && to ? diffDays(from, to) : -1;
  return days >= 0 && days <= max;
};

export function fundraiserCondition(world: World, group: Group | null, c: ConditionOf<'fundraiser'>): boolean {
  if (!group) return false;
  const { collectionOn, partyOn, partyFlop, party } = group.fundraising;
  if (c.collectionWithin !== undefined && !within(collectionOn, world.date, c.collectionWithin)) return false;
  if (c.partyWithin !== undefined && !within(partyOn, world.date, c.partyWithin)) return false;
  if (c.flop !== undefined && (partyOn === null || partyFlop !== c.flop)) return false;
  return c.partyIn === undefined || within(world.date, party?.date, c.partyIn);
}

/** The answer can come days later: it counts for what there is by then. */
export function applyMerchEffect(ctx: SimContext, group: Group, e: MerchEffect): void {
  const { world, data } = ctx;
  const { merch, fundraising } = group;
  switch (e.type) {
    case 'orderMerch':
      if (orderBlock(data, group, e.item, e.batches, protagonistLeads(world, data, group.id)) === null) orderMerch(ctx, group, e.item, e.batches);
      return;
    case 'sellMerch':
      moveCash(world, data, group, 'merchIn', sellPieces(data, group, e.item, e.old ? 'old' : 'stock', e.pieces, e.strangers));
      return;
    case 'loseMerch':
      for (const type of e.item ? [e.item] : MERCH) {
        const pieces = merch[e.old ? 'old' : 'stock'];
        pieces[type] = Math.max(0, pieces[type] - (e.pieces ?? 0) - Math.round(pieces[type] * (e.share ?? 0)));
      }
      return;
    case 'merchAppetite':
      for (const type of e.item ? [e.item] : MERCH) merch.appetite[type] = Math.min(1, Math.max(0, tidy(merch.appetite[type] + e.delta)));
      return;
    case 'partyTurnout':
      if (fundraising.party) fundraising.party.boost = tidy(fundraising.party.boost + e.delta);
  }
}

export function merchParams(data: GameData, group: Group): TextParams {
  const { merch, fundraising } = group;
  const pieces = totalOf(merch.stock);
  const old = totalOf(merch.old);
  return {
    scarfCost: orderCost(data, 'scarf', 1),
    hoodieCost: orderCost(data, 'hoodie', 1),
    tshirtCost: orderCost(data, 'tshirt', 1),
    ...(pieces > 0 && { pieces }),
    ...(old > 0 && { oldPieces: old }),
    ...(fundraising.party && { partyDay: fundraising.party.date }),
  };
}
