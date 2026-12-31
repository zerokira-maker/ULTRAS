/**
 * NPC proposals (sez. 9.2 "essere proposti"). Monthly, with balance
 * career.proposals.chancePerMonth, the decider of a vacant role proposes the
 * protagonist when:
 *   - he is a member of the group, has no pending proposal or application for it;
 *   - applicationBlockers() is empty (ignoring 'window');
 *   - role level <= proposals.maxLevel and >= his current level;
 *   - candidacyScore (decider's view) >= thresholdByLevel[level] + scoreMargin.
 * The highest such role is proposed. The proposal arrives in the inbox (refId =
 * proposal id); command answerRoleProposal accepts (supervisor roles: granted at
 * once; voted roles: becomes an application judged at the next week end) or
 * declines (relation with the proposer - tasks.declinePenalty.relation).
 */
import { addDays } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { newId } from '@/core/world';
import { movePurse } from '@/sim/economy/purse';
import { affiliatedGroup } from '@/sim/events/context';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import { supervisorFor } from '@/sim/group/queries';
import { applicationBlockers, candidacyScore, grantProtagonistRole, grantWithNotice } from './promotion';
import { memberLevel, officeLeftFor, roleDef } from './roles';
import { voteBodyFor } from './votes';

/** Drops expired proposals (no penalty). */
export function expireProposals(ctx: SimContext): void {
  const p = getProtagonist(ctx.world);
  p.career.proposals = p.career.proposals.filter((pr) => pr.expiresOn >= ctx.world.date);
}

export function considerProposals(ctx: SimContext): void {
  const { world, data, rng } = ctx;
  const cfg = data.balance.career.proposals;
  const p = getProtagonist(world);
  const group = affiliatedGroup(world);
  if (!group || p.groupId !== group.id || p.career.proposals.length > 0) return;
  if (!rng.chance(cfg.chancePerMonth)) return;
  const level = memberLevel(data, p);
  const thresholds = data.balance.career.candidacy.thresholdByLevel;
  const roles = data.content.roles.roles
    .filter((r) => !r.auto && r.scope === 'group' && r.level <= cfg.maxLevel && r.level >= Math.max(1, level))
    .sort((a, b) => b.level - a.level || a.order - b.order);
  for (const def of roles) {
    if (p.career.applications.some((a) => a.roleId === def.id)) continue;
    if (applicationBlockers(world, data, def.id).some((b) => b !== 'window')) continue;
    const decider = supervisorFor(data, group, def.id, [p.id]);
    const score = candidacyScore(world, data, p.id, def.id, decider).total;
    if (score < (thresholds[def.level] ?? 100) + cfg.scoreMargin) continue;
    const id = newId(world, 'prop');
    const params: Record<string, string> = { roleId: def.id, group: group.name };
    const proposer = decider ? world.members[decider] : undefined;
    if (proposer) params.proposer = fullName(proposer);
    const msg = pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.career.proposal.title',
      bodyKey: proposer ? 'inbox.career.proposal.body' : 'inbox.career.proposal.bodyAnonymous',
      params,
      important: true,
      refId: id,
    });
    p.career.proposals.push({
      id,
      roleId: def.id,
      groupId: group.id,
      proposedBy: decider,
      proposedOn: world.date,
      expiresOn: addDays(world.date, cfg.expiryDays),
      messageId: msg.id,
    });
    return;
  }
}

/** Command answerRoleProposal. Errors: error.career.noProposal, error.career.<blocker>. */
export function answerRoleProposal(ctx: SimContext, proposalId: string, accept: boolean): CommandResult {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const pr = p.career.proposals.find((x) => x.id === proposalId);
  if (!pr) return { ok: false, errorKey: 'error.career.noProposal' };
  p.career.proposals = p.career.proposals.filter((x) => x.id !== proposalId);
  if (!accept) {
    if (pr.proposedBy)
      changeRelation(world, p.id, pr.proposedBy, data.balance.career.tasks.declinePenalty.relation);
    return { ok: true };
  }
  const blockers = applicationBlockers(world, data, pr.roleId).filter((b) => b !== 'window');
  if (blockers.length > 0) return { ok: false, errorKey: `error.career.${blockers[0]}` };
  if (voteBodyFor(data, pr.roleId) === 'supervisor') {
    movePurse(world, data, 'fees', -roleDef(data, pr.roleId).fee);
    // He has just said yes: only an office left behind is news.
    if (officeLeftFor(data, p, pr.roleId)) grantWithNotice(ctx, pr.roleId, world.groups[pr.groupId]?.name ?? '');
    else grantProtagonistRole(ctx, pr.roleId, 'candidacy');
  } else {
    p.career.applications.push({ roleId: pr.roleId, appliedOn: world.date });
  }
  return { ok: true };
}
