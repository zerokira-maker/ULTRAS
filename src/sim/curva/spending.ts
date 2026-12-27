/**
 * The other groups of our curva spend their cash (balance economy.spending): without this it only
 * grows, and comes to us all at once with a merger.
 *
 *   payTrips(ctx, ...)      day of an away match: each pays its share of its own trip (sim/trips/system.ts)
 *   payShared(...)          kick-off: the partners pay their part of a common choreography (sim/support/matchday.ts)
 *   npcChoreographies(ctx)  evening of a home match: who had one in mind has shown and paid it
 *
 * Cash and news only: nothing here moves the support index, respect or reputation.
 */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { homeSchedule, sectorClosed } from '@/sim/club/sector';
import { moveCash } from '@/sim/economy/ledger';
import { cashOverRent, pickChoreography, wantsChoreography, type ChoreographyPick } from '@/sim/economy/spending';
import { clubDef } from '@/sim/football/defs';
import { round1 } from '@/sim/football/math';
import type { Match } from '@/sim/football/types';
import { workshopDays } from '@/sim/group/hq';
import type { Group } from '@/sim/group/types';
import { pushNews } from '@/sim/media/news';
import { rulesFor } from '@/sim/politics/measures';
import { defaultParticipants, defaultTransport, groupContribution, quote } from '@/sim/trips/plan';
import { commonFor, partnersOf } from './common';
import { followedGroups, isNpcGroup, sizeOf } from './queries';

const NEWS = ['news', 'curvaChoreography'].join('.');

const npcGroups = (world: World): Group[] => followedGroups(world).filter((g) => isNpcGroup(world, g));

/** `match`: the away match of today. */
export function payTrips({ world, data }: SimContext, match: Match): void {
  const hostId = match.home;
  const { tripShare } = rulesFor(world, data, match);
  for (const group of npcGroups(world)) {
    const people = defaultParticipants(world, data, group, hostId, tripShare);
    const transport = defaultTransport(world, data, hostId, people);
    if (!transport) continue;
    const { cost } = quote(world, data, transport, hostId, people);
    moveCash(world, data, group, 'trips', -groupContribution(data, cashOverRent(data, group), cost));
  }
}

/** `rest`: what `group` does not pay of the choreography. Returns what the partners have really paid. */
export function payShared(world: World, data: GameData, matchId: string, group: Group, rest: number): number {
  const partners = partnersOf(world, commonFor(world, matchId, 'choreography'), group.id);
  const people = Math.max(1, partners.reduce((sum, g) => sum + sizeOf(g), 0));
  let paid = 0;
  // Nobody covers for who does not have enough.
  for (const g of partners) paid -= moveCash(world, data, g, 'choreography', (-Math.max(0, rest) * sizeOf(g)) / people);
  return round1(paid);
}

/** One a month: a common choreography is in the ledger too. */
function shownThisMonth(world: World, group: Group): boolean {
  const month = world.date.slice(0, 7);
  return !!group.ledger.find((e) => e.month === month)?.lines.choreography;
}

/** Day end, after football: the match has been played. */
export function npcChoreographies(ctx: SimContext): void {
  const { world, data } = ctx;
  const schedule = homeSchedule(world);
  const match = schedule.find((m) => m.date === world.date && m.result);
  if (!match || sectorClosed(world, match)) return;
  // They start when the last home match is over.
  const before = schedule.findLast((m) => m.date < match.date);
  const horizon = data.balance.matchday.plan.horizonDays;
  const days = before ? Math.min(horizon, diffDays(before.date, match.date)) : horizon;
  let best: (ChoreographyPick & { group: Group }) | null = null;
  for (const group of npcGroups(world)) {
    if (shownThisMonth(world, group) || !wantsChoreography(world, data, match.id, group)) continue;
    const pick = pickChoreography(
      world,
      data,
      match.id,
      group,
      (def) => def.cost,
      (def) => workshopDays(data, group, def.prepDays) <= days,
    );
    if (!pick) continue;
    moveCash(world, data, group, 'choreography', -pick.cost);
    if (!best || pick.cost > best.cost) best = { ...pick, group };
  }
  if (!best || best.cost < data.balance.economy.spending.choreography.newsFrom) return;
  pushNews(ctx, {
    key: NEWS,
    params: {
      group: best.group.name,
      club: clubDef(data, match.home).name,
      opponent: clubDef(data, match.away).name,
      choreography: `$t(choreography.${best.def.id}.name)`,
    },
    scope: 'local',
  });
}
