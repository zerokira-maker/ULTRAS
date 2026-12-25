/**
 * Commands on the ties of our fanbase (sez. 14), for the head of external relations (the board
 * votes) and the leader (decides alone). Rules in ties.ts and diplomacy.ts.
 *
 *   { type: 'proposeTwinning', clubId }   friendly -> twinned, if they accept
 *   { type: 'breakTie', clubId }          one step down: twinned -> friendly -> neutral
 *
 * Errors: error.rivals.<TIE_ERRORS>. Outcomes arrive in the inbox (rivalsMsg.*).
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { proposeTie } from './diplomacy';
import { tieAuthority, tieBlock, tieErrorKey } from './ties';
import type { TieAction } from './types';

export const proposeTwinningSchema = z.object({ type: z.literal('proposeTwinning'), clubId: z.string().min(1) });
export const breakTieSchema = z.object({ type: z.literal('breakTie'), clubId: z.string().min(1) });

export const RIVALS_COMMAND_SCHEMAS = [proposeTwinningSchema, breakTieSchema] as const;

function propose(ctx: SimContext, action: TieAction, clubId: string): CommandResult {
  const authority = tieAuthority(ctx.world, ctx.data);
  if (typeof authority === 'string') return { ok: false, errorKey: tieErrorKey(authority) };
  const blocked = tieBlock(ctx.world, ctx.data, action, clubId);
  if (blocked) return { ok: false, errorKey: tieErrorKey(blocked) };
  proposeTie(ctx, authority.group, action, clubId, authority.alone);
  return { ok: true };
}

export const RIVALS_COMMAND_HANDLERS = {
  proposeTwinning(ctx: SimContext, cmd: z.infer<typeof proposeTwinningSchema>): CommandResult {
    return propose(ctx, 'twin', cmd.clubId);
  },
  breakTie(ctx: SimContext, cmd: z.infer<typeof breakTieSchema>): CommandResult {
    return propose(ctx, 'break', cmd.clubId);
  },
};
