/**
 * The protagonist's own money (sez. 9.3): what he gives to his group and the odd jobs. Rules in giving.ts and oddJobs.ts.
 *
 *   { type: 'giveToGroup', to, amount }   one of balance purse.give.steps; error.purse.<GIVE_ERRORS>
 *   { type: 'takeOddJob', jobId }         error.purse.<ODD_JOB_ERRORS>
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { GIVE_TO } from '@/data/schemas/purseBalance';
import { give, giveBlock, giveErrorKey } from './giving';
import { doOddJob, oddJobBlock, oddJobErrorKey } from './oddJobs';

export const giveToGroupSchema = z.object({ type: z.literal('giveToGroup'), to: z.enum(GIVE_TO), amount: z.number().positive() });
export const takeOddJobSchema = z.object({ type: z.literal('takeOddJob'), jobId: z.string().min(1) });

export const PURSE_COMMAND_SCHEMAS = [giveToGroupSchema, takeOddJobSchema] as const;

export const PURSE_COMMAND_HANDLERS = {
  giveToGroup({ world, data }: SimContext, { to, amount }: z.infer<typeof giveToGroupSchema>): CommandResult {
    const blocked = data.balance.purse.give.steps.includes(amount) ? giveBlock(world, data, amount) : 'badAmount';
    if (blocked) return { ok: false, errorKey: giveErrorKey(blocked) };
    give(world, data, to, amount);
    return { ok: true };
  },
  takeOddJob({ world, data }: SimContext, { jobId }: z.infer<typeof takeOddJobSchema>): CommandResult {
    const job = data.balance.purse.oddJobs.jobs.find((j) => j.id === jobId);
    const blocked = job ? oddJobBlock(world, data, job) : 'notOffered';
    if (!job || blocked) return { ok: false, errorKey: oddJobErrorKey(blocked ?? 'notOffered') };
    doOddJob(world, data, job);
    return { ok: true };
  },
};
