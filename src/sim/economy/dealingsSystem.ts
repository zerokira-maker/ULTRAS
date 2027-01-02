/**
 * Money from outside the curva, in time (M11). Rules: src/data/schemas/dealingsBalance.ts, dealings.ts, dealingsMoves.ts.
 * Right before the monthly report: what comes in is in the cash and in the report of the same month.
 *
 *   onDayStart   our group: a favour nobody is asked about any more counts as a no; a new leader is told what he finds
 *   onMonthEnd   every group of our curva: trouble, money, wear, an inquiry; then an offer, a favour or the way out
 *
 * The protagonist is asked when he leads; an event that is missing or cannot fire asks nothing: the offer falls, the favour
 * is a plain no. NPC leaders decide by lot, on their honesty, on the cash and on the honour of the group.
 */
import { lotKey } from '@/core/lots';
import type { SimContext, SimSystem } from '@/core/system';
import { fireChainedEvent } from '@/sim/events/engine';
import { clamp, lot } from '@/sim/football/math';
import { honourPull } from '@/sim/group/honour';
import { activeGroup, activeGroups, groupLeaderId, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { severityFactor } from '@/sim/law/heat';
import type { Member } from '@/sim/members/types';
import { brokerOf, dealsOn, doorReady, exitCost, favourReady, inquiryReady, knowsOfDeals, monthlyIncome, nextOffer } from './dealings';
import { acceptDeal, askFavour, DOOR_EVENT, doFavour, favourEvent, inquiry, leaveDeals, nextFavour, offerEvent, payDeals, refuseDeal, refuseFavour, sayDeals, trouble, wearDeals } from './dealingsMoves';
import { cashOverRent } from './spending';

const isAsked = ({ world }: SimContext, eventId: string): boolean => world.events.pending.some((d) => d.eventId === eventId);

/** Asks the protagonist. False: there is nothing to answer. */
const ask = (ctx: SimContext, eventId: string): boolean => fireChainedEvent(ctx, eventId, { actors: {}, params: {} }, 0) && isAsked(ctx, eventId);

const draw = ({ world }: SimContext, key: Parameters<typeof lotKey<'dealings'>>[1], group: Group): number => lot(world.seed, world.date, lotKey('dealings', key), group.id);

/* ---------------------------------------------------------- NPC leaders */

/** -0.9 (a rogue) .. 1 (beyond doubt). */
const honesty = (leader: Member): number => (leader.hidden.honesty - 10) / 10;

export function npcSaysYes(ctx: SimContext, group: Group, leader: Member, scale: number): boolean {
  const { npc } = ctx.data.balance.dealings;
  const poor = cashOverRent(ctx.data, group) < npc.poorBelow ? npc.poor : 0;
  return draw(ctx, 'npcOffer', group) < scale * clamp(npc.base - npc.honesty * honesty(leader) + poor - npc.honour * honourPull(ctx.data, group), 0, 1);
}

export function npcOutChance({ world, data }: SimContext, group: Group, leader: Member): number {
  const { npc } = data.balance.dealings;
  const s = group.dealings;
  if (!s || !dealsOn(group)) return 0;
  const short = group.treasury < exitCost(world, data, group) ? npc.short : 1;
  return clamp((npc.out + npc.inform * s.doubts) * (1 + npc.honesty * honesty(leader)) * (1 - s.dependence / 200) * short, 0, 1);
}

function npcMonth(ctx: SimContext, group: Group, leader: Member): void {
  const { world, data } = ctx;
  const cfg = data.balance.dealings;
  const s = group.dealings;
  const knows = knowsOfDeals(world, data, group);
  if (s && dealsOn(group)) {
    const doubts = s.doubts;
    const leaves = draw(ctx, 'npcOut', group) < npcOutChance(ctx, group, leader);
    s.doubts = doubts / 2 < 0.2 ? 0 : doubts / 2;
    if (leaves) {
      // Once out, the next one to come would be somebody else.
      const broker = brokerOf(world, data, group);
      leaveDeals(ctx, group);
      if (knows || doubts > 0) sayDeals(ctx, group, 'over', { broker });
      return;
    }
  }
  const kind = offered(ctx, group);
  if (kind) {
    if (!npcSaysYes(ctx, group, leader, cfg.kinds[kind].npc)) return refuseDeal(ctx, group);
    acceptDeal(ctx, group, kind);
    if (knows) sayDeals(ctx, group, 'taken', { monthly: monthlyIncome(group) });
  } else if (favourComes(ctx, group)) {
    if (draw(ctx, 'npcFavour', group) < cfg.npc.favour - cfg.npc.honesty * honesty(leader)) doFavour(ctx, group);
    else refuseFavour(ctx, group);
  }
}

/* ------------------------------------------------------------ the month */

const offered = (ctx: SimContext, group: Group) => {
  const { offer } = ctx.data.balance.dealings;
  const kind = nextOffer(ctx.world, ctx.data, group);
  return kind && draw(ctx, 'offer', group) < (dealsOn(group) ? offer.next : offer.first) ? kind : null;
};

function favourComes(ctx: SimContext, group: Group): boolean {
  const { favour } = ctx.data.balance.dealings;
  return favourReady(ctx.world, ctx.data, group) && draw(ctx, 'favour', group) < favour.base + (favour.dependence * group.dealings!.dependence) / 100;
}

/** One question a month at most. */
function askLeader(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const kind = offered(ctx, group);
  // Asked before anything changes: the events read the state of today. Without an event the offer falls.
  if (kind) return void ask(ctx, offerEvent(kind));
  if (favourComes(ctx, group)) {
    const favour = nextFavour(ctx, group);
    if (ask(ctx, favourEvent(favour))) askFavour(ctx, group, favour);
    else refuseFavour(ctx, group);
    return;
  }
  if (doorReady(world, data, group) && draw(ctx, 'door', group) < data.balance.dealings.door.chance && ask(ctx, DOOR_EVENT)) group.dealings!.doorOn = world.date;
}

function monthOf(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  trouble(ctx, group);
  if (dealsOn(group)) {
    payDeals(ctx, group);
    wearDeals(ctx, group);
    const { inquiry: cfg } = data.balance.dealings;
    const s = group.dealings!;
    const chance = (cfg.base + cfg.kind * s.deals.length + (cfg.dependence * s.dependence + cfg.heat * group.stats.heat) / 100) * severityFactor(world, data, group);
    if (inquiryReady(world, data, group) && draw(ctx, 'inquiry', group) < chance) inquiry(ctx, group);
  }
  if (protagonistLeads(world, data, group.id)) return askLeader(ctx, group);
  // Asked to the protagonist, who does not lead it any more: nobody will answer that.
  if (group.dealings?.asked) refuseFavour(ctx, group);
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (leader) npcMonth(ctx, group, leader);
}

export const dealingsSystem: SimSystem = {
  id: 'economy.dealings',
  onDayStart(ctx) {
    const { world, data } = ctx;
    const group = activeGroup(world, protagonistGroupId(world));
    const s = group?.dealings;
    if (!group || !s || !dealsOn(group)) return;
    if (s.asked && !isAsked(ctx, favourEvent(s.asked))) refuseFavour(ctx, group);
    if (s.told || !protagonistLeads(world, data, group.id)) return;
    s.told = true;
    sayDeals(ctx, group, 'inherited', { monthly: monthlyIncome(group), cost: exitCost(world, data, group) });
  },
  onMonthEnd(ctx) {
    for (const group of activeGroups(ctx.world)) if (group.clubId === ctx.world.followedClubId) monthOf(ctx, group);
  },
};

