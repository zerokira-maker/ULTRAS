/**
 * The merchandise of a group is ordered, arrives, is sold and gets old, here only (besides events). Rules in
 * merch.ts, numbers in balance/merch.json, the same for every group of the curva. Draws are lots: no engine RNG.
 *
 *   orderMerch(ctx, group, type, batches)   pays; the caller has checked orderBlock()
 *   receiveOrders(ctx, group)               what arrives today
 *   sellAtMatch(ctx, group, match)          evening of a home match
 *   renewAppetite(data, group)              month end
 *   closeMerchSeason(ctx, group)            season end: what is left is old, what was old is thrown away
 *   restockMerch(ctx, group)                what a leader who is not the protagonist orders, once a month
 *   handOverMerch(from, into)               a group that ends leaves everything to another one
 */
import { addDays, month } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { GameData } from '@/data/loader';
import { MERCH, type Merch } from '@/data/schemas/merchBalance';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { lot } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';
import { moneyFor } from '@/sim/group/equipment';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { moveCash } from './ledger';
import {
  arriving,
  expectedSale,
  expectedSales,
  merchRoom,
  orderCost,
  priceOf,
  piecesOf,
  protagonistSells,
  renewed,
  sellerFactor,
  stallsToCome,
  tidy,
  totalOf,
  wantedBy,
} from './merch';
import { merchNews, tellMerch, theMerch, withCounts, withNames } from './merchMessages';

export function orderMerch(ctx: SimContext, group: Group, type: Merch, batches: number): void {
  const { world, data } = ctx;
  const cfg = data.balance.merch;
  const cost = orderCost(data, type, batches);
  /** Euro of that type on their way. */
  const onTheWay = (): number => arriving(group, type) * cfg.types[type].cost;
  const before = onTheWay();
  moveCash(world, data, group, 'merchOut', -cost);
  // In the order they arrive: the wait is the same for all.
  group.merch.orders.push({ type, pieces: batches * cfg.types[type].batch, arrivesOn: addDays(world.date, cfg.deliveryDays) });
  if (before < cfg.newsFrom && onTheWay() >= cfg.newsFrom) merchNews(ctx, group, 'newLine', { what: theMerch([type]) });
}

export function receiveOrders({ world }: SimContext, group: Group): void {
  const { merch } = group;
  for (const o of merch.orders) if (o.arrivesOn <= world.date) merch.stock[o.type] += o.pieces;
  merch.orders = merch.orders.filter((o) => o.arrivesOn > world.date);
}

/** Takes pieces from the stall and, unless they go to `strangers`, the wish for them from the curva. Returns the euro they bring. */
export function sellPieces(data: GameData, group: Group, type: Merch, from: 'stock' | 'old', wanted: number, strangers = false): number {
  const { merch } = group;
  const pieces = Math.min(merch[from][type], Math.max(0, Math.round(wanted)));
  if (pieces <= 0) return 0;
  merch[from][type] -= pieces;
  merch.sold[type] += pieces;
  if (!strangers) {
    const all = wantedBy(data, group, type);
    merch.appetite[type] = all > 0 ? Math.max(0, tidy(merch.appetite[type] - pieces / all)) : 0;
  }
  return pieces * priceOf(data, type, from === 'old');
}

export function sellAtMatch(ctx: SimContext, group: Group, match: Match): void {
  const { world, data } = ctx;
  const cfg = data.balance.merch;
  const { merch } = group;
  if (totalOf(merch.stock) + totalOf(merch.old) === 0) return;
  const at = { month: month(match.date), seller: sellerFactor(world, data, group) };
  const draw = (type: Merch, what: string): number => lot(world.seed, match.id, lotKey('stall', 'sale'), group.id, type, what);
  /** Whole pieces around what is expected. */
  const buyers = (type: Merch, expected: number, from: string): number => {
    const x = expected * (1 - cfg.spread + 2 * cfg.spread * draw(type, from));
    return Math.floor(x) + (draw(type, `${from}.last`) < x % 1 ? 1 : 0);
  };
  const out: Merch[] = [];
  let takings = 0;
  for (const type of MERCH) {
    if (merch.stock[type] > 0) {
      takings += sellPieces(data, group, type, 'stock', buyers(type, expectedSale(data, group, type, at), 'stock'));
      if (merch.stock[type] === 0 && arriving(group, type) === 0) out.push(type);
    }
    if (merch.old[type] > 0)
      takings += sellPieces(data, group, type, 'old', buyers(type, expectedSale(data, group, type, at) * cfg.old.demand, 'old'));
  }
  moveCash(world, data, group, 'merchIn', takings);
  if (out.length > 0 && protagonistSells(world, data, group)) tellMerch(ctx, group, 'soldOut', { what: withNames(out), days: cfg.deliveryDays });
}

export function renewAppetite(data: GameData, group: Group): void {
  for (const type of MERCH) group.merch.appetite[type] = renewed(data, group.merch.appetite[type]);
}

export function closeMerchSeason(ctx: SimContext, group: Group): void {
  const { merch } = group;
  const left = { ...merch.stock };
  const old = { ...merch.old };
  merch.old = left;
  merch.stock = piecesOf(() => 0);
  merch.sold = piecesOf(() => 0);
  const thrown = totalOf(old);
  if (totalOf(left) === 0) {
    if (thrown > 0) tellMerch(ctx, group, 'leftover', { what: withCounts(old) }, 'bodyThrown');
    return;
  }
  const { types } = ctx.data.balance.merch;
  tellMerch(ctx, group, 'leftover', {
    what: withCounts(left),
    cost: Math.round(MERCH.reduce((sum, type) => sum + left[type] * types[type].cost, 0)),
    thrown,
  }, thrown > 0 ? 'bodyPoor' : 'body');
}

/** Batches of a type a sensible leader orders now. */
function batchesToOrder(ctx: SimContext, group: Group, type: Merch, matches: readonly Match[], money: number): number {
  const { world, data } = ctx;
  const { npc, types } = data.balance.merch;
  const missing = expectedSales(world, data, group, type, matches) - group.merch.stock[type] - arriving(group, type);
  const wanted = Math.floor(missing / types[type].batch + (1 - npc.fill));
  return Math.max(0, Math.min(wanted, merchRoom(data, group), Math.floor(money / orderCost(data, type, 1))));
}

export function restockMerch(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  // Who runs the merchandise of our group sees to it himself.
  if (!groupLeaderId(group) || protagonistSells(world, data, group)) return;
  const { npc } = data.balance.merch;
  const matches = stallsToCome(world).slice(0, npc.matches);
  let money = npc.share * Math.max(0, moneyFor(data, group, false));
  const ordered = piecesOf(() => 0);
  withCashNotice(ctx, null, () => {
    for (const type of MERCH) {
      const batches = batchesToOrder(ctx, group, type, matches, money);
      if (batches <= 0) continue;
      money -= orderCost(data, type, batches);
      ordered[type] = batches * data.balance.merch.types[type].batch;
      orderMerch(ctx, group, type, batches);
    }
    if (totalOf(ordered) > 0) tellMerch(ctx, group, 'ordered', { what: withCounts(ordered), days: data.balance.merch.deliveryDays });
  });
}

export function handOverMerch(from: Group, into: Group): void {
  for (const type of MERCH) {
    into.merch.stock[type] += from.merch.stock[type];
    into.merch.old[type] += from.merch.old[type];
    from.merch.stock[type] = from.merch.old[type] = 0;
  }
  into.merch.orders = [...into.merch.orders, ...from.merch.orders].sort((a, b) => (a.arrivesOn < b.arrivesOn ? -1 : a.arrivesOn > b.arrivesOn ? 1 : 0));
  from.merch.orders = [];
}
