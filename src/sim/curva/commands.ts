/**
 * Commands on the whole curva (sez. 9.1, 13). Rules: common.ts, table.ts, mediation.ts.
 *
 *   { type: 'proposeCommon', kind }    a decision for the next match: spokesperson, leader of the
 *                                      hegemon group (the leaders vote), capo ultras (alone)
 *   { type: 'mediateCurva', a, b }     spokesperson and capo ultras, a pair in tension or conflict
 *                                      (group ids, any order)
 *
 * Errors: error.curva.<CURVA_ERRORS>. Outcomes arrive in the inbox (curvaMsg.*).
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { COMMON_KINDS } from '@/data/schemas/curvaBalance';
import { commonBlock, curvaErrorKey } from './common';
import { mediate, mediationBlock } from './mediation';
import { proposeCommon } from './table';

export const proposeCommonSchema = z.object({ type: z.literal('proposeCommon'), kind: z.enum(COMMON_KINDS) });
export const mediateCurvaSchema = z.object({
  type: z.literal('mediateCurva'),
  a: z.string().min(1),
  b: z.string().min(1),
});

export const CURVA_COMMAND_SCHEMAS = [proposeCommonSchema, mediateCurvaSchema] as const;

export const CURVA_COMMAND_HANDLERS = {
  proposeCommon(ctx: SimContext, cmd: z.infer<typeof proposeCommonSchema>): CommandResult {
    const blocked = commonBlock(ctx.world, ctx.data, cmd.kind);
    if (blocked) return { ok: false, errorKey: curvaErrorKey(blocked) };
    proposeCommon(ctx, cmd.kind);
    return { ok: true };
  },
  mediateCurva(ctx: SimContext, cmd: z.infer<typeof mediateCurvaSchema>): CommandResult {
    const blocked = mediationBlock(ctx.world, cmd.a, cmd.b);
    if (blocked) return { ok: false, errorKey: curvaErrorKey(blocked) };
    mediate(ctx, cmd.a, cmd.b);
    return { ok: true };
  },
};
