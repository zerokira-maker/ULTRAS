/**
 * Commands on justice and security (sez. 19). Rules: who.ts, lawyers.ts, check.ts.
 *
 *   { type: 'chooseLawyer', trialId, lawyer }   his own trial, or one of the group when he judges
 *   { type: 'moveToLegalFund', amount }         one of balance justice.fundSteps, from the treasury
 *   { type: 'startInnerCheck' }
 *
 * Errors: error.law.<LAW_ERRORS>; error.command.invalid for an amount that is not a step.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { LAWYERS } from '@/data/schemas/justiceBalance';
import { moveCash } from '@/sim/economy/ledger';
import { round1 } from '@/sim/football/math';
import { isProtagonist } from '@/sim/members/people';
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

export const LAW_COMMAND_SCHEMAS = [
  chooseLawyerSchema,
  moveToLegalFundSchema,
  startInnerCheckSchema,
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
    moveCash(world, data, group, 'legal', -amount);
    group.legalFund = round1(group.legalFund + amount);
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
};
