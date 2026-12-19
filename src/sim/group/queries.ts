/** Read helpers over groups (derived structure: leader, board, supervisors, contacts). */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { memberLevel, roleDef } from '@/sim/career/roles';
import { getRelation } from '@/sim/members/relations';
import type { Group } from './types';

export function getGroup(world: World, id: string): Group {
  const g = world.groups[id];
  if (!g) throw Object.assign(new Error(`Unknown group ${id}`), { errorKey: 'error.group.unknown' });
  return g;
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
