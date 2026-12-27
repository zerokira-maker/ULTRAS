/**
 * A group passes the hat round or throws a party, here only. Rules in fundraising.ts, numbers in balance/merch.json,
 * the same for every group of the curva. Draws are lots: no engine RNG.
 *
 *   holdCollection(ctx, group)       at once; the caller has checked fundraisingBlock()
 *   planParty(ctx, group)            pays; it is held on the first free evening once it is ready
 *   holdParty(ctx, group)            evening of the party
 *   reviewFundraising(ctx, group)    what a leader who is not the protagonist does, once a month
 *   handOverParty(from, into)        a group that ends leaves the party it has paid for to another one
 */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { shift, shiftMorale } from '@/sim/club/stats';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { lot } from '@/sim/football/math';
import { moneyFor } from '@/sim/group/equipment';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import {
  fundraisingBlock,
  guestsWith,
  needsMoney,
  partyCost,
  partyDate,
  protagonistRaises,
  raisedWith,
  response,
  shareOf,
  takingsWith,
} from './fundraising';
import { groupSize } from './groupFinance';
import { moveCash } from './ledger';
import { merchNews, tellMerch } from './merchMessages';

export function holdCollection(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.merch.collection;
  const luck = lot(world.seed, world.date, lotKey('stall', 'collection'), group.id);
  const share = shareOf(response(world, data, group, 'collection'), luck);
  const raised = raisedWith(data, group, share);
  moveCash(world, data, group, 'fundraising', raised);
  shiftMorale(world, group, cfg.morale);
  group.fundraising.collectionOn = world.date;
  tellMerch(ctx, group, 'collection', { amount: raised }, share < cfg.poor ? 'bodyPoor' : 'body');
  if (raised >= cfg.newsFrom) merchNews(ctx, group, 'collection', { amount: raised });
}

export function planParty(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  moveCash(world, data, group, 'party', -partyCost(data, group));
  group.fundraising.party = { date: partyDate(world, data), boost: 0 };
}

export function holdParty(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.merch.party;
  const { party } = group.fundraising;
  if (!party) return;
  const luck = lot(world.seed, party.date, lotKey('stall', 'party'), group.id);
  const share = shareOf(response(world, data, group, 'party'), luck, party.boost);
  const guests = guestsWith(group, share);
  const good = share >= cfg.good;
  const flop = share < cfg.flop;
  group.fundraising.party = null;
  group.fundraising.partyOn = world.date;
  group.fundraising.partyFlop = flop;
  if (good) shift(group, { cohesion: cfg.goodCohesion });
  shiftMorale(world, group, good ? cfg.goodMorale : flop ? cfg.flopMorale : 0);
  const amount = moveCash(world, data, group, 'fundraising', takingsWith(data, group, share));
  tellMerch(ctx, group, 'party', { amount: Math.round(amount), guests }, good ? 'bodyGood' : flop ? 'bodyPoor' : 'body');
  if (good && guests >= cfg.newsFrom) merchNews(ctx, group, 'party', { guests });
  if (flop && groupSize(group) * cfg.good >= cfg.newsFrom) merchNews(ctx, group, 'partyFlop', { guests });
}

export function reviewFundraising(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  if (!groupLeaderId(group)) return;
  const open = (what: 'collection' | 'party'): boolean =>
    // Who runs these things in our group sees to it himself.
    !protagonistRaises(world, data, group, what) && fundraisingBlock(world, data, group, what, false) === null;
  if (needsMoney(data, group) && open('collection')) withCashNotice(ctx, null, () => holdCollection(ctx, group));
  const { npcChance, cashTimes } = data.balance.merch.party;
  if (lot(world.seed, world.date, lotKey('stall', 'plan'), group.id) >= npcChance || !open('party')) return;
  const cost = partyCost(data, group);
  const likely = takingsWith(data, group, shareOf(response(world, data, group, 'party'), 0.5));
  if (likely < cost || moneyFor(data, group, false) < cashTimes * cost) return;
  withCashNotice(ctx, null, () => {
    planParty(ctx, group);
    tellMerch(ctx, group, 'partyPlanned', { cost, partyDay: group.fundraising.party?.date ?? world.date });
  });
}

/** Two parties become one: an evening together. */
export function handOverParty(from: Group, into: Group): void {
  into.fundraising.party ??= from.fundraising.party;
  from.fundraising.party = null;
}
