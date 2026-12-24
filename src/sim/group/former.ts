/**
 * Former members of the protagonist's group: their card and values frozen on the
 * day they left (world.formerMembers, oldest first, capped by balance
 * members.formerMembersKept). world.members may drop them later; this stays.
 */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import { HIDDEN_KEYS, type HiddenKey } from '@/data/schemas/people';
import { hiddenAttributeView, type HiddenAttributeView } from '@/sim/members/knowledge';
import { fullName } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import type { FormerMember } from '@/sim/members/types';
import type { LeaveReason } from './membership';
import { protagonistGroupId } from './queries';

/** Call before the member is detached: roles and faction are still theirs. */
export function recordFormerMember(
  ctx: SimContext,
  memberId: string,
  reason: LeaveReason,
  toGroupId: string | null,
): void {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m?.groupId || memberId === world.protagonistId || m.groupId !== protagonistGroupId(world)) return;
  const hidden = {} as Record<HiddenKey, HiddenAttributeView>;
  for (const k of HIDDEN_KEYS) hidden[k] = hiddenAttributeView(world, data, memberId, k);
  forgetFormerMember(world, memberId, m.groupId);
  const list = (world.formerMembers ??= []);
  list.push({
    memberId,
    groupId: m.groupId,
    toGroupId,
    leftOn: world.date,
    reason,
    name: fullName(m),
    gender: m.gender,
    age: m.age,
    roles: [...m.roles],
    historic: m.historic,
    yearsInGroup: m.yearsInGroup,
    respect: Math.round(m.status.respect),
    relation: Math.round(getRelation(world, world.protagonistId, memberId)),
    morale: Math.round(m.status.morale),
    attachment: Math.round(m.status.attachment),
    availability: Math.round(m.status.availability),
    condition: Math.round(m.status.condition),
    ideology: { ...m.ideology },
    attributes: { ...m.attributes },
    hidden,
  });
  const excess = list.length - data.balance.members.formerMembersKept;
  if (excess > 0) list.splice(0, excess);
}

/** A member who comes back is not a former one any more. */
export function forgetFormerMember(world: World, memberId: string, groupId: string): void {
  if (!world.formerMembers) return;
  world.formerMembers = world.formerMembers.filter((f) => f.memberId !== memberId || f.groupId !== groupId);
}

/** The card kept by the protagonist's current group for this member, if any. */
export function formerRecord(world: World, memberId: string): FormerMember | null {
  const groupId = protagonistGroupId(world);
  return world.formerMembers?.find((f) => f.memberId === memberId && f.groupId === groupId) ?? null;
}
