/**
 * Career commands (validated by zod in core/commands.ts):
 *   { type: 'buySeasonTicket' }                         level 0, in balance seasonTicket.months
 *   { type: 'setStandPosition', position }              key of balance career.standPositions
 *   { type: 'planMatch', matchId, attend }              followed-club match not yet played
 *   { type: 'askLeave', matchId }                       leave from work for that match (work.ts)
 *   { type: 'visitHub' }                                once per day, costs balance hub.cost
 *   { type: 'applyForRole', roleId }                    see promotion.ts applicationBlockers
 *   { type: 'withdrawApplication', roleId }
 *   { type: 'resignRole', roleId }                      gives up a specialization (frees a slot)
 *   { type: 'chooseTaskApproach', taskId, approachId }  task id = ActiveTask.id (inbox refId)
 *   { type: 'declineTask', taskId }
 *   { type: 'switchGroup', groupId }                    level 0 only (decision B)
 *   { type: 'answerRoleProposal', proposalId, accept }  NPC proposal (inbox refId)
 *   { type: 'answerSplitOffer', accept }                pending career.splitOffer
 * Errors are i18n keys under error.career.* (error.group.* for splits).
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { getProtagonist } from '@/sim/members/people';
import { answerSplitOffer } from '@/sim/group/split';
import { buySeasonTicket, planMatch, setStandPosition, switchAffiliatedGroup, visitHub } from './level0';
import { answerRoleProposal } from './proposals';
import { applicationBlockers, resignProtagonistRole } from './promotion';
import { chooseTaskApproach, declineTask } from './tasks';
import { callMotion } from './motion';
import { askLeave } from './work';

export const buySeasonTicketSchema = z.object({ type: z.literal('buySeasonTicket') });
export const setStandPositionSchema = z.object({
  type: z.literal('setStandPosition'),
  position: z.string().min(1),
});
export const planMatchSchema = z.object({
  type: z.literal('planMatch'),
  matchId: z.string().min(1),
  attend: z.boolean(),
});
export const askLeaveSchema = z.object({ type: z.literal('askLeave'), matchId: z.string().min(1) });
export const visitHubSchema = z.object({ type: z.literal('visitHub') });
export const applyForRoleSchema = z.object({ type: z.literal('applyForRole'), roleId: z.string().min(1) });
export const withdrawApplicationSchema = z.object({
  type: z.literal('withdrawApplication'),
  roleId: z.string().min(1),
});
export const resignRoleSchema = z.object({ type: z.literal('resignRole'), roleId: z.string().min(1) });
export const chooseTaskApproachSchema = z.object({
  type: z.literal('chooseTaskApproach'),
  taskId: z.string().min(1),
  approachId: z.string().min(1),
});
export const declineTaskSchema = z.object({ type: z.literal('declineTask'), taskId: z.string().min(1) });

/** M10: vote of no confidence against the leader of his group (motion.ts). */
export const callMotionSchema = z.object({ type: z.literal('callMotion') });
export const switchGroupSchema = z.object({ type: z.literal('switchGroup'), groupId: z.string().min(1) });
export const answerRoleProposalSchema = z.object({
  type: z.literal('answerRoleProposal'),
  proposalId: z.string().min(1),
  accept: z.boolean(),
});
export const answerSplitOfferSchema = z.object({ type: z.literal('answerSplitOffer'), accept: z.boolean() });

export const CAREER_COMMAND_SCHEMAS = [
  buySeasonTicketSchema,
  setStandPositionSchema,
  planMatchSchema,
  askLeaveSchema,
  visitHubSchema,
  applyForRoleSchema,
  withdrawApplicationSchema,
  resignRoleSchema,
  chooseTaskApproachSchema,
  declineTaskSchema,
  switchGroupSchema,
  answerRoleProposalSchema,
  answerSplitOfferSchema,
  callMotionSchema,
] as const;

type Cmd<S extends z.ZodType> = z.infer<S>;

export const CAREER_COMMAND_HANDLERS = {
  buySeasonTicket(ctx: SimContext): CommandResult {
    return buySeasonTicket(ctx);
  },
  setStandPosition(ctx: SimContext, cmd: Cmd<typeof setStandPositionSchema>): CommandResult {
    return setStandPosition(ctx, cmd.position);
  },
  planMatch(ctx: SimContext, cmd: Cmd<typeof planMatchSchema>): CommandResult {
    return planMatch(ctx, cmd.matchId, cmd.attend);
  },
  askLeave(ctx: SimContext, cmd: Cmd<typeof askLeaveSchema>): CommandResult {
    return askLeave(ctx, cmd.matchId);
  },
  visitHub(ctx: SimContext): CommandResult {
    return visitHub(ctx);
  },
  applyForRole(ctx: SimContext, cmd: Cmd<typeof applyForRoleSchema>): CommandResult {
    const blockers = applicationBlockers(ctx.world, ctx.data, cmd.roleId);
    if (blockers.length > 0)
      return { ok: false, errorKey: `error.career.${blockers[0]}`, details: blockers.join(',') };
    getProtagonist(ctx.world).career.applications.push({ roleId: cmd.roleId, appliedOn: ctx.world.date });
    return { ok: true };
  },
  withdrawApplication(ctx: SimContext, cmd: Cmd<typeof withdrawApplicationSchema>): CommandResult {
    const career = getProtagonist(ctx.world).career;
    if (!career.applications.some((a) => a.roleId === cmd.roleId))
      return { ok: false, errorKey: 'error.career.noApplication' };
    career.applications = career.applications.filter((a) => a.roleId !== cmd.roleId);
    return { ok: true };
  },
  resignRole(ctx: SimContext, cmd: Cmd<typeof resignRoleSchema>): CommandResult {
    return resignProtagonistRole(ctx, cmd.roleId)
      ? { ok: true }
      : { ok: false, errorKey: 'error.career.cannotResign' };
  },
  chooseTaskApproach(ctx: SimContext, cmd: Cmd<typeof chooseTaskApproachSchema>): CommandResult {
    return chooseTaskApproach(ctx, cmd.taskId, cmd.approachId);
  },
  declineTask(ctx: SimContext, cmd: Cmd<typeof declineTaskSchema>): CommandResult {
    return declineTask(ctx, cmd.taskId);
  },
  switchGroup(ctx: SimContext, cmd: Cmd<typeof switchGroupSchema>): CommandResult {
    return switchAffiliatedGroup(ctx, cmd.groupId);
  },
  answerRoleProposal(ctx: SimContext, cmd: Cmd<typeof answerRoleProposalSchema>): CommandResult {
    return answerRoleProposal(ctx, cmd.proposalId, cmd.accept);
  },
  answerSplitOffer(ctx: SimContext, cmd: Cmd<typeof answerSplitOfferSchema>): CommandResult {
    return answerSplitOffer(ctx, cmd.accept);
  },
  callMotion(ctx: SimContext): CommandResult {
    return callMotion(ctx);
  },
};
