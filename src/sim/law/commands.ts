/**
 * Commands on justice and security (sez. 19). Rules: who.ts, lawyers.ts, check.ts.
 *
 *   { type: 'chooseLawyer', trialId, lawyer }   his own trial, or one of the group when he judges
 *   { type: 'moveToLegalFund', amount }         one of balance justice.fundSteps, from the treasury
 *   { type: 'startInnerCheck' }
 *   { type: 'helpBanned', gesture, memberId? }  for a member with a DASPO, or for all of them (banner, collection): done by who
 *                                               decides, proposed by who can only ask; a visit of anybody else is his own
 *
 * Errors: error.law.<LAW_ERRORS>, error.banned.<BANNED_ERRORS>; error.command.invalid for an amount that is not a step.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { BANNED_GESTURES } from '@/data/schemas/bannedBalance';
import { LAWYERS } from '@/data/schemas/justiceBalance';
import { moveCash, moveLegalFund } from '@/sim/economy/ledger';
import { isProtagonist } from '@/sim/members/people';
import { bannedErrorKey, bannedRole, gestureBlock, visitIsOwn } from './banned';
import { makeGesture, proposeGesture, visitOnHisOwn } from './bannedMoves';
import { checkBlock, startCheck } from './check';
import { hireBlock, hireLawyer } from './lawyers';
import { openTrials } from './trials';
import { fundBlock, fundedGroup, judgedGroup, lawErrorKey, type LawError } from './who';

export const chooseLawyerSchema = z.object({
  type: z.literal('chooseLawyer'),
  trialId: z.string().min(1),
  lawyer: z.enum(LAWYERS),
});
export const moveToLegalFundSchema = z.object({
  type: z.literal('moveToLegalFund'),
  amount: z.number().positive(),
});
export const startInnerCheckSchema = z.object({ type: z.literal('startInnerCheck') });
export const helpBannedSchema = z.object({
  type: z.literal('helpBanned'),
  gesture: z.enum(BANNED_GESTURES),
  memberId: z.string().min(1).optional(),
});

export const LAW_COMMAND_SCHEMAS = [
  chooseLawyerSchema,
  moveToLegalFundSchema,
  startInnerCheckSchema,
  helpBannedSchema,
] as const;

const fail = (e: LawError): CommandResult => ({ ok: false, errorKey: lawErrorKey(e) });

export const LAW_COMMAND_HANDLERS = {
  chooseLawyer(ctx: SimContext, cmd: z.infer<typeof chooseLawyerSchema>): CommandResult {
    const { world, data } = ctx;
    const trial = openTrials(world).find((t) => t.id === cmd.trialId);
    if (!trial) return fail('noTrial');
    const judged = judgedGroup(world, data);
    if (!isProtagonist(world, trial.memberId) && typeof judged === 'string') return fail(judged);
    const block = hireBlock(world, data, trial, cmd.lawyer);
    if (block) return fail(block);
    hireLawyer(ctx, trial, cmd.lawyer);
    return { ok: true };
  },

  moveToLegalFund(ctx: SimContext, { amount }: z.infer<typeof moveToLegalFundSchema>): CommandResult {
    const { world, data } = ctx;
    if (!data.balance.justice.fundSteps.includes(amount))
      return { ok: false, errorKey: 'error.command.invalid' };
    const group = fundedGroup(world, data);
    if (typeof group === 'string') return fail(group);
    const block = fundBlock(group, amount);
    if (block) return fail(block);
    moveLegalFund(world, data, group, 'transfer', -moveCash(world, data, group, 'legalFund', -amount));
    return { ok: true };
  },

  startInnerCheck(ctx: SimContext): CommandResult {
    const { world, data } = ctx;
    const group = judgedGroup(world, data);
    if (typeof group === 'string') return fail(group);
    const block = checkBlock(world, data);
    if (block) return fail(block);
    startCheck(ctx, group, world.protagonistId);
    return { ok: true };
  },

  helpBanned(ctx: SimContext, { gesture, ...c }: z.infer<typeof helpBannedSchema>): CommandResult {
    const { world, data } = ctx;
    const memberId = c.memberId ?? null;
    // The banner is for everybody, a visit and a job for one.
    if (gesture !== 'collection' && (gesture === 'banner') !== (memberId === null)) return { ok: false, errorKey: 'error.command.invalid' };
    const role = bannedRole(world, data);
    if (typeof role === 'string') return { ok: false, errorKey: bannedErrorKey(role) };
    const block = gestureBlock(world, data, role, gesture, memberId);
    if (block) return { ok: false, errorKey: bannedErrorKey(block) };
    if (gesture === 'visit' && memberId && visitIsOwn(role.mode)) visitOnHisOwn(ctx, role.group, memberId);
    else if (role.mode === 'ask') proposeGesture(ctx, role, gesture, memberId);
    else makeGesture(ctx, role.group, gesture, memberId, { byId: world.protagonistId });
    return { ok: true };
  },
};
