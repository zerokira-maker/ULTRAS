/**
 * Offices of the detailed groups (sez. 9.2): who can hold a role, NPC candidates,
 * vacancy filling (June assembly, monthly for levels 1-2), curva-wide vacancies,
 * role removal that keeps the protagonist's role history.
 *
 *   isEligible(world, data, memberId, roleId)      requirements without the protagonist's own blockers
 *   npcCandidates(world, data, group, roleId, opts) eligible NPCs by candidacy score, best first
 *   hasVacancyFor(world, data, group, roleId)      group capacity, or curva-wide for scope 'curva'
 *   fillVacancies(ctx, group, opts)                NPC promotions top-down, decided by the role's body;
 *                                                  a leaderless group with nobody eligible elects
 *                                                  a regent among its most influential members
 *   revokeRole(ctx, memberId, roleId)              demotion / lost election (tracks the protagonist)
 */
import { DAYS_PER_YEAR, diffDays, toDayNumber } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { followedCurvaGroupIds } from '@/sim/curva/queries';
import { isBarred } from '@/sim/economy/accounts';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { groupMembers, memberInfluence, protagonistGroupId } from '@/sim/group/queries';
import { candidacyScore } from './promotion';
import { assignRole, hasVacancy, holdsOrImplies, removeRole, roleDef, roleHolders } from './roles';
import { runVote, voteBodyFor, votersFor } from './votes';

/** Holds a role above or equal (specialization) to `roleId` already. */
function outranks(data: GameData, roles: string[], roleId: string): boolean {
  const def = roleDef(data, roleId);
  return roles.some((r) => {
    const held = roleDef(data, r);
    return held.level > def.level || (!held.base && held.level >= def.level);
  });
}

/** Role requirements (anyRole, minRespect, minDaysInGroup), not held or outranked, no cash box for who stole from it. Active members only. */
export function isEligible(world: World, data: GameData, memberId: string, roleId: string): boolean {
  const m = world.members[memberId];
  if (!m || m.groupId === null || m.historic) return false;
  const group = world.groups[m.groupId];
  if (roleId === ROLE.treasurer && group && isBarred(group, memberId)) return false;
  const def = roleDef(data, roleId);
  if (outranks(data, m.roles, roleId) || holdsOrImplies(data, m, roleId)) return false;
  if (def.requires.anyRole.length > 0 && !def.requires.anyRole.some((r) => holdsOrImplies(data, m, r)))
    return false;
  if (m.status.respect < def.requires.minRespect) return false;
  const days = m.joinedOn ? diffDays(m.joinedOn, world.date) : m.yearsInGroup * DAYS_PER_YEAR;
  return Math.max(days, m.yearsInGroup * DAYS_PER_YEAR) >= def.requires.minDaysInGroup;
}

/** Eligible NPCs of `group` for `roleId`, sorted by candidacy score (decider's view), best first. */
export function npcCandidates(
  world: World,
  data: GameData,
  group: Group,
  roleId: string,
  opts: { deciderId?: string | null; exclude?: string[]; limit?: number } = {},
): [string, number][] {
  const exclude = new Set([world.protagonistId, ...(opts.exclude ?? [])]);
  if (opts.deciderId) exclude.add(opts.deciderId);
  const out: [string, number][] = [];
  for (const id of group.memberIds) {
    if (exclude.has(id) || !isEligible(world, data, id, roleId)) continue;
    out.push([id, candidacyScore(world, data, id, roleId, opts.deciderId ?? null).total]);
  }
  out.sort((a, b) => b[1] - a[1]);
  return opts.limit === undefined ? out : out.slice(0, opts.limit);
}

/** Vacancy check; curva roles are one per curva (every detailed group of the followed curva). */
export function hasVacancyFor(
  world: World,
  data: GameData,
  group: Group,
  roleId: string,
  reserved = 0,
): boolean {
  const def = roleDef(data, roleId);
  if (def.scope !== 'curva') return hasVacancy(data, group, roleId, reserved);
  const held = followedCurvaGroupIds(world).reduce(
    (n, gid) => n + roleHolders(world.groups[gid] as Group, roleId).length,
    0,
  );
  return held < (def.capacity?.base ?? 1);
}

/* Seats kept for the protagonist: while his application is pending, and for a few days after
 * a message offered him one that was just freed. Flag value = last day the seat waits. */

const SEAT_PREFIX = 'seat.';

function applied(world: World, group: Group, roleId: string): boolean {
  if (protagonistGroupId(world) !== group.id) return false;
  return getProtagonist(world).career.applications.some((a) => a.roleId === roleId);
}

/** Keeps one seat of a limited role until `days` from today (never shortens a hold). */
export function holdSeat(world: World, data: GameData, group: Group, roleId: string, days: number): void {
  if (!roleDef(data, roleId).capacity) return;
  const key = `${SEAT_PREFIX}${group.id}.${roleId}`;
  world.flags[key] = Math.max(world.flags[key] ?? 0, toDayNumber(world.date) + days);
}

function reservedSeats(world: World, data: GameData, group: Group, roleId: string): number {
  if (!roleDef(data, roleId).capacity) return 0;
  // A fill put off for an application is remembered, so it still happens after the verdict.
  if (applied(world, group, roleId)) holdSeat(world, data, group, roleId, 0);
  return world.flags[`${SEAT_PREFIX}${group.id}.${roleId}`] === undefined ? 0 : 1;
}

/** Day end: seats nobody is waiting on any more are filled the normal way (levels 3-4 too). */
export function releaseSeats(ctx: SimContext): void {
  const { world } = ctx;
  const today = toDayNumber(world.date);
  for (const [key, until] of Object.entries(world.flags)) {
    if (!key.startsWith(SEAT_PREFIX) || until > today) continue;
    const [, groupId = '', roleId = ''] = key.split('.');
    const group = world.groups[groupId];
    if (group && !group.dissolvedOn && applied(world, group, roleId)) continue;
    delete world.flags[key];
    if (group && !group.dissolvedOn) fillVacancies(ctx, group, { maxFills: 1, onlyRole: roleId });
  }
}

/**
 * Removes a role. For the protagonist: closes the role history spell and falls
 * back to card-holder when no role is left (he stays in the group).
 */
export function revokeRole(ctx: SimContext, memberId: string, roleId: string): boolean {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m || !m.roles.includes(roleId)) return false;
  const change = removeRole(world, data, memberId, roleId);
  if (memberId === world.protagonistId) {
    const p = getProtagonist(world);
    for (const spell of p.career.roleHistory)
      if (spell.to === null && change.removed.includes(spell.roleId)) spell.to = world.date;
    if (p.roles.length === 0 && p.groupId !== null) {
      const back = assignRole(world, data, p.id, ROLE.cardHolder, p.groupId);
      for (const r of back.added) p.career.roleHistory.push({ roleId: r, from: world.date, to: null });
    }
  } else if (m.roles.length === 0 && m.groupId !== null) assignRole(world, data, m.id, ROLE.cardHolder, m.groupId);
  ctx.bus.emit('career:roleLost', { memberId, roleId });
  return true;
}

/** Most influential active NPCs (requirements ignored), for an emergency leader election. */
function regentCandidates(world: World, data: GameData, group: Group, limit: number): string[] {
  return groupMembers(world, group)
    .filter((m) => m.id !== world.protagonistId && !m.historic)
    .map((m) => [m.id, memberInfluence(data, m)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}

/** Group-scope roles that can be filled by NPCs, highest level first (stable by role order). */
function fillableRoles(data: GameData, maxLevel: number): string[] {
  return data.content.roles.roles
    .filter((r) => !r.base && !r.auto && r.level >= 1 && r.level <= maxLevel && r.scope === 'group')
    .sort((a, b) => b.level - a.level || a.order - b.order)
    .map((r) => r.id);
}

/**
 * Fills vacancies with NPCs, top-down. Supervisor roles: the decider picks the best
 * candidate by score; board/assembly roles: runVote among the best
 * (votes.competitors + 1) candidates. Returns the number of roles assigned.
 */
export function fillVacancies(
  ctx: SimContext,
  group: Group,
  opts: { maxFills: number; maxLevel?: number; minLevel?: number; onlyRole?: string },
): number {
  const { world, data } = ctx;
  let fills = 0;
  for (const roleId of fillableRoles(data, opts.maxLevel ?? 5)) {
    if (fills >= opts.maxFills) break;
    if (roleDef(data, roleId).level < (opts.minLevel ?? 1)) continue;
    if (opts.onlyRole !== undefined && roleId !== opts.onlyRole) continue;
    const reserved = reservedSeats(world, data, group, roleId);
    while (fills < opts.maxFills && hasVacancyFor(world, data, group, roleId, reserved)) {
      const body = voteBodyFor(data, roleId);
      let winner: string | null = null;
      if (body === 'supervisor') {
        const decider = votersFor(world, data, group.id, roleId, 'supervisor')[0]?.id ?? null;
        winner = npcCandidates(world, data, group, roleId, { deciderId: decider, limit: 1 })[0]?.[0] ?? null;
      } else {
        const limit = data.balance.career.votes.competitors + 1;
        let cands = npcCandidates(world, data, group, roleId, { limit }).map(([id]) => id);
        // A group is never left leaderless: without eligible members it elects a regent.
        if (cands.length === 0 && roleId === ROLE.groupLeader)
          cands = regentCandidates(world, data, group, limit);
        if (cands.length > 0)
          winner = runVote(ctx, { groupId: group.id, roleId, candidates: cands, body }).winnerId;
        if (!winner && roleId === ROLE.groupLeader) winner = cands[0] ?? null;
      }
      if (!winner) break;
      const change = assignRole(world, data, winner, roleId, group.id);
      if (change.added.length === 0) break;
      ctx.bus.emit('group:roleFilled', { groupId: group.id, roleId, memberId: winner });
      fills += 1;
    }
  }
  return fills;
}
