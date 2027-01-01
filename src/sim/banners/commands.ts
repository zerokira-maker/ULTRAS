/**
 *   { type: 'burnBanner', theftId }      a trophy of his group: only with a level 5 role
 *   { type: 'joinAfterEnd', groupId }    after the end of his group: another one of the curva
 *   { type: 'foundAfterEnd', name }      ... or his own
 * Errors: error.banners.*
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { burnTrophy } from './burn';
import { foundAfterEnd, joinAfterEnd } from './restart';
import { bannersState } from './store';
import { ourGroup, protagonistDecidesBanners } from './who';

export const burnBannerSchema = z.object({ type: z.literal('burnBanner'), theftId: z.string().min(1) });
export const joinAfterEndSchema = z.object({ type: z.literal('joinAfterEnd'), groupId: z.string().min(1) });
export const foundAfterEndSchema = z.object({ type: z.literal('foundAfterEnd'), name: z.string().max(200) });

export const BANNERS_COMMAND_SCHEMAS = [burnBannerSchema, joinAfterEndSchema, foundAfterEndSchema] as const;

export const BANNERS_COMMAND_HANDLERS = {
  burnBanner(ctx: SimContext, cmd: z.infer<typeof burnBannerSchema>): CommandResult {
    const { world, data } = ctx;
    if (!protagonistDecidesBanners(world, data)) return { ok: false, errorKey: 'error.banners.role' };
    const theft = bannersState(world).thefts.find((t) => t.id === cmd.theftId && t.byGroupId === ourGroup(world)?.id);
    if (!theft) return { ok: false, errorKey: 'error.banners.unknown' };
    if (theft.burnedOn) return { ok: false, errorKey: 'error.banners.burned' };
    burnTrophy(ctx, theft, null);
    return { ok: true };
  },
  joinAfterEnd(ctx: SimContext, cmd: z.infer<typeof joinAfterEndSchema>): CommandResult {
    return joinAfterEnd(ctx, cmd.groupId);
  },
  foundAfterEnd(ctx: SimContext, cmd: z.infer<typeof foundAfterEndSchema>): CommandResult {
    return foundAfterEnd(ctx, cmd.name);
  },
};
