/**
 * The accounts of the protagonist's group (sez. 21). The leader or the vice-leader has them checked; the protagonist who
 * is the treasurer can take from the cash box, or put back what he took. Rules in accounts.ts.
 *
 *   { type: 'checkAccounts' }        error.accounts.<ACCOUNTS_ERRORS>
 *   { type: 'takeCash', amount }     one of balance accounts.own.steps
 *   { type: 'returnCash' }           all of it
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { accountsErrorKey, checkBlock, checkRunner, ownCashBox, returnBlock, takeBlock, type AccountsError } from './accounts';
import { putBack, startCheck, takeOwn } from './accountsMoves';

export const checkAccountsSchema = z.object({ type: z.literal('checkAccounts') });
export const takeCashSchema = z.object({ type: z.literal('takeCash'), amount: z.number().positive() });
export const returnCashSchema = z.object({ type: z.literal('returnCash') });

export const ACCOUNTS_COMMAND_SCHEMAS = [checkAccountsSchema, takeCashSchema, returnCashSchema] as const;

const refuse = (e: AccountsError): CommandResult => ({ ok: false, errorKey: accountsErrorKey(e) });

export const ACCOUNTS_COMMAND_HANDLERS = {
  checkAccounts(ctx: SimContext, _cmd: z.infer<typeof checkAccountsSchema>): CommandResult {
    const { world, data } = ctx;
    const group = checkRunner(world, data);
    if (typeof group === 'string') return refuse(group);
    const blocked = checkBlock(world, data, group);
    if (blocked) return refuse(blocked);
    startCheck(ctx, group, world.protagonistId);
    return { ok: true };
  },
  takeCash(ctx: SimContext, { amount }: z.infer<typeof takeCashSchema>): CommandResult {
    const { world, data } = ctx;
    const group = ownCashBox(world);
    if (!group) return refuse('notTreasurer');
    const blocked = data.balance.accounts.own.steps.includes(amount) ? takeBlock(world, data, group, amount) : 'outOfReach';
    if (blocked) return refuse(blocked);
    takeOwn(ctx, group, amount);
    return { ok: true };
  },
  returnCash(ctx: SimContext, _cmd: z.infer<typeof returnCashSchema>): CommandResult {
    const group = ownCashBox(ctx.world);
    if (!group) return refuse('notTreasurer');
    const blocked = returnBlock(ctx.world, group);
    if (blocked) return refuse(blocked);
    putBack(ctx, group);
    return { ok: true };
  },
};
