/**
 * The only writer of Group.dealings (reads: dealings.ts; numbers: src/data/schemas/dealingsBalance.ts). Lots only.
 *
 *   acceptDeal / refuseDeal(ctx, group)     the answer to an offer
 *   doFavour / refuseFavour(ctx, group)     the answer to what they ask
 *   leaveDeals(ctx, group)                  out, always possible: the cash there is, and the rest in another way
 *   pushDeals(group, delta)                 dependence, from the events
 *   informLeader(ctx, group)                the protagonist works on the leader
 *   payDeals, wearDeals, trouble, inquiry   the month (dealingsSystem.ts)
 *
 * The events tell what follows from the protagonist's own answers; the messages (dealingsMsg) what comes without an answer.
 */
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { DEALING_KINDS, FAVOUR_KINDS, TROUBLE_KINDS, type DealingKind, type FavourKind } from '@/data/schemas/dealingsBalance';
import type { Effect } from '@/data/schemas/events';
import { shift, shiftMorale } from '@/sim/club/stats';
import { followedGroups } from '@/sim/curva/queries';
import { changeCurvaRelation } from '@/sim/curva/relations';
import { withdrawDecision } from '@/sim/events/engine';
import { clamp, lot, round1 } from '@/sim/football/math';
import { shiftMood } from '@/sim/group/demands';
import { changeHonour } from '@/sim/group/honour';
import { groupLeaderId, groupMembers, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { lotRoller, pickWeighted } from '@/sim/law/chance';
import { addGroupHeat, addMemberHeat } from '@/sim/law/heat';
import { stopMember } from '@/sim/law/justice';
import { pushNews } from '@/sim/media/news';
import { hasActiveDaspo } from '@/sim/members/people';
import { addClubRelation } from '@/sim/support/planBase';
import { brokerOf, dealsOn, exitCost, heaviest, isFrozen, monthlyIncome, offerFor, until, type DealingsState } from './dealings';
import { moveCash } from './ledger';

const MSG = 'dealingsMsg';
const NEWS = ['news', 'dealings'].join('.');
/** Chain events of the contents that ask the leader. */
export const offerEvent = (kind: DealingKind): string => `df-offer-${kind}`;
export const favourEvent = (kind: FavourKind): string => `df-favour-${kind}`;
export const DOOR_EVENT = 'df-exit-door';

export const DEALINGS_MESSAGES = ['taken', 'over', 'left', 'leftShort', 'inherited', 'inquiry', 'trouble.place', 'trouble.placeBare', 'trouble.people', 'trouble.law'] as const;
export type DealingsMessage = (typeof DEALINGS_MESSAGES)[number];
export const DEALINGS_NEWS = ['inquiry', 'others'] as const;

const fresh = (): DealingsState => ({
  deals: [],
  dependence: 0,
  broker: null,
  quietUntil: null,
  frozenUntil: null,
  pressure: 0,
  doubts: 0,
  asked: null,
  favourOn: null,
  doorOn: null,
  inquiryOn: null,
  leftOn: null,
  told: false,
});
const stateOf = (group: Group): DealingsState => (group.dealings ??= fresh());

/** To the protagonist, when it is his group. */
export function sayDeals(ctx: SimContext, group: Group, name: DealingsMessage, params: TextParams = {}): void {
  const { world, data } = ctx;
  if (protagonistGroupId(world) !== group.id) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { group: group.name, broker: brokerOf(world, data, group), ...params },
    important: true,
  });
}

const draw = ({ world }: SimContext, key: Parameters<typeof lotKey<'dealings'>>[1], group: Group): number => lot(world.seed, world.date, lotKey('dealings', key), group.id);

/* --------------------------------------------------------------- offers */

/** `said`: the euro a month he has read, some days ago. */
export function acceptDeal(ctx: SimContext, group: Group, kind: DealingKind, said?: number): void {
  const { world, data } = ctx;
  const cfg = data.balance.dealings;
  if (group.dealings?.deals.some((d) => d.kind === kind)) return;
  const monthly = said ?? offerFor(data, group, kind);
  const broker = brokerOf(world, data, group);
  const s = stateOf(group);
  s.broker = broker;
  s.deals.push({ kind, since: world.date, monthly });
  s.told = protagonistLeads(world, data, group.id);
  pushDeals(group, cfg.kinds[kind].accept);
  changeHonour(world, data, group, 'dealingsTaken', { scale: cfg.kinds[kind].weight });
}

export function refuseDeal(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { refused } = data.balance.dealings;
  stateOf(group).quietUntil = until(world, refused.days);
  pushDeals(group, refused.dependence);
  changeHonour(world, data, group, 'dealingsRefused');
}

/* -------------------------------------------------------------- favours */

export function nextFavour(ctx: SimContext, group: Group): FavourKind {
  return FAVOUR_KINDS[Math.floor(draw(ctx, 'favourKind', group) * FAVOUR_KINDS.length)]!;
}

/** They have asked, and wait for an answer. */
export function askFavour(ctx: SimContext, group: Group, kind: FavourKind): void {
  Object.assign(stateOf(group), { asked: kind, favourOn: ctx.world.date });
}

export function doFavour(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { done } = data.balance.dealings.favour;
  const s = group.dealings;
  if (!s || !dealsOn(group)) return;
  const cost = done.cost[s.asked ?? nextFavour(ctx, group)];
  s.asked = null;
  s.favourOn = world.date;
  pushDeals(group, done.dependence);
  changeHonour(world, data, group, 'dealingsTaken', { scale: done.honour });
  shift(group, { cohesion: cost.cohesion ?? 0, heat: cost.heat ?? 0 });
  if (cost.curva) for (const g of followedGroups(world)) if (g.id !== group.id) changeCurvaRelation(world, data, group.clubId, group.id, g.id, cost.curva);
}

export function refuseFavour(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { refused } = data.balance.dealings.favour;
  const s = group.dealings;
  if (!s || !dealsOn(group)) return;
  s.asked = null;
  s.favourOn = world.date;
  s.pressure = clamp(s.pressure + refused.trouble + (refused.troubleDependence * s.dependence) / 100, 0, 1);
  s.frozenUntil = until(world, refused.freezeDays);
  pushDeals(group, refused.dependence);
}

/* ------------------------------------------------------------------ out */

/** `said`: the cost he has read. Returns what was paid and what was missing. */
export function leaveDeals(ctx: SimContext, group: Group, said?: number): { paid: number; missing: number } | null {
  const { world, data } = ctx;
  if (!dealsOn(group)) return null;
  const { missing: cfg, quietDays } = data.balance.dealings.exit;
  const cost = said ?? exitCost(world, data, group);
  const paid = -moveCash(world, data, group, 'dealingsOut', -cost);
  const missing = round1(cost - paid);
  if (missing > 0) {
    const steps = Math.min(cfg.stepsMax, missing / 100);
    shift(group, { respect: cfg.respect * steps, cohesion: cfg.cohesion * steps, heat: cfg.heat * steps });
  }
  // What was asked before is out of date. Who comes back in some years is somebody else.
  if (protagonistGroupId(world) === group.id) for (const id of [DOOR_EVENT, ...FAVOUR_KINDS.map(favourEvent), ...DEALING_KINDS.map(offerEvent)]) withdrawDecision(world, id);
  const { broker, inquiryOn, pressure } = stateOf(group);
  group.dealings = { ...fresh(), broker, inquiryOn, leftOn: world.date, quietUntil: until(world, quietDays), pressure: missing > 0 ? 1 : pressure };
  changeHonour(world, data, group, 'dealingsLeft');
  return { paid, missing };
}

/* ------------------------------------------------------ from the events */

export function pushDeals(group: Group, delta: number): void {
  const s = group.dealings;
  if (s && s.deals.length > 0) s.dependence = round1(clamp(s.dependence + delta, 0, 100));
}

const MAX_DOUBTS = 3;

/** Nothing to inform of when he decides himself. */
export function informLeader({ world, data }: SimContext, group: Group): void {
  const s = group.dealings;
  if (s && dealsOn(group) && !protagonistLeads(world, data, group.id)) s.doubts = Math.min(MAX_DOUBTS, s.doubts + 1);
}

/** Effect dealings: what he has read is what he gets. */
export function applyDealings(ctx: SimContext, group: Group, e: Extract<Effect, { type: 'dealings' }>, { offerMonthly, exitCost: cost }: TextParams): void {
  const said = (v: TextParams[string] | undefined): number | undefined => (typeof v === 'number' ? v : undefined);
  switch (e.op) {
    case 'accept':
      if (e.kind) acceptDeal(ctx, group, e.kind, said(offerMonthly));
      return;
    case 'refuse':
      return refuseDeal(ctx, group);
    case 'favour':
      return doFavour(ctx, group);
    case 'refuseFavour':
      return refuseFavour(ctx, group);
    case 'leave':
      leaveDeals(ctx, group, said(cost));
      return;
    case 'push':
      return pushDeals(group, e.delta ?? 0);
    case 'inform':
      return informLeader(ctx, group);
  }
}

/* ------------------------------------------------------------ the month */

export function payDeals({ world, data }: SimContext, group: Group): void {
  if (!isFrozen(group, world.date)) moveCash(world, data, group, 'dealingsIn', monthlyIncome(group));
}

/** What it costs just by lasting. */
export function wearDeals({ world, data }: SimContext, group: Group): void {
  const { month: cfg, kinds } = data.balance.dealings;
  const s = group.dealings!;
  pushDeals(group, s.deals.reduce((sum, d) => sum + kinds[d.kind].grow, 0));
  changeHonour(world, data, group, 'dealingsTaken', { scale: cfg.honour * heaviest(data, group), quiet: true });
  const tie = s.dependence / 100;
  shift(group, { cohesion: cfg.cohesion * tie });
  for (const id of group.factionIds) {
    const f = world.factions[id];
    if (f) shiftMood(f, cfg.mood * tie * (f.kind === 'oldGuard' ? cfg.oldGuard : 1));
  }
}

/** They had been told no: it does not always stay without an answer. */
export function trouble(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const s = group.dealings;
  if (!s || s.pressure <= 0) return;
  const { pressure } = s;
  const broker = brokerOf(world, data, group);
  s.pressure = 0;
  if (draw(ctx, 'trouble', group) >= pressure) return;
  const kind = TROUBLE_KINDS[Math.floor(draw(ctx, 'troubleKind', group) * TROUBLE_KINDS.length)]!;
  const cost = data.balance.dealings.trouble[kind];
  const paid = cost.cash ? -moveCash(world, data, group, 'dealingsOut', -cost.cash) : 0;
  shift(group, { cohesion: cost.cohesion ?? 0, respect: cost.respect ?? 0, heat: cost.heat ?? 0 });
  shiftMorale(world, group, cost.morale ?? 0);
  sayDeals(ctx, group, kind === 'place' && paid <= 0 ? 'trouble.placeBare' : `trouble.${kind}`, { broker, amount: Math.round(paid) });
}

export function inquiry(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { effects, freezeDays, twoFrom } = data.balance.dealings.inquiry;
  const s = group.dealings!;
  const ours = protagonistGroupId(world) === group.id;
  s.inquiryOn = world.date;
  const frozen = until(world, freezeDays);
  if (!s.frozenUntil || s.frozenUntil < frozen) s.frozenUntil = frozen;
  addGroupHeat(group, effects.heat);
  shift(group, { publicImage: effects.image, cohesion: effects.cohesion });
  addClubRelation(world, group.id, effects.club);
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (leader) addMemberHeat(leader, effects.leaderHeat);
  // Never the protagonist: what he risks is the heat.
  const open = groupMembers(world, group).filter((m) => m.id !== world.protagonistId && !hasActiveDaspo(m, world.date));
  const roll = lotRoller(ctx, `${lotKey('dealings', 'inquiryRoller')}${group.id}`);
  const stopped: string[] = [];
  for (let n = s.dependence >= twoFrom ? 2 : 1; n > 0; n--) {
    const who = pickWeighted(open.filter((m) => !stopped.includes(m.id)), (m) => 1 + m.status.heat / 25, roll());
    if (who) stopped.push(who.id);
  }
  for (const id of stopped) stopMember(ctx, id, roll);
  sayDeals(ctx, group, 'inquiry', { stopped: stopped.length });
  pushNews(ctx, { key: `${NEWS}.${ours ? 'inquiry' : 'others'}`, params: { group: group.name }, scope: 'local', important: ours });
}
