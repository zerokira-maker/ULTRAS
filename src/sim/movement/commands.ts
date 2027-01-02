/**
 * Commands on the national campaign (curva screen). Rules: rules.ts, campaign.ts.
 *
 *   { type: 'startMovement', cause }   the leader decides alone; who can only propose takes it to the board
 *   { type: 'withdrawMovement' }       the leader
 *
 * Errors: error.movement.<MOVEMENT_ERRORS>.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { MOVEMENT_CAUSES } from '@/data/schemas/movementBalance';
import { groupRunBy, protagonistLeads } from '@/sim/group/queries';
import { startMovement, withdraw } from './campaign';
import { causesNow, movementBlock, movementErrorKey, ourMovement, type MovementError } from './rules';

export const startMovementSchema = z.object({ type: z.literal('startMovement'), cause: z.enum(MOVEMENT_CAUSES) });
export const withdrawMovementSchema = z.object({ type: z.literal('withdrawMovement') });

export const MOVEMENT_COMMAND_SCHEMAS = [startMovementSchema, withdrawMovementSchema] as const;

const no = (e: MovementError): CommandResult => ({ ok: false, errorKey: movementErrorKey(e) });

export const MOVEMENT_COMMAND_HANDLERS = {
  startMovement(ctx: SimContext, cmd: z.infer<typeof startMovementSchema>): CommandResult {
    const { world, data } = ctx;
    const group = groupRunBy(world, data, 'movement');
    if (typeof group === 'string') return no(group);
    const block = movementBlock(world, data);
    if (block) return no(block);
    const what = causesNow(world, data).find((c) => c.cause === cmd.cause);
    if (!what) return no('noCause');
    startMovement(ctx, group, what);
    return { ok: true };
  },
  withdrawMovement(ctx: SimContext): CommandResult {
    const { world, data } = ctx;
    const m = ourMovement(world);
    if (!m) return no('none');
    if (!protagonistLeads(world, data, m.groupId)) return no('leaderOnly');
    withdraw(ctx, true);
    return { ok: true };
  },
};
