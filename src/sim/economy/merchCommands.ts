/**
 * Merchandise, collections and parties of the protagonist's group (sez. 21). The leader decides everything; whoever
 * runs the merchandise orders it, the treasurer passes the hat round and the hq-manager throws the party, as long as
 * the rent stays aside. Rules in merch.ts and fundraising.ts.
 *
 *   { type: 'orderMerch', item, batches }    error.merch.<MERCH_ERRORS>
 *   { type: 'holdCollection' }               error.fundraising.<FUNDRAISING_ERRORS>
 *   { type: 'planParty' }                    error.fundraising.<FUNDRAISING_ERRORS>
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { MERCH } from '@/data/schemas/merchBalance';
import type { Group } from '@/sim/group/types';
import { fundraisingBlock, fundraisingErrorKey, fundraisingRunner, type Fundraiser } from './fundraising';
import { holdCollection, planParty } from './fundraisingMoves';
import { merchErrorKey, merchRunner, orderBlock } from './merch';
import { orderMerch } from './merchMoves';

export const orderMerchSchema = z.object({
  type: z.literal('orderMerch'),
  item: z.enum(MERCH),
  batches: z.number().int().min(1).max(20),
});
export const holdCollectionSchema = z.object({ type: z.literal('holdCollection') });
export const planPartySchema = z.object({ type: z.literal('planParty') });

export const MERCH_COMMAND_SCHEMAS = [orderMerchSchema, holdCollectionSchema, planPartySchema] as const;

function raise(ctx: SimContext, what: Fundraiser, act: (group: Group) => void): CommandResult {
  const runner = fundraisingRunner(ctx.world, ctx.data, what);
  if (typeof runner === 'string') return { ok: false, errorKey: fundraisingErrorKey(runner) };
  const blocked = fundraisingBlock(ctx.world, ctx.data, runner.group, what, runner.alone);
  if (blocked) return { ok: false, errorKey: fundraisingErrorKey(blocked) };
  act(runner.group);
  return { ok: true };
}

export const MERCH_COMMAND_HANDLERS = {
  orderMerch(ctx: SimContext, cmd: z.infer<typeof orderMerchSchema>): CommandResult {
    const runner = merchRunner(ctx.world, ctx.data);
    if (typeof runner === 'string') return { ok: false, errorKey: merchErrorKey(runner) };
    const blocked = orderBlock(ctx.data, runner.group, cmd.item, cmd.batches, runner.alone);
    if (blocked) return { ok: false, errorKey: merchErrorKey(blocked) };
    orderMerch(ctx, runner.group, cmd.item, cmd.batches);
    return { ok: true };
  },
  holdCollection: (ctx: SimContext, _cmd: z.infer<typeof holdCollectionSchema>): CommandResult =>
    raise(ctx, 'collection', (group) => holdCollection(ctx, group)),
  planParty: (ctx: SimContext, _cmd: z.infer<typeof planPartySchema>): CommandResult =>
    raise(ctx, 'party', (group) => planParty(ctx, group)),
};
