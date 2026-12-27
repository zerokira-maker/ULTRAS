/**
 * View model of the merchandise, the collections and the parties of our group (sez. 21): what is in store, what is
 * likely to be sold, what they bring and what the protagonist can do. Read-only, rules in merch.ts and fundraising.ts.
 */
import { month, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { MERCH, type Merch } from '@/data/schemas/merchBalance';
import { round1 } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { fullName } from '@/sim/members/people';
import {
  fundraisingBlock,
  fundraisingErrorKey,
  fundraisingRunner,
  guestsWith,
  partyCost,
  raisedWith,
  response,
  restingUntil,
  shareOf,
  takingsWith,
  type Fundraiser,
} from './fundraising';
import {
  arriving,
  boxesAt,
  expectedSale,
  expectedSales,
  merchErrorKey,
  merchRoom,
  merchRunner,
  orderBlock,
  orderCost,
  priceOf,
  sellerFactor,
  stallsToCome,
} from './merch';

export interface MerchRow {
  type: Merch;
  stock: number;
  /** Left from last season, at oldPrice. */
  old: number;
  arriving: number;
  /** First day something of it arrives; `inParts`: not all of it. */
  arrivesOn: GameDate | null;
  inParts: boolean;
  sold: number;
  batch: number;
  /** Euro of a batch, of a piece sold and of one of last season. */
  batchCost: number;
  price: number;
  oldPrice: number;
  /** Expected at the next home match, and up to the end of the season, with enough in store. */
  perMatch: number;
  toCome: number;
  /** Why he cannot order a batch, null = he can. */
  blockedKey: string | null;
}

export interface FundraiserView {
  /** Is it up to him? */
  mine: boolean;
  /** Euro it is likely to bring in, from the worst to the best. */
  from: number;
  to: number;
  /** Party: euro to pay at once, people who are likely to come. */
  cost: number;
  guestsFrom: number;
  guestsTo: number;
  /** First day it can be held again. */
  restsUntil: GameDate | null;
  /** The party to come. */
  plannedOn: GameDate | null;
  blockedKey: string | null;
}

export interface MerchView {
  /** He decides (leader), orders for his leader (merchandising) or watches (null). */
  access: 'leader' | 'seller' | null;
  /** Who runs the stall, null = nobody. */
  seller: string | null;
  rows: MerchRow[];
  /** Batches there is still room for. */
  room: number;
  /** Boxes in the hq and at the members' homes. */
  boxes: { hq: number; home: number };
  /** Home matches still to play this season with the curva open. */
  matches: number;
  deliveryDays: number;
  collection: FundraiserView;
  party: FundraiserView;
}

function fundraiserView(world: World, data: GameData, group: Group, what: Fundraiser): FundraiserView {
  const runner = fundraisingRunner(world, data, what);
  const mine = typeof runner !== 'string';
  const blocked = mine && fundraisingBlock(world, data, group, what, runner.alone);
  const answer = response(world, data, group, what);
  const boost = group.fundraising.party?.boost ?? 0;
  const [low, high] = [0, 1].map((luck) => shareOf(answer, luck, what === 'party' ? boost : 0)) as [number, number];
  const guests = [guestsWith(group, low), guestsWith(group, high)] as const;
  return {
    mine,
    from: what === 'party' ? takingsWith(data, group, low) : raisedWith(data, group, low),
    to: what === 'party' ? takingsWith(data, group, high) : raisedWith(data, group, high),
    cost: what === 'party' ? partyCost(data, group) : 0,
    guestsFrom: guests[0],
    guestsTo: guests[1],
    restsUntil: restingUntil(world, data, group, what),
    plannedOn: what === 'party' ? (group.fundraising.party?.date ?? null) : null,
    blockedKey: blocked ? fundraisingErrorKey(blocked) : null,
  };
}

export function getMerchView(world: World, data: GameData, group: Group): MerchView {
  const cfg = data.balance.merch;
  const runner = merchRunner(world, data);
  const access = typeof runner === 'string' ? null : runner.alone ? 'leader' : 'seller';
  const matches = stallsToCome(world);
  const at = { month: month(matches[0]?.date ?? world.date), seller: sellerFactor(world, data, group) };
  const seller = world.members[group.roles[ROLE.merchandising]?.[0] ?? ''];
  return {
    access,
    seller: seller ? fullName(seller) : null,
    rows: MERCH.map((type) => {
      const { stock, old, sold, orders } = group.merch;
      const { batch } = cfg.types[type];
      const mine = orders.filter((o) => o.type === type);
      const blocked = access && orderBlock(data, group, type, 1, access === 'leader');
      return {
        type,
        stock: stock[type],
        old: old[type],
        arriving: arriving(group, type),
        arrivesOn: mine[0]?.arrivesOn ?? null,
        inParts: mine.some((o) => o.arrivesOn !== mine[0]?.arrivesOn),
        sold: sold[type],
        batch,
        batchCost: orderCost(data, type, 1),
        price: priceOf(data, type),
        oldPrice: priceOf(data, type, true),
        perMatch: round1(expectedSale(data, group, type, at)),
        toCome: Math.round(expectedSales(world, data, group, type, matches)),
        blockedKey: blocked ? merchErrorKey(blocked) : null,
      };
    }),
    room: merchRoom(data, group),
    boxes: boxesAt(data, group),
    matches: matches.length,
    deliveryDays: cfg.deliveryDays,
    collection: fundraiserView(world, data, group, 'collection'),
    party: fundraiserView(world, data, group, 'party'),
  };
}
