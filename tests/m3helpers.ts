import { addDays } from '@/core/date';
import type { Ideology } from '@/data/schemas/people';
import { assignRole } from '@/sim/career/roles';
import { createGroup } from '@/sim/group/create';
import type { Group } from '@/sim/group/types';
import { generateNpcMember } from '@/sim/members/generate';
import type { Member } from '@/sim/members/types';
import type { TestContext } from './helpers';

export interface BuiltGroup {
  group: Group;
  leader: Member;
  members: Member[];
}

/** A detailed group of the followed club: a leader + `n` card-holders (all with years of seniority). */
export function buildGroup(
  ctx: TestContext,
  n: number,
  opts: { name?: string; ideology?: Ideology; respect?: number } = {},
): BuiltGroup {
  const { world, data } = ctx;
  const group = createGroup(world, data, {
    clubId: world.followedClubId,
    name: opts.name ?? 'Test Group',
    founded: 2000,
    colors: ['#000000', '#ffffff'],
    stats: { respect: opts.respect ?? 40 },
    ideology: opts.ideology,
  });
  const make = (role: string): Member => {
    const m = generateNpcMember(world, data, ctx.rng, {
      groupId: group.id,
      roles: [role],
      city: 'Roma',
      joinedOn: addDays(world.date, -3000),
      yearsInGroup: 8,
      ideology: opts.ideology,
    });
    group.memberIds.push(m.id);
    (group.roles[role] ??= []).push(m.id);
    return m;
  };
  const leader = make('group-leader');
  const members: Member[] = [];
  for (let i = 0; i < n; i++) members.push(make('card-holder'));
  return { group, leader, members };
}

/** Gives a member a role through the normal assignment path. */
export function giveRole(ctx: TestContext, memberId: string, roleId: string): void {
  const m = ctx.world.members[memberId]!;
  assignRole(ctx.world, ctx.data, memberId, roleId, m.groupId ?? undefined);
}
