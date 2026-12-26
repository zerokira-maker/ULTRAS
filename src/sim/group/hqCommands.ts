/**
 * The place of the protagonist's group (sez. 12). The leader decides, the hq-manager proposes: his leader
 * answers at once. Rules in hq.ts, outcomes in the inbox (hqMsg.*).
 *
 *   { type: 'setHq', level: 'garage' | 'small' | 'full' | null }   null = without a place
 * Errors: error.hq.<HQ_ERRORS>
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { HQ_LEVELS } from '@/data/schemas/hqBalance';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { hqAuthority, hqBlock, hqErrorKey } from './hq';
import { moveHq, proposeHq } from './hqMoves';

export const setHqSchema = z.object({ type: z.literal('setHq'), level: z.enum(HQ_LEVELS).nullable() });

export const HQ_COMMAND_SCHEMAS = [setHqSchema] as const;

export const HQ_COMMAND_HANDLERS = {
  setHq(ctx: SimContext, cmd: z.infer<typeof setHqSchema>): CommandResult {
    const authority = hqAuthority(ctx.world, ctx.data);
    if (typeof authority === 'string') return { ok: false, errorKey: hqErrorKey(authority) };
    const { group, alone } = authority;
    const blocked = hqBlock(ctx.world, ctx.data, group, cmd.level, alone);
    if (blocked) return { ok: false, errorKey: hqErrorKey(blocked) };
    withCashNotice(ctx, null, () => (alone ? moveHq : proposeHq)(ctx, group, cmd.level));
    return { ok: true };
  },
};
