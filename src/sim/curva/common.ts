/**
 * What the whole curva decides together (sez. 9.1, 13): who can propose, how the other leaders lean,
 * what a decision changes. Pure reads, used by the commands (table.ts), the views and the systems a
 * decision touches (support, trips). Formulas and numbers: data/schemas/curvaBalance.ts (`common`).
 */
import { diffDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { CommonKind } from '@/data/schemas/curvaBalance';
import { nextMatch, type FollowedMatchRef } from '@/sim/events/context';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { clubRelation } from '@/sim/support/planBase';
import { sectorClosed } from '@/sim/club/sector';
import { tripForbidden } from '@/sim/politics/measures';
import { followedGroups, sizeOf } from './queries';
import { getCurvaRelation } from './relations';
import type { CommonDecision, CurvaMood, CurvaVoice } from './types';

export const CURVA_ERRORS = [
  'notMember',
  'role',
  'noMatch',
  'closed',
  'banned',
  'alone',
  'decided',
  'pause',
  'needChoreography',
  'needTrip',
  'needProtest',
  'unknownPair',
  'notTense',
  'mediationPause',
  'mediationRest',
] as const;
export type CurvaError = (typeof CURVA_ERRORS)[number];
export const curvaErrorKey = (e: CurvaError): string => `error.curva.${e}`;

/* ---------------------------------------------------------------- who */

/** The group the protagonist belongs to, when it is an active group of the curva. */
export function ownGroup(world: World): Group | null {
  const id = getProtagonist(world).groupId;
  return followedGroups(world).find((g) => g.id === id) ?? null;
}

/** Why his word counts in the curva, null = it does not. */
export function curvaVoice(world: World): CurvaVoice | null {
  const group = ownGroup(world);
  if (!group) return null;
  const p = getProtagonist(world);
  if (p.roles.includes(ROLE.capoUltras)) return 'capo';
  if (p.roles.includes(ROLE.curvaSpokesperson)) return 'spokesperson';
  const leadsCurva = world.fanbases[world.followedClubId]?.hegemonGroupId === group.id;
  return leadsCurva && groupLeaderId(group) === p.id ? 'hegemon' : null;
}

/** Diplomatic skill of a member, around -1..1 (0 = average). */
export function diplomacySkill(world: World, memberId: string): number {
  const a = world.members[memberId]?.attributes;
  return a ? ((a.negotiation + a.charisma) / 2 - 10) / 10 : 0;
}

export function moodOf(share: number, cfg: { low: number; high: number }): CurvaMood {
  return share < cfg.low ? 'low' : share >= cfg.high ? 'high' : 'medium';
}

const relationOf = (world: World, a: string, b: string): number =>
  getCurvaRelation(world, world.followedClubId, a, b)?.value ?? 0;

/** Terms shared by common decisions and confirmations: relation, personal, skill. */
export function trustIn(
  world: World,
  cfg: { relation: number; personal: number; skill: number },
  from: Group,
  to: { groupId: string; memberId: string },
): number {
  const leader = groupLeaderId(from);
  return (
    (cfg.relation * relationOf(world, from.id, to.groupId)) / 100 +
    (leader ? (cfg.personal * getRelation(world, leader, to.memberId)) / 100 : 0) +
    cfg.skill * diplomacySkill(world, to.memberId)
  );
}

/* --------------------------------------------------------------- votes */

export interface CommonProposal {
  kind: CommonKind;
  groupId: string;
  proposerId: string;
}

export interface CommonLeaning {
  group: Group;
  /** >= 0: in favour. Without the noise of the ballot. */
  utility: number;
}

export const inConflict = (world: World, a: string, b: string): boolean =>
  getCurvaRelation(world, world.followedClubId, a, b)?.type === 'conflict';

/** The other groups that have a say, and how they lean. */
export function commonLeaning(world: World, data: GameData, p: CommonProposal): CommonLeaning[] {
  const cfg = data.balance.curva.common.vote;
  const spokesperson = world.members[p.proposerId]?.roles.includes(ROLE.curvaSpokesperson) ? cfg.spokesperson : 0;
  return followedGroups(world)
    .filter((g) => g.id !== p.groupId && !inConflict(world, g.id, p.groupId))
    .map((group) => ({
      group,
      utility:
        cfg.base[p.kind] +
        trustIn(world, cfg, group, { groupId: p.groupId, memberId: p.proposerId }) +
        spokesperson +
        (p.kind === 'protest' ? (cfg.protestAnger * -clubRelation(world, group.id)) / 100 : 0),
    }));
}

/* --------------------------------------------------------------- rules */

/** The match a decision can be about: the next one, from tomorrow on, within `days`. */
export function commonMatch(world: World, data: GameData, days: number): FollowedMatchRef | null {
  const next = nextMatch(world, data, 1);
  return next && diffDays(world.date, next.date) <= days ? next : null;
}

/** What the plan of the match misses for this kind of decision. */
function planBlock(world: World, match: FollowedMatchRef, kind: CommonKind): CurvaError | null {
  const plan = world.matchdayPlans[match.matchId];
  if (kind === 'choreography' && !(match.home && plan?.choreographyId)) return 'needChoreography';
  if (kind === 'trip' && plan?.travel?.status !== 'planned') return 'needTrip';
  if (kind === 'protest' && !plan?.protest) return 'needProtest';
  return null;
}

/** Why the protagonist cannot propose this now. */
export function commonBlock(world: World, data: GameData, kind: CommonKind): CurvaError | null {
  const group = ownGroup(world);
  if (!group) return 'notMember';
  if (!curvaVoice(world)) return 'role';
  const match = commonMatch(world, data, data.balance.curva.common.horizonDays);
  if (!match) return 'noMatch';
  if (sectorClosed(world, { id: match.matchId })) return 'closed';
  if (tripForbidden(world, data, match.matchId)) return 'banned';
  const state = world.curva;
  if (state?.common?.matchId === match.matchId) return 'decided';
  // Also while the decision of today's match is not over yet.
  if ((state?.nextCommonOn && world.date < state.nextCommonOn) || (state?.common && !state.common.settled)) return 'pause';
  if (!followedGroups(world).some((g) => g.id !== group.id && !inConflict(world, g.id, group.id))) return 'alone';
  return planBlock(world, match, kind);
}

/* ------------------------------------------------------------- effects */

/** The decision in force for a match, if it is of this kind. */
export function commonFor(world: World, matchId: string, kind: CommonKind): CommonDecision | null {
  const c = world.curva?.common;
  return c && c.matchId === matchId && c.kind === kind && c.stage === 'approved' ? c : null;
}

/** Size of the groups that take part / size of the curva, 0-1. */
export function commonShare(world: World, c: CommonDecision): number {
  const groups = followedGroups(world);
  const size = (list: Group[]): number => list.reduce((sum, g) => sum + sizeOf(g), 0);
  const total = size(groups);
  return total > 0 ? size(groups.filter((g) => c.joined.includes(g.id))) / total : 0;
}

/** The groups that take part with `groupId`; empty when it stays out itself. */
export function partnersOf(world: World, c: CommonDecision | null, groupId: string): Group[] {
  if (!c || !c.joined.includes(groupId)) return [];
  return followedGroups(world).filter((g) => g.id !== groupId && c.joined.includes(g.id));
}

/** `support`: added to the coordination term of the support index. */
export function commonCoordination(world: World, data: GameData, matchId: string): number {
  const c = commonFor(world, matchId, 'support');
  return c ? data.balance.curva.common.support.coordination * commonShare(world, c) : 0;
}

/** `choreography`: what our group pays of its cost (factor) and the chance added. */
export function commonChoreography(
  world: World,
  data: GameData,
  matchId: string,
  group: Group | null,
): { cost: number; success: number } {
  const c = group ? commonFor(world, matchId, 'choreography') : null;
  const partners = group ? partnersOf(world, c, group.id) : [];
  if (!c || !group || partners.length === 0) return { cost: 1, success: 0 };
  const cfg = data.balance.curva.common.choreography;
  const together = [group, ...partners].reduce((sum, g) => sum + sizeOf(g), 0);
  return { cost: Math.max(cfg.minCostShare, sizeOf(group) / together), success: cfg.success * commonShare(world, c) };
}

/** `trip`: people of the other groups who travel with us. */
export function commonTravellers(world: World, data: GameData, matchId: string, groupId: string): number {
  const partners = partnersOf(world, commonFor(world, matchId, 'trip'), groupId);
  return Math.round(data.balance.curva.common.trip.extraShare * partners.reduce((sum, g) => sum + sizeOf(g), 0));
}

/** `protest`: how much deeper the planned protest holds the barometer down. */
export function commonProtestLevel(world: World, data: GameData, matchId: string): number {
  const c = commonFor(world, matchId, 'protest');
  return c ? 1 + (data.balance.curva.common.protest.level - 1) * commonShare(world, c) : 1;
}

/** What was decided is still in the plan: a trip that was banned, a dropped choreography or a closed sector binds nobody. */
export function stillOn(world: World, data: GameData, c: CommonDecision): boolean {
  if (sectorClosed(world, { id: c.matchId }) || tripForbidden(world, data, c.matchId)) return false;
  const plan = world.matchdayPlans[c.matchId];
  switch (c.kind) {
    case 'support':
      return true;
    case 'choreography':
      return !!plan?.choreographyId;
    case 'protest':
      return !!plan?.protest;
    case 'trip':
      return !!plan?.travel && plan.travel.status !== 'banned' && plan.travel.status !== 'cancelled';
  }
}
