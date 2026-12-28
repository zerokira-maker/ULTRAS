/**
 * Membership operations of detailed groups. Every change of Member.groupId goes
 * through here so that memberIds, roles, factions and the bus stay consistent.
 *
 *   addMemberToGroup(world, data, memberId, groupId)
 *   removeMemberFromGroup(ctx, memberId, reason)     member leaves for good (leftOn set)
 *   moveMemberToGroup(ctx, memberId, toGroupId)      split / switch of group (keeps seniority? no: joinedOn resets)
 *   dissolveIfEmpty(ctx, group)
 *   purgeFormerMembers(ctx)                          season end, bounded memory (sez. 29)
 *
 * The protagonist can be removed too (expulsion, sim/career/discipline.ts): his
 * career fields are handled by the caller.
 */
import { addDays, DAYS_PER_YEAR } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { removeRole } from '@/sim/career/roles';
import { dropMemberRelations } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { forgetFormerMember, recordFormerMember } from './former';
import type { Group } from './types';

/** Why a member left a group. Labels: member.leftReason.<reason>. */
export const LEAVE_REASONS = [
  'quit',
  'retired',
  'faded',
  'expelled',
  'lifeEvent',
  'split',
  'switched',
  'dissolved',
] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];

export function addMemberToGroup(world: World, memberId: string, groupId: string): void {
  const m = world.members[memberId];
  const g = world.groups[groupId];
  if (!m || !g) return;
  m.groupId = g.id;
  m.joinedOn = world.date;
  m.leftOn = null;
  forgetFormerMember(world, m.id, g.id);
  if (!g.memberIds.includes(m.id)) g.memberIds.push(m.id);
}

/** Drops every role and detaches the member from his group and faction (no bus event, no leftOn). */
function detach(world: World, data: GameData, memberId: string): Group | null {
  const m = world.members[memberId];
  if (!m || m.groupId === null) return null;
  const g = world.groups[m.groupId] ?? null;
  for (const r of [...m.roles]) removeRole(world, data, m.id, r);
  if (g) {
    g.memberIds = g.memberIds.filter((id) => id !== m.id);
    for (const [r, list] of Object.entries(g.roles)) g.roles[r] = list.filter((id) => id !== m.id);
  }
  if (m.factionId) {
    const f = world.factions[m.factionId];
    if (f) f.memberIds = f.memberIds.filter((id) => id !== m.id);
    m.factionId = null;
  }
  m.groupId = null;
  return g;
}

/** The member leaves for good: roles dropped, leftOn set, 'members:left' emitted. */
export function removeMemberFromGroup(ctx: SimContext, memberId: string, reason: LeaveReason): void {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m) return;
  const roles = [...m.roles];
  recordFormerMember(ctx, memberId, reason, null);
  const g = detach(world, data, memberId);
  if (!g) return;
  m.leftOn = world.date;
  if (memberId !== world.protagonistId) m.historic = false;
  ctx.bus.emit('members:left', { memberId, groupId: g.id, reason, roles });
}

/** Moves a member to another group of the curva (roles are lost, joinedOn resets). */
export function moveMemberToGroup(
  ctx: SimContext,
  memberId: string,
  toGroupId: string,
  reason: LeaveReason = 'switched',
): void {
  const { world, data } = ctx;
  const roles = [...(world.members[memberId]?.roles ?? [])];
  recordFormerMember(ctx, memberId, reason, toGroupId);
  const from = detach(world, data, memberId);
  addMemberToGroup(world, memberId, toGroupId);
  if (from) ctx.bus.emit('members:left', { memberId, groupId: from.id, reason, roles });
}

/** Marks a group without members as dissolved (sez. 13 "scioglimenti"). */
export function dissolveIfEmpty(ctx: SimContext, group: Group): boolean {
  if (group.dissolvedOn || group.memberIds.length > 0) return false;
  group.dissolvedOn = ctx.world.date;
  group.hq = null;
  for (const id of group.factionIds) delete ctx.world.factions[id];
  group.factionIds = [];
  ctx.bus.emit('group:dissolved', { groupId: group.id });
  return true;
}

/** Ids still referenced by the protagonist's state, the event engine or justice (sim/law). */
function referencedIds(world: World): Set<string> {
  const out = new Set<string>();
  const p = world.members[world.protagonistId] as Protagonist | undefined;
  if (p) {
    for (const t of p.career.tasks) if (t.assignedBy) out.add(t.assignedBy);
    for (const pr of p.career.proposals) if (pr.proposedBy) out.add(pr.proposedBy);
    if (p.career.motion) out.add(p.career.motion.leaderId);
  }
  for (const d of world.events.pending) for (const id of Object.values(d.scope.actors)) out.add(id);
  for (const s of world.events.scheduled) for (const id of Object.values(s.scope.actors)) out.add(id);
  for (const g of [...world.goals.active, ...world.goals.offered]) for (const id of Object.values(g.actors)) out.add(id);
  const { trials, security } = world.law;
  for (const t of trials) if (t.stage !== 'closed') out.add(t.memberId);
  for (const x of [security.informer, security.suspect, security.fed, ...security.expelled]) if (x) out.add(x.memberId);
  return out;
}

/**
 * Season end: deletes former members (groupId null, leftOn older than
 * balance members.formerMembersRetentionSeasons seasons) that nothing references.
 * Their relations and the protagonist's knowledge of them go too.
 */
export function purgeFormerMembers(ctx: SimContext): void {
  const { world, data } = ctx;
  const keepDays = data.balance.members.formerMembersRetentionSeasons * DAYS_PER_YEAR;
  const refs = referencedIds(world);
  const p = world.members[world.protagonistId] as Protagonist | undefined;
  for (const m of Object.values(world.members)) {
    if (m.id === world.protagonistId || m.groupId !== null || m.leftOn === null) continue;
    if (addDays(m.leftOn, keepDays) > world.date || refs.has(m.id)) continue;
    dropMemberRelations(world, m.id);
    if (p) delete p.knowledge[m.id];
    delete world.members[m.id];
  }
}
