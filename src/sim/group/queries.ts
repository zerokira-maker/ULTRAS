/** Read helpers over groups (derived structure: leader, board, supervisors, contacts). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { GroupArea } from '@/data/schemas/powersBalance';
import { memberLevel, roleDef } from '@/sim/career/roles';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import type { Member, Protagonist } from '@/sim/members/types';
import type { Group } from './types';

export function getGroup(world: World, id: string): Group {
  const g = world.groups[id];
  if (!g) throw Object.assign(new Error(`Unknown group ${id}`), { errorKey: 'error.group.unknown' });
  return g;
}

/** A group that still exists. */
export function activeGroup(world: World, groupId: string | null | undefined): Group | null {
  const group = groupId ? world.groups[groupId] : undefined;
  return group && !group.dissolvedOn ? group : null;
}

/** Level of the leader (group leader, spokesperson, capo ultras). */
const LEADER_LEVEL = 5;

/** Is the protagonist the leader, who decides for this group? */
export function protagonistLeads(world: World, data: GameData, groupId: string): boolean {
  const p = getProtagonist(world);
  return p.groupId === groupId && memberLevel(data, p) >= LEADER_LEVEL;
}

/** His group, when he leads it or his role sees to this area, also only by proposing (balance powers.areas); else why it is not up to him. */
export function groupRunBy(world: World, data: GameData, area: GroupArea): Group | 'notMember' | 'role' {
  const p = getProtagonist(world);
  const group = activeGroup(world, p.groupId);
  if (!group) return 'notMember';
  const { direct, ask } = data.balance.powers.areas[area];
  return protagonistLeads(world, data, group.id) || p.roles.some((r) => direct.includes(r) || ask.includes(r)) ? group : 'role';
}

export function groupLeaderId(group: Group): string | null {
  return group.roles[ROLE.groupLeader]?.[0] ?? null;
}

/** Members holding a level >= 4 role (direttivo, sez. 9). */
export function boardMemberIds(world: World, data: GameData, group: Group): string[] {
  return group.memberIds.filter((id) => {
    const m = world.members[id];
    return m !== undefined && memberLevel(data, m) >= 4;
  });
}

/** First holder of the first role in `roleIds` that has one, skipping `exclude`. */
export function findRoleHolder(
  group: Group,
  roleIds: readonly string[],
  exclude: string[] = [],
): string | null {
  for (const r of roleIds) {
    const holder = (group.roles[r] ?? []).find((id) => !exclude.includes(id));
    if (holder) return holder;
  }
  return null;
}

/**
 * Who supervises / decides for `roleId` (single NPC decider, sez. 9.2 M2):
 * the role's supervisors in order, then the vice leader, then the leader.
 * Never returns an excluded id (typically the protagonist).
 */
export function supervisorFor(
  data: GameData,
  group: Group,
  roleId: string | null,
  exclude: string[] = [],
): string | null {
  const chain = [...(roleId ? roleDef(data, roleId).supervisors : []), ROLE.viceLeader, ROLE.groupLeader];
  return findRoleHolder(group, chain, exclude);
}

/** Group member with the best relation with `withId` (ties: memberIds order). */
export function bestContact(world: World, group: Group, withId: string): string | null {
  let best: string | null = null;
  let bestValue = -Infinity;
  for (const id of group.memberIds) {
    if (id === withId) continue;
    const v = getRelation(world, withId, id);
    if (v > bestValue) {
      best = id;
      bestValue = v;
    }
  }
  return best;
}

/* ---------------------------------------------------------------- M3 helpers */

/**
 * Influence of a member in his group (factions, group ideology, ballots), balance group.influence:
 *   (respect + 1) * (1 + levelWeight * level) * (historic ? historicFactor : 1)
 */
export function memberInfluence(data: GameData, m: Member): number {
  const cfg = data.balance.group.influence;
  return (
    (m.status.respect + 1) *
    (1 + cfg.levelWeight * memberLevel(data, m)) *
    (m.historic ? cfg.historicFactor : 1)
  );
}

/** Groups still active (not dissolved) with Member records, in world order. */
export function activeGroups(world: World): Group[] {
  return Object.values(world.groups).filter((g) => g.dissolvedOn === null);
}

/** The group the protagonist belongs to, or frequents at level 0 (career.affiliatedGroupId). */
export function protagonistGroupId(world: World): string | null {
  const p = world.members[world.protagonistId] as Protagonist | undefined;
  if (!p) return null;
  return p.groupId ?? p.career.affiliatedGroupId;
}

/** Decision A: detailed member cap (protagonist's group vs other groups of the curva). */
export function detailedCap(world: World, data: GameData, group: Group): number {
  const caps = data.balance.group.size.maxDetailedMembers;
  return protagonistGroupId(world) === group.id ? caps.protagonistGroup : caps.otherGroups;
}

/** Active members of a group (Member records present). */
export function groupMembers(world: World, group: Group): Member[] {
  const out: Member[] = [];
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m) out.push(m);
  }
  return out;
}

/**
 * Treasury shown to the protagonist (top bar, monthly report, events): the cash of
 * his group, or of the group he frequents at level 0. 0 without a group.
 */
export function protagonistTreasury(world: World): number {
  const id = protagonistGroupId(world);
  return id ? (world.groups[id]?.treasury ?? 0) : 0;
}
