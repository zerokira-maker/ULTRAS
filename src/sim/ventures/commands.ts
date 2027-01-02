/**
 * Commands of «Imprese». Rules: run.ts (evenings) and finale.ts.
 *
 *   { type: 'acceptVenture' } { type: 'refuseVenture' } { type: 'dropVenture' }
 *   { type: 'ventureMove', moveId }          one or two evenings of this week
 *   { type: 'ventureSacrifice', optionId }   before the finale
 *   { type: 'ventureFinaleMove', moveId }
 *
 * Errors: error.venture.<VENTURE_ERRORS>.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { acceptVenture, dropVenture, playFinaleMove, playMove, refuseVenture, chooseSacrifice } from './run';

export const VENTURE_ERRORS = ['none', 'stage', 'unknown', 'done', 'evenings', 'money', 'cards', 'notYet', 'later', 'gone', 'minutes'] as const;
export type VentureError = (typeof VENTURE_ERRORS)[number];

const moveId = z.string().min(1);
const accept = z.object({ type: z.literal('acceptVenture') });
const refuse = z.object({ type: z.literal('refuseVenture') });
const drop = z.object({ type: z.literal('dropVenture') });
const move = z.object({ type: z.literal('ventureMove'), moveId });
const sacrifice = z.object({ type: z.literal('ventureSacrifice'), optionId: moveId });
const finale = z.object({ type: z.literal('ventureFinaleMove'), moveId });
export const VENTURES_COMMAND_SCHEMAS = [accept, refuse, drop, move, sacrifice, finale] as const;

const answer = (e: VentureError | null): CommandResult => (e ? { ok: false, errorKey: `error.venture.${e}` } : { ok: true });

export const VENTURES_COMMAND_HANDLERS = {
  acceptVenture: (ctx: SimContext): CommandResult => answer(acceptVenture(ctx)),
  refuseVenture: (ctx: SimContext): CommandResult => answer(refuseVenture(ctx)),
  dropVenture: (ctx: SimContext): CommandResult => answer(dropVenture(ctx)),
  ventureMove: (ctx: SimContext, cmd: z.infer<typeof move>): CommandResult => answer(playMove(ctx, cmd.moveId)),
  ventureSacrifice: (ctx: SimContext, cmd: z.infer<typeof sacrifice>): CommandResult => answer(chooseSacrifice(ctx, cmd.optionId)),
  ventureFinaleMove: (ctx: SimContext, cmd: z.infer<typeof finale>): CommandResult => answer(playFinaleMove(ctx, cmd.moveId)),
};
