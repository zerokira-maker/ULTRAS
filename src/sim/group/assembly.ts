/**
 * June assembly (sez. 8.2): leader confirmation and renewal of offices. Balance group.assembly.
 *
 *   approval = sum(influence * (50 + rel(member, leader) / 2)) / sum(influence)   (members != leader)
 *              + what the goals of the season are worth (sim/goals/approval.ts, the protagonist's group only)
 *   approval < reviewBelow -> the best eligible challenger for group-leader (NPC, or the
 *   protagonist when he meets the role requirements and outscores them) runs against
 *   the leader in an assembly vote (sim/career/votes.ts). The loser keeps his other roles.
 *   Then fillVacancies(levels 5 -> 1, max assembly.maxFills).
 * Emits 'group:leaderChanged' and 'group:assembly'. The protagonist gets an inbox
 * message when he is a member of the group.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { fillVacancies, isEligible, npcCandidates, revokeRole } from '@/sim/career/appointments';
import { candidacyScore, grantProtagonistRole } from '@/sim/career/promotion';
import { assignRole } from '@/sim/career/roles';
import { runVote } from '@/sim/career/votes';
import { goalsApproval } from '@/sim/goals/approval';
import { fullName, getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { groupLeaderId, groupMembers, memberInfluence } from './queries';
import type { Group } from './types';

export function leaderApproval(ctx: SimContext, group: Group): number | null {
  const leader = groupLeaderId(group);
  if (!leader) return null;
  let w = 0;
  let sum = 0;
  for (const m of groupMembers(ctx.world, group)) {
    if (m.id === leader) continue;
    const inf = memberInfluence(ctx.data, m);
    w += inf;
    sum += inf * (50 + getRelation(ctx.world, m.id, leader) / 2);
  }
  return w > 0 ? sum / w : ctx.data.balance.group.assembly.neutralApproval;
}

/** Best challenger for group-leader: protagonist if eligible and better than the best NPC. */
function challenger(ctx: SimContext, group: Group, leaderId: string): string | null {
  const { world, data } = ctx;
  const npc =
    npcCandidates(world, data, group, ROLE.groupLeader, { exclude: [leaderId], limit: 1 })[0] ?? null;
  const p = world.protagonistId;
  if (
    p !== leaderId &&
    world.members[p]?.groupId === group.id &&
    isEligible(world, data, p, ROLE.groupLeader)
  ) {
    const ps = candidacyScore(world, data, p, ROLE.groupLeader, null).total;
    if (!npc || ps > npc[1]) return p;
  }
  return npc?.[0] ?? null;
}

export function holdAssembly(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const leader = groupLeaderId(group);
  const voices = leaderApproval(ctx, group);
  const approval = voices === null ? null : voices + goalsApproval(world, data, group.id);
  // The protagonist has already asked for that vote: it is a few days away.
  const called = getProtagonist(world).career.motion?.groupId === group.id;
  if (leader && !called && approval !== null && approval < data.balance.group.assembly.reviewBelow) {
    const rival = challenger(ctx, group, leader);
    if (rival) {
      const vote = runVote(ctx, {
        groupId: group.id,
        roleId: ROLE.groupLeader,
        candidates: [leader, rival],
        body: 'assembly',
      });
      if (vote.winnerId === rival) {
        revokeRole(ctx, leader, ROLE.groupLeader);
        if (rival === world.protagonistId) grantProtagonistRole(ctx, ROLE.groupLeader, 'candidacy');
        else assignRole(world, data, rival, ROLE.groupLeader, group.id);
        ctx.bus.emit('group:leaderChanged', { groupId: group.id, from: leader, to: rival });
      }
    }
  }
  fillVacancies(ctx, group, { maxFills: data.balance.group.assembly.maxFills });
  group.lastAssemblyOn = world.date;
  ctx.bus.emit('group:assembly', { groupId: group.id });
  if (world.members[world.protagonistId]?.groupId === group.id) {
    const now = groupLeaderId(group);
    const l = now ? world.members[now] : undefined;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.group.assembly.title',
      bodyKey: 'inbox.group.assembly.body',
      params: { group: group.name, leader: l ? fullName(l) : '' },
      important: false,
    });
  }
}
