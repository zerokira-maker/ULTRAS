/**
 * Matchday commands (M4b), spread into core/commands.ts:
 *
 *   { type: 'updateMatchdayPlan', matchId, patch }        plan.ts (the match plan)
 *   { type: 'setCarried', matchId, carried: { itemId: units } }   carried.ts (material brought, M5)
 *   { type: 'curvaAction', action, chantId?, text?, topic?, itemId? }   curva panel of the match being played live
 *        action  chant | choreography | flags | clap | silence | protest | answer | pyro | banner
 *        chantId library chant for 'chant' (default: next of the setlist)
 *        text, topic   'banner' only (filtered like a plan banner)
 *        itemId  'pyro' only: carried stack to light (default: first with units left)
 *   Errors: error.matchday.panel.{unavailable|notPlaying|cooldown|noEnergy|noChoreography|
 *           alreadyLaunched|nothingToAnswer|noChant|forbidden|noPyro}, error.matchday.banner.*, error.football.live.noLiveMatch
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { BANNER_TOPICS, PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { emit } from '@/sim/football/liveEngine';
import { performPanelAction } from './panel';
import { protagonistLevel, MATCHDAY_COMMAND_HANDLERS, MATCHDAY_COMMAND_SCHEMAS } from './plan';
import { CARRIED_COMMAND_HANDLERS, setCarriedSchema } from './carried';

export const curvaActionSchema = z.object({
  type: z.literal('curvaAction'),
  action: z.enum(PANEL_ACTIONS),
  chantId: z.string().min(1).optional(),
  text: z.string().max(400).optional(),
  topic: z.enum(BANNER_TOPICS).optional(),
  /** 'pyro' only: stack to use (default: the first carried pyro stack with units left). */
  itemId: z.string().min(1).optional(),
});

export const SUPPORT_COMMAND_SCHEMAS = [...MATCHDAY_COMMAND_SCHEMAS, curvaActionSchema, setCarriedSchema] as const;

export const SUPPORT_COMMAND_HANDLERS = {
  ...MATCHDAY_COMMAND_HANDLERS,
  ...CARRIED_COMMAND_HANDLERS,
  curvaAction(ctx: SimContext, cmd: z.infer<typeof curvaActionSchema>): CommandResult {
    const s = ctx.world.liveMatch;
    if (!s) return { ok: false, errorKey: 'error.football.live.noLiveMatch' };
    if (protagonistLevel(ctx) < ctx.data.balance.matchday.access.panel)
      return { ok: false, errorKey: 'error.matchday.panel.forbidden' };
    return performPanelAction(
      ctx.world,
      ctx.data,
      s,
      { action: cmd.action, chantId: cmd.chantId, text: cmd.text, topic: cmd.topic, itemId: cmd.itemId },
      (e) => emit(s, e),
    );
  },
};
