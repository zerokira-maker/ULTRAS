/**
 * Role rules (sez. 9): definitions from src/data/content/roles.json, levels,
 * capacity, implied roles and role assignment (keeps Group.roles in sync).
 *
 * Slots: a member holds [primary, secondary?], the higher of the two first (the new
 * one on equal terms). A third specialization (non-base role) takes the place of the
 * lower one (an office of the curva goes before one of the group); base roles are dropped. Base roles (level 0 ladder, card-holder, active-member) are kept only
 * while no specialization or higher role is held: they are then IMPLIED
 * (holdsOrImplies), so requirements like "card-holder" stay satisfied.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { RoleDef } from '@/data/schemas/content';
import type { Group } from '@/sim/group/types';
import type { Member } from '@/sim/members/types';

const cache = new WeakMap<GameData, Map<string, RoleDef>>();

function index(data: GameData): Map<string, RoleDef> {
  let idx = cache.get(data);
  if (!idx) {
    idx = new Map(data.content.roles.roles.map((r) => [r.id, r]));
    cache.set(data, idx);
  }
  return idx;
}

export function roleDef(data: GameData, id: string): RoleDef {
  const def = index(data).get(id);
  if (!def) throw Object.assign(new Error(`Unknown role ${id}`), { errorKey: 'error.career.unknownRole' });
  return def;
}

export function isRole(data: GameData, id: string): boolean {
  return index(data).has(id);
}

/** Highest level among the member's roles (0 without roles). */
export function memberLevel(data: GameData, m: Pick<Member, 'roles'>): number {
  return m.roles.reduce((max, r) => Math.max(max, isRole(data, r) ? roleDef(data, r).level : 0), 0);
}

export function primaryRole(m: Pick<Member, 'roles'>): string | null {
  return m.roles[0] ?? null;
}

/** Holds the role, or the role is a base role implied by a higher/specialized one. */
export function holdsOrImplies(data: GameData, m: Pick<Member, 'roles'>, roleId: string): boolean {
  if (m.roles.includes(roleId)) return true;
  const def = roleDef(data, roleId);
  if (!def.base) return false;
  return m.roles.some((r) => {
    const held = roleDef(data, r);
    return held.level > def.level || (!held.base && held.level >= def.level);
  });
}

/** Max holders in `group`, null = unlimited. */
export function roleCapacity(def: RoleDef, group: Group): number | null {
  if (!def.capacity) return null;
  const extra = def.capacity.perMembers ? Math.floor(group.memberIds.length / def.capacity.perMembers) : 0;
  return def.capacity.base + extra;
}

export function roleHolders(group: Group, roleId: string): string[] {
  return group.roles[roleId] ?? [];
}

export function hasVacancy(data: GameData, group: Group, roleId: string, reserved = 0): boolean {
  const cap = roleCapacity(roleDef(data, roleId), group);
  return cap === null || roleHolders(group, roleId).length < cap - reserved;
}

export interface RoleChange {
  added: string[];
  removed: string[];
}

function nextRoles(data: GameData, current: string[], roleId: string): string[] {
  const def = roleDef(data, roleId);
  const others = current.filter((r) => r !== roleId);
  if (def.base) {
    const outranked = others.some((r) => {
      const held = roleDef(data, r);
      return !held.base || held.level > def.level;
    });
    return outranked ? current : [roleId];
  }
  const own = (r: string): number => (roleDef(data, r).scope === 'group' ? 0 : 1);
  const specializations = highestFirst(
    data,
    others.filter((r) => !roleDef(data, r).base).sort((a, b) => own(a) - own(b)),
  );
  return highestFirst(data, [roleId, ...specializations.slice(0, 1)]);
}

/** Stable: on equal terms the order given is kept. */
export function highestFirst(data: GameData, roles: string[]): string[] {
  return [...roles].sort((a, b) => roleDef(data, b).level - roleDef(data, a).level);
}

/** The office a member with two of them would leave for `roleId` (null = there is room). */
export function officeLeftFor(data: GameData, m: Pick<Member, 'roles'>, roleId: string): string | null {
  const after = nextRoles(data, m.roles, roleId);
  return m.roles.find((r) => !roleDef(data, r).base && !after.includes(r)) ?? null;
}

/**
 * Gives `roleId` to a member. A member reaching level >= 1 joins `groupId`
 * (required then); group.roles tracks level >= 1 roles only.
 */
export function assignRole(
  world: World,
  data: GameData,
  memberId: string,
  roleId: string,
  groupId?: string,
): RoleChange {
  const m = world.members[memberId];
  if (!m) throw new Error(`Unknown member ${memberId}`);
  const before = m.roles;
  const after = nextRoles(data, before, roleId);
  const change: RoleChange = {
    added: after.filter((r) => !before.includes(r)),
    removed: before.filter((r) => !after.includes(r)),
  };
  if (change.added.length === 0 && change.removed.length === 0) return change;
  m.roles = after;

  if (memberLevel(data, m) >= 1 && m.groupId === null) {
    const gid = groupId ?? null;
    const group = gid ? world.groups[gid] : undefined;
    if (!group) throw new Error(`assignRole: member ${memberId} needs a group to join`);
    m.groupId = group.id;
    m.joinedOn = world.date;
    if (!group.memberIds.includes(m.id)) group.memberIds.push(m.id);
  }
  syncGroupRoles(world, data, m, change);
  return change;
}

/** Removes a role (demotion, resignation). A member left without level >= 1 roles stays in the group (M3 decides expulsions). */
export function removeRole(world: World, data: GameData, memberId: string, roleId: string): RoleChange {
  const m = world.members[memberId];
  if (!m || !m.roles.includes(roleId)) return { added: [], removed: [] };
  m.roles = m.roles.filter((r) => r !== roleId);
  const change = { added: [], removed: [roleId] };
  syncGroupRoles(world, data, m, change);
  return change;
}

function syncGroupRoles(world: World, data: GameData, m: Member, change: RoleChange): void {
  const group = m.groupId ? world.groups[m.groupId] : undefined;
  if (!group) return;
  for (const r of change.removed) {
    const list = group.roles[r];
    if (list) group.roles[r] = list.filter((id) => id !== m.id);
  }
  for (const r of change.added) {
    if (roleDef(data, r).level < 1) continue;
    const list = (group.roles[r] ??= []);
    if (!list.includes(m.id)) list.push(m.id);
  }
}
